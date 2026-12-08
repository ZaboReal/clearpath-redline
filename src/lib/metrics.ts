import { RULE_BY_ID } from "./rules/rulebook";
import { SEED_IDS } from "./seed";
import { HISTORY_WEEKS, redlineLiveDate, weekStart } from "./seed/history";
import { businessHoursBetween } from "./time";
import type { Placement, Submission } from "./types";

export const DECIDED = new Set(["approved", "approved_with_changes", "rejected"]);

export function cycleHours(s: Submission) {
  if (!s.decidedAt) return null;
  return businessHoursBetween(new Date(s.createdAt), new Date(s.decidedAt));
}

export function median(xs: number[]) {
  if (!xs.length) return NaN;
  const a = [...xs].sort((x, y) => x - y);
  const m = Math.floor(a.length / 2);
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
}

export interface WeekRow {
  start: Date;
  label: string;
  redline: boolean;
  decided: number;
  medianCycleH: number;
  firstPass: number; // share approved in round 1
  avgRounds: number;
  slaMet: number;
  partial: boolean;
}

function decidedOnes(all: Submission[]) {
  // Seeded "approved and live" creatives pre-date the window; count history plus anything decided in-app.
  return all.filter((s) => s.decidedAt && DECIDED.has(s.status) && (s.historical || !SEED_IDS.has(s.id)));
}

export function weekly(all: Submission[], now: Date): WeekRow[] {
  const first = weekStart(now);
  first.setDate(first.getDate() - 7 * HISTORY_WEEKS);
  const live = redlineLiveDate(now);
  const rows: WeekRow[] = [];
  const decided = decidedOnes(all);
  for (let w = 0; w <= HISTORY_WEEKS; w++) {
    const start = new Date(first);
    start.setDate(start.getDate() + 7 * w);
    const end = new Date(start);
    end.setDate(end.getDate() + 7);
    const inWeek = decided.filter((s) => {
      const d = new Date(s.decidedAt!);
      return d >= start && d < end;
    });
    const cyc = inWeek.map((s) => cycleHours(s)!).filter((x) => x !== null);
    const approved = inWeek.filter((s) => s.status !== "rejected");
    const fp = approved.filter((s) => (s.reviewRounds ?? s.versions.length) <= 1).length;
    const sla = inWeek.filter((s) => new Date(s.decidedAt!) <= new Date(s.slaDueAt)).length;
    rows.push({
      start,
      label: start.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
      redline: start >= live,
      decided: inWeek.length,
      medianCycleH: median(cyc),
      firstPass: inWeek.length ? fp / inWeek.length : NaN,
      avgRounds: inWeek.length ? inWeek.reduce((n, s) => n + (s.reviewRounds ?? s.versions.length ?? 1), 0) / inWeek.length : NaN,
      slaMet: inWeek.length ? sla / inWeek.length : NaN,
      partial: w === HISTORY_WEEKS,
    });
  }
  return rows;
}

export interface EraStats {
  weeks: number;
  perWeek: number;
  medianCycleH: number;
  p90CycleH: number;
  firstPass: number;
  avgRounds: number;
  slaMet: number;
}

export function eraStats(all: Submission[], now: Date): { before: EraStats; after: EraStats } {
  const live = redlineLiveDate(now);
  const decided = decidedOnes(all).filter((s) => s.historical);
  const mk = (xs: Submission[], weeks: number): EraStats => {
    const cyc = xs.map((s) => cycleHours(s)!).sort((a, b) => a - b);
    return {
      weeks,
      perWeek: xs.length / weeks,
      medianCycleH: median(cyc),
      p90CycleH: cyc[Math.floor(cyc.length * 0.9)] ?? NaN,
      firstPass: xs.filter((s) => (s.reviewRounds ?? 1) <= 1 && s.status !== "rejected").length / (xs.length || 1),
      avgRounds: xs.reduce((n, s) => n + (s.reviewRounds ?? 1), 0) / (xs.length || 1),
      slaMet: xs.filter((s) => new Date(s.decidedAt!) <= new Date(s.slaDueAt)).length / (xs.length || 1),
    };
  };
  const windowStart = weekStart(now);
  windowStart.setDate(windowStart.getDate() - 7 * HISTORY_WEEKS);
  const before = decided.filter((s) => new Date(s.createdAt) < live && new Date(s.createdAt) >= windowStart);
  // Redline era: only full weeks so the partial current week doesn't flatter the numbers
  const thisWeek = weekStart(now);
  const after = decided.filter((s) => new Date(s.createdAt) >= live && new Date(s.decidedAt!) < thisWeek);
  const redlineWeeks = Math.round((thisWeek.getTime() - live.getTime()) / (7 * 86400000));
  return { before: mk(before, HISTORY_WEEKS - redlineWeeks), after: mk(after, redlineWeeks) };
}

export function topRules(all: Submission[], since: Date, limit = 8) {
  const counts = new Map<string, number>();
  for (const s of all) {
    if (new Date(s.createdAt) < since) continue;
    const ids = s.historical ? (s.flaggedRuleIds ?? []) : [...new Set(s.versions.flatMap((v) => v.findings.filter((f) => f.state === "required").map((f) => f.ruleId)))];
    for (const id of ids) counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([id, n]) => ({ id, n, rule: RULE_BY_ID[id] }))
    .filter((x) => x.rule)
    .sort((a, b) => b.n - a.n)
    .slice(0, limit);
}

export type SlaState = "on_track" | "at_risk" | "overdue";

export function slaState(s: Submission, now: Date): SlaState {
  const due = new Date(s.slaDueAt);
  if (due <= now) return "overdue";
  const left = businessHoursBetween(now, due);
  return left <= 2 ? "at_risk" : "on_track";
}

export type ApprovalState = "active" | "expiring" | "expired";

export function approvalState(s: Submission, now: Date): ApprovalState | null {
  if (!s.approval) return null;
  const exp = new Date(s.approval.expiresAt).getTime();
  if (exp <= now.getTime()) return "expired";
  if (exp - now.getTime() <= 14 * 86400000) return "expiring";
  return "active";
}

/** 0–100. Starts at 100; open findings on the last scan and drift pull it down. */
export function placementScore(p: Placement) {
  const scan = p.lastScan;
  if (!scan || !scan.ok) return null;
  const sev = { blocker: 25, major: 10, minor: 3, advisory: 0 } as const;
  let score = 100 - scan.findings.reduce((n, f) => n + sev[f.severity], 0);
  if (scan.codeFound === false) score -= 10;
  if (scan.driftScore) score -= Math.round(scan.driftScore * 20);
  return Math.max(0, Math.min(100, score));
}
