"use client";

// Client-side persistence (localStorage). The prototype runs without a database so each
// reviewer of this demo gets their own sandbox; docs/schema.sql shows the production shape.

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { CHANNELS, CURRENT_RATE_SHEET, person, rateSheetById } from "./catalog";
import { analyze } from "./rules/engine";
import { pickReviewer, routeSubmission, slaDue } from "./routing";
import { approvalCode, buildSeed, SEED_IDS } from "./seed";
import type { AiReviewMeta, AuditEvent, Channel, ContentField, Decision, Finding, FindingState, Placement, ProductId, ScanResult, Submission } from "./types";

export const SEED_VERSION = 7;
const STALE_MS = 36 * 3600_000;

export interface Notice {
  id: string;
  placementId: string;
  affiliateId: string;
  createdAt: string;
  by: string;
  dueAt: string;
  subject: string;
  body: string;
  status: "sent" | "acknowledged" | "resolved";
}

export interface NewSubmissionInput {
  title: string;
  product: ProductId;
  channel: Channel;
  affiliateId?: string;
  audience: string;
  launchDate: string;
  reach?: string;
  fields: ContentField[];
}

interface State {
  seedVersion: number;
  anchor: number;
  me: string;
  submissions: Submission[];
  placements: Placement[];
  notices: Notice[];
  hydrated: boolean;
  setMe: (id: string) => void;
  reset: () => void;
  ensureSeed: () => void;
  create: (input: NewSubmissionInput) => string;
  resubmit: (id: string, fields: ContentField[], note: string) => void;
  setFindingState: (id: string, version: number, findingId: string, state: FindingState, note?: string) => void;
  comment: (id: string, body: string) => void;
  decide: (id: string, decision: Decision, opts?: { conditions?: string[]; message?: string; expiresInDays?: number }) => void;
  assign: (id: string, personId: string) => void;
  withdraw: (id: string) => void;
  setAi: (id: string, version: number, meta: AiReviewMeta, findings?: Finding[]) => void;
  recordScan: (placementId: string, result: ScanResult) => void;
  addNotice: (n: Omit<Notice, "id" | "createdAt" | "status">) => void;
  setNoticeStatus: (id: string, status: Notice["status"]) => void;
  startRecert: (id: string) => void;
}

let n = 0;
const uid = (p: string) => `${p}-${Date.now().toString(36)}-${(++n).toString(36)}`;

function event(by: string, type: AuditEvent["type"], detail: string, version?: number): AuditEvent {
  return { id: uid("ev"), at: new Date().toISOString(), by, type, detail, version };
}

function nextId(subs: Submission[]) {
  const max = Math.max(1477, ...subs.map((s) => parseInt(s.id.slice(-4), 10)).filter((x) => !isNaN(x)));
  return `MR-26-${String(max + 1).padStart(4, "0")}`;
}

function patch(subs: Submission[], id: string, fn: (s: Submission) => Submission) {
  return subs.map((s) => (s.id === id ? fn(s) : s));
}

const label = (k: string) => k.replace(/_/g, " ");

export const useStore = create<State>()(
  persist(
    (set, get) => ({
      seedVersion: 0,
      anchor: 0,
      me: "praman",
      submissions: [],
      placements: [],
      notices: [],
      hydrated: false,

      setMe: (id) => set({ me: id }),

      reset: () => {
        const now = Date.now();
        const seed = buildSeed(now);
        set({ seedVersion: SEED_VERSION, anchor: now, submissions: seed.submissions, placements: seed.placements, notices: [] });
      },

      ensureSeed: () => {
        const s = get();
        if (s.seedVersion !== SEED_VERSION || !s.submissions.length || Date.now() - s.anchor > STALE_MS) get().reset();
        set({ hydrated: true });
      },

      create: (input) => {
        const s = get();
        const id = nextId(s.submissions);
        const findings = analyze({ product: input.product, channel: input.channel, fields: input.fields, audience: input.audience });
        const route = routeSubmission({ product: input.product, channel: input.channel, findings, affiliateId: input.affiliateId });
        const open = s.submissions.filter((x) => x.status === "in_review");
        const assignee = pickReviewer(route.tier, open);
        const now = new Date();
        const sub: Submission = {
          id,
          title: input.title,
          product: input.product,
          channel: input.channel,
          submitterId: s.me,
          affiliateId: input.affiliateId,
          audience: input.audience,
          launchDate: input.launchDate,
          createdAt: now.toISOString(),
          updatedAt: now.toISOString(),
          status: "in_review",
          tier: route.tier,
          tierReasons: route.reasons,
          assigneeId: assignee,
          slaDueAt: slaDue(route.tier, now).toISOString(),
          reach: input.reach,
          versions: [{ n: 1, createdAt: now.toISOString(), createdBy: s.me, fields: input.fields, findings, ai: { status: "not_run" } }],
          comments: [],
          events: [
            event(s.me, "submitted", "Submitted v1", 1),
            event("system", "prechecked", `Pre-check: ${findings.length} finding${findings.length === 1 ? "" : "s"}`, 1),
            event("system", "assigned", `Routed ${route.tier}: ${route.reasons.join("; ")}. Assigned to ${person(assignee)?.name}`, 1),
          ],
          reviewRounds: 1,
        };
        set({ submissions: [sub, ...s.submissions] });
        return id;
      },

      resubmit: (id, fields, note) =>
        set((st) => ({
          submissions: patch(st.submissions, id, (s) => {
            const v = s.versions.length + 1;
            const findings = analyze({ product: s.product, channel: s.channel, fields, audience: s.audience });
            const now = new Date();
            return {
              ...s,
              status: "in_review",
              updatedAt: now.toISOString(),
              slaDueAt: slaDue(s.tier, now).toISOString(),
              reviewRounds: v,
              versions: [...s.versions, { n: v, createdAt: now.toISOString(), createdBy: st.me, fields, note: note || undefined, findings, ai: { status: "not_run" } }],
              events: [...s.events, event(st.me, "resubmitted", `Resubmitted v${v}${note ? `: “${note}”` : ""}`, v), event("system", "prechecked", `Pre-check: ${findings.length} finding${findings.length === 1 ? "" : "s"}`, v)],
            };
          }),
        })),

      setFindingState: (id, version, findingId, state, note) =>
        set((st) => ({
          submissions: patch(st.submissions, id, (s) => {
            const v = s.versions.find((x) => x.n === version);
            const f = v?.findings.find((x) => x.id === findingId);
            if (!v || !f) return s;
            const evType = state === "required" ? "finding_required" : state === "dismissed" ? "finding_dismissed" : null;
            return {
              ...s,
              updatedAt: new Date().toISOString(),
              versions: s.versions.map((x) => (x.n === version ? { ...x, findings: x.findings.map((y) => (y.id === findingId ? { ...y, state, note: note ?? y.note } : y)) } : x)),
              events: evType
                ? [...s.events, event(st.me, evType, `${state === "required" ? "Required" : "Dismissed"}: ${f.title}${f.quote ? ` (“${f.quote.slice(0, 40)}”)` : ""}${note ? ` · ${note}` : ""}`, version)]
                : s.events,
            };
          }),
        })),

      comment: (id, body) =>
        set((st) => ({
          submissions: patch(st.submissions, id, (s) => ({
            ...s,
            updatedAt: new Date().toISOString(),
            comments: [...s.comments, { id: uid("c"), at: new Date().toISOString(), by: st.me, body, version: s.versions.length }],
            events: [...s.events, event(st.me, "comment", body.length > 90 ? body.slice(0, 88) + "…" : body, s.versions.length)],
          })),
        })),

      decide: (id, decision, opts = {}) =>
        set((st) => ({
          submissions: patch(st.submissions, id, (s) => {
            const now = new Date();
            const v = s.versions[s.versions.length - 1];
            const status = decision === "changes_requested" ? "changes_requested" : decision;
            let approval = s.approval;
            let detail = "";
            if (decision === "approved" || decision === "approved_with_changes") {
              const days = opts.expiresInDays ?? (s.product === "mortgage_prequal" ? 30 : 90);
              approval = {
                code: approvalCode(s.id, v.n),
                approvedAt: now.toISOString(),
                approvedBy: st.me,
                expiresAt: new Date(now.getTime() + days * 86400000).toISOString(),
                conditions: opts.conditions ?? [],
                rateSheetId: CURRENT_RATE_SHEET.id,
              };
              detail = `${decision === "approved" ? "Approved" : "Approved with changes"} · ${approval.code} · expires ${approval.expiresAt.slice(0, 10)} · rate sheet ${approval.rateSheetId}`;
            } else if (decision === "changes_requested") {
              const req = v.findings.filter((f) => f.state === "required").length;
              detail = `Changes requested on v${v.n}: ${req} required change${req === 1 ? "" : "s"}`;
            } else detail = "Rejected";
            const comments = opts.message ? [...s.comments, { id: uid("c"), at: now.toISOString(), by: st.me, body: opts.message, version: v.n }] : s.comments;
            return { ...s, status, decision, decidedAt: now.toISOString(), updatedAt: now.toISOString(), approval, comments, events: [...s.events, event(st.me, "decision", detail, v.n)] };
          }),
        })),

      assign: (id, personId) =>
        set((st) => ({
          submissions: patch(st.submissions, id, (s) => ({ ...s, assigneeId: personId, events: [...s.events, event(st.me, "assigned", `Reassigned to ${person(personId)?.name}`, s.versions.length)] })),
        })),

      withdraw: (id) =>
        set((st) => ({
          submissions: patch(st.submissions, id, (s) => ({ ...s, status: "withdrawn", updatedAt: new Date().toISOString(), events: [...s.events, event(st.me, "withdrawn", "Withdrawn by submitter", s.versions.length)] })),
        })),

      setAi: (id, version, meta, findings) =>
        set((st) => ({
          submissions: patch(st.submissions, id, (s) => ({
            ...s,
            versions: s.versions.map((v) =>
              v.n === version ? { ...v, ai: meta, findings: findings ? [...v.findings.filter((f) => f.source !== "ai"), ...findings] : v.findings } : v,
            ),
            events:
              meta.status === "done"
                ? [...s.events, event("system", "ai_review", `AI review (${meta.model}): ${findings?.length ?? 0} additional finding${findings?.length === 1 ? "" : "s"}${meta.dropped ? `, ${meta.dropped} discarded (quote not found in asset)` : ""}`, version)]
                : s.events,
          })),
        })),

      recordScan: (placementId, result) => set((st) => ({ placements: st.placements.map((p) => (p.id === placementId ? { ...p, lastScan: result } : p)) })),

      addNotice: (nt) => set((st) => ({ notices: [{ ...nt, id: uid("RN"), createdAt: new Date().toISOString(), status: "sent" }, ...st.notices] })),

      setNoticeStatus: (id, status) => set((st) => ({ notices: st.notices.map((x) => (x.id === id ? { ...x, status } : x)) })),

      startRecert: (id) =>
        set((st) => ({
          submissions: patch(st.submissions, id, (s) => {
            const last = s.versions[s.versions.length - 1];
            const findings = analyze({ product: s.product, channel: s.channel, fields: last.fields, audience: s.audience, rateSheet: CURRENT_RATE_SHEET });
            const route = routeSubmission({ product: s.product, channel: s.channel, findings, affiliateId: s.affiliateId });
            const now = new Date();
            const v = s.versions.length + 1;
            const was = s.approval ? rateSheetById(s.approval.rateSheetId).id : "unknown";
            return {
              ...s,
              status: "in_review",
              tier: route.tier,
              tierReasons: [`Re-certification: rate sheet ${was} → ${CURRENT_RATE_SHEET.id}`, ...route.reasons],
              assigneeId: s.assigneeId,
              slaDueAt: slaDue(route.tier, now).toISOString(),
              updatedAt: now.toISOString(),
              versions: [...s.versions, { n: v, createdAt: now.toISOString(), createdBy: "system", fields: last.fields, note: `Re-certification of ${s.approval?.code ?? "approved copy"} against rate sheet ${CURRENT_RATE_SHEET.id}`, findings, ai: { status: "not_run" } }],
              events: [...s.events, event(st.me, "recertified", `Re-certification opened: ${findings.length} finding${findings.length === 1 ? "" : "s"} against ${CURRENT_RATE_SHEET.id}`, v)],
            };
          }),
        })),
    }),
    {
      name: "redline-v1",
      storage: createJSONStorage(() => localStorage),
      skipHydration: true,
      partialize: (s) => ({ seedVersion: s.seedVersion, anchor: s.anchor, me: s.me, submissions: s.submissions, placements: s.placements, notices: s.notices }),
    },
  ),
);

export const isSeeded = (id: string) => SEED_IDS.has(id);
export const fieldLabel = (channel: Channel, key: string) => CHANNELS[channel].fields.find((f) => f.key === key)?.label ?? label(key);
