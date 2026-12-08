"use client";

import { diffWords } from "diff";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useMemo, useState } from "react";
import { AssetView } from "@/components/asset-view";
import { findingKey, FindingCard, isLive, sortFindingsUi } from "@/components/findings";
import { Avatar, Button, ChannelTag, cx, inputCls, Mono, PersonChip, SevCounts, StatusBadge, TierBadge } from "@/components/ui";
import { CURRENT_RATE_SHEET, person, PRODUCTS, REVIEWERS } from "@/lib/catalog";
import { useNow } from "@/lib/hooks";
import { approvalState, slaState } from "@/lib/metrics";
import { analyze, countBySeverity } from "@/lib/rules/engine";
import { affiliate } from "@/lib/seed/affiliates";
import { fieldLabel, useStore } from "@/lib/store";
import { businessHoursBetween, fmtDate, fmtHours, relTime } from "@/lib/time";
import type { ContentField, Decision, Finding, Submission, Version } from "@/lib/types";

const SENIOR = ["moyelaran", "dwhitfield", "jkessler"];

export default function ReviewPage() {
  const { id } = useParams<{ id: string }>();
  const s = useStore((st) => st.submissions.find((x) => x.id === id));
  if (!s)
    return (
      <div className="p-8">
        <p className="text-ink-2">
          No live submission <Mono>{id}</Mono>. Historical records (illustrative baseline data) only carry outcome metrics.
        </p>
        <Link href="/queue" className="mt-2 inline-block text-accent-ink hover:underline">
          ← Back to queue
        </Link>
      </div>
    );
  return <Workspace key={`${s.id}:${s.versions.length}`} s={s} />;
}

function Workspace({ s }: { s: Submission }) {
  const me = useStore((st) => st.me);
  const store = useStore();
  const now = useNow();
  const [vn, setVn] = useState(s.versions.length);
  const v = s.versions.find((x) => x.n === vn) ?? s.versions[s.versions.length - 1];
  const prev = s.versions.find((x) => x.n === v.n - 1);
  const latest = v.n === s.versions.length;
  const [active, setActive] = useState<string | null>(null);
  const [tab, setTab] = useState<"findings" | "changes" | "activity">("findings");
  const [showAll, setShowAll] = useState(false);
  const [editing, setEditing] = useState(false);

  const meP = person(me);
  const isReviewer = meP?.team === "compliance" || meP?.team === "legal";
  const canReview = isReviewer && s.status === "in_review" && latest;
  const canRevise = !isReviewer && s.status === "changes_requested";

  const live = v.findings.filter(isLive);
  const shown = sortFindingsUi(showAll ? v.findings : live);
  const counts = countBySeverity(v.findings);
  const assessments = new Map((v.ai.assessments ?? []).map((a) => [a.finding_id, a]));

  const delta = useMemo(() => {
    if (!prev) return null;
    const prevLive = prev.findings.filter((f) => f.state !== "dismissed");
    const now = new Set(v.findings.map(findingKey));
    const before = new Set(prevLive.map(findingKey));
    return {
      resolved: prevLive.filter((f) => !now.has(findingKey(f))),
      added: v.findings.filter((f) => !before.has(findingKey(f))),
      carried: v.findings.filter((f) => before.has(findingKey(f))),
    };
  }, [prev, v]);

  const st = s.status === "in_review" ? slaState(s, now) : null;
  const due = new Date(s.slaDueAt);
  const aff = affiliate(s.affiliateId);
  const apState = approvalState(s, now);

  return (
    <div className="flex min-h-screen flex-col">
      {/* Header */}
      <div className="border-b border-line bg-surface px-6 pt-3 pb-3">
        <div className="text-[12px] text-ink-3">
          <Link href="/queue" className="hover:underline">
            Review queue
          </Link>{" "}
          / <Mono>{s.id}</Mono>
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <h1 className="text-[18px] font-semibold tracking-tight">{s.title}</h1>
          <StatusBadge s={s.status} />
          <TierBadge t={s.tier} title={s.tierReasons.join("\n")} />
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[12px] text-ink-2">
          <span className="flex items-center gap-1.5">
            {PRODUCTS[s.product].name} <ChannelTag c={s.channel} />
            {aff && <span className="text-ink-3">via {aff.name}</span>}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="text-ink-3">Submitter</span> <PersonChip id={s.submitterId} />
          </span>
          <span className="flex items-center gap-1.5">
            <span className="text-ink-3">Reviewer</span>
            {isReviewer && s.status === "in_review" ? (
              <select className="rounded border border-line-2 bg-surface px-1 py-0.5 text-[12px]" value={s.assigneeId} onChange={(e) => store.assign(s.id, e.target.value)} aria-label="Reassign reviewer">
                {REVIEWERS.concat(person("jkessler")!).map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            ) : (
              <PersonChip id={s.assigneeId} />
            )}
          </span>
          {st && (
            <span className={cx("font-medium", st === "overdue" ? "text-blocker-ink" : st === "at_risk" ? "text-major-ink" : "")}>
              SLA {st === "overdue" ? `overdue by ${fmtHours(businessHoursBetween(due, now))}` : `due in ${fmtHours(businessHoursBetween(now, due))}`}
            </span>
          )}
          <span>
            <span className="text-ink-3">Launch</span> {fmtDate(s.launchDate)} ({relTime(s.launchDate, now.getTime())})
          </span>
          {s.reach && (
            <span>
              <span className="text-ink-3">Reach</span> {s.reach}
            </span>
          )}
        </div>
        {(s.audience || s.tierReasons.length > 0) && (
          <div className="mt-1.5 flex flex-wrap gap-x-5 text-[12px] text-ink-3">
            {s.audience && (
              <span>
                Targeting: <span className="text-ink-2">{s.audience}</span>
              </span>
            )}
            <span>Routing: {s.tierReasons.join(" · ")}</span>
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col xl:flex-row">
        {/* Left: asset */}
        <div className="min-w-0 flex-1 px-6 py-4">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <div className="flex rounded-md border border-line-2 bg-surface p-0.5">
              {s.versions.map((x) => (
                <button
                  key={x.n}
                  onClick={() => {
                    setVn(x.n);
                    setActive(null);
                    setEditing(false);
                  }}
                  className={cx("rounded px-2.5 py-1 text-[12px] font-medium", x.n === v.n ? "bg-ink text-white" : "text-ink-2 hover:bg-sunken")}
                  title={`${fmtDate(x.createdAt, true)} by ${person(x.createdBy)?.name ?? x.createdBy}`}
                >
                  v{x.n}
                  <span className={cx("ml-1 font-normal", x.n === v.n ? "text-white/60" : "text-ink-3")}>{relTime(x.createdAt, now.getTime())}</span>
                </button>
              ))}
            </div>
            <span className="text-[12px] text-ink-3">
              {person(v.createdBy)?.name ?? "System"} · {fmtDate(v.createdAt, true)}
            </span>
            <div className="ml-auto flex items-center gap-3 text-[11px] text-ink-3">
              <Legend />
            </div>
          </div>
          {v.note && (
            <div className="mb-3 rounded-md border border-line bg-surface px-3 py-2 text-[12.5px]">
              <span className="text-ink-3">Note on v{v.n}: </span>
              {v.note}
            </div>
          )}
          {canRevise && !editing && (
            <div className="mb-3 flex items-center justify-between gap-3 rounded-md border border-major/30 bg-major-wash px-3 py-2 text-[13px]">
              <span>
                Compliance returned this with <b>{v.findings.filter((f) => f.state === "required").length} required changes</b>. Fix them and resubmit; the reviewer only re-checks what changed.
              </span>
              <Button variant="primary" onClick={() => setEditing(true)}>
                Revise &amp; resubmit
              </Button>
            </div>
          )}
          {editing ? (
            <Reviser s={s} v={v} onDone={() => setEditing(false)} />
          ) : (
            <div onClick={() => setActive(null)}>
              <AssetView channel={s.channel} fields={v.fields} findings={v.findings} activeId={active} onSelect={(id) => { setActive(id); setTab("findings"); }} affiliateId={s.affiliateId} />
            </div>
          )}
        </div>

        {/* Right: review panel */}
        <aside className="flex w-full shrink-0 flex-col border-l border-line bg-plane xl:sticky xl:top-0 xl:h-screen xl:w-[440px]">
          {s.approval && <ApprovalCard s={s} state={apState} />}
          <AiPanel s={s} v={v} canRun={isReviewer && latest} />
          <div className="flex border-b border-line bg-surface px-2">
            {(
              [
                ["findings", `Findings`, live.length],
                ["changes", prev ? `Changes since v${prev.n}` : "Changes", delta ? delta.resolved.length + delta.added.length : 0],
                ["activity", "Activity", s.events.length],
              ] as const
            ).map(([k, label, n]) => (
              <button
                key={k}
                onClick={() => setTab(k)}
                className={cx("-mb-px border-b-2 px-2.5 py-2 text-[13px] font-medium", tab === k ? "border-ink text-ink" : "border-transparent text-ink-3 hover:text-ink-2")}
              >
                {label} <span className="text-ink-3 tnum">{n}</span>
              </button>
            ))}
          </div>
          <div className="scroll-thin flex-1 overflow-y-auto p-3">
            {tab === "findings" && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <SevCounts c={counts} />
                  <label className="flex items-center gap-1.5 text-[12px] text-ink-3">
                    <input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} /> Show dismissed ({v.findings.length - live.length})
                  </label>
                </div>
                {delta && (
                  <div className="rounded-md border border-line bg-surface px-3 py-2 text-[12px] text-ink-2">
                    Since v{prev!.n}: <b className="text-good">{delta.resolved.length} resolved</b> · <b className={delta.added.length ? "text-major-ink" : ""}>{delta.added.length} new</b> · {delta.carried.length} carried over.{" "}
                    <button className="text-accent-ink hover:underline" onClick={() => setTab("changes")}>
                      See diff
                    </button>
                  </div>
                )}
                {shown.map((f) => (
                  <FindingCard
                    key={f.id}
                    f={f}
                    active={active === f.id}
                    onSelect={() => setActive(f.id)}
                    canAct={canReview}
                    onState={(state, note) => store.setFindingState(s.id, v.n, f.id, state, note)}
                    assessment={assessments.get(f.id)}
                    fieldLabel={f.fieldKey ? fieldLabel(s.channel, f.fieldKey) : undefined}
                  />
                ))}
                {!shown.length && (
                  <div className="rounded-lg border border-dashed border-line-2 px-4 py-8 text-center text-[13px] text-ink-3">
                    No open findings on v{v.n}. {canReview ? "Read the asset once more, run the AI pass if you want a second opinion, then approve." : ""}
                  </div>
                )}
              </div>
            )}
            {tab === "changes" && <Changes s={s} v={v} prev={prev} delta={delta} />}
            {tab === "activity" && <Activity s={s} />}
          </div>
          {canReview && <DecisionBar s={s} v={v} me={me} />}
        </aside>
      </div>
    </div>
  );
}

function Legend() {
  return (
    <>
      {(
        [
          ["blocker", "var(--blocker)"],
          ["major", "var(--major)"],
          ["minor", "var(--minor)"],
          ["AI", "var(--ai)"],
        ] as const
      ).map(([l, c]) => (
        <span key={l} className="flex items-center gap-1">
          <span className="inline-block h-[3px] w-3 rounded" style={{ background: c }} />
          {l}
        </span>
      ))}
    </>
  );
}

function ApprovalCard({ s, state }: { s: Submission; state: ReturnType<typeof approvalState> }) {
  const a = s.approval!;
  const startRecert = useStore((st) => st.startRecert);
  const stale = a.rateSheetId !== CURRENT_RATE_SHEET.id;
  return (
    <div className={cx("border-b border-line px-4 py-3", state === "expired" ? "bg-blocker-wash" : state === "expiring" ? "bg-major-wash" : "bg-good-wash")}>
      <div className="flex items-center justify-between">
        <div className="text-[12px] text-ink-2">{s.decision === "approved_with_changes" ? "Approved with changes" : "Approved"}</div>
        <Mono className="rounded bg-surface px-1.5 py-0.5 font-semibold">{a.code}</Mono>
      </div>
      <div className="mt-1 text-[12px] text-ink-2">
        {fmtDate(a.approvedAt)} by {person(a.approvedBy)?.name} · rate sheet {a.rateSheetId} ·{" "}
        <span className={state === "expired" ? "font-medium text-blocker-ink" : state === "expiring" ? "font-medium text-major-ink" : ""}>
          {state === "expired" ? "expired" : "expires"} {fmtDate(a.expiresAt)}
        </span>
      </div>
      {a.conditions.length > 0 && (
        <ul className="mt-1.5 list-disc pl-4 text-[12px] text-ink-2">
          {a.conditions.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
      )}
      {(stale || state !== "active") && s.status !== "in_review" && (
        <div className="mt-2 flex items-center justify-between gap-2 text-[12px]">
          <span className="text-ink-2">{stale ? `Approved under ${a.rateSheetId}; current sheet is ${CURRENT_RATE_SHEET.id}.` : "Approval needs renewal to stay live."}</span>
          <Button size="sm" onClick={() => startRecert(s.id)}>
            Re-certify
          </Button>
        </div>
      )}
    </div>
  );
}

function AiPanel({ s, v, canRun }: { s: Submission; v: Version; canRun: boolean }) {
  const setAi = useStore((st) => st.setAi);
  const ai = v.ai;
  const run = async () => {
    setAi(s.id, v.n, { status: "running" });
    try {
      const res = await fetch("/api/review", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          product: s.product,
          channel: s.channel,
          audience: s.audience,
          fields: v.fields,
          ruleFindings: v.findings.filter((f) => f.source === "rule").map((f) => ({ id: f.id, ruleId: f.ruleId, severity: f.severity, title: f.title, quote: f.quote, message: f.message })),
        }),
      });
      const d = await res.json();
      if (d.status === "done") {
        setAi(
          s.id,
          v.n,
          { status: "done", model: d.model, provider: d.provider, ranAt: new Date().toISOString(), latencyMs: d.latencyMs, summary: d.summary, dropped: d.dropped, recommendedDecision: d.recommendedDecision, assessments: d.assessments },
          d.findings as Finding[],
        );
      } else setAi(s.id, v.n, { status: d.status === "unavailable" ? "unavailable" : "error", error: d.error, model: d.model, provider: d.provider, ranAt: new Date().toISOString() });
    } catch (e) {
      setAi(s.id, v.n, { status: "error", error: (e as Error).message, ranAt: new Date().toISOString() });
    }
  };
  const rec = { approve: "Approve", approve_with_changes: "Approve with changes", request_changes: "Request changes", reject: "Reject" };
  return (
    <div className="border-b border-line bg-surface px-4 py-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[12px] font-medium">
          <span className="rounded bg-ai-wash px-1 text-[11px] text-ai-ink">AI</span> Second-pass review
          {ai.status === "done" && <span className="font-normal text-ink-3">· {ai.model} · {((ai.latencyMs ?? 0) / 1000).toFixed(1)}s</span>}
        </div>
        {canRun && (
          <Button size="sm" onClick={run} disabled={ai.status === "running"}>
            {ai.status === "running" ? "Reviewing…" : ai.status === "done" ? "Re-run" : "Run"}
          </Button>
        )}
      </div>
      {ai.status === "not_run" && <p className="mt-1 text-[12px] text-ink-3">Checks net impression, implied claims and imagery that rules can&apos;t see. Every AI finding must quote the asset verbatim or it&apos;s discarded.</p>}
      {ai.status === "running" && <p className="mt-1 text-[12px] text-ink-3">Reading the asset against the rulebook, rate sheet and claims library…</p>}
      {ai.status === "done" && (
        <div className="mt-1.5 text-[12.5px] leading-relaxed text-ink-2">
          {ai.summary}
          <div className="mt-1 text-[11px] text-ink-3">
            Suggests: <b className="text-ink-2">{ai.recommendedDecision ? rec[ai.recommendedDecision] : "n/a"}</b> · {v.findings.filter((f) => f.source === "ai").length} added
            {ai.dropped ? ` · ${ai.dropped} discarded (unverifiable quote or duplicate)` : ""}
            {ai.assessments?.some((a) => a.verdict === "likely_false_positive") ? ` · ${ai.assessments.filter((a) => a.verdict === "likely_false_positive").length} rule finding(s) questioned` : ""}
          </div>
        </div>
      )}
      {(ai.status === "unavailable" || ai.status === "error") && (
        <p className="mt-1 text-[12px] text-major-ink">
          {ai.status === "unavailable" ? "AI review isn't configured on this deployment. " : "AI review failed: "}
          <span className="text-ink-3">{ai.error}</span>
          <span className="block text-ink-3">The deterministic findings above are unaffected. Review proceeds without the AI pass.</span>
        </p>
      )}
    </div>
  );
}

function Changes({ s, v, prev, delta }: { s: Submission; v: Version; prev?: Version; delta: { resolved: Finding[]; added: Finding[]; carried: Finding[] } | null }) {
  if (!prev || !delta) return <div className="px-2 py-8 text-center text-[13px] text-ink-3">First version: nothing to compare yet.</div>;
  const changed = v.fields.filter((f) => (prev.fields.find((p) => p.key === f.key)?.text ?? "") !== f.text);
  return (
    <div className="space-y-3">
      <div className="rounded-md border border-line bg-surface p-3 text-[12px]">
        <div className="mb-1 font-medium">Findings delta</div>
        {delta.resolved.map((f) => (
          <div key={f.id} className="text-good">
            ✓ {f.title}
            {f.quote ? <span className="text-ink-3"> “{f.quote.slice(0, 40)}”</span> : ""}
          </div>
        ))}
        {delta.added.map((f) => (
          <div key={f.id} className="text-major-ink">
            + {f.title}
            {f.quote ? <span className="text-ink-3"> “{f.quote.slice(0, 40)}”</span> : ""}
          </div>
        ))}
        {!delta.resolved.length && !delta.added.length && <div className="text-ink-3">No change in findings.</div>}
      </div>
      {changed.length === 0 && <div className="text-[12px] text-ink-3">No text changes between v{prev.n} and v{v.n}.</div>}
      {changed.map((f) => (
        <div key={f.key} className="rounded-md border border-line bg-surface p-3">
          <div className="mb-1 text-[10px] font-medium tracking-wider text-ink-3 uppercase">{fieldLabel(s.channel, f.key)}</div>
          <div className="text-[12.5px] leading-relaxed whitespace-pre-wrap">
            {diffWords(prev.fields.find((p) => p.key === f.key)?.text ?? "", f.text).map((p, i) =>
              p.added ? (
                <ins key={i} className="diff-add">
                  {p.value}
                </ins>
              ) : p.removed ? (
                <del key={i} className="diff-del">
                  {p.value}
                </del>
              ) : (
                <span key={i}>{p.value}</span>
              ),
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

function Activity({ s }: { s: Submission }) {
  const comment = useStore((st) => st.comment);
  const [body, setBody] = useState("");
  const items = [...s.events].sort((a, b) => b.at.localeCompare(a.at));
  const comments = new Map(s.comments.map((c) => [c.at.slice(0, 16) + c.by, c]));
  return (
    <div>
      <form
        className="mb-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (!body.trim()) return;
          comment(s.id, body.trim());
          setBody("");
        }}
      >
        <textarea className={cx(inputCls, "min-h-[60px]")} placeholder="Comment for the submitter or reviewers…" value={body} onChange={(e) => setBody(e.target.value)} />
        <div className="mt-1 flex justify-end">
          <Button size="sm" type="submit" disabled={!body.trim()}>
            Comment
          </Button>
        </div>
      </form>
      <ol className="space-y-2.5">
        {items.map((e) => {
          const c = e.type === "comment" ? comments.get(e.at.slice(0, 16) + e.by) : undefined;
          return (
            <li key={e.id} className="flex gap-2 text-[12px]">
              {e.by === "system" ? <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-sunken text-[10px] text-ink-3">⚙</span> : <Avatar id={e.by} size={20} />}
              <div className="min-w-0 flex-1">
                <div className="text-ink-3">
                  <span className="font-medium text-ink-2">{e.by === "system" ? "Redline" : person(e.by)?.name}</span> · {e.type.replace(/_/g, " ")}
                  {e.version ? ` · v${e.version}` : ""} · {fmtDate(e.at, true)}
                </div>
                <div className={cx("mt-0.5 leading-relaxed", c ? "rounded-md bg-surface px-2 py-1.5 whitespace-pre-wrap text-ink" : "text-ink-2")}>{c ? c.body : e.detail}</div>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function DecisionBar({ s, v, me }: { s: Submission; v: Version; me: string }) {
  const decide = useStore((st) => st.decide);
  const setFindingState = useStore((st) => st.setFindingState);
  const [mode, setMode] = useState<Decision | null>(null);
  const [text, setText] = useState("");
  const [days, setDays] = useState(s.product === "mortgage_prequal" ? 30 : 90);
  const live = v.findings.filter(isLive);
  const blockers = live.filter((f) => f.severity === "blocker");
  const required = live.filter((f) => f.state === "required");
  const needsSenior = s.tier === "enhanced" && !SENIOR.includes(me);
  const approveBlock = blockers.length ? `${blockers.length} open blocker${blockers.length === 1 ? "" : "s"}: fix, require, or dismiss with a reason` : required.length ? `${required.length} required change${required.length === 1 ? "" : "s"} outstanding` : needsSenior ? "Enhanced tier: needs senior analyst or counsel sign-off" : null;

  const open = (d: Decision) => {
    setMode(d);
    if (d === "changes_requested") {
      const list = required.length ? required : live.filter((f) => f.severity === "blocker" || f.severity === "major");
      setText(
        `Thanks ${person(s.submitterId)?.name.split(" ")[0]}, a few things to fix before this can run:\n\n` +
          list.map((f, i) => `${i + 1}. ${f.title}${f.quote ? `: “${f.quote.slice(0, 60)}”` : ""}${f.replacement ? ` → use “${f.replacement}”` : f.libraryRef ? ` → insert ${f.libraryRef} from the library` : ""}`).join("\n") +
          `\n\nEverything else looks fine. Resubmit and I'll only re-check what changed.`,
      );
    } else if (d === "approved_with_changes") {
      setText(live.filter((f) => f.replacement && f.quote).map((f) => `Replace “${f.quote}” with “${f.replacement}”`).join("\n"));
    } else setText("");
  };

  const submit = () => {
    if (mode === "changes_requested" && !required.length) {
      for (const f of live.filter((f) => f.severity === "blocker" || f.severity === "major")) setFindingState(s.id, v.n, f.id, "required");
    }
    const conditions = mode === "approved_with_changes" || mode === "approved" ? text.split("\n").map((x) => x.trim()).filter(Boolean) : undefined;
    decide(s.id, mode!, { conditions, message: mode === "changes_requested" || mode === "rejected" ? text : undefined, expiresInDays: days });
    setMode(null);
  };

  return (
    <div className="border-t border-line bg-surface p-3">
      {mode ? (
        <div className="space-y-2">
          <div className="text-[12px] font-medium">
            {mode === "approved" && "Approve"}
            {mode === "approved_with_changes" && "Approve with changes (submitter applies these verbatim; no re-review)"}
            {mode === "changes_requested" && `Request changes${required.length ? "" : " (open blockers and majors will be marked required)"}`}
            {mode === "rejected" && "Reject"}
          </div>
          {(mode === "approved" || mode === "approved_with_changes") && (
            <div className="flex items-center gap-2 text-[12px] text-ink-2">
              Approval valid for
              <select className="rounded border border-line-2 px-1 py-0.5" value={days} onChange={(e) => setDays(Number(e.target.value))}>
                {[30, 60, 90, 180].map((d) => (
                  <option key={d} value={d}>
                    {d} days
                  </option>
                ))}
              </select>
              <span className="text-ink-3">· tied to rate sheet {CURRENT_RATE_SHEET.id}</span>
            </div>
          )}
          <textarea
            className={cx(inputCls, "min-h-[110px] text-[12px]")}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={mode === "approved" ? "Conditions (optional, one per line)" : mode === "rejected" ? "Reason (required)" : ""}
          />
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="ghost" onClick={() => setMode(null)}>
              Cancel
            </Button>
            <Button size="sm" variant={mode === "rejected" ? "danger" : mode === "changes_requested" ? "primary" : "good"} disabled={(mode === "rejected" || mode === "approved_with_changes") && !text.trim()} onClick={submit}>
              Confirm
            </Button>
          </div>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-1.5">
            <Button variant="good" disabled={!!approveBlock} onClick={() => open("approved")} title={approveBlock ?? undefined}>
              Approve
            </Button>
            <Button disabled={needsSenior || live.some((f) => f.severity === "blocker" && f.state === "open")} onClick={() => open("approved_with_changes")} title={needsSenior ? "Enhanced tier: needs senior sign-off" : "Blockers must be marked required (and fixed by the listed edits) or dismissed"}>
              Approve w/ changes
            </Button>
            <Button variant="primary" onClick={() => open("changes_requested")}>
              Request changes
            </Button>
            <Button variant="danger" onClick={() => open("rejected")}>
              Reject
            </Button>
          </div>
          {approveBlock && <div className="mt-1.5 text-[11px] text-ink-3">Approve disabled: {approveBlock}.</div>}
        </>
      )}
    </div>
  );
}

function Reviser({ s, v, onDone }: { s: Submission; v: Version; onDone: () => void }) {
  const resubmit = useStore((st) => st.resubmit);
  const [fields, setFields] = useState<ContentField[]>(v.fields.map((f) => ({ ...f })));
  const [note, setNote] = useState("");
  const pre = useMemo(() => analyze({ product: s.product, channel: s.channel, fields, audience: s.audience }), [fields, s]);
  const c = countBySeverity(pre);
  const required = v.findings.filter((f) => f.state === "required");
  const set = (k: string, t: string) => setFields((fs) => fs.map((f) => (f.key === k ? { ...f, text: t } : f)));
  const applied = (f: Finding) => !pre.some((p) => findingKey(p) === findingKey(f));
  return (
    <div className="space-y-3">
      <div className="rounded-md border border-line bg-surface p-3">
        <div className="mb-2 text-[12px] font-medium">Required changes</div>
        <ul className="space-y-1.5">
          {required.map((f) => {
            const fld = fields.find((x) => x.key === f.fieldKey);
            const canApply = f.replacement && f.quote && fld?.text.includes(f.quote);
            return (
              <li key={f.id} className="flex items-start justify-between gap-2 text-[12px]">
                <span className={applied(f) ? "text-good line-through decoration-good/40" : "text-ink-2"}>
                  {applied(f) ? "✓ " : "○ "}
                  {f.title}
                  {f.quote && <span className="text-ink-3"> “{f.quote.slice(0, 50)}”</span>}
                </span>
                {canApply && (
                  <Button size="sm" onClick={() => set(f.fieldKey!, fld!.text.replace(f.quote!, f.replacement!))}>
                    Apply “{f.replacement!.slice(0, 24)}”
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      </div>
      {fields.map((f) => (
        <label key={f.key} className="block">
          <span className="mb-1 block text-[12px] font-medium text-ink-2">{fieldLabel(s.channel, f.key)}</span>
          <textarea className={cx(inputCls, "font-mono text-[12px]")} rows={Math.min(12, Math.max(2, Math.ceil(f.text.length / 90) + f.text.split("\n").length))} value={f.text} onChange={(e) => set(f.key, e.target.value)} />
        </label>
      ))}
      <input className={inputCls} placeholder="Note for the reviewer (what changed)" value={note} onChange={(e) => setNote(e.target.value)} />
      <div className="flex items-center justify-between rounded-md border border-line bg-surface px-3 py-2">
        <span className="flex items-center gap-2 text-[12px] text-ink-2">
          Live pre-check: <SevCounts c={c} compact />
        </span>
        <div className="flex gap-2">
          <Button variant="ghost" onClick={onDone}>
            Cancel
          </Button>
          <Button
            variant="primary"
            onClick={() => {
              resubmit(s.id, fields, note);
              onDone();
            }}
          >
            Resubmit v{s.versions.length + 1}
          </Button>
        </div>
      </div>
    </div>
  );
}
