"use client";

import Link from "next/link";
import { useMemo } from "react";
import { ColumnChart, HBars, LineChart } from "@/components/charts";
import { Avatar, Card, cx, PageHeader, Stat, TextLink } from "@/components/ui";
import { CURRENT_RATE_SHEET, REVIEWERS } from "@/lib/catalog";
import { useAllSubmissions, useNow } from "@/lib/hooks";
import { approvalState, eraStats, placementScore, slaState, topRules, weekly } from "@/lib/metrics";
import { analyze } from "@/lib/rules/engine";
import { REDLINE_WEEKS } from "@/lib/seed/history";
import { useStore } from "@/lib/store";
import { relTime } from "@/lib/time";

const days = (h: number) => `${(h / 8).toFixed(1)}d`;
const pct = (x: number) => `${Math.round(x * 100)}%`;

export default function Overview() {
  const all = useAllSubmissions();
  const live = useStore((s) => s.submissions);
  const placements = useStore((s) => s.placements);
  const anchor = useStore((s) => s.anchor);
  const now = useNow();
  const ref = useMemo(() => new Date(anchor), [anchor]);

  const weeks = useMemo(() => weekly(all, ref), [all, ref]);
  const era = useMemo(() => eraStats(all, ref), [all, ref]);
  const reasons = useMemo(() => topRules(all, new Date(ref.getTime() - REDLINE_WEEKS * 7 * 86400000), 8), [all, ref]);
  const liveIdx = weeks.findIndex((w) => w.redline);

  const open = live.filter((s) => s.status === "in_review");
  const overdue = open.filter((s) => slaState(s, now) === "overdue");
  const atRisk = open.filter((s) => slaState(s, now) === "at_risk");
  const express = open.filter((s) => s.tier === "express").length;
  const returned = live.filter((s) => s.status === "changes_requested").length;
  const approvedLive = all.filter((s) => s.approval && ["approved", "approved_with_changes"].includes(s.status));
  const expiring = approvedLive.filter((s) => approvalState(s, now) === "expiring");
  const openNotices = useStore((s) => s.notices).filter((n) => n.status !== "resolved");
  const expiredButLive = placements.filter((p) => {
    const s = live.find((x) => x.id === p.approvedSubmissionId);
    return s && approvalState(s, now) === "expired";
  });
  const staleSheet = live.filter((s) => s.approval && s.status !== "in_review" && s.approval.rateSheetId !== CURRENT_RATE_SHEET.id && analyze({ product: s.product, channel: s.channel, fields: s.versions[s.versions.length - 1].fields, rateSheet: CURRENT_RATE_SHEET }).some((f) => f.ruleId === "RATESHEET"));
  const scanned = placements.filter((p) => p.lastScan?.ok);
  const issues = scanned.filter((p) => (placementScore(p) ?? 100) < 80);

  const b = era.before;
  const a = era.after;
  const cmp = (now: number, was: number, lowerIsBetter: boolean, f: (x: number) => string) => {
    const better = lowerIsBetter ? now < was : now > was;
    return { text: `${f(was)} before`, tone: better ? ("good" as const) : ("bad" as const) };
  };

  return (
    <div>
      <PageHeader
        title="Overview"
        sub={`Marketing compliance · ClearPath Financial · rate sheet ${CURRENT_RATE_SHEET.id} in effect`}
        actions={
          <Link href="/queue" className="text-[13px] text-accent-ink hover:underline">
            Go to queue →
          </Link>
        }
      />
      <div className="space-y-4 px-6 py-5">
        {/* Today */}
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <Card title="Today" action={<span className="text-[12px] text-ink-3">live queue</span>}>
            <div className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
              <Stat label="In review" value={open.length} sub={`${express} in Express lane`} />
              <Stat label="Past SLA" value={<span className={overdue.length ? "text-blocker-ink" : ""}>{overdue.length}</span>} sub={atRisk.length ? `${atRisk.length} due within 2h` : "none at risk"} tone={atRisk.length ? "bad" : undefined} />
              <Stat label="With submitter" value={returned} sub="changes requested" />
              <Stat label="Open blockers" value={open.reduce((n, s) => n + s.versions[s.versions.length - 1].findings.filter((f) => f.severity === "blocker" && (f.state === "open" || f.state === "required")).length, 0)} sub="across the queue" />
            </div>
            <div className="mt-4 border-t border-line pt-3">
              <div className="mb-2 text-[12px] font-medium text-ink-2">Reviewer load</div>
              <table className="w-full text-[12px]">
                <tbody className="divide-y divide-line">
                  {REVIEWERS.concat().map((r) => {
                    const mine = open.filter((s) => s.assigneeId === r.id);
                    const od = mine.filter((s) => slaState(s, now) === "overdue").length;
                    const oldest = mine.map((s) => s.versions[s.versions.length - 1].createdAt).sort()[0];
                    return (
                      <tr key={r.id}>
                        <td className="py-1.5">
                          <span className="flex items-center gap-2">
                            <Avatar id={r.id} size={18} /> {r.name}
                          </span>
                        </td>
                        <td className="py-1.5 text-ink-3">{r.title}</td>
                        <td className="py-1.5 text-right tnum">{mine.length} open</td>
                        <td className={cx("py-1.5 text-right tnum", od ? "font-medium text-blocker-ink" : "text-ink-3")}>{od} overdue</td>
                        <td className="py-1.5 text-right text-ink-3 tnum">{oldest ? `oldest ${relTime(oldest, now.getTime()).replace(" ago", "")}` : ""}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>

          <Card title="Live approvals & partners" action={<TextLink href="/register" className="text-[12px]">Register →</TextLink>}>
            <ul className="divide-y divide-line text-[13px]">
              <Row href="/monitoring" tone={expiredButLive.length ? "bad" : undefined} n={expiredButLive.length} label="Approval expired, placement still live" hint="Partner page still running copy whose approval lapsed" />
              <Row href="/library#impact" tone={staleSheet.length ? "bad" : undefined} n={staleSheet.length} label={`Approved copy now off the rate sheet`} hint={`Advertised terms no longer match ${CURRENT_RATE_SHEET.id}; needs re-certification`} />
              <Row href="/register?f=expiring" tone={expiring.length ? "warn" : undefined} n={expiring.length} label="Approvals expiring in 14 days" hint="Renew, or let lapse if the campaign has ended" />
              <Row href="/monitoring" tone={issues.length ? "bad" : undefined} n={scanned.length ? issues.length : null} label="Partner placements with issues" hint={scanned.length ? `${scanned.length} of ${placements.length} scanned` : `${placements.length} placements, not scanned yet. Run a scan →`} />
              <Row href="/monitoring" tone={openNotices.length ? "warn" : undefined} n={openNotices.length} label="Open remediation notices" hint={openNotices.length ? "Partners asked to restore approved copy" : "None outstanding"} />
            </ul>
          </Card>
        </div>

        {/* Before / after */}
        <Card
          title={`Throughput: last ${a.weeks} weeks on Redline vs ${b.weeks} weeks on the Excel tracker`}
          action={<span className="rounded bg-sunken px-1.5 py-0.5 text-[11px] text-ink-3" title="History is generated from public benchmarks (4–10 business-day reviews, ~3 rounds). The live queue is real app state.">Illustrative baseline data</span>}
        >
          <div className="grid grid-cols-2 gap-x-6 gap-y-5 md:grid-cols-5">
            <Stat label="Median time to decision" value={days(a.medianCycleH)} sub={cmp(a.medianCycleH, b.medianCycleH, true, days).text} tone="good" />
            <Stat label="90th percentile" value={days(a.p90CycleH)} sub={cmp(a.p90CycleH, b.p90CycleH, true, days).text} tone="good" />
            <Stat label="Review rounds per asset" value={a.avgRounds.toFixed(2)} sub={`${b.avgRounds.toFixed(2)} before`} tone="good" />
            <Stat label="Approved on first submission" value={pct(a.firstPass)} sub={`${pct(b.firstPass)} before`} tone="good" />
            <Stat label="Decided per week" value={Math.round(a.perWeek)} sub={`${Math.round(b.perWeek)} before, same 4 reviewers`} tone="good" />
          </div>
          <div className="mt-5 grid gap-6 lg:grid-cols-2">
            <div>
              <div className="mb-1 text-[12px] font-medium text-ink-2">Median business days from submission to decision, by week</div>
              <LineChart
                ariaLabel="Median days to decision by week"
                data={weeks.map((w) => ({ label: w.label, value: w.medianCycleH / 8, partial: w.partial, sub: `${w.decided} decided · ${w.avgRounds.toFixed(1)} rounds avg` }))}
                fmt={(v) => `${v.toFixed(v < 10 && v % 1 ? 1 : 0)}d`}
                step={2}
                target={{ value: 2, label: "2-day target" }}
                marker={liveIdx > 0 ? { index: liveIdx, label: "Redline pilot" } : undefined}
              />
            </div>
            <div>
              <div className="mb-1 text-[12px] font-medium text-ink-2">Assets decided per week</div>
              <ColumnChart
                ariaLabel="Assets decided per week"
                data={weeks.map((w) => ({ label: w.label, value: w.decided, partial: w.partial, sub: `${pct(w.firstPass || 0)} first-pass · ${pct(w.slaMet || 0)} within SLA${w.partial ? " · week in progress" : ""}` }))}
                fmt={(v) => `${v}`}
                step={20}
                marker={liveIdx > 0 ? { index: liveIdx, label: "Redline pilot" } : undefined}
              />
            </div>
          </div>
        </Card>

        <div className="grid gap-4 lg:grid-cols-2">
          <Card title={`Why assets get sent back · last ${REDLINE_WEEKS} weeks`} action={<TextLink href="/rules" className="text-[12px]">Rulebook →</TextLink>}>
            <HBars rows={reasons.map((r) => ({ key: r.id, label: <span title={r.rule.citation}>{r.rule.title}</span>, value: r.n, sub: `${r.id} · ${r.rule.citation}` }))} />
            <p className="mt-3 text-[12px] text-ink-3">
              Most of these are stock phrases (&ldquo;approved in minutes&rdquo;, &ldquo;no credit impact&rdquo;) or mechanical misses (trigger terms, numbers off the rate sheet, a rate not stated as an APR). The pre-check catches both before submission, which is where the drop in review rounds comes from.
            </p>
          </Card>
          <Card title="Where the time went (before)">
            <div className="space-y-2.5 text-[12.5px] leading-relaxed text-ink-2">
              <p>
                <b className="text-ink">One queue.</b> A clean SMS reminder waited behind a prescreened mailer. Now the pre-check routes clean, low-risk work to an Express lane with a 4-hour SLA, and mortgage, prescreen, influencer and affiliate work goes to senior reviewers.
              </p>
              <p>
                <b className="text-ink">Feedback in email threads.</b> Comments like “fix the APR thing” cost a round. Findings now point at the exact words, cite the rule, and carry pre-cleared library text to paste in.
              </p>
              <p>
                <b className="text-ink">Full re-reads on resubmission.</b> Reviewers re-read the whole asset each round. Now they see a word-level diff and which findings were resolved, so a re-review takes minutes.
              </p>
              <p>
                <b className="text-ink">No approval memory.</b> Approvals lived in a spreadsheet with no expiry or rate-sheet link. Now each approval has a code, an expiry and the rate sheet it was checked against, so a pricing change flags every live asset it breaks.
              </p>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}

function Row({ href, n, label, hint, tone }: { href: string; n: number | null; label: string; hint?: string; tone?: "bad" | "warn" }) {
  return (
    <li>
      <Link href={href} className="flex items-center gap-3 py-2 hover:bg-sunken/50">
        <span className={cx("w-8 text-right text-[18px] font-semibold tnum", n === null ? "text-ink-3" : tone === "bad" && n ? "text-blocker-ink" : tone === "warn" && n ? "text-major-ink" : "text-ink")}>{n ?? "n/a"}</span>
        <span className="min-w-0 flex-1">
          <span className="block">{label}</span>
          {hint && <span className="block text-[12px] text-ink-3">{hint}</span>}
        </span>
        <span className="text-ink-3">›</span>
      </Link>
    </li>
  );
}
