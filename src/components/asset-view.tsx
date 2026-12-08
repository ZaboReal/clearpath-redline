"use client";

import { Fragment, type ReactNode } from "react";
import { COMPANY } from "@/lib/catalog";
import { SEVERITY_ORDER } from "@/lib/rules/rulebook";
import { affiliate } from "@/lib/seed/affiliates";
import type { Channel, ContentField, Finding } from "@/lib/types";
import { cx } from "./ui";

interface Props {
  channel: Channel;
  fields: ContentField[];
  findings: Finding[];
  activeId?: string | null;
  onSelect?: (id: string) => void;
  affiliateId?: string;
}

/** Split a field's text into segments, each tagged with the findings covering it. */
function segments(text: string, fs: Finding[]) {
  const cuts = new Set<number>([0, text.length]);
  for (const f of fs) {
    cuts.add(Math.max(0, Math.min(text.length, f.start!)));
    cuts.add(Math.max(0, Math.min(text.length, f.end!)));
  }
  const pts = [...cuts].sort((a, b) => a - b);
  const out: { text: string; fs: Finding[] }[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    if (a === b) continue;
    out.push({ text: text.slice(a, b), fs: fs.filter((f) => f.start! <= a && f.end! >= b) });
  }
  return out;
}

function Highlighted({ field, findings, activeId, onSelect }: { field?: ContentField; findings: Finding[]; activeId?: string | null; onSelect?: (id: string) => void }) {
  if (!field?.text) return null;
  const fs = findings.filter((f) => f.fieldKey === field.key && f.start !== undefined && f.end !== undefined && f.end > f.start);
  return (
    <>
      {segments(field.text, fs).map((seg, i) => {
        if (!seg.fs.length) return <Fragment key={i}>{seg.text}</Fragment>;
        const live = seg.fs.filter((f) => f.state !== "dismissed" && f.state !== "resolved");
        const top = [...(live.length ? live : seg.fs)].sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity])[0];
        const active = seg.fs.some((f) => f.id === activeId);
        return (
          <mark
            key={i}
            data-finding={top.id}
            title={seg.fs.map((f) => `${f.severity.toUpperCase()}: ${f.title}`).join("\n")}
            onClick={(e) => {
              e.stopPropagation();
              onSelect?.(seg.fs.find((f) => f.id === activeId) ? (seg.fs[(seg.fs.findIndex((f) => f.id === activeId) + 1) % seg.fs.length].id) : top.id);
            }}
            className={cx("hl", !live.length ? "hl-resolved" : top.source === "ai" && live.every((f) => f.source === "ai") ? "hl-ai" : `hl-${top.severity}`, active && "hl-active")}
          >
            {seg.text}
          </mark>
        );
      })}
    </>
  );
}

function Label({ children }: { children: ReactNode }) {
  return <div className="mb-1 text-[10px] font-medium tracking-wider text-ink-3 uppercase">{children}</div>;
}

export function AssetView(p: Props) {
  const f = (k: string) => p.fields.find((x) => x.key === k);
  // A render helper, not a component: defining components inside render remounts them every time.
  const h = (k: string, className?: string) =>
    f(k)?.text ? (
      <span className={cx("whitespace-pre-wrap", className)}>
        <Highlighted field={f(k)} findings={p.findings} activeId={p.activeId} onSelect={p.onSelect} />
      </span>
    ) : null;
  const known = new Set<string>();
  const use = (k: string) => (known.add(k), k);

  let body: ReactNode;
  switch (p.channel) {
    case "email":
      body = (
        <div className="overflow-hidden rounded-lg border border-line bg-surface shadow-sm">
          <div className="space-y-1 border-b border-line bg-sunken/50 px-5 py-3 text-[12px]">
            <div className="text-ink-3">
              From <span className="text-ink-2">ClearPath Financial &lt;offers@{COMPANY.shortDomain}&gt;</span>
            </div>
            <div className="text-[15px] font-semibold text-ink">
              {h(use("subject"))}
            </div>
            <div className="text-ink-3">
              {h(use("preheader"))}
            </div>
          </div>
          <div className="px-5 py-5 text-[14px] leading-relaxed">
            {h(use("body"))}
          </div>
          {f("footer")?.text && (
            <div className="border-t border-line bg-sunken/40 px-5 py-4 text-[11px] leading-relaxed text-ink-2">
              {h(use("footer"))}
            </div>
          )}
        </div>
      );
      break;
    case "sms":
      body = (
        <div className="mx-auto w-[320px] rounded-[28px] border border-line-2 bg-surface p-4 shadow-sm">
          <div className="mb-3 text-center text-[11px] text-ink-3">Text message · from 87542</div>
          <div className="max-w-[260px] rounded-2xl rounded-bl-sm bg-sunken px-3.5 py-2.5 text-[14px] leading-snug">
            {h(use("body"))}
          </div>
          <div className="mt-2 text-[11px] text-ink-3">{f("body")?.text.length ?? 0} chars</div>
        </div>
      );
      break;
    case "social_paid":
      body = (
        <div className="mx-auto w-[440px] overflow-hidden rounded-lg border border-line bg-surface shadow-sm">
          <div className="flex items-center gap-2 px-3 py-2.5">
            <span className="flex size-8 items-center justify-center rounded-full bg-ink text-[12px] font-bold text-white">CP</span>
            <div className="leading-tight">
              <div className="text-[13px] font-semibold">ClearPath Financial</div>
              <div className="text-[11px] text-ink-3">Sponsored</div>
            </div>
          </div>
          <div className="px-3 pb-3 text-[14px]">
            {h(use("primary"))}
          </div>
          <div className="flex min-h-[180px] items-center justify-center border-y border-line bg-[repeating-linear-gradient(45deg,#f3f3f0,#f3f3f0_8px,#efefec_8px,#efefec_16px)] p-5 text-center text-[13px] text-ink-2">
            <div>
              <Label>Creative (described)</Label>
              {h(use("creative"))}
            </div>
          </div>
          <div className="flex items-center justify-between gap-3 bg-sunken/50 px-3 py-2.5">
            <div className="min-w-0">
              <div className="text-[11px] text-ink-3 uppercase">{COMPANY.shortDomain}</div>
              <div className="text-[14px] font-semibold">
                {h(use("headline"))}
              </div>
              <div className="text-[12px] text-ink-2">
                {h(use("description"))}
              </div>
            </div>
            <span className="shrink-0 rounded bg-line px-3 py-1.5 text-[12px] font-semibold">Learn more</span>
          </div>
          {f("disclosure")?.text && (
            <div className="border-t border-line px-3 py-2 text-[11px] text-ink-2">
              <Label>Disclosure / landing note</Label>
              {h(use("disclosure"))}
            </div>
          )}
        </div>
      );
      break;
    case "influencer":
      body = (
        <div className="grid gap-4 md:grid-cols-[260px_1fr]">
          <div className="rounded-[24px] border border-line-2 bg-ink p-3 text-white">
            <div className="flex min-h-[300px] flex-col justify-end rounded-2xl bg-[linear-gradient(180deg,#3b3b38,#1b1b19)] p-3">
              {f("onscreen")?.text && (
                <div className="mb-auto rounded bg-white/90 px-2 py-1 text-[12px] font-semibold text-ink">
                  {h(use("onscreen"))}
                </div>
              )}
              <div className="text-[12px] leading-snug">
                <span className="font-semibold">@{affiliate(p.affiliateId)?.name.replace("@", "") ?? "creator"} </span>
                <span className="text-white/90">
                  {h(use("caption"))}
                </span>
              </div>
            </div>
          </div>
          <div className="rounded-lg border border-line bg-surface p-4">
            <Label>Video script / voiceover</Label>
            <div className="text-[13px] leading-relaxed">
              {h(use("script"))}
            </div>
          </div>
        </div>
      );
      break;
    case "display":
      body = (
        <div className="mx-auto flex h-[250px] w-[300px] flex-col justify-between border border-line-2 bg-[linear-gradient(160deg,#eef3fa,#ffffff)] p-4 shadow-sm">
          <div className="text-[18px] leading-tight font-bold">
            {h(use("headline"))}
          </div>
          <div className="text-[13px]">
            {h(use("body"))}
          </div>
          <div>
            <span className="inline-block rounded bg-accent px-3 py-1.5 text-[12px] font-semibold text-white">
              {h(use("cta"))}
            </span>
            <div className="mt-2 text-[8.5px] leading-tight text-ink-2">
              {h(use("disclaimer"))}
            </div>
          </div>
        </div>
      );
      break;
    case "search_ad": {
      const heads = f("headlines");
      const descs = f("descriptions");
      body = (
        <div className="space-y-3">
          <div className="rounded-lg border border-line bg-surface p-4 shadow-sm">
            <div className="text-[12px] text-ink-2">
              <span className="font-semibold text-ink">Sponsored</span> · {COMPANY.shortDomain}/personal-loans
            </div>
            <div className="mt-1 text-[18px] text-[#1a0dab]">{heads?.text.split("\n").slice(0, 3).join(" | ")}</div>
            <div className="mt-1 text-[13px] text-ink-2">{descs?.text.split("\n").slice(0, 2).join(" ")}</div>
            <div className="mt-2 text-[11px] text-ink-3">Preview of one combination. All assets below can serve in any order.</div>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            <div className="rounded-lg border border-line bg-surface p-3">
              <Label>Headlines ({heads?.text.split("\n").filter(Boolean).length ?? 0} · 30 char max)</Label>
              <div className="text-[13px] leading-7">
                {h(use("headlines"))}
              </div>
            </div>
            <div className="rounded-lg border border-line bg-surface p-3">
              <Label>Descriptions (90 char max)</Label>
              <div className="text-[13px] leading-7">
                {h(use("descriptions"))}
              </div>
            </div>
          </div>
        </div>
      );
      break;
    }
    case "landing_page":
      body = (
        <div className="overflow-hidden rounded-lg border border-line bg-surface shadow-sm">
          <div className="flex items-center gap-1.5 border-b border-line bg-sunken/60 px-3 py-2">
            <span className="size-2.5 rounded-full bg-line-2" />
            <span className="size-2.5 rounded-full bg-line-2" />
            <span className="size-2.5 rounded-full bg-line-2" />
            <span className="ml-3 flex-1 rounded bg-surface px-2 py-0.5 text-[11px] text-ink-3">{COMPANY.shortDomain}/…</span>
          </div>
          <div className="bg-[linear-gradient(135deg,#0e3d7e,#1b64be)] px-8 py-8 text-[20px] leading-snug font-semibold text-white">
            {h(use("hero"))}
          </div>
          <div className="px-8 py-6 text-[14px] leading-relaxed">
            {h(use("body"))}
          </div>
          {f("disclosures")?.text && (
            <div className="border-t border-line bg-sunken/40 px-8 py-5 text-[11px] leading-relaxed text-ink-2">
              {h(use("disclosures"))}
            </div>
          )}
        </div>
      );
      break;
    case "direct_mail":
      body = (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="rounded border border-line-2 bg-[#fffdf8] p-5 shadow-sm">
            <Label>Front · page 1</Label>
            <div className="font-serif text-[13.5px] leading-relaxed">
              {h(use("front"))}
            </div>
          </div>
          <div className="rounded border border-line-2 bg-[#fffdf8] p-5 shadow-sm">
            <Label>Reverse</Label>
            <div className="text-[11.5px] leading-relaxed text-ink-2">
              {h(use("back"))}
            </div>
          </div>
        </div>
      );
      break;
    case "affiliate_listing":
      body = (
        <div className="rounded-lg border-2 border-line-2 bg-surface p-5 shadow-sm">
          <div className="mb-2 text-[11px] text-ink-3">As it will appear on {affiliate(p.affiliateId)?.name ?? "partner site"}</div>
          <div className="text-[14px] leading-relaxed">
            {h(use("listing"))}
          </div>
          <div className="mt-3 border-t border-line pt-3 text-[11px] leading-relaxed text-ink-2">
            {h(use("disclosure"))}
          </div>
        </div>
      );
      break;
    case "video_script":
    case "radio_script":
      body = (
        <div className="rounded-lg border border-line bg-surface p-5 shadow-sm">
          <Label>{p.channel === "radio_script" ? "Radio script" : "Script / VO"}</Label>
          <div className="font-mono text-[12.5px] leading-relaxed">
            {h(use("script"))}
          </div>
          {f("supers")?.text && (
            <div className="mt-4 border-t border-line pt-3">
              <Label>On-screen supers</Label>
              <div className="text-[12px] text-ink-2">
                {h(use("supers"))}
              </div>
            </div>
          )}
        </div>
      );
      break;
  }
  const rest = p.fields.filter((x) => !known.has(x.key) && x.text);
  return (
    <div>
      {body}
      {rest.map((x) => (
        <div key={x.key} className="mt-3 rounded-lg border border-line bg-surface p-3">
          <Label>{x.label}</Label>
          <div className="text-[13px] whitespace-pre-wrap">
            <Highlighted field={x} findings={p.findings} activeId={p.activeId} onSelect={p.onSelect} />
          </div>
        </div>
      ))}
    </div>
  );
}
