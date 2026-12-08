import type { Affiliate, Placement } from "../types";

export const AFFILIATES: Affiliate[] = [
  { id: "ratescout", name: "RateScout", type: "comparison_site", contact: "partners@ratescout.example", agreementSigned: "2025-04-14", products: ["personal_loan", "credit_card"], ownerId: "rchen" },
  { id: "loanpilot", name: "LoanPilot Daily", type: "publisher", contact: "ads@loanpilot.example", agreementSigned: "2025-09-02", products: ["personal_loan"], ownerId: "rchen" },
  { id: "cardcompass", name: "Card Compass", type: "comparison_site", contact: "bizdev@cardcompass.example", agreementSigned: "2024-11-20", products: ["credit_card"], ownerId: "rchen" },
  { id: "homekeys", name: "HomeKeys Network", type: "lead_generator", contact: "compliance@homekeys.example", agreementSigned: "2025-02-03", products: ["mortgage_prequal"], ownerId: "rchen" },
  { id: "budgetwithbri", name: "@budgetwithbri", type: "influencer", contact: "bri@talent-mgmt.example", agreementSigned: "2026-10-28", products: ["credit_card"], ownerId: "rchen" },
];

/** Placements point at simulated partner pages served by this app under /partners/*. The scanner fetches them over HTTP like any other URL. */
export const PLACEMENTS: Placement[] = [
  { id: "PL-01", affiliateId: "ratescout", url: "/partners/ratescout/personal-loans", product: "personal_loan", approvedSubmissionId: "MR-26-1401" },
  { id: "PL-02", affiliateId: "loanpilot", url: "/partners/loanpilot/best-debt-consolidation-loans", product: "personal_loan", approvedSubmissionId: "MR-26-1418" },
  { id: "PL-03", affiliateId: "cardcompass", url: "/partners/cardcompass/balance-transfer-cards", product: "credit_card", approvedSubmissionId: "MR-26-1352" },
  { id: "PL-04", affiliateId: "homekeys", url: "/partners/homekeys/va-refinance", product: "mortgage_prequal", approvedSubmissionId: "MR-26-1290" },
];

export function affiliate(id?: string) {
  return AFFILIATES.find((a) => a.id === id);
}
