// Turns the hand-written hero assets into full Submission records relative to "now".
// Findings are computed by the engine, never hand-written.

import { CHANNELS, rateSheetById } from "../catalog";
import { analyze } from "../rules/engine";
import { routeSubmission, slaDue } from "../routing";
import type { AuditEvent, ContentField, Placement, Submission, Version } from "../types";
import { PLACEMENTS } from "./affiliates";
import { APPROVED, HEROES, type HeroSeed } from "./heroes";

const H = 3600_000;
const D = 86_400_000;

export function toFields(channel: Submission["channel"], o: Record<string, string>): ContentField[] {
  const defs = CHANNELS[channel].fields;
  return defs.map((d) => ({ key: d.key, label: d.label, text: o[d.key] ?? "" })).concat(
    Object.keys(o)
      .filter((k) => !defs.some((d) => d.key === k))
      .map((k) => ({ key: k, label: k, text: o[k] })),
  );
}

/** Printed on the asset / partner creative ID. Deterministic: submission id + approved version. */
export function approvalCode(id: string, version: number) {
  return `CP-${id.slice(3)}-A${version}`;
}

let evSeq = 0;
const ev = (at: Date, by: string, type: AuditEvent["type"], detail: string, version?: number): AuditEvent => ({
  id: `ev-${++evSeq}`,
  at: at.toISOString(),
  by,
  type,
  detail,
  version,
});

function build(seed: HeroSeed, now: number): Submission {
  const rs = seed.approved ? rateSheetById(seed.approved.rateSheetId) : undefined;
  const versions: Version[] = seed.versions.map((v, i) => {
    const fields = toFields(seed.channel, v.fields);
    const findings = analyze({ product: seed.product, channel: seed.channel, fields, audience: seed.audience, rateSheet: rs }).map((f) => {
      if (i === 0 && seed.versions.length > 1) {
        return seed.requiredOnV1?.includes(f.ruleId) ? { ...f, state: "required" as const } : { ...f, state: "dismissed" as const, note: "Not sent back" };
      }
      if (seed.returned && i === seed.versions.length - 1 && (f.severity === "blocker" || f.severity === "major")) return { ...f, state: "required" as const };
      return f;
    });
    return {
      n: i + 1,
      createdAt: new Date(now - v.hoursAgo * H).toISOString(),
      createdBy: v.by,
      fields,
      note: v.note,
      findings,
      ai: { status: "not_run" },
    };
  });
  const latest = versions[versions.length - 1];
  const created = new Date(versions[0].createdAt);
  const route = routeSubmission({ product: seed.product, channel: seed.channel, findings: versions[0].findings.map((f) => ({ ...f, state: "open" })), affiliateId: seed.affiliateId });
  const events: AuditEvent[] = [];
  versions.forEach((v, i) => {
    const at = new Date(v.createdAt);
    const open = v.findings.length;
    if (i === 0) {
      events.push(ev(at, v.createdBy, "submitted", `Submitted v1`, 1));
      events.push(ev(new Date(at.getTime() + 2000), "system", "prechecked", `Pre-check: ${open} finding${open === 1 ? "" : "s"}`, 1));
      events.push(ev(new Date(at.getTime() + 4000), "system", "assigned", `Routed ${route.tier}: ${route.reasons.join("; ")}. Assigned to ${seed.assigneeId}`, 1));
    } else {
      const prev = versions[i - 1];
      const req = prev.findings.filter((f) => f.state === "required").length;
      const prevAt = new Date(prev.createdAt).getTime();
      const sentBack = (seed.comments ?? []).find((c) => c.version === i && c.by === seed.assigneeId);
      const decisionAt = sentBack ? now - sentBack.hoursAgo * H - 60_000 : prevAt + (at.getTime() - prevAt) * 0.3;
      events.push(ev(new Date(decisionAt), seed.assigneeId ?? "praman", "decision", `Changes requested on v${i}: ${req} required change${req === 1 ? "" : "s"}`, i));
      events.push(ev(at, v.createdBy, "resubmitted", `Resubmitted v${i + 1}${v.note ? `: “${v.note}”` : ""}`, i + 1));
      events.push(ev(new Date(at.getTime() + 2000), "system", "prechecked", `Pre-check: ${open} finding${open === 1 ? "" : "s"}`, i + 1));
    }
  });
  const comments = (seed.comments ?? []).map((c, i) => ({ id: `${seed.id}-c${i}`, at: new Date(now - c.hoursAgo * H).toISOString(), by: c.by, body: c.body, version: c.version }));
  for (const c of comments) events.push(ev(new Date(c.at), c.by, "comment", c.body.length > 90 ? c.body.slice(0, 88) + "…" : c.body, c.version));

  const sub: Submission = {
    id: seed.id,
    title: seed.title,
    product: seed.product,
    channel: seed.channel,
    submitterId: seed.submitterId,
    affiliateId: seed.affiliateId,
    audience: seed.audience,
    launchDate: new Date(now + seed.launchInDays * D).toISOString(),
    createdAt: created.toISOString(),
    updatedAt: latest.createdAt,
    status: seed.status,
    tier: route.tier,
    tierReasons: route.reasons,
    assigneeId: seed.assigneeId,
    slaDueAt: slaDue(route.tier, new Date(latest.createdAt)).toISOString(),
    versions,
    comments,
    events: [],
    reach: seed.reach,
    reviewRounds: versions.length,
  };

  if (seed.returned) {
    const at = new Date(now - seed.returned.hoursAgo * H - 60_000);
    const req = latest.findings.filter((f) => f.state === "required").length;
    events.push(ev(at, seed.assigneeId!, "decision", `Changes requested on v${versions.length}: ${req} required changes`, versions.length));
    sub.decidedAt = at.toISOString();
    sub.decision = "changes_requested";
    sub.updatedAt = at.toISOString();
  }
  if (seed.approved) {
    const at = new Date(now - seed.approved.daysAgo * D);
    sub.approval = {
      code: approvalCode(seed.id, versions.length),
      approvedAt: at.toISOString(),
      approvedBy: seed.approved.by,
      expiresAt: new Date(now + seed.approved.expiresInDays * D).toISOString(),
      conditions: seed.approved.conditions ?? [],
      rateSheetId: seed.approved.rateSheetId,
    };
    sub.decidedAt = at.toISOString();
    sub.decision = "approved";
    sub.updatedAt = at.toISOString();
    events.push(ev(at, seed.approved.by, "decision", `Approved · ${sub.approval.code} · expires ${sub.approval.expiresAt.slice(0, 10)} · rate sheet ${seed.approved.rateSheetId}`, versions.length));
    if (seed.approved.expiresInDays < 0) {
      events.push(ev(new Date(sub.approval.expiresAt), "system", "approval_expired", `Approval ${sub.approval.code} expired`, versions.length));
    }
  }
  sub.events = events.sort((a, b) => a.at.localeCompare(b.at));
  return sub;
}

export function buildSeed(now = Date.now()): { submissions: Submission[]; placements: Placement[] } {
  evSeq = 0;
  return {
    submissions: [...HEROES, ...APPROVED].map((h) => build(h, now)),
    placements: PLACEMENTS.map((p) => ({ ...p })),
  };
}

export const SEED_IDS = new Set([...HEROES, ...APPROVED].map((h) => h.id));
