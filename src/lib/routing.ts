import { REVIEWERS } from "./catalog";
import { addBusinessHours } from "./time";
import type { Channel, Finding, ProductId, RiskTier, Submission } from "./types";

export const TIER_META: Record<RiskTier, { label: string; slaHours: number; desc: string }> = {
  express: { label: "Express", slaHours: 4, desc: "Clean pre-check, low-risk channel. One reviewer, 4 business hours." },
  standard: { label: "Standard", slaHours: 16, desc: "One reviewer, 2 business days." },
  enhanced: { label: "Enhanced", slaHours: 24, desc: "Second-line review (senior analyst or counsel), 3 business days." },
};

const HIGH_RISK_CHANNELS: Channel[] = ["direct_mail", "influencer", "affiliate_listing", "video_script", "radio_script"];

export function routeSubmission(input: {
  product: ProductId;
  channel: Channel;
  findings: Finding[];
  affiliateId?: string;
}): { tier: RiskTier; reasons: string[] } {
  const reasons: string[] = [];
  const open = input.findings.filter((f) => f.state !== "dismissed" && f.state !== "resolved");
  const blockers = open.filter((f) => f.severity === "blocker").length;
  const majors = open.filter((f) => f.severity === "major").length;
  let enhanced = false;
  if (input.product === "mortgage_prequal") {
    enhanced = true;
    reasons.push("Mortgage (Reg N / Reg Z home-secured rules)");
  }
  if (HIGH_RISK_CHANNELS.includes(input.channel)) {
    enhanced = true;
    reasons.push(
      input.channel === "direct_mail"
        ? "Direct mail (prescreen / FCRA exposure)"
        : input.channel === "influencer"
          ? "Creator content (endorsement + third-party risk)"
          : input.channel === "affiliate_listing"
            ? "Affiliate placement (third-party oversight)"
            : "Broadcast script",
    );
  }
  if (open.some((f) => f.ruleId.startsWith("REGB"))) {
    enhanced = true;
    reasons.push("Fair-lending flag → counsel sign-off");
  }
  if (open.some((f) => f.ruleId === "FCRA-PRESCREEN" || f.ruleId === "MTG-GOV")) {
    enhanced = true;
    reasons.push("Prescreen / government-affiliation language");
  }
  if (enhanced) return { tier: "enhanced", reasons };
  if (blockers === 0 && majors === 0) {
    reasons.push("Pre-check clean: no blocker or major findings");
    return { tier: "express", reasons };
  }
  reasons.push(`${blockers} blocker${blockers === 1 ? "" : "s"}, ${majors} major at pre-check`);
  return { tier: "standard", reasons };
}

/** Least-loaded reviewer; enhanced work goes to the senior analyst pool first. */
export function pickReviewer(tier: RiskTier, open: Submission[]): string {
  const pool = tier === "enhanced" ? REVIEWERS.filter((r) => ["moyelaran", "dwhitfield"].includes(r.id)) : REVIEWERS.filter((r) => r.id !== "dwhitfield");
  const load = (id: string) => open.filter((s) => s.assigneeId === id && s.status === "in_review").length;
  return [...pool].sort((a, b) => load(a.id) - load(b.id))[0].id;
}

export function slaDue(tier: RiskTier, from: Date) {
  return addBusinessHours(from, TIER_META[tier].slaHours);
}
