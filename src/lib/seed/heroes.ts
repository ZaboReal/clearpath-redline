// The live queue. Copy is written the way real teams draft it: mostly fine, with the
// mistakes compliance actually sends back (trigger terms, stale rates, "pre-approved",
// buried disclosures, missing #ad). Findings are NOT hand-written — the engine computes them.

import { COMPANY, CURRENT_RATE_SHEET, rateSheetById } from "../catalog";
import { buildLibrary } from "../library";
import type { Channel, ContentField, ProductId, SubmissionStatus } from "../types";

const NOV = rateSheetById("RS-2026-11-03");
const LIB = buildLibrary(CURRENT_RATE_SHEET);
const OLD = buildLibrary(NOV);
const L = (id: string, lib = LIB) => lib.find((x) => x.id === id)!.text;

export interface HeroVersion {
  hoursAgo: number;
  by: string;
  note?: string;
  fields: Record<string, string>;
}

export interface HeroSeed {
  id: string;
  title: string;
  product: ProductId;
  channel: Channel;
  submitterId: string;
  affiliateId?: string;
  audience: string;
  launchInDays: number;
  reach?: string;
  status: SubmissionStatus;
  assigneeId?: string;
  versions: HeroVersion[];
  comments?: { hoursAgo: number; by: string; body: string; version: number }[];
  /** findings on a given version the reviewer marked "required" (sent back) */
  requiredOnV1?: string[];
  approved?: { daysAgo: number; by: string; expiresInDays: number; rateSheetId: string; conditions?: string[] };
  /** Latest version was sent back: blockers and majors marked required. */
  returned?: { hoursAgo: number };
}

export const fieldsFor = (o: Record<string, string>): ContentField[] =>
  Object.entries(o).map(([key, text]) => ({ key, label: key, text }));

export const HEROES: HeroSeed[] = [
  {
    id: "MR-26-1462",
    title: "Holiday consolidation email: Dec wave 2",
    product: "personal_loan",
    channel: "email",
    submitterId: "amoreno",
    audience: "Existing customers with closed loans in good standing, opted in to marketing email (~212k)",
    launchInDays: 2,
    reach: "212k sends",
    status: "in_review",
    assigneeId: "praman",
    versions: [
      {
        hoursAgo: 30,
        by: "amoreno",
        fields: {
          subject: "RE: Your loan is approved: pay off holiday bills",
          preheader: "One payment. No credit check. Funds tomorrow.",
          body: "Hi {first_name},\n\nThe holidays add up fast. Borrow $10,000 and pay just $199/month. Guaranteed approval for returning customers, no credit check, and no fees.\n\nRates as low as 5.99%! Act now: this offer ends Sunday.\n\n[Check my rate]",
          footer: "ClearPath Financial · Unsubscribe",
        },
      },
      {
        hoursAgo: 3,
        by: "amoreno",
        note: "Took out guarantee / no credit check, added rate disclosures + footer per Priya's notes. Kept the $10k example since it tested best.",
        fields: {
          subject: "Pay off holiday bills with one fixed payment",
          preheader: "Check your rate in minutes: it won't affect your credit score.",
          body: "Hi {first_name},\n\nThe holidays add up fast. As a returning customer, you can combine card balances into one fixed monthly payment with no hidden fees.\n\nA $10,000 loan over 36 months could cost as little as $344.16/month.¹ Check your rate in minutes; it won't affect your credit score.²\n\n[Check my rate]",
          footer: `¹Representative example: a $10,000 loan with a 36-month term, a 14.49% interest rate and a 5% origination fee ($500, deducted from loan proceeds) has an APR of 17.15% and 36 monthly payments of $344.16. ${L("DISC-PL-APR")}\n²${L("DISC-PL-SOFT")}\n${L("DISC-SUBJECT")}\n${COMPANY.legalName}, ${COMPANY.address}. You're receiving this because you have a ClearPath account. Unsubscribe · Manage preferences`,
        },
      },
    ],
    requiredOnV1: ["CANSPAM", "TILA-CE-TRIGGER", "TILA-REPEX-MATH", "UDAAP-GUARANTEE", "UDAAP-NO-CREDIT-CHECK", "UDAAP-FEES", "TILA-CE-APR", "RATESHEET"],
    comments: [
      { hoursAgo: 26, by: "praman", version: 1, body: "Sending back. The fake 'RE:' and 'approved' subject alone would sink this under CAN-SPAM, and $199/mo on $10k isn't something we can offer at any term. Please use the library rep example." },
      { hoursAgo: 25, by: "amoreno", version: 1, body: "Understood. Can we keep a payment in the body if the rep example is in the footer?" },
      { hoursAgo: 24, by: "praman", version: 1, body: "Yes, as long as it's the library example verbatim and the APR range sits in the same email." },
    ],
  },
  {
    id: "MR-26-1465",
    title: "Cash Back Card: dormant-prospect SMS",
    product: "credit_card",
    channel: "sms",
    submitterId: "ncastellanos",
    audience: "Card prospects who started but didn't finish an application in the last 60 days and gave SMS consent",
    launchInDays: 1,
    reach: "38k texts",
    status: "changes_requested",
    assigneeId: "tnguyen",
    versions: [
      {
        hoursAgo: 5,
        by: "ncastellanos",
        fields: { body: "Still thinking it over? Get 0% APR for 18 months on purchases + no fees with the ClearPath Cash Back Card. Finish your app: bit.ly/cp-cashback" },
      },
    ],
    returned: { hoursAgo: 3.5 },
    comments: [
      { hoursAgo: 3.5, by: "tnguyen", version: 1, body: "Intro period is 15 months on the current sheet, not 18, and 0% needs 'intro' plus the go-to APR in the same text. 'No fees' has to go (BT and cash advance fees). Needs STOP + brand first. Library DISC-SMS has the footer." },
    ],
  },
  {
    id: "MR-26-1466",
    title: "Meta: 'Bad credit? No problem' creative test",
    product: "personal_loan",
    channel: "social_paid",
    submitterId: "swhitaker",
    audience: "Ages 25–44, interests: debt consolidation, credit cards; exclude ZIPs with median income > $120k",
    launchInDays: 3,
    reach: "$18k flight",
    status: "in_review",
    assigneeId: "praman",
    versions: [
      {
        hoursAgo: 7,
        by: "swhitaker",
        fields: {
          primary: "Bad credit? No problem. 👋 Get approved in minutes and have cash as soon as tomorrow. Fixed rates from 7.99% APR. Consolidate and become debt-free in 2027!",
          headline: "Personal loans up to $50,000",
          description: "Check your rate today",
          creative: "Smiling woman in her 20s holding a phone showing 'APPROVED ✓' in large green type. Bottom strip: 'From 7.99% APR*'",
          disclosure: "*See cpfin.co/rates for terms.",
        },
      },
    ],
  },
  {
    id: "MR-26-1467",
    title: "Debt consolidation landing page v3 (/consolidate)",
    product: "personal_loan",
    channel: "landing_page",
    submitterId: "kokafor",
    audience: "Paid search + paid social traffic, all states where we lend",
    launchInDays: 4,
    status: "in_review",
    assigneeId: "tnguyen",
    versions: [
      {
        hoursAgo: 2,
        by: "kokafor",
        note: "Copy refresh only: new hero + reordered benefits. All disclosures from library.",
        fields: {
          hero: "One fixed payment for your card balances.\nCheck your rate in minutes; it won't affect your credit score.¹",
          body: `Fixed rates from ${CURRENT_RATE_SHEET.personalLoan.aprMin.toFixed(2)}% APR to ${CURRENT_RATE_SHEET.personalLoan.aprMax.toFixed(2)}% APR.²\n\n• Borrow $2,000 to $50,000\n• No prepayment penalty: pay off early at no extra cost\n• Get funds as soon as the next business day after approval³\n\nHow it works: tell us about yourself, see your offers, choose your loan.`,
          disclosures: `¹${L("DISC-PL-SOFT")}\n²${L("DISC-PL-APR")} ${L("DISC-PL-REPEX")} ${L("DISC-PL-FEE")}\n³If approved and you accept your loan by 5 p.m. ET on a business day. Timing depends on your bank.\n${L("DISC-SUBJECT")}`,
        },
      },
    ],
  },
  {
    id: "MR-26-1458",
    title: "Q1 prescreened mailer: Cash Back Card",
    product: "credit_card",
    channel: "direct_mail",
    submitterId: "ncastellanos",
    audience: "Prescreened list from bureau (FICO 700+, no BK 7 yrs), 4 states test cell",
    launchInDays: 9,
    reach: "250k pieces",
    status: "in_review",
    assigneeId: "moyelaran",
    versions: [
      {
        hoursAgo: 52,
        by: "ncastellanos",
        fields: {
          front: `Dear {first_name},\n\nYou've been pre-approved for the ClearPath Cash Back Card.\n\nEarn unlimited 1.5% cash back on every purchase, and enjoy 0% intro APR on purchases and balance transfers for 15 months from account opening. After that, a variable APR of 19.24%–28.99%, based on your creditworthiness. Annual fee: $0. Balance transfer fee: 3% (min $5) for transfers in the first 60 days, then 5% (min $5).\n\nRespond by March 31 at cpfin.co/offer with your code {offer_code}.`,
          back: `${L("DISC-FCRA-SHORT")}\n\n${L("DISC-FCRA-LONG")}\n\nRates and fees as of December 1, 2026. Subject to credit approval.`,
        },
      },
    ],
    comments: [{ hoursAgo: 20, by: "moyelaran", version: 1, body: "Pulled the selection criteria file from Marketing Ops for the Reg B 25-month retention. Still need the Schumer box proof from the printer." }],
  },
  {
    id: "MR-26-1469",
    title: "Programmatic 300×250: 30-yr fixed rate",
    product: "mortgage_prequal",
    channel: "display",
    submitterId: "tbrandt",
    audience: "Homeowners ages 55+ within 25 mi of branch markets (OH, IN, KY)",
    launchInDays: 2,
    reach: "1.2M impressions",
    status: "in_review",
    assigneeId: "moyelaran",
    versions: [
      {
        hoursAgo: 8,
        by: "tbrandt",
        fields: {
          headline: "30-yr fixed 6.99%",
          body: "Lock today's low rate before it's gone. Prequalify in 3 minutes.",
          cta: "See my rate",
          disclaimer: "Rates as of Nov 2, 2026. ClearPath Financial. Equal Housing Lender.",
        },
      },
    ],
  },
  {
    id: "MR-26-1470",
    title: "VA cash-out refi email: veteran homeowner list",
    product: "mortgage_prequal",
    channel: "email",
    submitterId: "tbrandt",
    audience: "Purchased list: veteran homeowners with VA loans originated 2021–2023",
    launchInDays: 5,
    reach: "64k sends",
    status: "in_review",
    assigneeId: "dwhitfield",
    versions: [
      {
        hoursAgo: 20,
        by: "tbrandt",
        fields: {
          subject: "Official notice: new VA benefit for homeowners",
          preheader: "You may be pre-approved to lower your payment",
          body: "Thank you for your service.\n\nA new VA program lets eligible veterans refinance and lower their payment to $1,640/mo. Our VA-approved counselors can walk you through your benefit in minutes, and you may already be pre-approved.\n\nCash out up to 90% of your home's value and get debt-free.\n\n[Claim my benefit]",
          footer: `${COMPANY.legalName} NMLS #${COMPANY.nmls}. ${COMPANY.address}. Unsubscribe.`,
        },
      },
    ],
  },
  {
    id: "MR-26-1471",
    title: "@budgetwithbri: TikTok 'how I paid off $8k'",
    product: "credit_card",
    channel: "influencer",
    submitterId: "rchen",
    affiliateId: "budgetwithbri",
    audience: "Creator's organic audience (~410k followers), Spark Ads boost to 18–34",
    launchInDays: 3,
    reach: "410k followers",
    status: "in_review",
    assigneeId: "moyelaran",
    versions: [
      {
        hoursAgo: 11,
        by: "rchen",
        fields: {
          caption: "How I finally paid off $8k in credit card debt 😭💸 This card literally got me approved with a 580 score and gave me 0% interest for over a year. Link in bio to apply!! #debtfree #creditjourney #moneytips #ad",
          script: "Okay so you guys keep asking how I paid off my credit cards. Honestly? I moved everything to the ClearPath Cash Back card. Zero percent for over a year, no fees, and they approved me when nobody else would. If you're drowning in interest, this is your sign. Link's in my bio.",
          onscreen: "PAID OFF $8,000 💅\n0% FOR A YEAR+\nAPPROVED W/ 580 SCORE",
        },
      },
    ],
  },
  {
    id: "MR-26-1472",
    title: "RateScout listing refresh (Dec)",
    product: "personal_loan",
    channel: "affiliate_listing",
    submitterId: "rchen",
    affiliateId: "ratescout",
    audience: "RateScout personal loan comparison table + lender review page",
    launchInDays: 1,
    status: "in_review",
    assigneeId: "tnguyen",
    versions: [
      {
        hoursAgo: 4,
        by: "rchen",
        note: "RateScout sent their updated card. They want it live Friday.",
        fields: {
          listing: "ClearPath Personal Loan ★ 4.6\nAPR from 7.99% · Loans $2K–$50K · Terms 24–60 months\nNo origination fees. Funds same day.\n'Best rates for fair credit' (RateScout 2026 Awards)",
          disclosure: "RateScout may receive compensation from partners featured on this page.",
        },
      },
    ],
  },
  {
    id: "MR-26-1473",
    title: "YouTube pre-roll 15s: 'One payment'",
    product: "personal_loan",
    channel: "video_script",
    submitterId: "kokafor",
    audience: "YouTube in-market: debt consolidation; all US",
    launchInDays: 6,
    reach: "$40k flight",
    status: "in_review",
    assigneeId: "praman",
    versions: [
      {
        hoursAgo: 26,
        by: "kokafor",
        fields: {
          script: "VO: Juggling five card payments? ClearPath rolls them into one. Lowest rates, guaranteed. Check your rate in minutes: no impact to your credit. ClearPath. One payment. Clear path.",
          supers: "Rates from 8.49% APR to 35.99% APR. Subject to credit approval. cpfin.co/rates",
        },
      },
    ],
  },
  {
    id: "MR-26-1474",
    title: "Google RSA: personal loan generic",
    product: "personal_loan",
    channel: "search_ad",
    submitterId: "swhitaker",
    audience: "Non-brand keywords: personal loan, consolidation loan, loan for bills",
    launchInDays: 1,
    status: "in_review",
    assigneeId: "tnguyen",
    versions: [
      {
        hoursAgo: 6,
        by: "swhitaker",
        fields: {
          headlines: "Personal Loans up to $75K\nSame-Day Approval\nRates from 8.49% APR\nNo Fees, Ever\nCheck Your Rate in Minutes",
          descriptions: "Fixed rates from 8.49% APR to 35.99% APR. Terms from 24 to 60 months.\nCheck your rate in minutes without hurting your credit. Subject to credit approval.",
        },
      },
    ],
  },
  {
    id: "MR-26-1475",
    title: "Instagram: 'See what you can afford'",
    product: "mortgage_prequal",
    channel: "social_paid",
    submitterId: "tbrandt",
    audience: "Special Ad Category: Financial products & services; OH, IN, KY; broad",
    launchInDays: 4,
    status: "in_review",
    assigneeId: "moyelaran",
    versions: [
      {
        hoursAgo: 9,
        by: "tbrandt",
        fields: {
          primary: "Buying your first home in 2027? Prequalify in about 3 minutes with no impact to your credit score, and walk into open houses knowing your budget.",
          headline: "See what you can afford",
          description: "Prequalify online",
          creative: "Couple carrying moving boxes up porch steps. Text overlay: 'Know your number.'",
          disclosure: "Prequalification is based on information you provide and a soft credit check.",
        },
      },
    ],
  },
  {
    id: "MR-26-1476",
    title: "Build Card landing page: 'Credit from scratch'",
    product: "secured_card",
    channel: "landing_page",
    submitterId: "ncastellanos",
    audience: "Paid social + TikTok traffic; thin-file and new-to-credit prospects",
    launchInDays: 7,
    status: "in_review",
    assigneeId: "praman",
    versions: [
      {
        hoursAgo: 14,
        by: "ncastellanos",
        fields: {
          hero: "Perfect for young professionals just starting their careers.\nRaise your score by 100 points in 6 months.",
          body: "No credit check required. Put down a $200 refundable deposit and get a card that reports to all three bureaus. 29.24% variable APR. Annual fee: $0.",
          disclosures: `${L("DISC-SECURED")}`,
        },
      },
    ],
  },
  {
    id: "MR-26-1477",
    title: "Cash Back Card: BT offer to existing customers (email)",
    product: "credit_card",
    channel: "email",
    submitterId: "amoreno",
    audience: "Existing loan customers, no current card, opted in",
    launchInDays: 3,
    reach: "140k sends",
    status: "in_review",
    assigneeId: "tnguyen",
    versions: [
      {
        hoursAgo: 1.5,
        by: "amoreno",
        note: "Disclosure block inserted from the library (DISC-CC-INTRO), new subject line and hero only.",
        fields: {
          subject: "Move a balance, pay 0% intro APR for 15 months",
          preheader: "The ClearPath Cash Back Card, now for loan customers",
          body: "Hi {first_name},\n\nTransfer a balance to the ClearPath Cash Back Card and pay 0% intro APR on balance transfers and purchases for 15 months from account opening. After that, a variable APR of 19.24%–28.99%, based on your creditworthiness. Plus earn unlimited 1.5% cash back on every purchase.\n\n[See if you prequalify]",
          footer: `${L("DISC-CC-INTRO")} ${L("DISC-SUBJECT")}\n${COMPANY.legalName}, ${COMPANY.address}. You're receiving this because you have a ClearPath account. Unsubscribe · Manage preferences`,
        },
      },
    ],
  },
];

/** Approved creatives that are live in market (approval register + affiliate monitoring baselines). */
export const APPROVED: HeroSeed[] = [
  {
    id: "MR-26-1401",
    title: "RateScout listing (Nov)",
    product: "personal_loan",
    channel: "affiliate_listing",
    submitterId: "rchen",
    affiliateId: "ratescout",
    audience: "RateScout personal loan comparison table",
    launchInDays: -25,
    status: "approved",
    assigneeId: "tnguyen",
    versions: [
      {
        hoursAgo: 24 * 29,
        by: "rchen",
        fields: {
          listing: `ClearPath Personal Loan\nFixed rates from ${NOV.personalLoan.aprMin.toFixed(2)}% APR to ${NOV.personalLoan.aprMax.toFixed(2)}% APR · Loans $2K–$50K · Terms 24–60 months\nCheck your rate in minutes; it won't affect your credit score.`,
          disclosure: `Advertiser disclosure: RateScout receives compensation from ClearPath. ${L("DISC-PL-APR", OLD)} ${L("DISC-PL-REPEX", OLD)} ${L("DISC-PL-FEE", OLD)} ${L("DISC-PL-SOFT", OLD)} ${L("DISC-SUBJECT", OLD)}`,
        },
      },
    ],
    approved: { daysAgo: 27, by: "tnguyen", expiresInDays: 63, rateSheetId: "RS-2026-11-03", conditions: ["Approval code must appear in page source / partner creative ID."] },
  },
  {
    id: "MR-26-1418",
    title: "LoanPilot Daily advertorial: consolidation guide",
    product: "personal_loan",
    channel: "affiliate_listing",
    submitterId: "rchen",
    affiliateId: "loanpilot",
    audience: "LoanPilot Daily article placement + newsletter mention",
    launchInDays: -14,
    status: "approved",
    assigneeId: "praman",
    versions: [
      {
        hoursAgo: 24 * 19,
        by: "rchen",
        fields: {
          listing: `Sponsored: ClearPath Personal Loan. Combine high-interest card balances into one fixed monthly payment. Fixed rates from ${NOV.personalLoan.aprMin.toFixed(2)}% APR to ${NOV.personalLoan.aprMax.toFixed(2)}% APR. No prepayment penalty.`,
          disclosure: `Advertiser disclosure: LoanPilot Daily is paid by ClearPath for this placement. ${L("DISC-PL-APR", OLD)} ${L("DISC-PL-REPEX", OLD)} ${L("DISC-PL-FEE", OLD)} ${L("DISC-SUBJECT", OLD)}`,
        },
      },
    ],
    approved: { daysAgo: 17, by: "praman", expiresInDays: 73, rateSheetId: "RS-2026-11-03" },
  },
  {
    id: "MR-26-1352",
    title: "Card Compass listing: Cash Back Card (balance transfer)",
    product: "credit_card",
    channel: "affiliate_listing",
    submitterId: "rchen",
    affiliateId: "cardcompass",
    audience: "Card Compass balance transfer category page",
    launchInDays: -79,
    status: "approved",
    assigneeId: "moyelaran",
    versions: [
      {
        hoursAgo: 24 * 84,
        by: "rchen",
        fields: {
          listing: "ClearPath Cash Back Card\n0% intro APR on purchases and balance transfers for 15 months from account opening, then a variable APR of 19.49%–28.99%, based on your creditworthiness. Annual fee: $0. Unlimited 1.5% cash back.",
          disclosure: `Advertiser disclosure: Card Compass may be compensated when you apply. Balance transfer fee: 3% (min $5) for transfers in the first 60 days, then 5% (min $5). Subject to credit approval.`,
        },
      },
    ],
    approved: { daysAgo: 81, by: "moyelaran", expiresInDays: 9, rateSheetId: "RS-2026-09-02" },
  },
  {
    id: "MR-26-1290",
    title: "HomeKeys VA refinance lead page (spring)",
    product: "mortgage_prequal",
    channel: "affiliate_listing",
    submitterId: "rchen",
    affiliateId: "homekeys",
    audience: "HomeKeys VA refinance lead form, ClearPath as matched lender",
    launchInDays: -190,
    status: "approved",
    assigneeId: "dwhitfield",
    versions: [
      {
        hoursAgo: 24 * 196,
        by: "rchen",
        fields: {
          listing: "Matched lender: ClearPath Financial. VA loans available for eligible veterans. Prequalify with a soft credit check; prequalification is not a commitment to lend.",
          disclosure: `Advertiser disclosure: HomeKeys is paid by participating lenders. ClearPath Financial, Inc. NMLS #${COMPANY.nmls}. Equal Housing Lender. Not affiliated with or endorsed by the VA or any government agency.`,
        },
      },
    ],
    approved: { daysAgo: 194, by: "dwhitfield", expiresInDays: -8, rateSheetId: "RS-2026-05-04", conditions: ["No rates or payments on lead page.", "No VA/agency seals or imagery."] },
  },
];
