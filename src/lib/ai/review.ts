
// Second-pass review by Claude. The deterministic engine handles everything that can be
// checked mechanically (trigger terms, rate-sheet math, missing notices). The model is
// asked only for what rules can't see: net impression, implied claims, imagery described
// in creative notes, audience context. Every model finding must quote the asset verbatim;
// anything it can't anchor is discarded, so a hallucinated issue never reaches a reviewer.

import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { COMPANY, CHANNELS, CURRENT_RATE_SHEET, PRODUCTS } from "../catalog";
import { buildLibrary } from "../library";
import { RULE_BY_ID, RULES } from "../rules/rulebook";
import type { Channel, ContentField, Finding, ProductId, Severity } from "../types";

export const AiOutput = z.object({
  summary: z.string().describe("Two or three sentences for the reviewer: overall net impression and the single most important problem, if any."),
  recommended_decision: z.enum(["approve", "approve_with_changes", "request_changes", "reject"]),
  findings: z.array(
    z.object({
      rule_id: z.string().describe("Rule id from the rulebook that best fits, or OTHER."),
      severity: z.enum(["blocker", "major", "minor", "advisory"]),
      field: z.string().describe("Field key the quote comes from."),
      quote: z.string().describe("Exact, verbatim substring of that field (copy it character for character, 3–120 chars)."),
      title: z.string().describe("Short label, under 70 characters."),
      explanation: z.string().describe("Why a regulator or a reasonable consumer would read this as misleading, in 1–3 sentences."),
      suggested_rewrite: z.string().nullable().describe("Compliant replacement for the quoted text, or null."),
      confidence: z.number().describe("0 to 1."),
    }),
  ),
  engine_assessments: z.array(
    z.object({
      finding_id: z.string(),
      verdict: z.enum(["agree", "likely_false_positive"]),
      reason: z.string(),
    }),
  ),
});
export type AiOutputT = z.infer<typeof AiOutput>;

export interface AiRequest {
  product: ProductId;
  channel: Channel;
  audience?: string;
  fields: ContentField[];
  ruleFindings: Pick<Finding, "id" | "ruleId" | "severity" | "title" | "quote" | "message">[];
}

export interface AiResponse {
  status: "done" | "unavailable" | "error";
  model?: string;
  latencyMs?: number;
  summary?: string;
  recommendedDecision?: AiOutputT["recommended_decision"];
  findings?: Finding[];
  assessments?: AiOutputT["engine_assessments"];
  dropped?: number;
  error?: string;
  provider?: "anthropic" | "vercel-ai-gateway";
}

function client(oidc?: string | null): { c: Anthropic; model: string; provider: AiResponse["provider"] } | null {
  if (process.env.ANTHROPIC_API_KEY) {
    return { c: new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY }), model: process.env.REDLINE_MODEL ?? "claude-opus-5-5", provider: "anthropic" };
  }
  const gatewayKey = process.env.AI_GATEWAY_API_KEY;
  const token = gatewayKey ? null : (oidc ?? process.env.VERCEL_OIDC_TOKEN);
  if (gatewayKey || token) {
    return {
      c: gatewayKey
        ? new Anthropic({ apiKey: gatewayKey, baseURL: "https://ai-gateway.vercel.sh" })
        : new Anthropic({ authToken: token!, baseURL: "https://ai-gateway.vercel.sh" }),
      model: process.env.REDLINE_MODEL ?? "anthropic/claude-opus-5.5",
      provider: "vercel-ai-gateway",
    };
  }
  return null;
}

function factSheet(product: ProductId) {
  const rs = CURRENT_RATE_SHEET;
  const pl = rs.personalLoan;
  const cc = rs.creditCard;
  const lines = [
    `Company: ${COMPANY.legalName}, ${COMPANY.address}. NMLS ${COMPANY.nmls}. Consumer lender (not a bank). Rate sheet in effect: ${rs.id} (effective ${rs.effective}).`,
    `Credit pulls: checking a rate or prequalifying is a soft inquiry; accepting an offer / applying results in a hard inquiry. ClearPath never approves without underwriting.`,
  ];
  if (product === "personal_loan")
    lines.push(
      `Personal loan: fixed APR ${pl.aprMin}%–${pl.aprMax}% (lowest rate includes ${pl.autopayDiscount}% autopay discount, best credit). Origination fee ${pl.originationFeeMin}%–${pl.originationFeeMax}% deducted from proceeds. $${pl.amountMin}–$${pl.amountMax}. Terms ${pl.termMonths.join("/")} months. No prepayment penalty. Funding as soon as next business day after approval (substantiated: 81% of accepted loans funded T+1).`,
    );
  if (product === "credit_card")
    lines.push(
      `Cash Back Card: 0% intro APR purchases and balance transfers ${cc.introPurchaseMonths} months, then ${cc.goToAprMin}%–${cc.goToAprMax}% variable. BT fee ${cc.btFeeIntroPct}% (min $${cc.btFeeMin}) first 60 days then ${cc.btFeePct}%. Cash advance APR ${cc.cashAdvanceApr}%. Annual fee $0. ${cc.cashBackPct}% cash back. Not deferred interest.`,
    );
  if (product === "secured_card")
    lines.push(`Build Card (secured): ${rs.securedCard.apr}% variable APR, $0 annual fee, $${rs.securedCard.minDeposit} minimum refundable deposit. Reports to the three bureaus. Applying results in a hard inquiry.`);
  if (product === "mortgage_prequal")
    lines.push(
      `Mortgage prequalification: estimate from self-reported info + soft pull; NOT a preapproval or commitment. Rates as of ${rs.mortgage.asOf}: ${rs.mortgage.products.map((p) => `${p.name} ${p.rate}% (${p.apr}% APR), ${p.points} points, $${p.loanAmount.toLocaleString()} loan, ${p.ltv}% LTV, ${p.fico} FICO`).join("; ")}. ClearPath offers conventional, FHA and VA loans but is not a government agency.`,
    );
  return lines.join("\n");
}

const SYSTEM = `You are a senior marketing compliance reviewer at a US consumer lender. You review one marketing asset before it runs.

A deterministic rules engine has already checked mechanical requirements (Reg Z trigger terms and APR statements, rate-sheet accuracy, representative-example math, CAN-SPAM/TCPA structure, FCRA prescreen notices, NMLS/EHL, known phrases). Its findings are listed. Do not repeat them.

Your job is what rules can't see:
- Net impression (FTC Policy Statement on Deception; CFPB UDAAP): does the headline promise something the fine print takes back? Would a reasonable member of the TARGET audience be misled? Disclosures that contradict or are far from the claim count.
- Implied claims: approval likelihood, speed, "everyone qualifies", savings, credit-score outcomes, government affiliation (VA/FHA framing, seals, official-notice look), urgency that isn't real.
- Imagery and on-screen elements described in creative notes (Reg B 1002.4(b) as amended Jul 2026 covers visual images; Fair Housing for mortgage).
- Influencer/affiliate context (16 CFR 255): material connection, typical results, whether the creator is a real user.
- Things that are technically present but not clear and conspicuous (placement, proximity, prominence, presentation).

Also give a verdict on each engine finding: "agree" or "likely_false_positive" with a short reason. Most engine findings are correct; call a false positive only when the text plainly doesn't support it.

Rules for your findings:
- quote MUST be copied verbatim from the named field. If you can't quote it, don't report it.
- Prefer fewer, high-signal findings. Zero findings is a valid answer for a clean asset.
- Severity: blocker = can't run as is (likely violation); major = must fix before launch; minor = should fix; advisory = reviewer judgment.
- Use rule ids from the rulebook when one fits; otherwise "OTHER".
- Write like a reviewer leaving a note for a marketer: specific, short, no hedging boilerplate.`;

function normalize(s: string) {
  return s.replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/[–—]/g, "-").replace(/\s+/g, " ").toLowerCase();
}

/** Find quote in a field; tolerant to whitespace/quote-style differences. Returns offsets in original text. */
export function locate(fields: ContentField[], fieldKey: string, quote: string): { fieldKey: string; start: number; end: number; text: string } | null {
  const order = [...fields.filter((f) => f.key === fieldKey), ...fields.filter((f) => f.key !== fieldKey)];
  for (const f of order) {
    const i = f.text.indexOf(quote);
    if (i >= 0) return { fieldKey: f.key, start: i, end: i + quote.length, text: quote };
  }
  const nq = normalize(quote).trim();
  if (nq.length < 3) return null;
  for (const f of order) {
    // map normalized index back to original by scanning
    const map: number[] = [];
    let norm = "";
    let lastSpace = false;
    for (let i = 0; i < f.text.length; i++) {
      let ch = f.text[i];
      if (/\s/.test(ch)) {
        if (lastSpace) continue;
        ch = " ";
        lastSpace = true;
      } else lastSpace = false;
      norm += normalize(ch);
      map.push(i);
    }
    const j = norm.indexOf(nq);
    if (j >= 0) {
      const start = map[j];
      const end = (map[j + nq.length - 1] ?? f.text.length - 1) + 1;
      return { fieldKey: f.key, start, end, text: f.text.slice(start, end) };
    }
  }
  return null;
}

export async function runAiReview(req: AiRequest, oidc?: string | null): Promise<AiResponse> {
  const cl = client(oidc);
  if (!cl) return { status: "unavailable", error: "No model credentials configured (set ANTHROPIC_API_KEY, or enable Vercel AI Gateway)." };

  const lib = buildLibrary(CURRENT_RATE_SHEET).filter((l) => l.kind === "claim" && (l.products === "all" || l.products.includes(req.product)));
  const rules = RULES.filter((r) => (r.products === "all" || r.products.includes(req.product)) && (r.channels === "all" || r.channels.includes(req.channel)));
  const user = [
    `<asset product="${PRODUCTS[req.product].name}" channel="${CHANNELS[req.channel].label}">`,
    ...req.fields.filter((f) => f.text.trim()).map((f) => `<field key="${f.key}" label="${CHANNELS[req.channel].fields.find((d) => d.key === f.key)?.label ?? f.key}">\n${f.text}\n</field>`),
    `</asset>`,
    req.audience ? `<targeting>${req.audience}</targeting>` : "",
    `<product_facts>\n${factSheet(req.product)}\n</product_facts>`,
    `<approved_claims>\n${lib.map((l) => `- ${l.id}: "${l.text}" (substantiation: ${l.substantiation ?? "n/a"})`).join("\n")}\n</approved_claims>`,
    `<rulebook>\n${rules.map((r) => `- ${r.id} [${r.citation}]: ${r.requirement}`).join("\n")}\n</rulebook>`,
    `<engine_findings>\n${req.ruleFindings.length ? req.ruleFindings.map((f) => `- id=${f.id} ${f.ruleId} (${f.severity}) ${f.quote ? `"${f.quote}" ` : ""}${f.message}`).join("\n") : "(none)"}\n</engine_findings>`,
  ]
    .filter(Boolean)
    .join("\n");

  const t0 = Date.now();
  try {
    const msg = await cl.c.messages.parse({
      model: cl.model,
      max_tokens: 12000,
      thinking: { type: "adaptive" },
      output_config: { effort: "medium", format: zodOutputFormat(AiOutput) },
      system: SYSTEM,
      messages: [{ role: "user", content: user }],
    });
    const out = msg.parsed_output;
    if (!out) return { status: "error", model: cl.model, error: `Model returned no structured output (stop_reason: ${msg.stop_reason}).`, provider: cl.provider };

    let dropped = 0;
    const findings: Finding[] = [];
    for (const [i, f] of out.findings.entries()) {
      const loc = locate(req.fields, f.field, f.quote);
      if (!loc) {
        dropped++;
        continue;
      }
      const ruleId = RULE_BY_ID[f.rule_id] ? f.rule_id : "UDAAP-NET-IMPRESSION";
      // Skip if the engine already flagged the same rule on an overlapping span.
      const dup = req.ruleFindings.some((r) => {
        const rf = r as Finding;
        return rf.ruleId === ruleId && rf.quote && loc.text.toLowerCase().includes(rf.quote.toLowerCase());
      });
      if (dup) {
        dropped++;
        continue;
      }
      findings.push({
        id: `AI:${ruleId}:${loc.fieldKey}:${loc.start}:${i}`,
        ruleId,
        source: "ai",
        severity: f.severity as Severity,
        title: f.title,
        message: f.explanation,
        replacement: f.suggested_rewrite ?? undefined,
        fieldKey: loc.fieldKey,
        start: loc.start,
        end: loc.end,
        quote: loc.text,
        citation: RULE_BY_ID[ruleId]?.citation ?? "",
        confidence: Math.max(0, Math.min(1, f.confidence)),
        state: "open",
      });
    }
    return {
      status: "done",
      model: msg.model ?? cl.model,
      provider: cl.provider,
      latencyMs: Date.now() - t0,
      summary: out.summary,
      recommendedDecision: out.recommended_decision,
      findings,
      assessments: out.engine_assessments,
      dropped,
    };
  } catch (e) {
    const err = e as { status?: number; message?: string; error?: { error?: { message?: string; type?: string } } };
    const raw = err.error?.error?.message ?? err.message ?? String(e);
    // Provider messages can carry account URLs and team slugs; show a plain reason instead.
    const detail =
      err.status === 401 || err.status === 403
        ? cl.provider === "anthropic"
          ? "the Anthropic API key was rejected."
          : "AI Gateway billing isn't enabled for this deployment's Vercel team yet."
        : err.status === 429
          ? "rate limited by the provider. Try again in a minute."
          : raw.replace(/https?:\/\/\S+/g, "[link removed]");
    return { status: "error", model: cl.model, provider: cl.provider, latencyMs: Date.now() - t0, error: `${err.status ? `HTTP ${err.status}: ` : ""}${detail}`.slice(0, 400) };
  }
}
