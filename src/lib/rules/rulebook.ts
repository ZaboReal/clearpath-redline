import type { Channel, ProductId, Severity } from "../types";

export type RuleFamily =
  | "Truth in Lending (Reg Z)"
  | "UDAAP / FTC Act §5"
  | "Mortgage advertising (Reg N / Reg Z)"
  | "FCRA prescreen"
  | "Fair lending (ECOA / Reg B)"
  | "CAN-SPAM"
  | "TCPA / CTIA"
  | "FTC Endorsement Guides"
  | "Rate sheet"
  | "ClearPath policy";

export interface Rule {
  id: string;
  family: RuleFamily;
  title: string;
  severity: Severity;
  citation: string;
  url: string;
  /** What the rule requires, in a reviewer's words. */
  requirement: string;
  products: ProductId[] | "all";
  channels: Channel[] | "all";
  /** "rule" = deterministic check in engine.ts; "ai" = only the model can catch it (net impression etc.) */
  detection: "rule" | "ai" | "both";
  /** Real enforcement actions / exam findings that make this rule concrete. */
  precedents?: { name: string; year: number; url: string; summary: string }[];
}

const P = {
  lendingClub: { name: "FTC v. LendingClub", year: 2021, url: "https://www.ftc.gov/news-events/news/press-releases/2021/07/lendingclub-agrees-pay-18-million-settle-ftc-charges", summary: "$18M. Advertised 'no hidden fees' while deducting origination fees from loan proceeds." },
  creditKarma: { name: "FTC v. Credit Karma", year: 2022, url: "https://www.ftc.gov/news-events/news/press-releases/2022/09/ftc-takes-action-stop-credit-karma-tricking-consumers-allegedly-false-pre-approved-credit-offers", summary: "$3M. 'Pre-approved' offers where roughly a third of applicants were denied; A/B tests showed the word drove clicks." },
  vaSweep: { name: "CFPB VA-mailer sweep (incl. ClearPath Lending)", year: 2020, url: "https://www.consumerfinance.gov/about-us/newsroom/cfpb-settles-eighth-mortgage-company-deceptive-loan-advertisements-servicemembers-veterans/", summary: "Eight mortgage lenders. Mailers implied VA affiliation, called ARMs 'fixed', advertised unavailable rates and omitted Reg Z terms." },
  fedExam: { name: "Federal Reserve exam findings (Consumer Compliance Outlook)", year: 2021, url: "https://www.consumercomplianceoutlook.org/articles/2021/first-issue-2021/understanding-regulation-zs-advertising-requirements", summary: "Common Reg Z ad violations: rate more prominent than APR, web pages with rates but no APR, disclosures buried in footnotes, terms not actually available." },
  t3leads: { name: "CFPB v. T3Leads", year: 2020, url: "https://www.consumerfinance.gov/about-us/newsroom/cfpb-takes-action-against-lead-aggregators-for-online-trafficking-of-personal-information/", summary: "Lead aggregator: lenders are accountable for how third parties market and sell their credit." },
  sovereign: { name: "CFPB v. Sovereign Lending Group / Prime Choice Funding", year: 2020, url: "https://www.consumerfinance.gov/enforcement/actions/sovereign-lending-group-inc/", summary: "$460K / $645K. VA mailers called ARMs 'fixed', told consumers they were 'prequalified' when they weren't, and used the current lender's name." },
  flagship: { name: "CFPB v. Flagship Financial Group", year: 2015, url: "https://files.consumerfinance.gov/f/documents/201502_cfpb_consent-order_flagship-financial-group.pdf", summary: "$225K. Government look-alike mailers headed 'PURSUANT TO THE FEDERAL HOUSING ADMINISTRATION' and signed by a 'Benefits Department'." },
  rmk: { name: "CFPB v. RMK Financial (Majestic Home Loan)", year: 2023, url: "https://files.consumerfinance.gov/f/documents/cfpb_rmk-financial-corp-majestic-home-loan-mhl_consent-order_2023-02.pdf", summary: "$1M and a mortgage-lending ban for repeat VA-seal mailers, simple rates more prominent than APR, and payments that excluded taxes and insurance." },
  careCredit: { name: "CFPB v. GE CareCredit", year: 2013, url: "https://www.consumerfinance.gov/about-us/newsroom/cfpb-orders-ge-carecredit-to-refund-34-1-million-for-deceptive-health-care-credit-card-enrollment/", summary: "Up to $34.1M refunds. 'No interest' marketing for what was deferred interest at 26.99%." },
  brigit: { name: "FTC v. Brigit", year: 2023, url: "https://www.ftc.gov/news-events/news/press-releases/2023/11/ftc-action-leads-18-million-refunds-brigit-consumers-harmed-deceptive-promises-about-cash-advances", summary: "$18M. 'Instant' advances 'up to $250' few received; 'no hidden fees' despite express and subscription fees." },
  lendUp: { name: "CFPB v. LendUp", year: 2016, url: "https://www.consumerfinance.gov/about-us/newsroom/lendup-enforcement-action/", summary: "$3.6M. Advertised that borrowers would build credit and climb to cheaper loans; most didn't." },
  townstone: { name: "CFPB v. Townstone Financial", year: 2024, url: "https://www.consumerfinance.gov/enforcement/actions/townstone-financial-inc-and-barry-sturner/", summary: "7th Cir. held ECOA reaches prospective applicants; statements on a lender's radio show discouraged applicants from majority-Black neighborhoods." },
  serviceFirst: { name: "CFPB v. Service 1st Mortgage", year: 2020, url: "https://www.consumerfinance.gov/enforcement/actions/service-1st-mortgage-inc/", summary: "$230K. Teaser rates shown as permanent, a fake 'Economic Stimulus Program will end soon', 'skip two payments' without saying they're added to the balance." },
  performline: { name: "PerformLine benchmark", year: 2026, url: "https://performline.com/blog-post/marketing-compliance-violations-found-online/", summary: "Most flagged risk for 25 banks sat on affiliate and comparison pages; intro APR without the go-to rate was a top example." },
};

const ECFR = (part: string, sec: string) => `https://www.ecfr.gov/current/title-12/part-${part}/section-${part}.${sec}`;

export const RULES: Rule[] = [
  // ── Reg Z: closed-end (personal loans, mortgages) ───────────────────────────
  {
    id: "TILA-CE-APR",
    family: "Truth in Lending (Reg Z)",
    title: "Rate must be stated as an APR",
    severity: "blocker",
    citation: "12 CFR 1026.24(c)",
    url: ECFR("1026", "24"),
    requirement:
      'If a closed-end ad states a rate of finance charge, it must state the rate as an "annual percentage rate" (or "APR"). A simple interest rate may accompany the APR but may not be more conspicuous than it.',
    products: ["personal_loan", "mortgage_prequal"],
    channels: "all",
    detection: "rule",
    precedents: [P.fedExam],
  },
  {
    id: "TILA-CE-TRIGGER",
    family: "Truth in Lending (Reg Z)",
    title: "Trigger term without required disclosures",
    severity: "blocker",
    citation: "12 CFR 1026.24(d)",
    url: ECFR("1026", "24"),
    requirement:
      "Stating a payment amount, number of payments / repayment period, down payment, or finance-charge amount triggers disclosure of the APR, the terms of repayment (a representative example), and the down payment where applicable.",
    products: ["personal_loan", "mortgage_prequal"],
    channels: "all",
    detection: "rule",
    precedents: [P.fedExam, P.vaSweep],
  },
  {
    id: "TILA-REPEX-MATH",
    family: "Truth in Lending (Reg Z)",
    title: "Representative example does not reconcile",
    severity: "blocker",
    citation: "12 CFR 1026.22(a)(2); 1026.24(d)",
    url: ECFR("1026", "22"),
    requirement:
      "Amount, term, payment, fee and APR in an example must be mathematically consistent; the stated APR must be within 1/8 of a percentage point of the APR the payments actually produce, and the payment must be achievable on the current rate sheet.",
    products: ["personal_loan"],
    channels: "all",
    detection: "rule",
  },
  // ── Reg Z: open-end (credit cards) ──────────────────────────────────────────
  {
    id: "TILA-OE-PROMO",
    family: "Truth in Lending (Reg Z)",
    title: "Promotional rate requirements",
    severity: "blocker",
    citation: "12 CFR 1026.16(g)",
    url: ECFR("1026", "16"),
    requirement:
      'Each listing of a promotional rate must use "introductory" or "intro" in immediate proximity. Near the first listing, the ad must state when the promotional period ends and the APR that applies afterward.',
    products: ["credit_card"],
    channels: "all",
    detection: "rule",
    precedents: [P.performline, P.careCredit],
  },
  {
    id: "TILA-OE-TRIGGER",
    family: "Truth in Lending (Reg Z)",
    title: "Card terms stated without required disclosures",
    severity: "major",
    citation: "12 CFR 1026.16(b)",
    url: ECFR("1026", "16"),
    requirement:
      "If an open-end ad states a rate or fee term, it must also state any periodic rate as an APR (and that it is variable), any annual or membership fee, and any minimum, transaction or similar finance-charge fee.",
    products: ["credit_card", "secured_card"],
    channels: "all",
    detection: "rule",
  },
  {
    id: "TILA-OE-FIXED",
    family: "Truth in Lending (Reg Z)",
    title: '"Fixed" used for a variable APR',
    severity: "major",
    citation: "12 CFR 1026.16(f)",
    url: ECFR("1026", "16"),
    requirement: 'An open-end ad may not call an APR "fixed" unless it states the period it is fixed, or it cannot increase for any reason.',
    products: ["credit_card", "secured_card"],
    channels: "all",
    detection: "rule",
  },
  // ── Mortgage ────────────────────────────────────────────────────────────────
  {
    id: "MTG-GOV",
    family: "Mortgage advertising (Reg N / Reg Z)",
    title: "Implied government affiliation",
    severity: "blocker",
    citation: "12 CFR 1014.3(n); 1026.24(i)(3); 16 CFR 461",
    url: ECFR("1014", "3"),
    requirement:
      "Mortgage ads may not misrepresent an association with a government entity or program (including look-alike seals, notice formats and 'Benefits Department' framing), or call a loan a 'government loan program' unless it actually is FHA/VA/USDA-backed. 'VA loans available' is fine; 'new VA benefit' is not.",
    products: ["mortgage_prequal"],
    channels: "all",
    detection: "both",
    precedents: [P.vaSweep, P.flagship, P.rmk],
  },
  {
    id: "MTG-PAYMENT-TI",
    family: "Mortgage advertising (Reg N / Reg Z)",
    title: "Payment stated without taxes & insurance caveat",
    severity: "major",
    citation: "12 CFR 1026.24(f)(3)(ii)",
    url: ECFR("1026", "24"),
    requirement:
      "A mortgage ad stating a payment must say the payment does not include taxes and insurance and the actual obligation will be greater.",
    products: ["mortgage_prequal"],
    channels: "all",
    detection: "rule",
  },
  {
    id: "MTG-MISREP",
    family: "Mortgage advertising (Reg N / Reg Z)",
    title: "Prohibited mortgage representation",
    severity: "blocker",
    citation: "12 CFR 1014.3(g), (o), (q), (s); 1026.24(i)(1), (4), (6)",
    url: ECFR("1014", "3"),
    requirement:
      'Ads may not misrepresent the likelihood of getting credit (false "pre-approved" / "prequalified"), use "fixed" for a rate that can change, use "counselor" for a for-profit lender, or use the consumer\'s current lender\'s name without equal-prominence ClearPath branding and a not-affiliated statement.',
    products: ["mortgage_prequal"],
    channels: "all",
    detection: "both",
    precedents: [P.sovereign, P.vaSweep],
  },
  {
    id: "MTG-NMLS-EHL",
    family: "Mortgage advertising (Reg N / Reg Z)",
    title: "NMLS ID / Equal Housing statement missing",
    severity: "major",
    citation: "SAFE Act / state licensing rules; 24 CFR 100.75; ClearPath policy MKT-07",
    url: "https://www.ecfr.gov/current/title-24/subtitle-B/chapter-I/subchapter-A/part-100/subpart-B/section-100.75",
    requirement: "Every mortgage piece carries the company NMLS ID and the Equal Housing Lender statement or logo.",
    products: ["mortgage_prequal"],
    channels: "all",
    detection: "rule",
  },
  // ── FCRA ────────────────────────────────────────────────────────────────────
  {
    id: "FCRA-PRESCREEN",
    family: "FCRA prescreen",
    title: "Prescreen language / opt-out notice",
    severity: "blocker",
    citation: "15 U.S.C. 1681m(d); 12 CFR 1022.54",
    url: ECFR("1022", "54"),
    requirement:
      '"Pre-approved" or "selected" language is reserved for prescreened firm offers, which must carry the short-form opt-out notice on the first page and the long-form "PRESCREEN & OPT-OUT NOTICE".',
    products: "all",
    channels: "all",
    detection: "rule",
    precedents: [P.creditKarma],
  },
  // ── UDAAP / FTC Act ─────────────────────────────────────────────────────────
  {
    id: "UDAAP-GUARANTEE",
    family: "UDAAP / FTC Act §5",
    title: "Guaranteed or certain approval",
    severity: "blocker",
    citation: "12 U.S.C. 5531, 5536; 15 U.S.C. 45",
    url: "https://www.consumerfinance.gov/compliance/supervision-examinations/unfair-deceptive-or-abusive-acts-or-practices-udaaps-examination-procedures/",
    requirement: "Credit is underwritten. Claims that approval is guaranteed, universal, or not credit-based are deceptive.",
    products: "all",
    channels: "all",
    detection: "rule",
    precedents: [{ name: "FTC consumer guidance on advance-fee loans", year: 2023, url: "https://consumer.ftc.gov/articles/what-know-about-advance-fee-loans", summary: "Legitimate lenders don't guarantee approval before you apply. Guarantee language is a hallmark the FTC tells consumers to avoid." }],
  },
  {
    id: "UDAAP-NO-CREDIT-CHECK",
    family: "UDAAP / FTC Act §5",
    title: '"No credit check" claim',
    severity: "blocker",
    citation: "12 U.S.C. 5531, 5536",
    url: "https://www.consumerfinance.gov/compliance/supervision-examinations/unfair-deceptive-or-abusive-acts-or-practices-udaaps-examination-procedures/",
    requirement: "ClearPath pulls credit on every application (soft pull to quote, hard pull to originate). 'No credit check' is false.",
    products: "all",
    channels: "all",
    detection: "rule",
  },
  {
    id: "UDAAP-APPROVAL-SPEED",
    family: "UDAAP / FTC Act §5",
    title: "Approval-speed or credit-tolerance claim",
    severity: "major",
    citation: "12 U.S.C. 5531, 5536; FTC Policy Statement on Deception",
    url: "https://www.ftc.gov/legal-library/browse/ftc-policy-statement-deception",
    requirement:
      "'Instant approval', 'approved in minutes', 'bad credit OK' imply approval is likely or immediate. Say 'get a decision' and substantiate timing; never imply credit quality doesn't matter.",
    products: "all",
    channels: "all",
    detection: "rule",
    precedents: [P.brigit],
  },
  {
    id: "UDAAP-SUPERLATIVE",
    family: "UDAAP / FTC Act §5",
    title: "Unsubstantiated superlative or comparison",
    severity: "major",
    citation: "15 U.S.C. 45; FTC Policy Statement Regarding Advertising Substantiation",
    url: "https://www.ftc.gov/legal-library/browse/ftc-policy-statement-regarding-advertising-substantiation",
    requirement: "'Lowest rates', 'best', '#1' and comparative savings claims need a reasonable basis on file before the ad runs.",
    products: "all",
    channels: "all",
    detection: "rule",
    precedents: [P.t3leads],
  },
  {
    id: "UDAAP-FEES",
    family: "UDAAP / FTC Act §5",
    title: "Fee claim contradicts pricing",
    severity: "blocker",
    citation: "12 U.S.C. 5531, 5536",
    url: "https://www.consumerfinance.gov/compliance/supervision-examinations/unfair-deceptive-or-abusive-acts-or-practices-udaaps-examination-procedures/",
    requirement: "Personal loans carry a 0–8% origination fee and cards carry transaction fees. 'No fees' / 'fee-free' claims are false.",
    products: "all",
    channels: "all",
    detection: "rule",
    precedents: [P.lendingClub, P.brigit],
  },
  {
    id: "UDAAP-CREDIT-SCORE",
    family: "UDAAP / FTC Act §5",
    title: "Credit-score impact claim not scoped",
    severity: "major",
    citation: "12 U.S.C. 5531, 5536; FCRA 15 U.S.C. 1681b",
    url: "https://www.consumerfinance.gov/compliance/supervision-examinations/unfair-deceptive-or-abusive-acts-or-practices-udaaps-examination-procedures/",
    requirement:
      "'Won't affect your credit score' is true only for checking a rate (soft inquiry). It must be scoped to that step and paired with the hard-inquiry caveat.",
    products: "all",
    channels: "all",
    detection: "rule",
  },
  {
    id: "UDAAP-CREDIT-REPAIR",
    family: "UDAAP / FTC Act §5",
    title: "Credit-score improvement promise",
    severity: "major",
    citation: "Credit Repair Organizations Act, 15 U.S.C. 1679b; 12 U.S.C. 5536",
    url: "https://www.ftc.gov/legal-library/browse/statutes/credit-repair-organizations-act",
    requirement: "Do not promise a score increase, a specific score, or 'fixing' credit. 'Help build credit with responsible use' is the approved claim.",
    products: "all",
    channels: "all",
    detection: "rule",
    precedents: [P.lendUp],
  },
  {
    id: "UDAAP-SAVINGS",
    family: "UDAAP / FTC Act §5",
    title: "Savings / payment-reduction claim",
    severity: "major",
    citation: "15 U.S.C. 45; 12 CFR 1014.3(h) and 1026.24(i)(2) for mortgages",
    url: "https://www.ftc.gov/legal-library/browse/ftc-policy-statement-regarding-advertising-substantiation",
    requirement: "Savings or payment-reduction claims need the assumptions stated next to the claim and a substantiation file. For mortgages, comparing to a rate or payment that lasts only part of the term is prohibited without the full-term disclosures.",
    products: "all",
    channels: "all",
    detection: "rule",
    precedents: [P.serviceFirst],
  },
  {
    id: "UDAAP-DEBT-FREE",
    family: "UDAAP / FTC Act §5",
    title: "Debt-elimination claim",
    severity: "major",
    citation: "12 U.S.C. 5536; 12 CFR 1026.24(i)(5) and 1014.3(m) for home-secured credit",
    url: ECFR("1026", "24"),
    requirement: "A consolidation loan replaces debt; it doesn't eliminate it. 'Debt-free' / 'wipe out debt' misstate the product.",
    products: "all",
    channels: "all",
    detection: "rule",
  },
  {
    id: "UDAAP-TESTIMONIAL",
    family: "FTC Endorsement Guides",
    title: "Atypical results in testimonial",
    severity: "major",
    citation: "16 CFR 255.2",
    url: "https://www.ecfr.gov/current/title-16/chapter-I/subchapter-B/part-255",
    requirement:
      "Endorsements conveying a specific approval, score or outcome imply it is typical. Without substantiation of typical results the claim is deceptive.",
    products: "all",
    channels: "all",
    detection: "both",
  },
  {
    id: "UDAAP-URGENCY",
    family: "UDAAP / FTC Act §5",
    title: "Urgency / scarcity claim",
    severity: "advisory",
    citation: "15 U.S.C. 45; FTC Policy Statement on Deception",
    url: "https://www.ftc.gov/legal-library/browse/ftc-policy-statement-deception",
    requirement: "Deadlines and scarcity must be real. Attach the offer end date and keep evidence.",
    products: "all",
    channels: "all",
    detection: "rule",
  },
  {
    id: "UDAAP-FREE",
    family: "UDAAP / FTC Act §5",
    title: '"Free" claim',
    severity: "advisory",
    citation: '16 CFR 251 (FTC Guide Concerning Use of the Word "Free")',
    url: "https://www.ecfr.gov/current/title-16/chapter-I/subchapter-B/part-251",
    requirement: '"Free" must be unconditional, or the conditions must appear clearly next to the word.',
    products: "all",
    channels: "all",
    detection: "rule",
  },
  {
    id: "UDAAP-NET-IMPRESSION",
    family: "UDAAP / FTC Act §5",
    title: "Misleading net impression",
    severity: "major",
    citation: "12 U.S.C. 5531, 5536; FTC Policy Statement on Deception",
    url: "https://www.ftc.gov/legal-library/browse/ftc-policy-statement-deception",
    requirement:
      "Judged from the reasonable consumer's overall impression: disclosures that contradict or are buried relative to the headline claim, implied claims, imagery, and placement count.",
    products: "all",
    channels: "all",
    detection: "ai",
  },
  // ── Fair lending ────────────────────────────────────────────────────────────
  {
    id: "REGB-DISCOURAGE",
    family: "Fair lending (ECOA / Reg B)",
    title: "Possible discouragement on a prohibited basis",
    severity: "major",
    citation: "12 CFR 1002.4(b); 42 U.S.C. 3604(c) / 24 CFR 100.75 (mortgage)",
    url: ECFR("1002", "4"),
    requirement:
      "No oral, written or visual statement (words, photos, symbols, video) that would cause a reasonable person to believe ClearPath would deny credit or offer worse terms on a prohibited basis: age, sex, marital status, race, national origin, religion, or receipt of public assistance. Encouraging a group to apply is fine; implying others needn't is not. As amended effective Jul 21, 2026 (challenged in NFHA v. CFPB). Routed to Fair Lending Counsel.",
    products: "all",
    channels: "all",
    detection: "both",
    precedents: [P.townstone],
  },
  {
    id: "REGB-TARGETING",
    family: "Fair lending (ECOA / Reg B)",
    title: "Audience targeting on protected characteristics",
    severity: "major",
    citation: "24 CFR 100.75(c)(3) (mortgage); state fair-lending law; Meta / Google financial-products ad policies; ClearPath policy FL-03",
    url: "https://www.ecfr.gov/current/title-24/subtitle-B/chapter-I/subchapter-A/part-100/subpart-B/section-100.75",
    requirement:
      "Credit ads are not targeted by age, sex or ZIP-level geography and run under the platform's financial-products special ad category. The Jul 2026 Reg B amendments dropped targeting as a federal discouragement theory, but the Fair Housing Act (mortgage), state law and platform policy still reach it, so house policy FL-03 keeps the ban.",
    products: "all",
    channels: ["social_paid", "display", "influencer", "search_ad"],
    detection: "rule",
  },
  // ── Channel rules ───────────────────────────────────────────────────────────
  {
    id: "CANSPAM",
    family: "CAN-SPAM",
    title: "Commercial email requirements",
    severity: "blocker",
    citation: "15 U.S.C. 7704(a); 16 CFR 316.5",
    url: "https://www.ecfr.gov/current/title-16/chapter-I/subchapter-C/part-316",
    requirement:
      "Every commercial email needs a valid physical postal address, a working opt-out, and a non-deceptive subject line (no fake 'RE:'/'FW:' or implied existing relationship).",
    products: "all",
    channels: ["email"],
    detection: "rule",
  },
  {
    id: "TCPA-SMS",
    family: "TCPA / CTIA",
    title: "Marketing text requirements",
    severity: "blocker",
    citation: "47 U.S.C. 227; 47 CFR 64.1200; CTIA Messaging Principles",
    url: "https://www.ecfr.gov/current/title-47/chapter-I/subchapter-B/part-64/subpart-L/section-64.1200",
    requirement:
      "Brand identified up front, opt-out instructions (STOP) in every marketing text, rates disclosure, sent only with prior express written consent, 8am–9pm recipient-local (stricter in FL/OK/MD). Opt-outs by any standard keyword honored within 10 business days (FCC 26-67, eff. Nov 25, 2026).",
    products: "all",
    channels: ["sms"],
    detection: "rule",
  },
  {
    id: "FTC-ENDORSE",
    family: "FTC Endorsement Guides",
    title: "Material connection not disclosed up front",
    severity: "blocker",
    citation: "16 CFR 255.5",
    url: "https://www.ecfr.gov/current/title-16/chapter-I/subchapter-B/part-255",
    requirement:
      "Creators and affiliates paid by ClearPath must disclose it clearly and up front: first line of caption, on screen, and spoken in video.",
    products: "all",
    channels: ["influencer", "affiliate_listing"],
    detection: "rule",
    precedents: [{ name: "FTC Endorsement Guides revision", year: 2023, url: "https://www.federalregister.gov/documents/2023/07/26/2023-14795/guides-concerning-the-use-of-endorsements-and-testimonials-in-advertising", summary: "Affiliate links are material connections. Disclosures must be unavoidable, not behind 'more', and in the same medium as the claim." }],
  },
  // ── Rate sheet & house policy ───────────────────────────────────────────────
  {
    id: "RATESHEET",
    family: "Rate sheet",
    title: "Advertised terms don't match the current rate sheet",
    severity: "blocker",
    citation: "12 CFR 1026.24(a), 1026.16(a) (terms actually available); ClearPath pricing policy",
    url: ECFR("1026", "24"),
    requirement:
      "Every advertised APR, intro period, fee, amount and term must be available on the rate sheet in effect when the ad runs.",
    products: "all",
    channels: "all",
    detection: "rule",
    precedents: [P.vaSweep, P.fedExam, P.performline],
  },
  {
    id: "POLICY-RATE-DATE",
    family: "ClearPath policy",
    title: "Rates shown without an 'as of' date",
    severity: "minor",
    citation: "ClearPath policy MKT-04",
    url: "",
    requirement: "Any ad stating an APR or mortgage rate shows the rate-sheet date. Mortgage rates older than 7 days must be refreshed.",
    products: "all",
    channels: "all",
    detection: "rule",
  },
  {
    id: "POLICY-FOOTNOTE",
    family: "ClearPath policy",
    title: "Footnote marker without footnote",
    severity: "minor",
    citation: "ClearPath policy MKT-02",
    url: "",
    requirement: "Every *, †, ¹, ² marker resolves to footnote text within the same asset.",
    products: "all",
    channels: "all",
    detection: "rule",
  },
  {
    id: "POLICY-SUBJECT-TO",
    family: "ClearPath policy",
    title: "Missing 'subject to credit approval'",
    severity: "advisory",
    citation: "ClearPath policy MKT-01",
    url: "",
    requirement: "Acquisition pieces state that credit is subject to approval.",
    products: "all",
    channels: ["email", "landing_page", "direct_mail", "video_script", "radio_script", "affiliate_listing"],
    detection: "rule",
  },
];

export const RULE_BY_ID: Record<string, Rule> = Object.fromEntries(RULES.map((r) => [r.id, r]));

export const SEVERITY_ORDER: Record<Severity, number> = { blocker: 0, major: 1, minor: 2, advisory: 3 };
