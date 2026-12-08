import { COMPANY, CURRENT_RATE_SHEET } from "./catalog";
import { impliedApr, monthlyPayment, round2, usd } from "./finance";
import type { Channel, ProductId, RateSheet } from "./types";

export interface LibraryItem {
  id: string;
  kind: "disclosure" | "claim";
  title: string;
  products: ProductId[] | "all";
  channels?: Channel[];
  text: string;
  usage: string;
  /** For claims: evidence on file that substantiates the claim. */
  substantiation?: string;
  owner: string;
  lastReviewed: string;
  source?: string;
}

const longDate = (iso: string) =>
  new Date(iso + "T12:00:00Z").toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });

/** Representative example derived from the rate sheet so the math always reconciles. */
export function representativeExample(rs: RateSheet = CURRENT_RATE_SHEET) {
  const principal = 10000;
  const n = 36;
  const noteRate = 14.49;
  const feePct = 5;
  const fee = (principal * feePct) / 100;
  const pmt = round2(monthlyPayment(principal, noteRate, n));
  const apr = round2(impliedApr(principal - fee, pmt, n) ?? 0);
  return {
    principal,
    n,
    noteRate,
    feePct,
    fee,
    pmt,
    apr,
    text: `Representative example: a ${usd(principal, false)} loan with a ${n}-month term, a ${noteRate.toFixed(2)}% interest rate and a ${feePct}% origination fee (${usd(fee, false)}, deducted from loan proceeds) has an APR of ${apr.toFixed(2)}% and ${n} monthly payments of ${usd(pmt)}. Rates as of ${longDate(rs.effective)}.`,
  };
}

export function mortgagePayment(rs: RateSheet = CURRENT_RATE_SHEET) {
  const p = rs.mortgage.products[0];
  return round2(monthlyPayment(p.loanAmount, p.rate, p.termYears * 12));
}

export function buildLibrary(rs: RateSheet = CURRENT_RATE_SHEET): LibraryItem[] {
  const pl = rs.personalLoan;
  const cc = rs.creditCard;
  const m = rs.mortgage.products[0];
  const rep = representativeExample(rs);
  const mPmt = mortgagePayment(rs);
  return [
    {
      id: "DISC-PL-APR",
      kind: "disclosure",
      title: "Personal loan APR range",
      products: ["personal_loan"],
      text: `Fixed rates from ${pl.aprMin.toFixed(2)}% APR to ${pl.aprMax.toFixed(2)}% APR. The lowest rate includes a ${pl.autopayDiscount.toFixed(2)}% autopay discount and is available to the most creditworthy applicants. Your rate depends on credit history, income, loan amount, loan term and other factors. Rates as of ${longDate(rs.effective)} and subject to change.`,
      usage: "Required whenever an APR, rate, or 'as low as' rate is stated. Place in the same view as the rate (not behind a link) on digital placements.",
      owner: "dwhitfield",
      lastReviewed: rs.effective,
      source: `Rate sheet ${rs.id}`,
    },
    {
      id: "DISC-PL-REPEX",
      kind: "disclosure",
      title: "Personal loan representative example",
      products: ["personal_loan"],
      text: rep.text,
      usage: "Required when the ad states a payment amount, a number of payments, a repayment period or a finance-charge amount (Reg Z trigger terms). Satisfies 'terms of repayment'.",
      owner: "dwhitfield",
      lastReviewed: rs.effective,
      source: `Rate sheet ${rs.id}; computed (APR within 1026.22 tolerance)`,
    },
    {
      id: "DISC-PL-FEE",
      kind: "disclosure",
      title: "Origination fee",
      products: ["personal_loan"],
      text: `Loans may include an origination fee of ${pl.originationFeeMin}%–${pl.originationFeeMax}% of the loan amount, deducted from loan proceeds and included in the APR.`,
      usage: "Use with any fee-related statement. Never pair with 'no fees'.",
      owner: "dwhitfield",
      lastReviewed: rs.effective,
    },
    {
      id: "DISC-PL-SOFT",
      kind: "disclosure",
      title: "Soft inquiry / credit score",
      products: ["personal_loan", "mortgage_prequal"],
      text: "Checking your rate uses a soft credit inquiry, which won't affect your credit score. If you continue with an application, we'll request your full credit report, a hard inquiry that may affect your credit score.",
      usage: "Required with any 'won't affect your credit score' statement. The claim must be scoped to checking your rate / prequalifying.",
      owner: "praman",
      lastReviewed: "2026-09-18",
    },
    {
      id: "DISC-SUBJECT",
      kind: "disclosure",
      title: "Credit approval / availability",
      products: "all",
      text: "Subject to credit approval. Terms, conditions and availability vary by state.",
      usage: "House standard for every acquisition piece.",
      owner: "dwhitfield",
      lastReviewed: "2026-06-02",
    },
    {
      id: "DISC-CC-INTRO",
      kind: "disclosure",
      title: "Cash Back Card intro APR + go-to APR",
      products: ["credit_card"],
      text: `0% intro APR on purchases and balance transfers for ${cc.introPurchaseMonths} months from account opening. After that, a variable APR of ${cc.goToAprMin.toFixed(2)}%–${cc.goToAprMax.toFixed(2)}%, based on your creditworthiness. Balance transfer fee: ${cc.btFeeIntroPct}% (min $${cc.btFeeMin}) for transfers in the first 60 days, then ${cc.btFeePct}% (min $${cc.btFeeMin}). Annual fee: $${cc.annualFee}.`,
      usage: "Required with any promotional rate (12 CFR 1026.16(g)). The word 'intro' must sit next to every listing of 0%.",
      owner: "moyelaran",
      lastReviewed: rs.effective,
      source: `Rate sheet ${rs.id}`,
    },
    {
      id: "DISC-SECURED",
      kind: "disclosure",
      title: "Build Card terms",
      products: ["secured_card"],
      text: `Variable APR of ${rs.securedCard.apr.toFixed(2)}%. Annual fee: $${rs.securedCard.annualFee}. Requires a refundable security deposit of at least $${rs.securedCard.minDeposit}, which becomes your credit line. Subject to approval; not everyone qualifies.`,
      usage: "Required whenever the Build Card's APR, deposit or fees are mentioned.",
      owner: "moyelaran",
      lastReviewed: rs.effective,
    },
    {
      id: "DISC-MTG-RATE",
      kind: "disclosure",
      title: "Mortgage rate assumptions",
      products: ["mortgage_prequal"],
      text: `Rates as of ${longDate(rs.mortgage.asOf)}. The ${m.name} rate of ${m.rate.toFixed(3)}% (${m.apr.toFixed(3)}% APR) assumes a ${usd(m.loanAmount, false)} loan, ${m.ltv}% loan-to-value, ${m.fico} credit score, a single-family primary residence and ${m.points} discount points. Principal and interest of ${usd(mPmt)} per month for ${m.termYears * 12} months does not include taxes and insurance; your actual payment will be higher. Rates change daily.`,
      usage: "Required with any mortgage rate or payment. Mortgage rate ads must be refreshed against the daily sheet (max 7 days old).",
      owner: "moyelaran",
      lastReviewed: rs.mortgage.asOf,
      source: `Rate sheet ${rs.id}`,
    },
    {
      id: "DISC-MTG-FOOTER",
      kind: "disclosure",
      title: "Mortgage licensing footer",
      products: ["mortgage_prequal"],
      text: `${COMPANY.legalName} NMLS #${COMPANY.nmls} (nmlsconsumeraccess.org). Equal Housing Lender. Prequalification is an estimate based on information you provide and a soft credit check; it is not a loan approval or a commitment to lend.`,
      usage: "Required on every mortgage piece, including social and display (link-out allowed only where space is under 30 characters).",
      owner: "jkessler",
      lastReviewed: "2026-08-11",
    },
    {
      id: "DISC-EMAIL-FOOTER",
      kind: "disclosure",
      title: "CAN-SPAM email footer",
      products: "all",
      channels: ["email"],
      text: `${COMPANY.legalName}, ${COMPANY.address}. You're receiving this email because you have a ClearPath account or asked to hear from us. Unsubscribe · Manage email preferences`,
      usage: "Every commercial email: valid physical postal address + working opt-out honored within 10 business days.",
      owner: "praman",
      lastReviewed: "2026-03-30",
    },
    {
      id: "DISC-SMS",
      kind: "disclosure",
      title: "SMS program footer",
      products: "all",
      channels: ["sms"],
      text: "ClearPath: [message]. Msg & data rates may apply. Msg freq varies. Reply STOP to opt out, HELP for help.",
      usage: "Brand name first; STOP language in every marketing text. Send only to numbers with prior express written consent, 8am–9pm recipient local time.",
      owner: "praman",
      lastReviewed: "2026-05-14",
    },
    {
      id: "DISC-FCRA-SHORT",
      kind: "disclosure",
      title: "Prescreen short notice (front)",
      products: ["credit_card", "secured_card", "personal_loan"],
      channels: ["direct_mail", "email"],
      text: 'You can choose to stop receiving "prescreened" offers of credit from this and other companies by calling toll-free 1-888-567-8688. See PRESCREEN & OPT-OUT NOTICE on the back of this letter for more information about prescreened offers.',
      usage: "Required on the first page of any prescreened (firm) offer. Must be larger than the principal text and distinct from other text.",
      owner: "jkessler",
      lastReviewed: "2026-02-20",
      source: "12 CFR 1022.54; Appendix D to Part 1022 (model notice)",
    },
    {
      id: "DISC-FCRA-LONG",
      kind: "disclosure",
      title: "Prescreen long notice (reverse)",
      products: ["credit_card", "secured_card", "personal_loan"],
      channels: ["direct_mail", "email"],
      text: 'PRESCREEN & OPT-OUT NOTICE: This "prescreened" offer of credit is based on information in your credit report indicating that you meet certain criteria. This offer is not guaranteed if you do not meet our criteria. If you do not want to receive prescreened offers of credit from this and other companies, call the consumer reporting agencies toll-free, 1-888-567-8688; or visit www.optoutprescreen.com.',
      usage: "Required with the short notice on every prescreened offer.",
      owner: "jkessler",
      lastReviewed: "2026-02-20",
      source: "12 CFR 1022.54; Appendix D to Part 1022 (model notice)",
    },
    {
      id: "DISC-ENDORSE",
      kind: "disclosure",
      title: "Creator / affiliate material connection",
      products: "all",
      channels: ["influencer", "affiliate_listing"],
      text: "#ad Paid partnership with ClearPath Financial.",
      usage: "Every creator post and paid placement. First words of the caption, on screen for video, and said aloud in the first seconds. Not in the bio, comments, or behind \"more\".",
      owner: "rchen",
      lastReviewed: "2026-07-01",
      source: "16 CFR 255.5 (FTC Endorsement Guides)",
    },
    // Pre-cleared claims (substantiated)
    {
      id: "CLAIM-RATE-MINUTES",
      kind: "claim",
      title: "Check your rate in minutes",
      products: ["personal_loan"],
      text: "Check your rate in minutes. It won't affect your credit score.¹",
      usage: "Footnote ¹ must resolve to DISC-PL-SOFT.",
      substantiation: "Q3 2026 funnel: median time from start to rate display 3m 41s (n = 182,450).",
      owner: "dwhitfield",
      lastReviewed: "2026-10-06",
    },
    {
      id: "CLAIM-NEXT-DAY",
      kind: "claim",
      title: "Funding as soon as next business day",
      products: ["personal_loan"],
      text: "Get funds as soon as the next business day after approval.²",
      usage: "Footnote ²: 'If approved and you accept your loan by 5 p.m. ET on a business day. Timing depends on your bank.'",
      substantiation: "Ops SLA report Oct 2026: 81% of accepted loans funded T+1.",
      owner: "dwhitfield",
      lastReviewed: "2026-11-12",
    },
    {
      id: "CLAIM-NO-PREPAY",
      kind: "claim",
      title: "No prepayment penalty",
      products: ["personal_loan"],
      text: "No prepayment penalty: pay off your loan early at no extra cost.",
      usage: "Accurate per note terms. Do not shorten to 'no fees'.",
      substantiation: "Promissory note v7, section 4.",
      owner: "praman",
      lastReviewed: "2026-04-03",
    },
    {
      id: "CLAIM-CASHBACK",
      kind: "claim",
      title: "Unlimited 1.5% cash back",
      products: ["credit_card"],
      text: `Earn unlimited ${cc.cashBackPct}% cash back on every purchase.`,
      usage: "Rewards terms link required on digital placements.",
      substantiation: "Rewards program terms v3 (no caps, no categories).",
      owner: "moyelaran",
      lastReviewed: "2026-09-22",
    },
    {
      id: "CLAIM-BUILD",
      kind: "claim",
      title: "Build credit with responsible use",
      products: ["secured_card"],
      text: "Help build your credit with responsible use. We report to all three major credit bureaus.",
      usage: "Never promise score increases or a specific score.",
      substantiation: "Bureau furnishing agreements (Experian, Equifax, TransUnion).",
      owner: "moyelaran",
      lastReviewed: "2026-08-28",
    },
  ];
}

export const LIBRARY = buildLibrary();

export function libraryItem(id?: string) {
  return LIBRARY.find((l) => l.id === id);
}
