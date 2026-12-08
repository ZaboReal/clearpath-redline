// Core domain model for Redline — marketing compliance review for ClearPath Financial.

export type ProductId = "personal_loan" | "credit_card" | "secured_card" | "mortgage_prequal";

export type Channel =
  | "email"
  | "sms"
  | "social_paid"
  | "influencer"
  | "display"
  | "search_ad"
  | "landing_page"
  | "direct_mail"
  | "affiliate_listing"
  | "video_script"
  | "radio_script";

export type Severity = "blocker" | "major" | "minor" | "advisory";

/** express = single reviewer, 4 business-hour SLA; standard = 2 business days; enhanced = second-line review, 3 business days */
export type RiskTier = "express" | "standard" | "enhanced";

export type SubmissionStatus =
  | "in_review" // awaiting / under compliance review
  | "changes_requested" // returned to submitter
  | "approved"
  | "approved_with_changes" // approved conditionally; submitter must apply listed edits verbatim
  | "rejected"
  | "withdrawn";

export type Decision = "approved" | "approved_with_changes" | "changes_requested" | "rejected";

export type FindingSource = "rule" | "ai";

export type FindingState = "open" | "required" | "dismissed" | "resolved";

export interface Person {
  id: string;
  name: string;
  title: string;
  team: "compliance" | "legal" | "marketing" | "partnerships";
  initials: string;
}

/** An asset is a set of named text fields; which fields exist depends on the channel. */
export interface ContentField {
  key: string;
  label: string;
  text: string;
}

export interface Finding {
  id: string;
  ruleId: string;
  source: FindingSource;
  severity: Severity;
  title: string;
  /** Plain-language explanation of what is wrong in this asset. */
  message: string;
  /** What to change. Where possible references pre-cleared library language. */
  suggestion?: string;
  /** Replacement text the submitter can apply with one click (span-scoped). */
  replacement?: string;
  /** Library disclosure that resolves the finding, if any. */
  libraryRef?: string;
  fieldKey?: string;
  start?: number;
  end?: number;
  quote?: string;
  citation: string;
  /** For AI findings: model confidence 0–1 */
  confidence?: number;
  state: FindingState;
  note?: string;
}

export interface AiReviewMeta {
  status: "not_run" | "running" | "done" | "error" | "unavailable";
  model?: string;
  ranAt?: string;
  latencyMs?: number;
  summary?: string;
  error?: string;
  dropped?: number; // findings discarded by validation (quote not found in asset)
  provider?: string;
  recommendedDecision?: "approve" | "approve_with_changes" | "request_changes" | "reject";
  assessments?: { finding_id: string; verdict: "agree" | "likely_false_positive"; reason: string }[];
}

export interface Version {
  n: number;
  createdAt: string;
  createdBy: string;
  fields: ContentField[];
  note?: string;
  findings: Finding[];
  ai: AiReviewMeta;
}

export interface Comment {
  id: string;
  at: string;
  by: string;
  body: string;
  version: number;
}

export interface AuditEvent {
  id: string;
  at: string;
  by: string;
  type:
    | "submitted"
    | "resubmitted"
    | "assigned"
    | "prechecked"
    | "ai_review"
    | "finding_required"
    | "finding_dismissed"
    | "comment"
    | "decision"
    | "escalated"
    | "approval_expired"
    | "recertified"
    | "withdrawn";
  detail: string;
  version?: number;
}

export interface Approval {
  code: string; // printed on the asset, e.g. CPF-MKT-2612-0412
  approvedAt: string;
  approvedBy: string;
  expiresAt: string;
  conditions: string[];
  rateSheetId: string;
}

export interface Submission {
  id: string; // MR-xxxx
  title: string;
  product: ProductId;
  channel: Channel;
  submitterId: string;
  affiliateId?: string;
  audience: string;
  launchDate: string;
  createdAt: string;
  updatedAt: string;
  status: SubmissionStatus;
  tier: RiskTier;
  tierReasons: string[];
  assigneeId?: string;
  slaDueAt: string;
  versions: Version[];
  comments: Comment[];
  events: AuditEvent[];
  approval?: Approval;
  decidedAt?: string;
  decision?: Decision;
  /** Set on historical (seeded) records that have no full content, only outcome metrics. */
  historical?: boolean;
  /** Rule ids flagged during review — kept for historical records so analytics work. */
  flaggedRuleIds?: string[];
  reviewRounds?: number;
  /** Planned spend or audience reach, rough — used for triage display only. */
  reach?: string;
}

export interface Affiliate {
  id: string;
  name: string;
  type: "comparison_site" | "publisher" | "influencer" | "lead_generator";
  contact: string;
  agreementSigned: string;
  products: ProductId[];
  ownerId: string; // ClearPath partnerships owner
}

export interface Placement {
  id: string;
  affiliateId: string;
  url: string;
  product: ProductId;
  approvedSubmissionId?: string; // the creative this placement is supposed to be running
  lastScan?: ScanResult;
}

export interface ScanResult {
  at: string;
  ok: boolean;
  httpStatus?: number;
  excerpt: string;
  findings: Finding[];
  /** Diff of live copy vs approved copy */
  driftScore?: number; // 0..1 share of approved text that changed
  approvedCode?: string;
  /** Whether the approval code was found in the page source (placement condition). */
  codeFound?: boolean;
  diff?: { value: string; added?: boolean; removed?: boolean }[];
  url?: string;
  pageTitle?: string;
  extraction?: "tagged" | "brand" | "page";
  rateSheetId?: string;
  error?: string;
  /** Informational outcome, e.g. the page doesn't mention ClearPath. */
  note?: string;
}

export interface RateSheet {
  id: string;
  effective: string;
  personalLoan: {
    aprMin: number;
    aprMax: number;
    autopayDiscount: number;
    originationFeeMin: number;
    originationFeeMax: number;
    amountMin: number;
    amountMax: number;
    termMonths: number[];
  };
  creditCard: {
    introPurchaseMonths: number;
    introBtMonths: number;
    goToAprMin: number;
    goToAprMax: number;
    cashAdvanceApr: number;
    penaltyApr: number;
    annualFee: number;
    btFeeIntroPct: number;
    btFeePct: number;
    btFeeMin: number;
    cashBackPct: number;
  };
  securedCard: { apr: number; annualFee: number; minDeposit: number };
  mortgage: {
    asOf: string;
    products: { name: string; rate: number; apr: number; points: number; loanAmount: number; ltv: number; fico: number; termYears: number }[];
  };
}
