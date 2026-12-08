"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { ChannelTag, cx, Empty, inputCls, Mono, PageHeader, PersonChip, SevCounts, StatusBadge, TierBadge, Button } from "@/components/ui";
import { CHANNELS, person, PRODUCTS, REVIEWERS } from "@/lib/catalog";
import { useNow } from "@/lib/hooks";
import { median, slaState } from "@/lib/metrics";
import { countBySeverity } from "@/lib/rules/engine";
import { affiliate } from "@/lib/seed/affiliates";
import { useStore } from "@/lib/store";
import { businessHoursBetween, fmtHours, relTime } from "@/lib/time";
import type { Channel, ProductId, RiskTier, Submission } from "@/lib/types";

type View = "mine" | "open" | "returned" | "decided" | "submitted";

export default function QueuePage() {
  const subs = useStore((s) => s.submissions);
  const me = useStore((s) => s.me);
  const isMarketing = ["marketing", "partnerships"].includes(person(me)?.team ?? "");
  const [view, setView] = useState<View>(isMarketing ? "submitted" : "open");
  const [product, setProduct] = useState<ProductId | "">("");
  const [channel, setChannel] = useState<Channel | "">("");
  const [tier, setTier] = useState<RiskTier | "">("");
  const [assignee, setAssignee] = useState("");
  const [q, setQ] = useState("");
  const now = useNow();
  const router = useRouter();

  const rows = useMemo(() => {
    let r = subs.filter((s) => !s.historical);
    if (view === "mine") r = r.filter((s) => s.assigneeId === me && s.status === "in_review");
    if (view === "open") r = r.filter((s) => s.status === "in_review");
    if (view === "returned") r = r.filter((s) => s.status === "changes_requested");
    if (view === "decided") r = r.filter((s) => ["approved", "approved_with_changes", "rejected"].includes(s.status));
    if (view === "submitted") r = r.filter((s) => s.submitterId === me);
    if (product) r = r.filter((s) => s.product === product);
    if (channel) r = r.filter((s) => s.channel === channel);
    if (tier) r = r.filter((s) => s.tier === tier);
    if (assignee) r = r.filter((s) => s.assigneeId === assignee);
    if (q.trim()) {
      const t = q.toLowerCase();
      r = r.filter((s) => s.id.toLowerCase().includes(t) || s.title.toLowerCase().includes(t) || (s.approval?.code ?? "").toLowerCase().includes(t));
    }
    const pri = (s: Submission) => (s.status === "in_review" ? 0 : s.status === "changes_requested" ? 1 : 2);
    return r.sort((a, b) => pri(a) - pri(b) || (pri(a) === 0 ? a.slaDueAt.localeCompare(b.slaDueAt) : b.updatedAt.localeCompare(a.updatedAt)));
  }, [subs, view, product, channel, tier, assignee, q, me]);

  const open = subs.filter((s) => s.status === "in_review");
  const overdue = open.filter((s) => slaState(s, now) === "overdue").length;
  const waits = open.map((s) => (now.getTime() - new Date(s.versions[s.versions.length - 1].createdAt).getTime()) / 3600000);
  const views: { id: View; label: string; n: number }[] = [
    { id: "mine", label: "Assigned to me", n: open.filter((s) => s.assigneeId === me).length },
    { id: "open", label: "All in review", n: open.length },
    { id: "returned", label: "With submitter", n: subs.filter((s) => s.status === "changes_requested").length },
    { id: "decided", label: "Decided", n: subs.filter((s) => !s.historical && ["approved", "approved_with_changes", "rejected"].includes(s.status)).length },
    { id: "submitted", label: "Submitted by me", n: subs.filter((s) => s.submitterId === me).length },
  ];

  return (
    <div>
      <PageHeader
        title="Review queue"
        sub={
          <>
            {open.length} in review · <span className={overdue ? "text-blocker-ink" : ""}>{overdue} past SLA</span> · median wait {(() => { const h = median(waits) || 0; return h < 24 ? `${Math.round(h)}h` : `${(h / 24).toFixed(1)} days`; })()}
          </>
        }
        actions={
          <Link href="/submit">
            <Button variant="primary">New submission</Button>
          </Link>
        }
      />
      <div className="flex flex-wrap items-center gap-2 border-b border-line bg-surface px-6 py-2">
        <div className="flex rounded-md border border-line-2 p-0.5">
          {views.map((v) => (
            <button
              key={v.id}
              onClick={() => setView(v.id)}
              className={cx("rounded px-2.5 py-1 text-[12px] font-medium", view === v.id ? "bg-ink text-white" : "text-ink-2 hover:bg-sunken")}
            >
              {v.label} <span className={cx("tnum", view === v.id ? "text-white/70" : "text-ink-3")}>{v.n}</span>
            </button>
          ))}
        </div>
        <select className={cx(inputCls, "w-auto py-1 text-[12px]")} value={product} onChange={(e) => setProduct(e.target.value as ProductId | "")} aria-label="Product">
          <option value="">All products</option>
          {Object.entries(PRODUCTS).map(([k, v]) => (
            <option key={k} value={k}>
              {v.short}
            </option>
          ))}
        </select>
        <select className={cx(inputCls, "w-auto py-1 text-[12px]")} value={channel} onChange={(e) => setChannel(e.target.value as Channel | "")} aria-label="Channel">
          <option value="">All channels</option>
          {Object.entries(CHANNELS).map(([k, v]) => (
            <option key={k} value={k}>
              {v.label}
            </option>
          ))}
        </select>
        <select className={cx(inputCls, "w-auto py-1 text-[12px]")} value={tier} onChange={(e) => setTier(e.target.value as RiskTier | "")} aria-label="Tier">
          <option value="">All tiers</option>
          <option value="express">Express</option>
          <option value="standard">Standard</option>
          <option value="enhanced">Enhanced</option>
        </select>
        <select className={cx(inputCls, "w-auto py-1 text-[12px]")} value={assignee} onChange={(e) => setAssignee(e.target.value)} aria-label="Reviewer">
          <option value="">All reviewers</option>
          {REVIEWERS.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>
        <input className={cx(inputCls, "ml-auto w-56 py-1 text-[12px]")} placeholder="Search ID, title, approval code" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      <div className="px-6 py-4">
        <div className="overflow-hidden rounded-lg border border-line bg-surface">
          <table className="w-full text-left text-[13px]">
            <thead className="border-b border-line bg-sunken/60 text-[11px] font-medium tracking-wide text-ink-3 uppercase">
              <tr>
                <th className="px-3 py-2 font-medium">ID</th>
                <th className="px-3 py-2 font-medium">Asset</th>
                <th className="px-3 py-2 font-medium">Tier</th>
                <th className="px-3 py-2 font-medium">Open findings</th>
                <th className="px-3 py-2 font-medium">Rnd</th>
                <th className="px-3 py-2 font-medium">Reviewer</th>
                <th className="px-3 py-2 font-medium">SLA</th>
                <th className="px-3 py-2 font-medium">Launch</th>
                <th className="px-3 py-2 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((s) => {
                const v = s.versions[s.versions.length - 1];
                const counts = countBySeverity(v?.findings ?? []);
                const st = s.status === "in_review" ? slaState(s, now) : null;
                const due = new Date(s.slaDueAt);
                const launchBeforeSla = s.status === "in_review" && new Date(s.launchDate) < due;
                const aff = affiliate(s.affiliateId);
                return (
                  <tr key={s.id} onClick={() => router.push(`/review/${s.id}`)} className="cursor-pointer hover:bg-sunken/50">
                    <td className="px-3 py-2.5 align-top whitespace-nowrap">
                      <Mono className="text-ink-2">{s.id}</Mono>
                    </td>
                    <td className="px-3 py-2.5 align-top">
                      <Link href={`/review/${s.id}`} className="font-medium hover:underline" onClick={(e) => e.stopPropagation()}>
                        {s.title}
                      </Link>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[12px] text-ink-3">
                        <span>{PRODUCTS[s.product].short}</span>
                        <ChannelTag c={s.channel} />
                        {aff && <span>via {aff.name}</span>}
                        <span>· {person(s.submitterId)?.name}</span>
                        {s.reach && <span>· {s.reach}</span>}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 align-top">
                      <TierBadge t={s.tier} title={s.tierReasons.join("\n")} />
                    </td>
                    <td className="px-3 py-2.5 align-top">{v ? <SevCounts c={counts} compact /> : <span className="text-ink-3">n/a</span>}</td>
                    <td className="px-3 py-2.5 align-top tnum text-ink-2">v{s.versions.length}</td>
                    <td className="px-3 py-2.5 align-top">
                      <PersonChip id={s.assigneeId} />
                    </td>
                    <td className="px-3 py-2.5 align-top whitespace-nowrap">
                      {st ? (
                        <span className={cx("text-[12px] font-medium", st === "overdue" ? "text-blocker-ink" : st === "at_risk" ? "text-major-ink" : "text-ink-2")}>
                          {st === "overdue" ? "● Overdue " : st === "at_risk" ? "▲ Due " : "Due "}
                          {st === "overdue" ? `by ${fmtHours(businessHoursBetween(due, now))}` : `in ${fmtHours(businessHoursBetween(now, due))}`}
                        </span>
                      ) : (
                        <span className="text-[12px] text-ink-3">{s.decidedAt ? `decided ${relTime(s.decidedAt, now.getTime())}` : "n/a"}</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 align-top whitespace-nowrap">
                      <span className={cx("text-[12px]", launchBeforeSla ? "font-medium text-blocker-ink" : "text-ink-2")} title={launchBeforeSla ? "Launch date is before the review SLA" : undefined}>
                        {new Date(s.launchDate) < now ? "live " : ""}
                        {relTime(s.launchDate, now.getTime())}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 align-top">
                      <StatusBadge s={s.status} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {!rows.length && <Empty>Nothing here. {view === "mine" ? "Your queue is clear." : "Try another view or clear the filters."}</Empty>}
        </div>
        <p className="mt-3 text-[12px] text-ink-3">
          Sorted by SLA due. SLA clocks run in business hours (9:00–17:00 ET, Mon–Fri). Tier is set at submission from the pre-check result, product and channel: Express 4h, Standard 2 days, Enhanced 3 days with second-line sign-off.
        </p>
      </div>
    </div>
  );
}
