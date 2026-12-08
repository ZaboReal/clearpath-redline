// Deterministic pre-check. Runs in the browser on every keystroke and on the server
// before the model sees anything. Every finding points at an exact span and a citation.

import { CURRENT_RATE_SHEET, PRODUCTS } from "../catalog";
import { impliedApr, monthlyPayment, REG_Z_APR_TOLERANCE, round2, usd } from "../finance";
import { libraryItem, representativeExample } from "../library";
import type { Channel, ContentField, Finding, ProductId, RateSheet, Severity } from "../types";
import { RULE_BY_ID, SEVERITY_ORDER } from "./rulebook";

export interface AnalyzeInput {
  product: ProductId;
  channel: Channel;
  fields: ContentField[];
  audience?: string;
  rateSheet?: RateSheet;
}

interface Match {
  fieldKey: string;
  start: number;
  end: number;
  text: string;
  groups: (string | undefined)[];
}

const DISCLOSURE_FIELDS = new Set(["footer", "disclosure", "disclosures", "disclaimer", "back", "supers"]);

class Ctx {
  fields: ContentField[];
  all: string;
  rs: RateSheet;
  findings: Finding[] = [];
  constructor(public input: AnalyzeInput) {
    this.fields = input.fields.filter((f) => f.text && f.text.trim().length > 0);
    this.all = this.fields.map((f) => f.text).join("\n\n");
    this.rs = input.rateSheet ?? CURRENT_RATE_SHEET;
  }
  get product() {
    return this.input.product;
  }
  get channel() {
    return this.input.channel;
  }
  find(re: RegExp, opts: { fields?: string[]; exclude?: string[] } = {}): Match[] {
    const flags = re.flags.includes("g") ? re.flags : re.flags + "g";
    const out: Match[] = [];
    for (const f of this.fields) {
      if (opts.fields && !opts.fields.includes(f.key)) continue;
      if (opts.exclude && opts.exclude.includes(f.key)) continue;
      const r = new RegExp(re.source, flags);
      let m: RegExpExecArray | null;
      while ((m = r.exec(f.text))) {
        if (m[0].length === 0) {
          r.lastIndex++;
          continue;
        }
        out.push({ fieldKey: f.key, start: m.index, end: m.index + m[0].length, text: m[0], groups: m.slice(1) });
      }
    }
    return out;
  }
  has(re: RegExp, opts: { fields?: string[] } = {}): boolean {
    return this.find(re, opts).length > 0;
  }
  field(key: string) {
    return this.fields.find((f) => f.key === key)?.text ?? "";
  }
  around(m: Match, before: number, after: number) {
    const t = this.field(m.fieldKey);
    return {
      before: t.slice(Math.max(0, m.start - before), m.start),
      after: t.slice(m.end, m.end + after),
      both: t.slice(Math.max(0, m.start - before), m.end + after),
    };
  }
  sentence(m: Match) {
    const t = this.field(m.fieldKey);
    const s = Math.max(t.lastIndexOf(". ", m.start), t.lastIndexOf("\n", m.start), t.lastIndexOf("! ", m.start), t.lastIndexOf("? ", m.start));
    const ends = [". ", "\n", "! ", "? "].map((d) => t.indexOf(d, m.end)).filter((i) => i >= 0);
    const e = ends.length ? Math.min(...ends) : t.length;
    return t.slice(s < 0 ? 0 : s + 1, e + 1);
  }
  add(
    ruleId: string,
    f: {
      message: string;
      title?: string;
      severity?: Severity;
      suggestion?: string;
      replacement?: string;
      libraryRef?: string;
      at?: Match;
      key?: string;
    },
  ) {
    const rule = RULE_BY_ID[ruleId];
    const id = `${ruleId}:${f.at ? `${f.at.fieldKey}:${f.at.start}` : "asset"}:${f.key ?? ""}`;
    if (this.findings.some((x) => x.id === id)) return;
    this.findings.push({
      id,
      ruleId,
      source: "rule",
      severity: f.severity ?? rule.severity,
      title: f.title ?? rule.title,
      message: f.message,
      suggestion: f.suggestion,
      replacement: f.replacement,
      libraryRef: f.libraryRef,
      fieldKey: f.at?.fieldKey,
      start: f.at?.start,
      end: f.at?.end,
      quote: f.at?.text,
      citation: rule.citation,
      state: "open",
    });
  }
}

const num = (s?: string) => (s ? parseFloat(s.replace(/,/g, "")) : NaN);
const q = (s: string) => `“${s.trim()}”`;

// ── Shared patterns ───────────────────────────────────────────────────────────
const APR_RE = /\bAPRs?\b|annual percentage rate/i;
const PAYMENT_RE =
  /(?:\$\s?[\d,]+(?:\.\d{1,2})?\s?(?:\/\s?mo(?:nth)?\.?|per month|a month|monthly|mo\.)(?![a-z]))|(?:(?:monthly )?payments? (?:of|as low as|from|starting at) \$\s?[\d,]+(?:\.\d{1,2})?)|(?:pay (?:just |only |as little as )?\$\s?[\d,]+(?:\.\d{1,2})?)/i;
const TERM_RE =
  /\b\d{1,3}\s?(?:-\s?)?(?:months?|mos?\.?)(?![a-z])|\b\d{1,3} (?:monthly )?payments\b|\b(?:10|15|20|25|30|40)[- ]?(?:year|yr)s?\b|\bterms? (?:of|from) \d{1,2} (?:to|-|–) \d{1,2} (?:months|years)\b/i;
// "No down payment" / "$0 down" are NOT triggers (Comment 24(d)(1)-1.ii); "only 5% down" is.
const DOWN_RE = /\b(?:only |just )?\d{1,2}(?:\.\d+)?% down\b|\$\s?(?!0\b)[\d,]+ down\b|\b\d{2}% financing\b/i;
const FIN_CHARGE_RE = /\$\s?[\d,]+(?:\.\d{2})? (?:in|of) (?:total )?interest\b|\binterest (?:of|totaling|costs? of) \$\s?[\d,]+/i;
const REPEX_RE = /\b\d{1,3} (?:monthly )?payments of \$\s?[\d,]+(?:\.\d{2})?/i;

// ── Detectors ────────────────────────────────────────────────────────────────

function percentTokens(c: Ctx) {
  return c.find(/(?<![\d.])(\d{1,2}(?:\.\d{1,3})?)\s?%/).map((m) => {
    const w = c.around(m, 40, 40);
    const feeAfter = /^\s*(?:intro(?:ductory)? )?(?:balance transfer |BT |origination |late |cash advance |foreign transaction |annual )?fee|^\s*(?:of (?:the|each|your) (?:loan|transfer|balance|amount|purchase))|^\s*(?:cash ?back|back|down|LTV|loan-to-value|autopay|discount|reward|points?|online|off\b|of (?:customers|borrowers|applicants))/i.test(
      w.after,
    );
    const feeBefore = /(?:fee(?: of)?|earn(?: unlimited)?|save|discount(?: of)?|down payment(?: of)?|LTV(?: of)?)\s*$/i.test(w.before);
    const nearRateWord = /APR|annual percentage rate|interest|rate|fixed|variable|as low as|starting at/i.test(w.both);
    const aprAdjacent = /^\s*(?:intro(?:ductory)?\s*)?(?:fixed\s*|variable\s*)?(?:APRs?|annual percentage rate)\b/i.test(w.after.slice(0, 26)) ||
      /^[\s\d.%–—-]{0,14}(?:intro(?:ductory)?\s*)?(?:fixed\s*|variable\s*)?APRs?\b/i.test(w.after) ||
      /(?:APRs?|annual percentage rate)(?: of| from| as low as| starting at| ranging from| range from|:)?\s*(?:\d{1,2}(?:\.\d+)?%\s*(?:to|–|-|—)\s*)?$/i.test(w.before);
    return { m, value: num(m.groups[0]), isFee: feeAfter || feeBefore, isRate: nearRateWord && !(feeAfter || feeBefore), aprAdjacent };
  });
}

function checkClosedEndApr(c: Ctx) {
  if (!["personal_loan", "mortgage_prequal"].includes(c.product)) return;
  const anyApr = c.has(APR_RE);
  for (const p of percentTokens(c)) {
    if (!p.isRate || p.aprAdjacent) continue;
    const sent = c.sentence(p.m);
    if (APR_RE.test(sent)) continue; // e.g. "14.49% interest rate ... APR of 17.99%" in the same sentence
    if (!anyApr) {
      c.add("TILA-CE-APR", {
        at: p.m,
        message: `${q(p.m.text)} is presented as a rate but the ad never states an annual percentage rate. Closed-end ads must state rates as an "APR".`,
        suggestion: c.product === "personal_loan" ? `Restate as "${p.m.text} APR" and add the APR range disclosure.` : `Pair the rate with its APR, e.g. "${CURRENT_RATE_SHEET.mortgage.products[0].rate}% (${CURRENT_RATE_SHEET.mortgage.products[0].apr}% APR)".`,
        libraryRef: c.product === "personal_loan" ? "DISC-PL-APR" : "DISC-MTG-RATE",
      });
    } else {
      c.add("TILA-CE-APR", {
        at: p.m,
        severity: "major",
        message: `${q(p.m.text)} appears without the APR next to it. A simple rate may accompany the APR but may not be more prominent than it.`,
        suggestion: "Put the APR in the same line and at least the same size as any interest rate.",
      });
    }
  }
}

function checkClosedEndTriggers(c: Ctx) {
  if (!["personal_loan", "mortgage_prequal"].includes(c.product)) return;
  const triggers: { m: Match; kind: string }[] = [
    ...c.find(PAYMENT_RE).map((m) => ({ m, kind: "payment amount" })),
    ...c.find(TERM_RE).map((m) => ({ m, kind: "number of payments / repayment period" })),
    ...c.find(DOWN_RE).map((m) => ({ m, kind: "down payment" })),
    ...c.find(FIN_CHARGE_RE).map((m) => ({ m, kind: "finance charge amount" })),
  ];
  if (!triggers.length) return;
  // Prefer a trigger in a headline/body over one inside the disclosure block.
  triggers.sort((a, b) => Number(DISCLOSURE_FIELDS.has(a.m.fieldKey)) - Number(DISCLOSURE_FIELDS.has(b.m.fieldKey)));
  const t = triggers[0];
  const hasApr = c.has(APR_RE);
  const hasRepEx = c.has(REPEX_RE) || (c.has(PAYMENT_RE) && c.has(/\b\d{1,3}\s?(?:-\s?)?(?:months?|monthly payments)\b/i) && c.has(/\$\s?[\d,]{4,}/));
  const kinds = Array.from(new Set(triggers.map((x) => x.kind)));
  const lib = c.product === "personal_loan" ? "DISC-PL-REPEX" : "DISC-MTG-RATE";
  if (!hasApr) {
    c.add("TILA-CE-TRIGGER", {
      at: t.m,
      key: "apr",
      title: "Trigger term without APR",
      message: `${q(t.m.text)} states a ${t.kind}, a Reg Z trigger term. The ad must also state the APR (using that term)${c.product === "mortgage_prequal" ? " and whether it can increase" : ""}.`,
      suggestion: "Add the APR disclosure in the same view as the trigger term, or remove the trigger term.",
      libraryRef: c.product === "personal_loan" ? "DISC-PL-APR" : "DISC-MTG-RATE",
    });
  }
  // Radio/TV alternative (1026.24(g)): APR + toll-free number for the remaining terms.
  const broadcastAlt = (c.channel === "radio_script" || c.channel === "video_script") && hasApr && c.has(/\b1[- .]?8(?:00|33|44|55|66|77|88)[- .]?\d{3}[- .]?\d{4}\b/);
  if (!hasRepEx && !broadcastAlt) {
    c.add("TILA-CE-TRIGGER", {
      at: t.m,
      key: "terms",
      title: "Trigger term without terms of repayment",
      message: `Trigger term(s) found (${kinds.join(", ")}) but the ad doesn't state complete terms of repayment: the number, amount and timing of payments over the full term.`,
      suggestion: "Add the representative example from the library, or drop the payment/term language.",
      libraryRef: lib,
    });
  }
  if (c.product === "mortgage_prequal" && !c.has(/down ?payment|% down|loan-to-value|\bLTV\b/i)) {
    c.add("TILA-CE-TRIGGER", {
      at: t.m,
      key: "down",
      severity: "major",
      title: "Trigger term without down payment",
      message: "Mortgage trigger terms require the down payment (amount or percentage) assumed in the example.",
      libraryRef: "DISC-MTG-RATE",
    });
  }
}

function checkRepExample(c: Ctx) {
  if (c.product !== "personal_loan") return;
  const pl = c.rs.personalLoan;
  const seen = new Set<string>();
  const units: { key: string; text: string; offset: number }[] = [];
  for (const f of c.fields) {
    // sentence-level units, plus the whole field as a fallback unit
    let idx = 0;
    for (const s of f.text.split(/(?<=[.!?])\s+|\n+/)) {
      const off = f.text.indexOf(s, idx);
      idx = off + s.length;
      units.push({ key: f.key, text: s, offset: off });
    }
  }
  for (const u of units) {
    const principalM = /\$\s?(\d{1,3}(?:,\d{3})+|\d{4,6})(?:\s?([kK]))?(?![\d.,]*\s?(?:\/|per|a month|monthly))/.exec(u.text);
    const paymentM =
      /(?:payments? (?:of|as low as|from|starting at)|pay (?:just |only |as little as )?)\s?\$\s?([\d,]+(?:\.\d{1,2})?)|\$\s?([\d,]+(?:\.\d{1,2})?)\s?(?:\/\s?mo(?:nth)?|per month|a month|monthly)/i.exec(
        u.text,
      );
    if (!principalM || !paymentM) continue;
    let principal = num(principalM[1]);
    if (principalM[2]) principal *= 1000;
    const payment = num(paymentM[1] ?? paymentM[2]);
    if (!(principal >= 1000) || !(payment > 0) || payment >= principal) continue;
    const nM = /(\d{1,3})\s?(?:-\s?)?(?:month\b|months\b|monthly payments|payments)/i.exec(u.text);
    const aprM = /(\d{1,2}(?:\.\d{1,3})?)%\s*APR|APR (?:of )?(\d{1,2}(?:\.\d{1,3})?)%/i.exec(u.text);
    const feePctM = /(\d{1,2}(?:\.\d+)?)%\s*origination fee|origination fee (?:of )?(\d{1,2}(?:\.\d+)?)%/i.exec(u.text);
    const feeAmtM = /origination fee[^$.]{0,30}\$\s?([\d,]+)/i.exec(u.text);
    const n = nM ? parseInt(nM[1]) : undefined;
    const statedApr = aprM ? num(aprM[1] ?? aprM[2]) : undefined;
    const fee = feeAmtM ? num(feeAmtM[1]) : feePctM ? (principal * num(feePctM[1] ?? feePctM[2])) / 100 : 0;
    const at: Match = {
      fieldKey: u.key,
      start: u.offset + paymentM.index,
      end: u.offset + paymentM.index + paymentM[0].length,
      text: paymentM[0],
      groups: [],
    };
    const sig = `${principal}|${payment}|${n}|${statedApr}|${fee}`;
    if (seen.has(sig)) continue;
    seen.add(sig);

    if (principal > pl.amountMax || principal < pl.amountMin) {
      c.add("RATESHEET", {
        at,
        key: "amount",
        message: `Example uses ${usd(principal, false)}; loans are available from ${usd(pl.amountMin, false)} to ${usd(pl.amountMax, false)}.`,
      });
    }
    if (n !== undefined && !pl.termMonths.includes(n)) {
      c.add("RATESHEET", {
        at,
        key: "term",
        severity: "major",
        message: `${n}-month term isn't offered. Available terms: ${pl.termMonths.join(", ")} months.`,
      });
    }
    if (n === undefined) {
      const longest = Math.max(...pl.termMonths);
      const floor = monthlyPayment(principal, pl.aprMin, longest);
      if (payment < floor - 0.5) {
        c.add("TILA-REPEX-MATH", {
          at,
          key: "floor",
          message: `${usd(payment)} a month on ${usd(principal, false)} isn't achievable on the current rate sheet. The lowest possible payment is ${usd(round2(floor))} (${longest} months at ${pl.aprMin.toFixed(2)}% APR, no fee). The ad promises terms ClearPath doesn't offer.`,
          suggestion: `Use the library representative example (${usd(representativeExample(c.rs).pmt)} on ${usd(10000, false)} over 36 months) or remove the payment claim.`,
          libraryRef: "DISC-PL-REPEX",
        });
      }
      continue;
    }
    const implied = impliedApr(principal - fee, payment, n);
    if (implied === null) continue;
    if (statedApr !== undefined) {
      if (Math.abs(implied - statedApr) > REG_Z_APR_TOLERANCE) {
        c.add("TILA-REPEX-MATH", {
          at,
          key: "apr",
          message: `${n} payments of ${usd(payment)} on ${usd(principal, false)}${fee ? ` (${usd(fee, false)} fee withheld)` : ""} produce an APR of ${implied.toFixed(2)}%, not the ${statedApr.toFixed(2)}% stated (Δ ${Math.abs(implied - statedApr).toFixed(2)} pts; tolerance is 0.125).`,
          suggestion: "Recompute the example or use the library version, which is generated from the rate sheet.",
          libraryRef: "DISC-PL-REPEX",
        });
      }
    } else if (implied < pl.aprMin - 0.01) {
      c.add("TILA-REPEX-MATH", {
        at,
        key: "implied",
        message: `${n} payments of ${usd(payment)} on ${usd(principal, false)} imply a ${implied.toFixed(2)}% APR, below the ${pl.aprMin.toFixed(2)}% floor on the current rate sheet.`,
        libraryRef: "DISC-PL-REPEX",
      });
    }
  }
}

function checkRateSheet(c: Ctx) {
  const rs = c.rs;
  const tokens = percentTokens(c).filter((p) => p.isRate || p.aprAdjacent);
  if (c.product === "personal_loan") {
    const pl = rs.personalLoan;
    const vals = tokens.filter((p) => !REPEX_RE.test(c.sentence(p.m)));
    for (const p of vals) {
      if (p.value < pl.aprMin - 0.001) {
        c.add("RATESHEET", {
          at: p.m,
          message: `${p.value.toFixed(2)}% is below the lowest APR on rate sheet ${rs.id} (${pl.aprMin.toFixed(2)}%, effective ${rs.effective}).`,
          replacement: p.m.text.replace(p.m.groups[0]!, pl.aprMin.toFixed(2)),
          libraryRef: "DISC-PL-APR",
        });
      } else if (p.value > pl.aprMax + 0.001) {
        c.add("RATESHEET", {
          at: p.m,
          message: `${p.value.toFixed(2)}% is above the maximum APR on the rate sheet (${pl.aprMax.toFixed(2)}%).`,
        });
      }
    }
    // A stated range must match the sheet exactly; a truncated top end understates cost.
    for (const m of c.find(/(\d{1,2}\.\d{2})\s?%?\s?(?:APR\s*)?(?:to|–|-|—)\s?(\d{1,2}\.\d{2})\s?%/)) {
      const lo = num(m.groups[0]);
      const hi = num(m.groups[1]);
      if (Math.abs(hi - pl.aprMax) > 0.001 && hi < pl.aprMax && lo >= pl.aprMin - 0.001) {
        c.add("RATESHEET", {
          at: m,
          key: "range",
          severity: "major",
          message: `APR range ${lo.toFixed(2)}%–${hi.toFixed(2)}% leaves out the top of the current range (${pl.aprMin.toFixed(2)}%–${pl.aprMax.toFixed(2)}%).`,
          libraryRef: "DISC-PL-APR",
        });
      }
      if (lo > pl.aprMin + 0.001) {
        c.add("RATESHEET", {
          at: m,
          key: "stale-floor",
          severity: "minor",
          message: `Range starts at ${lo.toFixed(2)}%; the current floor is ${pl.aprMin.toFixed(2)}% (sheet ${rs.id}). Likely copied from an older sheet.`,
          libraryRef: "DISC-PL-APR",
        });
      }
    }
    for (const m of c.find(/\b(?:borrow|loans?|get)\s+(?:up to\s+)?\$\s?(\d{1,3}(?:,\d{3})+|\d{2,3})\s?([kK])?\b/i)) {
      let v = num(m.groups[0]);
      if (m.groups[1]) v *= 1000;
      if (v > pl.amountMax) {
        c.add("RATESHEET", { at: m, key: "max", message: `${usd(v, false)} exceeds the maximum loan amount (${usd(pl.amountMax, false)}).` });
      }
    }
  }
  if (c.product === "credit_card") {
    const cc = rs.creditCard;
    for (const m of c.find(/(?:0\s?%[^.\n]{0,40}?(?:for|over)\s+|intro(?:ductory)? (?:period|APR) (?:of|for)\s+)(\d{1,2})\s?(?:months|mos?\.?|billing cycles)/i)) {
      const v = parseInt(m.groups[0]!);
      if (v !== cc.introPurchaseMonths) {
        c.add("RATESHEET", {
          at: m,
          key: "intro",
          message: `Intro period of ${v} months doesn't match the rate sheet (${cc.introPurchaseMonths} months).`,
          libraryRef: "DISC-CC-INTRO",
        });
      }
    }
    for (const p of tokens) {
      if (p.value === 0) continue;
      const ok = [cc.goToAprMin, cc.goToAprMax, cc.cashAdvanceApr, cc.penaltyApr].some((v) => Math.abs(v - p.value) < 0.001);
      if (!ok) {
        c.add("RATESHEET", {
          at: p.m,
          message: `${p.value.toFixed(2)}% isn't a current Cash Back Card APR (go-to ${cc.goToAprMin.toFixed(2)}%–${cc.goToAprMax.toFixed(2)}% variable; cash advance ${cc.cashAdvanceApr.toFixed(2)}%).`,
          libraryRef: "DISC-CC-INTRO",
        });
      }
    }
    for (const m of c.find(/(\d(?:\.\d)?)\s?% (?:intro(?:ductory)? )?(?:balance transfer|BT) fee|balance transfer fee(?: of|:)? (\d(?:\.\d)?)\s?%/i)) {
      const v = num(m.groups[0] ?? m.groups[1]);
      if (v !== cc.btFeeIntroPct && v !== cc.btFeePct) {
        c.add("RATESHEET", { at: m, key: "bt", severity: "major", message: `Balance transfer fee of ${v}% doesn't match the rate sheet (${cc.btFeeIntroPct}% intro, then ${cc.btFeePct}%).` });
      }
    }
    for (const m of c.find(/(\d(?:\.\d{1,2})?)\s?% cash ?back/i)) {
      const v = num(m.groups[0]);
      if (v !== cc.cashBackPct) c.add("RATESHEET", { at: m, key: "cb", message: `Card earns ${cc.cashBackPct}% cash back, not ${v}%.` });
    }
    for (const m of c.find(/\$(\d+) annual fee|annual fee(?: of|:)? \$(\d+)/i)) {
      const v = num(m.groups[0] ?? m.groups[1]);
      if (v !== cc.annualFee) c.add("RATESHEET", { at: m, key: "af", message: `Annual fee is $${cc.annualFee}, not $${v}.` });
    }
  }
  if (c.product === "secured_card") {
    for (const p of tokens) {
      if (Math.abs(p.value - rs.securedCard.apr) > 0.001) {
        c.add("RATESHEET", { at: p.m, message: `Build Card APR is ${rs.securedCard.apr.toFixed(2)}% variable, not ${p.value}%.`, libraryRef: "DISC-SECURED" });
      }
    }
  }
  if (c.product === "mortgage_prequal") {
    const valid = rs.mortgage.products.flatMap((p) => [p.rate, p.apr]);
    for (const p of tokens) {
      if (!valid.some((v) => Math.abs(v - p.value) < 0.0015)) {
        c.add("RATESHEET", {
          at: p.m,
          message: `${p.m.text} isn't on today's mortgage sheet (as of ${rs.mortgage.asOf}): ${rs.mortgage.products.map((x) => `${x.name} ${x.rate}% / ${x.apr}% APR`).join("; ")}.`,
          libraryRef: "DISC-MTG-RATE",
        });
      }
    }
  }
}

function checkCardPromo(c: Ctx) {
  if (c.product !== "credit_card") return;
  const zeros = c.find(/(?<![\d.$])0(?:\.0+)?\s?%(?:\s?(?:intro(?:ductory)?\s)?(?:APR|interest|rate))?/i);
  for (const z of zeros) {
    const w = c.around(z, 16, 18);
    if (!/\bintro(?:ductory)?\b/i.test(w.both)) {
      c.add("TILA-OE-PROMO", {
        at: z,
        key: "intro",
        message: `${q(z.text)} is a promotional rate. "Intro" or "introductory" must appear in immediate proximity to every listing of it.`,
        replacement: /interest|rate/i.test(z.text) ? "0% intro APR" : z.text.replace(/%/, "% intro"),
        libraryRef: "DISC-CC-INTRO",
      });
    }
    if (/interest/i.test(z.text) || /^\s*interest/i.test(w.after)) {
      c.add("TILA-OE-PROMO", {
        at: z,
        key: "interest",
        severity: "major",
        title: '"0% interest" instead of "0% intro APR"',
        message: '"0% interest" reads like no-interest or deferred-interest financing. State it as an intro APR.',
        replacement: "0% intro APR",
      });
    }
  }
  for (const m of c.find(/\b(?:no interest|interest[- ]free|zero interest)\b/i)) {
    c.add("TILA-OE-PROMO", { at: m, key: "nointerest", severity: "major", message: `${q(m.text)} misdescribes a 0% intro APR, which ends after the promotional period.`, replacement: "0% intro APR" });
  }
  if (!zeros.length) return;
  // "First listing" = most prominent listing in the creative itself. Subject lines / preheaders are treated
  // like envelopes (exempt from the placement rule under 1026.16(g)(4)) but still need the word "intro".
  const ENVELOPE = new Set(["subject", "preheader"]);
  const first = zeros.find((z) => !ENVELOPE.has(z.fieldKey)) ?? zeros[0];
  const firstField = c.field(first.fieldKey);
  const near = firstField.slice(Math.max(0, first.start - 60), first.end + 220);
  const periodRe = /\b(?:for|over)\s+(?:the first\s+)?\d{1,2}\s?(?:months|mos?\.?|billing cycles)|\b\d{1,2}[- ]month\b/i;
  const goToRe = /(?:then|after that|thereafter|afterward|after the intro(?:ductory)? period|after \d{1,2} months)[^.\n]{0,80}?\d{1,2}\.\d{1,2}\s?%|variable APR (?:of |is )?\d{1,2}\.\d{1,2}\s?%|\d{1,2}\.\d{1,2}\s?%\s?(?:to|–|-)\s?\d{1,2}\.\d{1,2}\s?%\s?variable/i;
  // Banner ads linked to an application are exempt from the placement (proximity) requirement only.
  const placementExempt = c.channel === "display";
  if (!periodRe.test(near) && !(placementExempt && c.has(periodRe))) {
    c.add("TILA-OE-PROMO", {
      at: first,
      key: "period",
      severity: c.has(periodRe) ? "major" : "blocker",
      title: "Promotional period not stated near first listing",
      message: c.has(periodRe)
        ? "The promotional period appears, but not close to the first listing of the intro rate."
        : "The ad never says when the 0% intro rate ends.",
      libraryRef: "DISC-CC-INTRO",
    });
  }
  if (!goToRe.test(near) && !(placementExempt && c.has(goToRe))) {
    c.add("TILA-OE-PROMO", {
      at: first,
      key: "goto",
      severity: c.has(goToRe) ? "major" : "blocker",
      title: "Post-promotional APR missing",
      message: c.has(goToRe)
        ? "The APR that applies after the intro period is stated, but not close to the first listing of the intro rate."
        : `The ad never states the APR that applies after the intro period (${c.rs.creditCard.goToAprMin.toFixed(2)}%–${c.rs.creditCard.goToAprMax.toFixed(2)}% variable).`,
      libraryRef: "DISC-CC-INTRO",
    });
  }
}

function checkCardTriggers(c: Ctx) {
  if (c.product !== "credit_card" && c.product !== "secured_card") return;
  // Note: negative statements ("no annual fee", "$0 annual fee") are trigger terms too (Comment 16(b)-1).
  const trig = c.find(/\d{1,2}(?:\.\d{1,2})?\s?%\s?(?:intro(?:ductory)?\s)?(?:variable\s)?APR|balance transfer fee|\$\d+ annual fee|annual fee(?: of|:)? \$\d+|no annual fee|cash advance fee|\d(?:\.\d)?% (?:BT|balance transfer) fee/i);
  if (trig.length) {
    const t = trig[0];
    const nonZeroApr = percentTokens(c).some((p) => p.value > 0 && (p.aprAdjacent || p.isRate));
    if (nonZeroApr && !c.has(/\bvariable\b/i)) {
      c.add("TILA-OE-TRIGGER", { at: t, key: "variable", message: "The APR on this card is variable, and the ad must say so.", libraryRef: c.product === "credit_card" ? "DISC-CC-INTRO" : "DISC-SECURED" });
    }
    if (!c.has(APR_RE) || (c.product === "credit_card" && !nonZeroApr)) {
      c.add("TILA-OE-TRIGGER", {
        at: t,
        key: "apr",
        message: `${q(t.text)} triggers disclosure of the ongoing APR as an annual percentage rate.`,
        libraryRef: c.product === "credit_card" ? "DISC-CC-INTRO" : "DISC-SECURED",
      });
    }
    if (!c.has(/annual fee|membership fee/i) && !/annual fee/i.test(t.text)) {
      c.add("TILA-OE-TRIGGER", { at: t, key: "af", message: `Rate/fee terms are stated, so the annual fee must be too (it's $${c.product === "credit_card" ? c.rs.creditCard.annualFee : c.rs.securedCard.annualFee}; say "Annual fee: $0").` });
    }
    if (c.has(/balance transfer/i) && !c.has(/balance transfer fee|\d(?:\.\d)?\s?% (?:fee|of (?:each|the amount))|transfer fee/i)) {
      c.add("TILA-OE-TRIGGER", { at: c.find(/balance transfer/i)[0], key: "bt", message: "Balance transfers are promoted without the balance transfer fee (a transaction fee that must be disclosed)." });
    }
  }
  for (const m of c.find(/\bfixed (?:APR|rate)\b|\bAPR (?:is |stays )?fixed\b|\block(?:ed)?[- ]in (?:rate|APR)\b/i)) {
    c.add("TILA-OE-FIXED", { at: m, message: `${q(m.text)}: the card's APR is variable.`, replacement: "variable APR" });
  }
}

function checkMortgage(c: Ctx) {
  if (c.product !== "mortgage_prequal") return;
  const gov = c.find(
    /\b(?:government|federal|stimulus|administration)[- ](?:program|relief|plan|initiative|benefit|backed program|approved)|\bnew (?:VA|FHA|government|federal) (?:program|benefit|rule|law|guidelines)\b|\b(?:VA|FHA|HUD|government)[- ](?:approved|sponsored|endorsed)\b|\bofficial (?:notice|program|VA|FHA)\b|\bon behalf of the (?:VA|government|Department)\b|\b(?:Department of Veterans Affairs|HUD) (?:has|is) (?:approved|offering)\b/i,
  );
  for (const m of gov) {
    c.add("MTG-GOV", {
      at: m,
      message: `${q(m.text)} implies ClearPath's offer is a government program or endorsed by an agency. CFPB has brought enforcement actions over this exact framing in VA-loan marketing.`,
      suggestion: 'Describe the product as a loan type only ("VA loans available") and add "Not affiliated with or endorsed by the VA or any government agency."',
    });
  }
  if (!gov.length && !c.has(/not (?:affiliated|associated) with (?:or endorsed by )?(?:the )?(?:VA|FHA|HUD|USDA|Department|any government)/i)) {
    for (const m of c.find(/\b(?:VA|FHA|USDA)\b(?:[- ]loans?|[- ]backed|[- ]eligible)?/)) {
      c.add("MTG-GOV", {
        at: m,
        severity: "advisory",
        title: "Government loan program mentioned",
        message: `${q(m.text)} is fine as a loan-type name. Check imagery (seals, flags, agency colors) and add the non-affiliation statement.`,
      });
      break;
    }
  }
  const payments = c.find(PAYMENT_RE);
  if (payments.length && !c.has(/tax(?:es)? (?:and|&) (?:homeowners'? )?insurance|escrow|does not include (?:property )?taxes/i)) {
    c.add("MTG-PAYMENT-TI", { at: payments[0], message: `${q(payments[0].text)} is shown without saying it excludes taxes and insurance and that the actual payment will be higher.`, libraryRef: "DISC-MTG-RATE" });
  }
  for (const m of c.find(/\bpre-?approv(?:ed|al)\b/i)) {
    c.add("MTG-MISREP", {
      at: m,
      title: "Prequalification described as pre-approval",
      message: `${q(m.text)}: ClearPath's product is a prequalification based on self-reported data and a soft pull. Calling it a pre-approval misrepresents the likelihood of getting a loan.`,
      replacement: /pre-?approval/i.test(m.text) ? "prequalification" : "prequalified",
    });
  }
  if (c.has(/prequal/i) && !c.has(/not (?:a |an )?(?:loan )?(?:approval|commitment|guarantee)/i)) {
    c.add("MTG-MISREP", {
      at: c.find(/prequal\w*/i)[0],
      key: "commit",
      severity: "major",
      title: "Prequalification without 'not a commitment' statement",
      message: "Prequalification must be described as an estimate, not an approval or commitment to lend.",
      libraryRef: "DISC-MTG-FOOTER",
    });
  }
  if (c.has(/\bfixed\b/i) && c.has(/\badjustable|\bARM\b/)) {
    c.add("MTG-MISREP", { at: c.find(/\bfixed\b/i)[0], key: "fixed", severity: "major", title: '"Fixed" alongside an adjustable product', message: '"Fixed" may only describe the fixed period of an ARM, stated with the time period and that the rate can change after.' });
  }
  for (const m of c.find(/\bcounsel(?:or|ors|ing)\b/i)) {
    c.add("MTG-MISREP", { at: m, key: "counselor", severity: "major", title: '"Counselor" used by a lender', message: `${q(m.text)}: a for-profit lender may not describe its staff as counselors.`, replacement: "loan officer" });
  }
  // 1026.24(i)(4) / 1014.3(o): another lender's name needs equal-prominence ClearPath branding + not-affiliated statement
  const lenders = c.find(/\b(?:Wells Fargo|Chase|Bank of America|Rocket Mortgage|Mr\.? Cooper|Freedom Mortgage|loanDepot|PennyMac|Navy Federal|USAA|U\.S\. Bank|Truist|United Wholesale|Guild Mortgage)\b/);
  if (lenders.length && !c.has(/not (?:affiliated|associated) with|no affiliation with|not acting on behalf of/i)) {
    c.add("MTG-MISREP", {
      at: lenders[0],
      key: "lender",
      title: "Another lender's name without disclaimer",
      message: `${q(lenders[0].text)} is named, but the ad doesn't say ClearPath isn't affiliated with it. Using a consumer's current lender's name requires ClearPath's name with equal prominence and a clear not-affiliated statement.`,
      suggestion: `Add "ClearPath Financial is not affiliated with ${lenders[0].text}." in the same view, or drop the name.`,
    });
  }
  for (const m of c.find(/\b(?:no|zero|\$0) closing costs?\b/i)) {
    if (/lender credit|higher (?:interest )?rate|rolled into|added to (?:your|the) loan/i.test(c.around(m, 120, 160).both)) continue;
    c.add("MTG-MISREP", {
      at: m,
      key: "closing",
      severity: "major",
      title: '"No closing costs" without explaining how',
      message: `${q(m.text)}: closing costs are usually covered by a higher rate or rolled into the loan. Say how, next to the claim, or it misrepresents fees (Reg N 1014.3(c)).`,
    });
  }
  if (!c.has(/NMLS\s*(?:ID|#|No\.?)?\s*#?\s*\d{4,}/i)) {
    c.add("MTG-NMLS-EHL", { key: "nmls", message: "The company NMLS ID is missing.", libraryRef: "DISC-MTG-FOOTER" });
  }
  if (!c.has(/equal housing (?:lender|opportunity)/i)) {
    c.add("MTG-NMLS-EHL", { key: "ehl", message: "The Equal Housing Lender statement is missing.", libraryRef: "DISC-MTG-FOOTER" });
  }
}

function checkPrescreen(c: Ctx) {
  const hits = c
    .find(/\b(?:pre-?approved|pre-?selected|pre-?screened|you(?:'ve| have) been (?:pre-?)?selected|selected to receive|guaranteed (?:credit )?line)\b/i)
    .filter((m) => !/opt-out|optoutprescreen|stop receiving|PRESCREEN\s*&/i.test(c.around(m, 80, 80).both));
  if (!hits.length || c.product === "mortgage_prequal") return;
  const isFirmOfferChannel = c.channel === "direct_mail" || c.channel === "email";
  if (!isFirmOfferChannel) {
    for (const m of hits) {
      c.add("FCRA-PRESCREEN", {
        at: m,
        message: `${q(m.text)} implies a prescreened firm offer. ${PRODUCTS[c.product].short} offers in this channel are invitations to apply. FTC v. Credit Karma (2022) turned on exactly this word. Use "see if you prequalify" or "check your rate".`,
        replacement: "prequalified",
      });
    }
    return;
  }
  const shortOk = c.has(/stop receiving\s+["“”]?prescreened["“”]? offers/i) && c.has(/1-?888-?567-?8688|1-888-5-OPT-OUT/i);
  const longOk = c.has(/PRESCREEN\s*(?:&|and)\s*OPT-OUT NOTICE/i) && c.has(/optoutprescreen\.com/i);
  if (!shortOk) {
    c.add("FCRA-PRESCREEN", { at: hits[0], key: "short", title: "Prescreen short notice missing", message: "This reads as a prescreened firm offer but the short-form opt-out notice is missing from the first page.", libraryRef: "DISC-FCRA-SHORT" });
  } else if (c.channel === "direct_mail" && !/stop receiving/i.test(c.field("front"))) {
    c.add("FCRA-PRESCREEN", { at: hits[0], key: "front", severity: "major", title: "Short notice not on the front", message: "The short-form notice must be on the first page of the offer, not only on the reverse.", libraryRef: "DISC-FCRA-SHORT" });
  }
  if (!longOk) {
    c.add("FCRA-PRESCREEN", { at: hits[0], key: "long", title: "PRESCREEN & OPT-OUT NOTICE missing", message: "Firm offers must carry the long-form notice (heading, opt-out number, optoutprescreen.com).", libraryRef: "DISC-FCRA-LONG" });
  }
}

const PHRASE_RULES: {
  rule: string;
  re: RegExp;
  severity?: Severity | ((c: Ctx) => Severity | null);
  message: (t: string, c: Ctx) => string;
  replacement?: string;
  libraryRef?: string;
  guard?: (m: Match, c: Ctx) => boolean;
}[] = [
  {
    rule: "UDAAP-GUARANTEE",
    re: /\b(?:guaranteed (?:approval|approved|loans?|acceptance|credit|funding|decision)|(?:approval|acceptance) (?:is )?guaranteed|everyone (?:is |gets )?approved|100% approval|(?:no one|nobody) (?:is )?(?:turned down|denied)|you(?:'re| are) (?:already )?approved|approved,? guaranteed|guaranteed\b)/i,
    guard: (m, c) => {
      const w = c.around(m, 40, 40);
      if (/\bnot\s*$|\bno\s*$|isn['’]?t\s*$/i.test(w.before.slice(-12))) return false;
      if (/^guaranteed$/i.test(m.text)) return /approv|accept|qualif|loan|credit|rate|fund/i.test(w.both);
      return true;
    },
    message: (t) => `${q(t)}: approval depends on underwriting. Guarantee language is a recurring basis for FTC and CFPB deception cases against lenders and lead generators.`,
    replacement: "Check your rate in minutes",
  },
  {
    rule: "UDAAP-NO-CREDIT-CHECK",
    re: /\bno (?:hard )?credit (?:check|checks|needed|required|history required)\b|\bwithout a credit check\b/i,
    message: (t) => `${q(t)} is false. ClearPath runs a soft inquiry to quote and a hard inquiry to originate.`,
    replacement: "checking your rate won't affect your credit score",
    libraryRef: "DISC-PL-SOFT",
  },
  {
    rule: "UDAAP-APPROVAL-SPEED",
    re: /\b(?:bad|poor|no|any) credit(?:\?|,|!)?\s*(?:ok|okay|no problem|welcome|is fine|accepted|no worries|not a problem)\b|\ball credit (?:types|scores|levels) (?:welcome|accepted|approved)\b|\b(?:instant|immediate|same[- ]day|on[- ]the[- ]spot) (?:approval|approvals)\b|\bapproved in (?:minutes|seconds|\d+ (?:minutes|seconds))\b|\bget approved (?:today|now|fast|instantly|in minutes)\b|\binstantly approved\b/i,
    message: (t) => `${q(t)} implies approval is fast, likely, or independent of credit. Use "get a decision" and the substantiated timing claim.`,
    replacement: "Get a decision in minutes",
    libraryRef: "CLAIM-RATE-MINUTES",
  },
  {
    rule: "UDAAP-SUPERLATIVE",
    re: /\b(?:lowest|best|cheapest|unbeatable|unmatched) (?:rates?|APRs?|prices?|terms|deal|payments?|loan)\b|\bbeat any (?:rate|offer)\b|#1\b|\bnumber one\b|\bbest[- ]in[- ]class\b/i,
    // "The lowest rate includes an autopay discount" describes our own range, it isn't a comparative claim
    guard: (m, c) => !/^\s*(?:includes|requires|assumes|is (?:available|reserved|for)|shown|applies)/i.test(c.around(m, 0, 24).after),
    message: (t) => `${q(t)} is an objective claim that needs substantiation on file (rate survey, methodology, date). None is linked to this request.`,
    replacement: "competitive fixed rates",
  },
  {
    rule: "UDAAP-FEES",
    re: /\bno (?!annual|prepayment|hidden|late fees? on|foreign)(?:origination |upfront |application |balance transfer |transfer )?fees?\b|\bfee[- ]free\b|\bzero fees\b|\bwithout (?:any )?fees\b|\b\$0 (?:origination )?fees\b/i,
    severity: (c) => (c.product === "mortgage_prequal" ? "major" : "blocker"),
    message: (t, c) =>
      c.product === "personal_loan"
        ? `${q(t)} contradicts pricing: personal loans carry a ${c.rs.personalLoan.originationFeeMin}–${c.rs.personalLoan.originationFeeMax}% origination fee.`
        : c.product === "credit_card"
          ? `${q(t)}: the card has no annual fee, but it has balance transfer (${c.rs.creditCard.btFeeIntroPct}%/${c.rs.creditCard.btFeePct}%), cash advance and late fees. Say "no annual fee".`
          : `${q(t)} contradicts the product's fee schedule.`,
    replacement: "no annual fee",
    libraryRef: "DISC-PL-FEE",
  },
  {
    rule: "UDAAP-FEES",
    re: /\bno hidden fees\b|\bno surprise fees\b/i,
    severity: (c) => (c.product === "personal_loan" ? "blocker" : "advisory"),
    message: (t, c) =>
      c.product === "personal_loan"
        ? `${q(t)} next to a loan that withholds a ${c.rs.personalLoan.originationFeeMin}–${c.rs.personalLoan.originationFeeMax}% origination fee from proceeds is the fact pattern in FTC v. LendingClub ($18M, 2021).`
        : `${q(t)} is acceptable only if every fee is disclosed in the same view.`,
  },
  {
    rule: "UDAAP-CREDIT-SCORE",
    re: /\b(?:won['’]?t|will not|doesn['’]?t|does not|never|no) (?:affect|hurt|impact|ding|harm|lower|touch)s? (?:your )?credit(?: score)?\b|\bno impact (?:on|to) your credit(?: score)?\b|\bzero (?:credit )?impact\b|\bwithout (?:hurting|affecting|impacting) your credit\b/i,
    guard: (m, c) => !/check(?:ing)? (?:your |my )?rate|prequal|see (?:your |if you |what you )|soft (?:credit )?(?:inquiry|pull|check)/i.test(c.sentence(m)),
    message: (t) => `${q(t)} isn't scoped. Only checking your rate is a soft inquiry; applying results in a hard inquiry.`,
    replacement: "Checking your rate won't affect your credit score",
    libraryRef: "DISC-PL-SOFT",
  },
  {
    rule: "UDAAP-CREDIT-REPAIR",
    re: /\b(?:boost|raise|increase|improve|fix|repair)s? (?:your )?(?:credit )?scores? (?:by|up to|fast|quickly|\d)|\bfix (?:your |bad )?credit\b|\bcredit repair\b|\braise your score\b|\b\d{2,3}[- ]point (?:increase|boost|jump)\b|\b(?:reach|get to|hit) (?:a )?[5-8]\d{2}\b/i,
    message: (t) => `${q(t)} promises a credit outcome. Use the approved claim: "Help build your credit with responsible use."`,
    replacement: "help build your credit with responsible use",
    libraryRef: "CLAIM-BUILD",
  },
  {
    rule: "UDAAP-DEBT-FREE",
    re: /\b(?:debt[- ]free|eliminate (?:your |all )?(?:credit card )?debt|wipe (?:out )?(?:your )?debt|erase (?:your )?debt|get rid of (?:your )?debt|get out of debt (?:fast|now|today|for good))\b/i,
    severity: (c) => (c.product === "mortgage_prequal" ? "blocker" : "major"),
    message: (t) => `${q(t)}: consolidation replaces debts with a new loan; it doesn't eliminate them.`,
    replacement: "combine your balances into one fixed monthly payment",
  },
  {
    rule: "UDAAP-SAVINGS",
    re: /\bsave (?:up to |over |more than |as much as )?\$\s?[\d,]+|\bsave (?:up to )?\d+%|\bcut your (?:monthly )?(?:payments?|bills?) (?:by|in half)|\blower your (?:monthly )?payments? by\b|\bslash your\b/i,
    message: (t) => `${q(t)} needs its assumptions (balances, rates, terms compared) stated next to the claim and a substantiation file.`,
  },
  {
    rule: "UDAAP-TESTIMONIAL",
    re: /\bapproved (?:me )?with (?:a |my |only a )?(?:\d{3}|bad|poor)\b|\bwith (?:a|my) \d{3} (?:credit )?score\b|\bmy (?:credit )?score (?:went|jumped|shot) (?:up|from)\b|\bgot (?:me )?approved (?:with|even|despite)\b/i,
    message: (t) => `${q(t)} implies the outcome is typical. Without data on typical results this is deceptive under the Endorsement Guides.`,
  },
  {
    rule: "UDAAP-URGENCY",
    re: /\b(?:act now|apply (?:now|today) before|offer ends|ends (?:tonight|today|soon|sunday|friday)|expires (?:tonight|today|soon|in \d+)|limited[- ]time|last chance|only \d+ (?:spots|left|days left)|don['’]?t miss (?:out|this)|hurry)\b/i,
    message: (t) => `${q(t)}: confirm the deadline is real and attach the offer end date.`,
  },
  {
    rule: "UDAAP-FREE",
    re: /\bfree (?:money|cash|loans?)\b/i,
    severity: "major",
    message: (t) => `${q(t)}: credit isn't free. Reg Z bars "free money" for home-equity plans outright, and the FTC cited it in FloatMe (2024).`,
  },
  {
    rule: "UDAAP-FREE",
    re: /(?<![-\w])free\b(?![- ](?:to (?:check|apply)|of charge to check))/i,
    guard: (m, c) => !/(?:toll|fee|interest|debt|hands|risk)[- ]$/i.test(c.around(m, 9, 0).before),
    message: (t) => `${q(t)}: make sure it is unconditional or the conditions sit right next to it.`,
  },
  {
    rule: "REGB-DISCOURAGE",
    re: /\b(?:young (?:professionals|people|adults|families|borrowers)|millennials only|for (?:the )?under[- ]\d{2}s?|(?:seniors|retirees|older (?:adults|borrowers)) (?:need not|aren['’]?t eligible|not eligible|should look elsewhere)|recent grads only|perfect for (?:young|single|married|new) (?:people|professionals|families|couples|women|men)|married couples? only|English[- ]speakers? only|(?:citizens|U\.?S\.? born) only|no (?:immigrants|foreigners|ITIN)|(?:no|not for) (?:welfare|public assistance|SSI|disability (?:income|recipients)|food stamp)|(?:young|single) (?:moms|dads|women|men)\b|just starting (?:out )?(?:your|their) careers?)\b/i,
    message: (t) => `${q(t)} could discourage applicants on a prohibited basis (age, marital status, national origin, or public-assistance income). Escalated to Fair Lending Counsel.`,
  },
];

function checkPhrases(c: Ctx) {
  for (const pr of PHRASE_RULES) {
    for (const m of c.find(pr.re)) {
      if (pr.guard && !pr.guard(m, c)) continue;
      const severity = typeof pr.severity === "function" ? pr.severity(c) : pr.severity;
      if (severity === null) continue;
      if (pr.rule === "UDAAP-FEES" && c.product === "credit_card" && /annual/i.test(m.text)) continue;
      c.add(pr.rule, {
        at: m,
        severity: severity ?? undefined,
        message: pr.message(m.text, c),
        replacement: pr.rule === "UDAAP-FEES" && c.product !== "credit_card" ? undefined : pr.replacement,
        libraryRef: pr.libraryRef,
      });
    }
  }
  // soft-pull claim present but the hard-inquiry caveat is missing
  if (c.has(/won['’]?t (?:affect|hurt|impact) your credit|no impact (?:on|to) your credit/i) && !c.has(/hard (?:credit )?(?:inquiry|pull)|full credit report/i)) {
    c.add("UDAAP-CREDIT-SCORE", {
      at: c.find(/won['’]?t (?:affect|hurt|impact) your credit|no impact (?:on|to) your credit/i)[0],
      key: "hard",
      severity: "minor",
      title: "Hard-inquiry caveat missing",
      message: "The soft-pull claim needs the caveat that applying results in a hard inquiry that may affect the score.",
      libraryRef: "DISC-PL-SOFT",
    });
  }
}

function checkTargeting(c: Ctx) {
  const aud = c.input.audience ?? "";
  if (!aud || !["social_paid", "display", "influencer", "search_ad"].includes(c.channel)) return;
  const m = /\b(?:ages?\s*\d{2}\s?(?:[-–to+]+\s?\d{0,2})?|\d{2}\s?[-–]\s?\d{2}(?:\s?y(?:ea)?rs?)?|men|women|male|female|moms?|dads?|zip(?: codes?)?|postal codes?|radius|under \d{2}|over \d{2}|millennials?|gen ?z|boomers?|retirees?|seniors?|hispanic|spanish[- ]speaking|lookalike of (?:women|men))\b/i.exec(aud);
  if (m) {
    c.add("REGB-TARGETING", {
      key: "aud",
      message: `Targeting note says ${q(aud)}. "${m[0].trim()}" is a protected or proxy characteristic for a credit ad. Run under the platform's special ad category without age, gender or ZIP targeting.`,
    });
  }
}

function checkEmail(c: Ctx) {
  if (c.channel !== "email") return;
  const addr = /\d{2,6}\s+[\w .'-]+?\s(?:Street|St\.?|Avenue|Ave\.?|Road|Rd\.?|Boulevard|Blvd\.?|Drive|Dr\.?|Lane|Ln\.?|Way|Plaza|Parkway|Pkwy\.?|Court|Ct\.?)\b[^\n]{0,60}?\b[A-Z]{2}\s+\d{5}\b|P\.?\s?O\.? Box \d+[^\n]{0,60}\b[A-Z]{2}\s+\d{5}\b/;
  if (!c.has(addr)) c.add("CANSPAM", { key: "addr", title: "No physical postal address", message: "Commercial email must include a valid physical postal address.", libraryRef: "DISC-EMAIL-FOOTER" });
  if (!c.has(/unsubscribe|opt[- ]out|manage (?:your )?(?:email )?preferences/i)) c.add("CANSPAM", { key: "optout", title: "No opt-out mechanism", message: "No unsubscribe / opt-out mechanism found.", libraryRef: "DISC-EMAIL-FOOTER" });
  for (const m of c.find(/^\s*(?:re|fw|fwd)\s*:/i, { fields: ["subject"] })) {
    c.add("CANSPAM", { at: m, key: "re", title: "Deceptive subject line", message: `${q(m.text)} fakes a reply/forward. Subject lines may not mislead about the message.` });
  }
  for (const m of c.find(/\byou(?:['’]re| are| have been|['’]ve been)? (?:pre-?)?approved\b|\byour (?:loan|card|funds|offer|money) (?:is|are) (?:ready|waiting|approved|on hold)\b|\baction required\b|\bfinal notice\b|\baccount (?:alert|notice)\b/i, { fields: ["subject", "preheader"] })) {
    c.add("CANSPAM", { at: m, key: "subj-approved", severity: "major", title: "Subject implies approval or account status", message: `${q(m.text)} in a marketing subject line implies an existing approval or account action.` });
  }
}

function checkSms(c: Ctx) {
  if (c.channel !== "sms") return;
  const body = c.field("body");
  if (!/\bSTOP\b/.test(body)) c.add("TCPA-SMS", { key: "stop", title: "No STOP opt-out", message: "Every marketing text needs opt-out instructions (e.g., Reply STOP to opt out).", libraryRef: "DISC-SMS" });
  if (!/^\s*ClearPath\b/i.test(body)) c.add("TCPA-SMS", { key: "brand", severity: "major", title: "Brand not identified first", message: "The message should open with the program/brand name (\"ClearPath: …\").", libraryRef: "DISC-SMS" });
  if (!/msg (?:&|and) data rates/i.test(body)) c.add("TCPA-SMS", { key: "rates", severity: "minor", title: "No message & data rates notice", message: "Add 'Msg & data rates may apply' (CTIA).", libraryRef: "DISC-SMS" });
  if (body.length > 160) c.add("TCPA-SMS", { key: "len", severity: "advisory", title: `${body.length} characters (${Math.ceil(body.length / 153)} segments)`, message: "Multi-segment texts can arrive split; disclosures may land in a different segment than the offer." });
  for (const m of c.find(/\b(?:bit\.ly|tinyurl\.com|goo\.gl|ow\.ly|t\.co)\/\S+/i)) {
    c.add("TCPA-SMS", { at: m, key: "shortener", severity: "minor", title: "Public URL shortener", message: "Carriers filter public shorteners. Use the branded cpfin.co domain." });
  }
}

function checkEndorsement(c: Ctx) {
  if (c.channel !== "influencer" && c.channel !== "affiliate_listing") return;
  const disc = /#ad\b|#sponsored\b|paid partnership|sponsored by|\bad:|advertis(?:ement|er disclosure|ing disclosure)|we (?:may )?(?:receive|earn|get) (?:compensation|a commission|paid)|affiliate (?:link|disclosure)|compensat(?:ed|ion) from|partnered with ClearPath|ClearPath (?:paid|sponsored)/i;
  if (!c.has(disc)) {
    c.add("FTC-ENDORSE", { key: "none", message: "No disclosure that the creator/partner is paid by ClearPath.", libraryRef: "DISC-ENDORSE" });
    return;
  }
  if (c.channel === "influencer") {
    const cap = c.field("caption");
    const firstLine = cap.slice(0, 125);
    if (cap && !disc.test(firstLine)) {
      const m = c.find(disc, { fields: ["caption"] })[0];
      c.add("FTC-ENDORSE", { at: m, key: "late", severity: "major", title: "Disclosure buried below the fold", message: "The disclosure appears after the first 125 characters, where most platforms truncate with 'more'. Move it to the start.", libraryRef: "DISC-ENDORSE" });
    }
    const script = c.field("script");
    if (script && !/\b(?:ad|sponsored|paid partnership|partnered with|paid by|ClearPath (?:paid|sponsored))\b/i.test(script.slice(0, 220))) {
      c.add("FTC-ENDORSE", { key: "spoken", severity: "major", title: "Not disclosed verbally", message: "Video content needs the disclosure said aloud at the start, not just in the caption.", libraryRef: "DISC-ENDORSE" });
    }
  }
}

function checkPolicy(c: Ctx) {
  const statesApr = percentTokens(c).some((p) => p.aprAdjacent && p.value > 0);
  if (statesApr && ["personal_loan", "mortgage_prequal"].includes(c.product) && !c.has(/\bas of\b/i)) {
    c.add("POLICY-RATE-DATE", {
      key: "asof",
      severity: c.product === "mortgage_prequal" ? "major" : "minor",
      message: `Rates are stated without an "as of" date (current sheet: ${c.product === "mortgage_prequal" ? c.rs.mortgage.asOf : c.rs.effective}).`,
      libraryRef: c.product === "personal_loan" ? "DISC-PL-APR" : "DISC-MTG-RATE",
    });
  }
  if (c.product === "mortgage_prequal") {
    for (const m of c.find(/\bas of\s+((?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.? \d{1,2},? \d{4}|\d{1,2}\/\d{1,2}\/\d{2,4})/i)) {
      const d = new Date(m.groups[0]!);
      const sheet = new Date(c.rs.mortgage.asOf + "T12:00:00Z");
      if (!isNaN(d.getTime()) && (sheet.getTime() - d.getTime()) / 86400000 > 7) {
        c.add("POLICY-RATE-DATE", { at: m, key: "stale", severity: "major", title: "Stale mortgage rates", message: `Rates dated ${m.groups[0]} are more than 7 days older than the current sheet (${c.rs.mortgage.asOf}).`, libraryRef: "DISC-MTG-RATE" });
      }
    }
  }
  // footnote markers
  const markers = ["*", "†", "‡", "¹", "²", "³", "⁴"];
  for (const mk of markers) {
    const esc = mk.replace(/[*]/g, "\\*");
    const uses = c.find(new RegExp(`[\\w%)!.$]${esc}`)).filter((m) => !/^\s*$/.test(c.field(m.fieldKey).slice(m.end, m.end + 1)) || true);
    if (!uses.length) continue;
    const defined = c.has(new RegExp(`(?:^|\\n|\\s{2,}|[.!?]\\s)${esc}{1,3}\\s?[A-Z(]`, "m"));
    if (!defined) {
      c.add("POLICY-FOOTNOTE", { at: { ...uses[0], start: uses[0].end - 1, text: mk }, key: mk, message: `Footnote marker "${mk}" has no matching footnote.` });
    }
  }
  const rule = RULE_BY_ID["POLICY-SUBJECT-TO"];
  if ((rule.channels as Channel[]).includes(c.channel) && !c.has(/subject to (?:credit )?(?:approval|review)|not everyone (?:qualifies|will qualify)|approval (?:is )?(?:not guaranteed|based on|depends)|not a commitment to lend|offer is not guaranteed/i)) {
    c.add("POLICY-SUBJECT-TO", { key: "subj", message: 'No "subject to credit approval" statement.', libraryRef: "DISC-SUBJECT" });
  }
}

export function analyze(input: AnalyzeInput): Finding[] {
  const c = new Ctx(input);
  if (!c.fields.length) return [];
  checkClosedEndApr(c);
  checkClosedEndTriggers(c);
  checkRepExample(c);
  checkRateSheet(c);
  checkCardPromo(c);
  checkCardTriggers(c);
  checkMortgage(c);
  checkPrescreen(c);
  checkPhrases(c);
  checkTargeting(c);
  checkEmail(c);
  checkSms(c);
  checkEndorsement(c);
  checkPolicy(c);
  return sortFindings(c.findings);
}

export function sortFindings(f: Finding[]) {
  return [...f].sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] || (a.fieldKey ?? "~").localeCompare(b.fieldKey ?? "~") || (a.start ?? 0) - (b.start ?? 0));
}

export function countBySeverity(f: Finding[]) {
  const out = { blocker: 0, major: 0, minor: 0, advisory: 0 } as Record<Severity, number>;
  for (const x of f) if (x.state !== "dismissed" && x.state !== "resolved") out[x.severity]++;
  return out;
}

export { libraryItem };
