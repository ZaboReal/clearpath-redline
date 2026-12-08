import type { Channel, Person, ProductId, RateSheet } from "./types";

export const COMPANY = {
  legalName: "ClearPath Financial, Inc.",
  address: "2150 Harmon Avenue, Suite 300, Columbus, OH 43215",
  nmls: "3990417",
  shortDomain: "cpfin.co",
  phone: "1-855-555-0142",
};

export const PRODUCTS: Record<ProductId, { name: string; short: string; kind: "closed_end" | "open_end" | "mortgage" }> = {
  personal_loan: { name: "ClearPath Personal Loan", short: "Personal loan", kind: "closed_end" },
  credit_card: { name: "ClearPath Cash Back Card", short: "Cash Back Card", kind: "open_end" },
  secured_card: { name: "ClearPath Build Card (secured)", short: "Build Card", kind: "open_end" },
  mortgage_prequal: { name: "ClearPath Home Prequalification", short: "Mortgage prequal", kind: "mortgage" },
};

export const CHANNELS: Record<Channel, { label: string; fields: { key: string; label: string; hint?: string; rows?: number }[] }> = {
  email: {
    label: "Email",
    fields: [
      { key: "subject", label: "Subject line" },
      { key: "preheader", label: "Preheader" },
      { key: "body", label: "Body", rows: 8 },
      { key: "footer", label: "Footer / disclosures", rows: 5 },
    ],
  },
  sms: { label: "SMS", fields: [{ key: "body", label: "Message", hint: "160 characters per segment", rows: 3 }] },
  social_paid: {
    label: "Paid social",
    fields: [
      { key: "primary", label: "Primary text", rows: 4 },
      { key: "headline", label: "Headline" },
      { key: "description", label: "Link description" },
      { key: "creative", label: "Creative / image description", hint: "Describe on-image text and imagery", rows: 3 },
      { key: "disclosure", label: "Disclosure / landing note", rows: 3 },
    ],
  },
  influencer: {
    label: "Influencer / creator",
    fields: [
      { key: "caption", label: "Caption", rows: 4 },
      { key: "script", label: "Video script / voiceover", rows: 8 },
      { key: "onscreen", label: "On-screen text", rows: 3 },
    ],
  },
  display: {
    label: "Display banner",
    fields: [
      { key: "headline", label: "Headline" },
      { key: "body", label: "Body copy" },
      { key: "cta", label: "CTA" },
      { key: "disclaimer", label: "On-banner disclaimer", rows: 2 },
    ],
  },
  search_ad: {
    label: "Search ad",
    fields: [
      { key: "headlines", label: "Headlines (one per line)", rows: 5 },
      { key: "descriptions", label: "Descriptions (one per line)", rows: 3 },
    ],
  },
  landing_page: {
    label: "Landing page",
    fields: [
      { key: "hero", label: "Hero", rows: 3 },
      { key: "body", label: "Body", rows: 8 },
      { key: "disclosures", label: "Disclosures", rows: 6 },
    ],
  },
  direct_mail: {
    label: "Direct mail",
    fields: [
      { key: "front", label: "Letter front", rows: 10 },
      { key: "back", label: "Reverse side / terms", rows: 8 },
    ],
  },
  affiliate_listing: {
    label: "Affiliate listing",
    fields: [
      { key: "listing", label: "Listing copy", rows: 6 },
      { key: "disclosure", label: "Partner disclosure", rows: 3 },
    ],
  },
  video_script: {
    label: "Video script",
    fields: [
      { key: "script", label: "Script / VO", rows: 8 },
      { key: "supers", label: "On-screen supers", rows: 4 },
    ],
  },
  radio_script: { label: "Radio script", fields: [{ key: "script", label: "Script", rows: 8 }] },
};

export const PEOPLE: Person[] = [
  { id: "dwhitfield", name: "Dana Whitfield", title: "Head of Marketing Compliance", team: "compliance", initials: "DW" },
  { id: "moyelaran", name: "Marcus Oyelaran", title: "Sr. Compliance Analyst", team: "compliance", initials: "MO" },
  { id: "praman", name: "Priya Raman", title: "Compliance Analyst", team: "compliance", initials: "PR" },
  { id: "tnguyen", name: "Tessa Nguyen", title: "Compliance Analyst", team: "compliance", initials: "TN" },
  { id: "jkessler", name: "Jordan Kessler", title: "Fair Lending Counsel", team: "legal", initials: "JK" },
  { id: "amoreno", name: "Alex Moreno", title: "Lifecycle Marketing (email / SMS)", team: "marketing", initials: "AM" },
  { id: "swhitaker", name: "Sam Whitaker", title: "Paid Social", team: "marketing", initials: "SW" },
  { id: "ncastellanos", name: "Nina Castellanos", title: "Card Acquisition", team: "marketing", initials: "NC" },
  { id: "tbrandt", name: "Theo Brandt", title: "Mortgage Marketing", team: "marketing", initials: "TB" },
  { id: "rchen", name: "Riley Chen", title: "Affiliate Partnerships", team: "partnerships", initials: "RC" },
  { id: "kokafor", name: "Kemi Okafor", title: "Brand & Creative", team: "marketing", initials: "KO" },
];

export const REVIEWERS = PEOPLE.filter((p) => p.team === "compliance");
export const SUBMITTERS = PEOPLE.filter((p) => p.team === "marketing" || p.team === "partnerships");

export function person(id?: string): Person | undefined {
  return PEOPLE.find((p) => p.id === id);
}

/** The rate sheet published by Treasury/Pricing. Every advertised number is checked against it. */
export const RATE_SHEETS: RateSheet[] = [
  {
    id: "RS-2026-05-04",
    effective: "2026-05-04",
    personalLoan: { aprMin: 7.49, aprMax: 35.99, autopayDiscount: 0.25, originationFeeMin: 0, originationFeeMax: 8, amountMin: 2000, amountMax: 50000, termMonths: [24, 36, 48, 60] },
    creditCard: { introPurchaseMonths: 15, introBtMonths: 15, goToAprMin: 19.74, goToAprMax: 29.24, cashAdvanceApr: 29.99, penaltyApr: 29.99, annualFee: 0, btFeeIntroPct: 3, btFeePct: 5, btFeeMin: 5, cashBackPct: 1.5 },
    securedCard: { apr: 29.49, annualFee: 0, minDeposit: 200 },
    mortgage: {
      asOf: "2026-05-01",
      products: [
        { name: "30-year fixed", rate: 6.5, apr: 6.634, points: 0.5, loanAmount: 350000, ltv: 80, fico: 760, termYears: 30 },
        { name: "15-year fixed", rate: 5.75, apr: 5.958, points: 0.5, loanAmount: 350000, ltv: 80, fico: 760, termYears: 15 },
      ],
    },
  },
  {
    id: "RS-2026-09-02",
    effective: "2026-09-02",
    personalLoan: { aprMin: 7.99, aprMax: 35.99, autopayDiscount: 0.25, originationFeeMin: 0, originationFeeMax: 8, amountMin: 2000, amountMax: 50000, termMonths: [24, 36, 48, 60] },
    creditCard: { introPurchaseMonths: 15, introBtMonths: 15, goToAprMin: 19.49, goToAprMax: 28.99, cashAdvanceApr: 29.99, penaltyApr: 29.99, annualFee: 0, btFeeIntroPct: 3, btFeePct: 5, btFeeMin: 5, cashBackPct: 1.5 },
    securedCard: { apr: 29.24, annualFee: 0, minDeposit: 200 },
    mortgage: {
      asOf: "2026-08-31",
      products: [
        { name: "30-year fixed", rate: 6.75, apr: 6.886, points: 0.5, loanAmount: 350000, ltv: 80, fico: 760, termYears: 30 },
        { name: "15-year fixed", rate: 6.0, apr: 6.211, points: 0.5, loanAmount: 350000, ltv: 80, fico: 760, termYears: 15 },
      ],
    },
  },
  {
    id: "RS-2026-11-03",
    effective: "2026-11-03",
    personalLoan: {
      aprMin: 7.99,
      aprMax: 35.99,
      autopayDiscount: 0.25,
      originationFeeMin: 0,
      originationFeeMax: 8,
      amountMin: 2000,
      amountMax: 50000,
      termMonths: [24, 36, 48, 60],
    },
    creditCard: {
      introPurchaseMonths: 15,
      introBtMonths: 15,
      goToAprMin: 19.49,
      goToAprMax: 28.99,
      cashAdvanceApr: 29.99,
      penaltyApr: 29.99,
      annualFee: 0,
      btFeeIntroPct: 3,
      btFeePct: 5,
      btFeeMin: 5,
      cashBackPct: 1.5,
    },
    securedCard: { apr: 29.24, annualFee: 0, minDeposit: 200 },
    mortgage: {
      asOf: "2026-11-02",
      products: [
        { name: "30-year fixed", rate: 6.875, apr: 7.012, points: 0.5, loanAmount: 350000, ltv: 80, fico: 760, termYears: 30 },
        { name: "15-year fixed", rate: 6.125, apr: 6.338, points: 0.5, loanAmount: 350000, ltv: 80, fico: 760, termYears: 15 },
      ],
    },
  },
  {
    id: "RS-2026-12-01",
    effective: "2026-12-01",
    personalLoan: {
      aprMin: 8.49,
      aprMax: 35.99,
      autopayDiscount: 0.25,
      originationFeeMin: 0,
      originationFeeMax: 8,
      amountMin: 2000,
      amountMax: 50000,
      termMonths: [24, 36, 48, 60],
    },
    creditCard: {
      introPurchaseMonths: 15,
      introBtMonths: 15,
      goToAprMin: 19.24,
      goToAprMax: 28.99,
      cashAdvanceApr: 29.99,
      penaltyApr: 29.99,
      annualFee: 0,
      btFeeIntroPct: 3,
      btFeePct: 5,
      btFeeMin: 5,
      cashBackPct: 1.5,
    },
    securedCard: { apr: 29.24, annualFee: 0, minDeposit: 200 },
    mortgage: {
      asOf: "2026-12-04",
      products: [
        { name: "30-year fixed", rate: 7.125, apr: 7.264, points: 0.5, loanAmount: 350000, ltv: 80, fico: 760, termYears: 30 },
        { name: "15-year fixed", rate: 6.375, apr: 6.589, points: 0.5, loanAmount: 350000, ltv: 80, fico: 760, termYears: 15 },
      ],
    },
  },
];

export const CURRENT_RATE_SHEET = RATE_SHEETS[RATE_SHEETS.length - 1];

export function rateSheetById(id: string): RateSheet {
  return RATE_SHEETS.find((r) => r.id === id) ?? CURRENT_RATE_SHEET;
}

export function fmtPct(n: number, digits = 2) {
  return `${n.toFixed(digits)}%`;
}
