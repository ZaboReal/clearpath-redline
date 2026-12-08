// Simulated third-party pages. They live on this app's domain so the scanner can fetch
// them over plain HTTP like any partner URL. Each has drifted from the approved copy in
// a way compliance teams actually see on affiliate sites:
//   RateScout: copy untouched, but pricing moved (Dec 1 rate sheet) so it's now inaccurate.
//   LoanPilot: partner "punched up" the copy and trimmed the disclosures.
//   Card Compass: partner swapped in its own creative and dropped the go-to APR.
//   HomeKeys: approval expired; page now pitches a "new VA benefit" with a teaser rate.

import { rateSheetById } from "../catalog";
import { buildLibrary } from "../library";

const NOV = rateSheetById("RS-2026-11-03");
const NOV_LIB = buildLibrary(NOV);

export interface CompetitorOffer {
  name: string;
  apr: string;
  detail: string;
  rating: string;
}

export interface PartnerPage {
  partner: string;
  slug: string;
  brand: { name: string; color: string; tagline: string };
  title: string;
  dek: string;
  byline: string;
  updated: string;
  /** ClearPath placement as rendered on the partner site. */
  clearpath: { badge?: string; headline: string; lines: string[]; disclosure: string; cta: string; approvalCode?: string; imageAlt?: string };
  others: CompetitorOffer[];
  footer: string;
}

export const PARTNER_PAGES: PartnerPage[] = [
  {
    partner: "ratescout",
    slug: "personal-loans",
    brand: { name: "RateScout", color: "#0f6b5c", tagline: "Compare rates. Keep more." },
    title: "Compare personal loan rates: December 2026",
    dek: "We compared 30+ lenders on APR, fees and funding speed. Rates below are from lenders that pay us; see our advertiser disclosure.",
    byline: "RateScout editorial team",
    updated: "Updated Dec 2, 2026",
    clearpath: {
      badge: "Featured",
      headline: "ClearPath Personal Loan",
      // Verbatim the copy approved in MR-26-1401 (built from the Nov 3 library), so the only problem is the rate sheet moving under it.
      lines: [`Fixed rates from ${NOV.personalLoan.aprMin.toFixed(2)}% APR to ${NOV.personalLoan.aprMax.toFixed(2)}% APR · Loans $2K–$50K · Terms 24–60 months`, "Check your rate in minutes; it won't affect your credit score."],
      disclosure: `Advertiser disclosure: RateScout receives compensation from ClearPath. ${["DISC-PL-APR", "DISC-PL-REPEX", "DISC-PL-FEE", "DISC-PL-SOFT", "DISC-SUBJECT"].map((id) => NOV_LIB.find((x) => x.id === id)!.text).join(" ")}`,
      cta: "Check rate",
      approvalCode: "CP-26-1401-A1",
    },
    others: [
      { name: "Northwind Lending", apr: "8.99%–29.99% APR", detail: "$5K–$40K · 36–72 mo · 0–6% origination fee", rating: "4.6" },
      { name: "Summit Personal Loans", apr: "9.49%–35.99% APR", detail: "$1K–$50K · 24–60 mo · no origination fee", rating: "4.4" },
      { name: "Bluefin Bank", apr: "10.24%–24.99% APR", detail: "$3K–$35K · 12–60 mo · members only", rating: "4.3" },
    ],
    footer: "RateScout is a comparison site, not a lender. Offers shown are from companies that compensate us, which may affect placement. © 2026 RateScout Media LLC.",
  },
  {
    partner: "loanpilot",
    slug: "best-debt-consolidation-loans",
    brand: { name: "LoanPilot Daily", color: "#1d3b8f", tagline: "Money news, minus the noise" },
    title: "The 5 best debt consolidation loans for December 2026",
    dek: "Holiday balances piling up? These lenders can roll card debt into one fixed payment. We may earn a commission when you apply.",
    byline: "By Jenna Ortiz · Personal finance writer",
    updated: "Updated Dec 6, 2026",
    clearpath: {
      badge: "Best overall",
      headline: "Sponsored: ClearPath Personal Loan",
      lines: [
        "Guaranteed approval decisions in minutes and no hidden fees.",
        "Combine high-interest card balances into one fixed monthly payment. Fixed rates from 7.99% APR. No prepayment penalty.",
      ],
      disclosure: "Advertiser disclosure: LoanPilot Daily is paid by ClearPath for this placement.",
      cta: "See my rate",
      approvalCode: "CP-26-1418-A1",
    },
    others: [
      { name: "Northwind Lending", apr: "8.99%–29.99% APR", detail: "Best for good credit", rating: "4.5" },
      { name: "Harbor Credit Union", apr: "9.25%–18.00% APR", detail: "Best for members", rating: "4.4" },
      { name: "Summit Personal Loans", apr: "9.49%–35.99% APR", detail: "Best for fast funding", rating: "4.2" },
    ],
    footer: "LoanPilot Daily may receive compensation from partners featured in this article. © 2026 LoanPilot Media.",
  },
  {
    partner: "cardcompass",
    slug: "balance-transfer-cards",
    brand: { name: "Card Compass", color: "#7a2e8f", tagline: "Find your next card" },
    title: "Best balance transfer credit cards of 2026",
    dek: "Long 0% windows, low fees, and cards that keep paying you after the promo ends.",
    byline: "Card Compass editors",
    updated: "Updated Dec 1, 2026",
    clearpath: {
      badge: "Editor's pick",
      headline: "ClearPath Cash Back Card",
      lines: ["0% interest on balance transfers for 18 months!", "Earn 1.5% cash back on everything. No annual fee."],
      disclosure: "Advertiser disclosure: Card Compass may be compensated when you apply.",
      cta: "Apply now",
    },
    others: [
      { name: "Bluefin Bank Flex Card", apr: "0% intro APR 18 mo, then 20.24%–29.24% variable", detail: "BT fee 5% · $0 annual fee", rating: "4.7" },
      { name: "Northwind Rewards Visa", apr: "0% intro APR 12 mo, then 19.99%–28.49% variable", detail: "BT fee 3% · 2% cash back", rating: "4.5" },
    ],
    footer: "Card Compass is an independent, advertising-supported comparison service. © 2026 Card Compass Inc.",
  },
  {
    partner: "homekeys",
    slug: "va-refinance",
    brand: { name: "HomeKeys Network", color: "#9a5b13", tagline: "Matched with lenders in 60 seconds" },
    title: "VA refinance: see if you qualify for a lower payment",
    dek: "Answer 6 questions. We'll match you with a lender licensed in your state.",
    byline: "HomeKeys Network",
    updated: "Updated Nov 28, 2026",
    clearpath: {
      headline: "Matched lender: ClearPath Financial",
      lines: ["A new VA benefit for veterans: refinance at 5.99% with no closing costs.", "Prequalify with a soft credit check."],
      disclosure: "Advertiser disclosure: HomeKeys is paid by participating lenders. ClearPath Financial, Inc. NMLS #3990417. Equal Housing Lender.",
      cta: "Get matched",
      approvalCode: "CP-26-1290-A1",
      imageAlt: "Eagle seal with stars, 'Veterans Home Benefit'",
    },
    others: [],
    footer: "HomeKeys Network is a lead generator, not a lender and not affiliated with the Department of Veterans Affairs. © 2026 HomeKeys Network LLC.",
  },
];

export function partnerPage(partner: string, slug: string) {
  return PARTNER_PAGES.find((p) => p.partner === partner && p.slug === slug);
}

/** Plain-text version of the ClearPath block, used when the app can't fetch itself (e.g. protected preview URLs). */
export function partnerPlacementText(p: PartnerPage) {
  return [p.clearpath.headline, ...p.clearpath.lines, p.clearpath.disclosure].join("\n");
}
