// Server-side page scanner: fetch a partner page, pull out the ClearPath placement,
// run the same engine used for pre-check, and diff it against the approved copy.

import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { diffWords } from "diff";
import { CURRENT_RATE_SHEET } from "./catalog";
import { analyze } from "./rules/engine";
import { partnerPage, partnerPlacementText } from "./seed/partner-pages";
import type { ProductId, ScanResult } from "./types";

const MAX_BYTES = 1_500_000;
const TIMEOUT_MS = 8000;

function privateIp(ip: string) {
  if (isIP(ip) === 6) {
    const x = ip.toLowerCase();
    return x === "::1" || x.startsWith("fc") || x.startsWith("fd") || x.startsWith("fe80") || x === "::" || x.startsWith("::ffff:127.") || x.startsWith("::ffff:10.") || x.startsWith("::ffff:192.168.");
  }
  const [a, b] = ip.split(".").map(Number);
  return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
}

async function assertPublic(url: URL, selfHost: string) {
  if (!["http:", "https:"].includes(url.protocol)) throw new Error("Only http(s) URLs can be scanned.");
  if (url.host === selfHost) return; // simulated partner pages served by this app
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".internal") || host.endsWith(".local")) throw new Error("Private hosts can't be scanned.");
  const addrs = isIP(host) ? [{ address: host }] : await lookup(host, { all: true });
  if (addrs.some((a) => privateIp(a.address))) throw new Error("That host resolves to a private address.");
}

async function fetchPage(start: URL, selfHost: string) {
  let url = start;
  for (let hop = 0; hop < 4; hop++) {
    await assertPublic(url, selfHost);
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
    try {
      const res = await fetch(url, {
        redirect: "manual",
        signal: ctrl.signal,
        headers: { "user-agent": "RedlineComplianceMonitor/1.0 (+partner placement check)", accept: "text/html,application/xhtml+xml" },
        cache: "no-store",
      });
      if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
        url = new URL(res.headers.get("location")!, url);
        continue;
      }
      const reader = res.body?.getReader();
      let html = "";
      let bytes = 0;
      if (reader) {
        const dec = new TextDecoder();
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          bytes += value.byteLength;
          html += dec.decode(value, { stream: true });
          if (bytes > MAX_BYTES) {
            await reader.cancel();
            break;
          }
        }
      }
      return { status: res.status, html, finalUrl: url.toString() };
    } finally {
      clearTimeout(t);
    }
  }
  throw new Error("Too many redirects.");
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", middot: "·", reg: "®", trade: "™", copy: "©", hellip: "…" };

export function htmlToText(html: string) {
  return html
    .replace(/<(script|style|noscript|svg|template)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<img\b[^>]*\balt=["']([^"']+)["'][^>]*>/gi, " [image: $1] ")
    .replace(/<(br|hr)\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|section|article|li|h[1-6]|tr|header|footer|aside|blockquote|dd|dt|figcaption)>/gi, "\n")
    .replace(/<li[^>]*>/gi, "• ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e: string) => {
      if (e[0] === "#") {
        const code = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
        return isNaN(code) ? m : String.fromCodePoint(code);
      }
      return ENTITIES[e.toLowerCase()] ?? m;
    })
    .replace(/[ \t\f\v ]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{2,}/g, "\n")
    .trim();
}

/** Inner HTML of every element marked data-advertiser="clearpath" (balanced-tag scan, no DOM needed). */
function taggedBlocks(html: string): string[] {
  const out: string[] = [];
  const open = /<([a-z][a-z0-9]*)\b[^>]*data-advertiser=["']clearpath["'][^>]*>/gi;
  let m: RegExpExecArray | null;
  while ((m = open.exec(html))) {
    const tag = m[1].toLowerCase();
    const re = new RegExp(`<${tag}\\b[^>]*>|</${tag}>`, "gi");
    re.lastIndex = m.index + m[0].length;
    let depth = 1;
    let t: RegExpExecArray | null;
    while (depth > 0 && (t = re.exec(html))) depth += t[0][1] === "/" ? -1 : 1;
    out.push(html.slice(m.index + m[0].length, depth === 0 ? re.lastIndex - (`</${tag}>`).length : html.length));
    open.lastIndex = re.lastIndex || open.lastIndex;
  }
  return out;
}

function extract(html: string): { text: string; mode: ScanResult["extraction"] } {
  const tagged = taggedBlocks(html);
  if (tagged.length) return { text: tagged.map(htmlToText).join("\n"), mode: "tagged" };
  const text = htmlToText(html);
  const lines = text.split("\n");
  const keep = new Set<number>();
  lines.forEach((l, i) => {
    if (/clear\s?path/i.test(l)) for (let k = Math.max(0, i - 2); k <= Math.min(lines.length - 1, i + 4); k++) keep.add(k);
  });
  if (keep.size) return { text: [...keep].sort((a, b) => a - b).map((i) => lines[i]).join("\n"), mode: "brand" };
  return { text: text.slice(0, 8000), mode: "page" };
}

export async function scanUrl(opts: { url: string; origin: string; product: ProductId; approvedText?: string; approvedCode?: string }): Promise<ScanResult> {
  const at = new Date().toISOString();
  let target: URL;
  try {
    target = new URL(opts.url, opts.origin);
  } catch {
    return { at, ok: false, excerpt: "", findings: [], error: "Not a valid URL." };
  }
  try {
    let { status, html, finalUrl } = await fetchPage(target, new URL(opts.origin).host);
    // Preview deployments sit behind Vercel auth, so a self-fetch can 401. Our own partner pages are static: render from source.
    if (status === 401 && target.host === new URL(opts.origin).host) {
      const [, , partner, slug] = target.pathname.split("/");
      const page = partnerPage(partner ?? "", slug ?? "");
      if (page) {
        status = 200;
        html = `<title>${page.title}</title><section data-advertiser="clearpath"${page.clearpath.approvalCode ? ` data-approval="${page.clearpath.approvalCode}"` : ""}>${partnerPlacementText(page).replace(/\n/g, "<br>")}${page.clearpath.imageAlt ? `<img alt="${page.clearpath.imageAlt}">` : ""}</section>`;
        finalUrl = target.toString();
      }
    }
    const title = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1]?.trim();
    if (status >= 400) return { at, ok: false, httpStatus: status, excerpt: "", findings: [], url: finalUrl, pageTitle: title, error: `Page returned HTTP ${status}.` };
    const { text, mode } = extract(html);
    // Absence checks ("no APR disclosure", "no #ad") only mean something next to a ClearPath offer.
    if (mode === "page") {
      return { at, ok: true, httpStatus: status, excerpt: text.slice(0, 1500), findings: [], url: finalUrl, pageTitle: title, extraction: mode, rateSheetId: CURRENT_RATE_SHEET.id, note: "ClearPath isn't mentioned on this page, so there's nothing to check." };
    }
    const findings = analyze({ product: opts.product, channel: "affiliate_listing", fields: [{ key: "listing", label: "Live placement", text }], rateSheet: CURRENT_RATE_SHEET });
    let driftScore: number | undefined;
    let diff: ScanResult["diff"];
    if (opts.approvedText) {
      const parts = diffWords(opts.approvedText.replace(/\s+/g, " ").trim(), text.replace(/\s+/g, " ").trim());
      const words = (s: string) => s.split(/\s+/).filter(Boolean).length;
      const base = words(opts.approvedText) || 1;
      const changed = parts.filter((p) => p.added || p.removed).reduce((n, p) => n + words(p.value), 0);
      driftScore = Math.min(1, changed / (2 * base));
      diff = parts.map((p) => ({ value: p.value, added: p.added || undefined, removed: p.removed || undefined }));
    }
    const codeFound = opts.approvedCode ? html.includes(opts.approvedCode) : undefined;
    return { at, ok: true, httpStatus: status, excerpt: text.slice(0, 4000), findings, driftScore, diff, approvedCode: opts.approvedCode, codeFound, url: finalUrl, pageTitle: title, extraction: mode, rateSheetId: CURRENT_RATE_SHEET.id };
  } catch (e) {
    const msg = (e as Error).name === "AbortError" ? `Timed out after ${TIMEOUT_MS / 1000}s.` : (e as Error).message;
    return { at, ok: false, excerpt: "", findings: [], url: target.toString(), error: msg };
  }
}
