// Twelve weeks of decided reviews, generated deterministically so the dashboard has a
// baseline to compare against. This is ILLUSTRATIVE data, labeled as such in the UI.
//
// Weeks −12…−5 model the old process (Excel tracker + email). The shape is anchored to
// public benchmarks: 4–10 business days per piece, ~3 review rounds, everything in one
// queue. Weeks −4…now model the same team on Redline: pre-check before submission,
// risk-tier routing, span-level feedback so rework rounds drop.

import { PRODUCTS } from "../catalog";
import { RULES } from "../rules/rulebook";
import { addBusinessHours } from "../time";
import type { Channel, Decision, ProductId, RiskTier, Submission, SubmissionStatus } from "../types";

export const HISTORY_WEEKS = 12;
export const REDLINE_WEEKS = 4; // pilot went live this many weeks before "now"

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(r: () => number, items: [T, number][]): T {
  const total = items.reduce((s, [, w]) => s + w, 0);
  let x = r() * total;
  for (const [v, w] of items) {
    x -= w;
    if (x <= 0) return v;
  }
  return items[items.length - 1][0];
}

/** Monday 00:00 local of the week containing d. */
export function weekStart(d: Date) {
  const x = new Date(d);
  const day = (x.getDay() + 6) % 7;
  x.setDate(x.getDate() - day);
  x.setHours(0, 0, 0, 0);
  return x;
}

export function redlineLiveDate(now: Date) {
  const w = weekStart(now);
  w.setDate(w.getDate() - 7 * REDLINE_WEEKS);
  return w;
}

const PRODUCT_MIX: [ProductId, number][] = [
  ["personal_loan", 40],
  ["credit_card", 30],
  ["secured_card", 8],
  ["mortgage_prequal", 22],
];

const CHANNEL_MIX: [Channel, number][] = [
  ["email", 20],
  ["social_paid", 16],
  ["display", 10],
  ["search_ad", 10],
  ["landing_page", 9],
  ["affiliate_listing", 12],
  ["influencer", 6],
  ["sms", 6],
  ["direct_mail", 5],
  ["video_script", 4],
  ["radio_script", 2],
];

const SUBMITTER_BY_PRODUCT: Record<ProductId, string[]> = {
  personal_loan: ["amoreno", "swhitaker", "kokafor"],
  credit_card: ["ncastellanos", "amoreno", "swhitaker"],
  secured_card: ["ncastellanos", "kokafor"],
  mortgage_prequal: ["tbrandt", "swhitaker"],
};

const TITLE_BITS: Record<Channel, string[]> = {
  email: ["nurture email", "win-back email", "cross-sell email", "newsletter module", "abandoned-app email"],
  sms: ["reminder SMS", "re-engagement SMS", "app-abandon SMS"],
  social_paid: ["Meta single-image", "Meta carousel", "Instagram story", "LinkedIn sponsored post", "Reddit promoted post"],
  influencer: ["creator video", "creator carousel", "podcast host-read"],
  display: ["300×250 banner", "728×90 banner", "CTV companion banner"],
  search_ad: ["Google RSA", "Bing RSA", "Google sitelinks"],
  landing_page: ["landing page", "LP variant B", "comparison page"],
  direct_mail: ["prescreen mailer", "postcard", "self-mailer"],
  affiliate_listing: ["partner listing", "comparison-table copy", "advertorial"],
  video_script: ["15s pre-roll", "30s CTV spot", "6s bumper"],
  radio_script: ["30s radio spot", "streaming audio read"],
};

const THEMES: Record<ProductId, string[]> = {
  personal_loan: ["debt consolidation", "home improvement", "holiday expenses", "rate check", "medical bills", "moving costs"],
  credit_card: ["balance transfer", "1.5% cash back", "intro APR", "no annual fee", "holiday spend"],
  secured_card: ["credit building", "deposit refund", "graduation path"],
  mortgage_prequal: ["first-time buyer", "refinance", "VA purchase", "rate update", "prequal in minutes"],
};

/** Rule frequencies at review: what reviewers actually flag, by product. */
function flagPool(product: ProductId, channel: Channel): [string, number][] {
  const base: [string, number][] = [
    ["UDAAP-SUPERLATIVE", 4],
    ["UDAAP-APPROVAL-SPEED", 4],
    ["POLICY-SUBJECT-TO", 3],
    ["UDAAP-CREDIT-SCORE", 3],
    ["POLICY-FOOTNOTE", 2],
    ["UDAAP-URGENCY", 2],
    ["UDAAP-NET-IMPRESSION", 3],
  ];
  if (product === "personal_loan") base.push(["TILA-CE-TRIGGER", 9], ["RATESHEET", 7], ["UDAAP-FEES", 5], ["TILA-REPEX-MATH", 3], ["TILA-CE-APR", 4], ["POLICY-RATE-DATE", 3]);
  if (product === "credit_card") base.push(["TILA-OE-PROMO", 10], ["TILA-OE-TRIGGER", 6], ["RATESHEET", 5], ["UDAAP-FEES", 3]);
  if (product === "secured_card") base.push(["UDAAP-CREDIT-REPAIR", 7], ["TILA-OE-TRIGGER", 4], ["UDAAP-NO-CREDIT-CHECK", 3]);
  if (product === "mortgage_prequal") base.push(["MTG-NMLS-EHL", 8], ["TILA-CE-TRIGGER", 6], ["TILA-CE-APR", 5], ["MTG-PAYMENT-TI", 4], ["MTG-MISREP", 4], ["POLICY-RATE-DATE", 5], ["MTG-GOV", 2]);
  if (channel === "email") base.push(["CANSPAM", 4]);
  if (channel === "sms") base.push(["TCPA-SMS", 8]);
  if (channel === "influencer") base.push(["FTC-ENDORSE", 10], ["UDAAP-TESTIMONIAL", 5]);
  if (channel === "affiliate_listing") base.push(["FTC-ENDORSE", 4], ["RATESHEET", 4]);
  if (channel === "direct_mail") base.push(["FCRA-PRESCREEN", 6]);
  if (["social_paid", "display"].includes(channel)) base.push(["REGB-TARGETING", 2]);
  const known = new Set(RULES.map((r) => r.id));
  return base.filter(([id]) => known.has(id));
}

function tierFor(r: () => number, product: ProductId, channel: Channel): RiskTier {
  if (product === "mortgage_prequal" || ["direct_mail", "influencer", "affiliate_listing", "video_script", "radio_script"].includes(channel)) return "enhanced";
  return r() < 0.46 ? "express" : "standard";
}

export function generateHistory(now: Date, skipIds: Set<string>): Submission[] {
  const r = mulberry32(20261208);
  const live = redlineLiveDate(now);
  const first = weekStart(now);
  first.setDate(first.getDate() - 7 * HISTORY_WEEKS);
  const out: Submission[] = [];
  let seq = 912;
  const nextId = () => {
    let id: string;
    do id = `MR-26-${String(seq++).padStart(4, "0")}`;
    while (skipIds.has(id));
    return id;
  };

  // Start two weeks early so the first displayed weeks have a realistic in-flight backlog.
  for (let w = -2; w <= HISTORY_WEEKS; w++) {
    const ws = new Date(first);
    ws.setDate(ws.getDate() + 7 * w);
    const redline = ws >= live;
    // Volume: the old process capped demand (teams batched or skipped review); Redline lets volume grow.
    const growth = redline ? (ws.getTime() - live.getTime()) / (7 * 86400000) : 0;
    let volume = redline ? 47 + Math.round(growth * 2.5) + Math.round(r() * 6) : 37 + Math.round(r() * 7);
    if (w === HISTORY_WEEKS) volume = Math.round(volume * Math.min(1, ((now.getDay() + 6) % 7) / 5 + 0.1));

    for (let i = 0; i < volume; i++) {
      const product = pick(r, PRODUCT_MIX);
      let channel = pick(r, CHANNEL_MIX);
      if (product === "mortgage_prequal" && channel === "sms") channel = "email";
      const created = new Date(ws);
      created.setDate(created.getDate() + Math.floor(r() * 5));
      created.setHours(9 + Math.floor(r() * 8), Math.floor(r() * 60), 0, 0);
      if (created >= now) continue;

      const tier: RiskTier = redline ? tierFor(r, product, channel) : "standard";
      // Review rounds
      let rounds: number;
      if (!redline) rounds = 1 + (r() < 0.72 ? 1 : 0) + (r() < 0.4 ? 1 : 0) + (r() < 0.15 ? 1 : 0) + (r() < 0.05 ? 1 : 0);
      else if (tier === "express") rounds = 1 + (r() < 0.1 ? 1 : 0);
      else if (tier === "standard") rounds = 1 + (r() < 0.45 ? 1 : 0) + (r() < 0.08 ? 1 : 0);
      else rounds = 1 + (r() < 0.6 ? 1 : 0) + (r() < 0.2 ? 1 : 0);

      // Business hours elapsed: queue wait + reviewer time per round + submitter rework between rounds.
      let hours = 0;
      for (let k = 0; k < rounds; k++) {
        if (!redline) hours += 8 + r() * 14 + (k > 0 ? 3 + r() * 9 : 0);
        else if (tier === "express") hours += 1 + r() * 3 + (k > 0 ? 1 + r() * 2 : 0);
        else if (tier === "standard") hours += 4 + r() * 9 + (k > 0 ? 2 + r() * 4 : 0);
        else hours += 6 + r() * 10 + (k > 0 ? 2 + r() * 5 : 0);
      }
      const decided = addBusinessHours(created, hours);
      if (decided > now) continue;

      const outcome = r();
      let decision: Decision | undefined;
      let status: SubmissionStatus;
      if (outcome < 0.05) {
        status = "rejected";
        decision = "rejected";
      } else if (outcome < 0.11) {
        status = "withdrawn";
      } else if (outcome < (redline ? 0.36 : 0.24)) {
        status = "approved_with_changes";
        decision = "approved_with_changes";
      } else {
        status = "approved";
        decision = "approved";
      }

      const pool = flagPool(product, channel);
      const nFlags = redline ? (rounds === 1 ? (r() < 0.5 ? 0 : 1) : 1 + Math.floor(r() * 2)) : rounds - 1 + Math.floor(r() * 2);
      const flagged = new Set<string>();
      for (let k = 0; k < nFlags + (status === "rejected" ? 1 : 0); k++) flagged.add(pick(r, pool));

      const submitter = SUBMITTER_BY_PRODUCT[product][Math.floor(r() * SUBMITTER_BY_PRODUCT[product].length)];
      const reviewer =
        tier === "enhanced" ? (r() < 0.7 ? "moyelaran" : "dwhitfield") : ["praman", "tnguyen", "moyelaran"][Math.floor(r() * 3)];
      const theme = THEMES[product][Math.floor(r() * THEMES[product].length)];
      const bit = TITLE_BITS[channel][Math.floor(r() * TITLE_BITS[channel].length)];
      const id = nextId();
      const approved = status === "approved" || status === "approved_with_changes";
      const expires = new Date(decided);
      expires.setDate(expires.getDate() + (product === "mortgage_prequal" ? 30 : 90));

      out.push({
        id,
        title: `${PRODUCTS[product].short}: ${theme} ${bit}`,
        product,
        channel,
        submitterId: submitter,
        audience: "",
        launchDate: decided.toISOString(),
        createdAt: created.toISOString(),
        updatedAt: decided.toISOString(),
        status,
        tier,
        tierReasons: redline ? [] : ["Single queue (pre-Redline)"],
        assigneeId: reviewer,
        // Old process: informal 3-business-day turnaround target. Redline: per-tier SLA.
        slaDueAt: addBusinessHours(created, redline ? (tier === "express" ? 4 : tier === "standard" ? 16 : 24) : 24).toISOString(),
        versions: [],
        comments: [],
        events: [],
        decidedAt: decided.toISOString(),
        decision,
        historical: true,
        flaggedRuleIds: [...flagged],
        reviewRounds: rounds,
        approval: approved
          ? {
              code: `CP-${id.slice(3)}-A${rounds}`,
              approvedAt: decided.toISOString(),
              approvedBy: reviewer,
              expiresAt: expires.toISOString(),
              conditions: status === "approved_with_changes" ? ["Apply reviewer edits verbatim before launch."] : [],
              rateSheetId: decided < new Date("2026-11-03T00:00:00") ? "RS-2026-09-02" : decided < new Date("2026-12-01T00:00:00") ? "RS-2026-11-03" : "RS-2026-12-01",
            }
          : undefined,
      });
    }
  }
  return out;
}
