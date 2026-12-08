"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import { Button, Card, ChannelTag, cx, Empty, inputCls, Mono, PageHeader, PersonChip, ProductTag, StatusBadge } from "@/components/ui";
import { CURRENT_RATE_SHEET, person, PRODUCTS } from "@/lib/catalog";
import { useAllSubmissions, useNow } from "@/lib/hooks";
import { approvalState } from "@/lib/metrics";
import { affiliate } from "@/lib/seed/affiliates";
import { useStore } from "@/lib/store";
import { fmtDate } from "@/lib/time";
import type { Submission } from "@/lib/types";

type Filter = "active" | "expiring" | "expired" | "stale" | "all";

const FILTERS: { id: Filter; label: string }[] = [
  { id: "active", label: "In force" },
  { id: "expiring", label: "Expiring ≤14d" },
  { id: "stale", label: "Checked on older sheet" },
  { id: "expired", label: "Expired" },
  { id: "all", label: "All" },
];

function csv(rows: (string | number | undefined)[][]) {
  return rows.map((r) => r.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
}

function download(name: string, body: string) {
  const url = URL.createObjectURL(new Blob([body], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function RegisterPage() {
  return (
    <Suspense>
      <Register />
    </Suspense>
  );
}

function Register() {
  const params = useSearchParams();
  const router = useRouter();
  const all = useAllSubmissions();
  const live = useStore((s) => s.submissions);
  const now = useNow();
  const f = (params.get("f") as Filter) || "active";
  const [q, setQ] = useState("");
  const [limit, setLimit] = useState(60);

  const approved = useMemo(
    () =>
      all
        .filter((s) => s.approval && (s.status === "approved" || s.status === "approved_with_changes" || s.events.some((e) => e.type === "recertified")))
        .sort((a, b) => b.approval!.approvedAt.localeCompare(a.approval!.approvedAt)),
    [all],
  );

  const counts = useMemo(() => {
    const c: Record<Filter, number> = { active: 0, expiring: 0, expired: 0, stale: 0, all: approved.length };
    for (const s of approved) {
      const st = approvalState(s, now);
      if (st === "expired") c.expired++;
      else {
        c.active++;
        if (st === "expiring") c.expiring++;
        if (s.approval!.rateSheetId !== CURRENT_RATE_SHEET.id) c.stale++;
      }
    }
    return c;
  }, [approved, now]);

  const rows = approved.filter((s) => {
    const st = approvalState(s, now);
    if (f === "active" && st === "expired") return false;
    if (f === "expiring" && st !== "expiring") return false;
    if (f === "expired" && st !== "expired") return false;
    if (f === "stale" && (st === "expired" || s.approval!.rateSheetId === CURRENT_RATE_SHEET.id)) return false;
    if (q) {
      const hay = `${s.id} ${s.title} ${s.approval!.code} ${affiliate(s.affiliateId)?.name ?? ""}`.toLowerCase();
      if (!hay.includes(q.toLowerCase())) return false;
    }
    return true;
  });

  const exportRegister = () =>
    download(
      `clearpath-approval-register-${new Date().toISOString().slice(0, 10)}.csv`,
      csv([
        ["approval_code", "submission_id", "title", "product", "channel", "partner", "status", "approved_at", "approved_by", "expires_at", "approval_state", "rate_sheet", "review_rounds", "conditions"],
        ...approved.map((s) => [
          s.approval!.code,
          s.id,
          s.title,
          PRODUCTS[s.product].name,
          s.channel,
          affiliate(s.affiliateId)?.name ?? "",
          s.status,
          s.approval!.approvedAt,
          person(s.approval!.approvedBy)?.name ?? s.approval!.approvedBy,
          s.approval!.expiresAt,
          approvalState(s, now) ?? "",
          s.approval!.rateSheetId,
          s.reviewRounds ?? s.versions.length,
          s.approval!.conditions.join(" | "),
        ]),
      ]),
    );

  const exportAudit = () =>
    download(
      `clearpath-review-audit-log-${new Date().toISOString().slice(0, 10)}.csv`,
      csv([
        ["at", "submission_id", "title", "version", "actor", "event", "detail"],
        ...live
          .flatMap((s) => s.events.map((e) => ({ s, e })))
          .sort((a, b) => a.e.at.localeCompare(b.e.at))
          .map(({ s, e }) => [e.at, s.id, s.title, e.version ?? "", person(e.by)?.name ?? e.by, e.type, e.detail]),
      ]),
    );

  return (
    <div>
      <PageHeader
        title="Approval register"
        sub="Every approval carries a code that goes on the asset, an expiry, and the rate sheet it was checked against. This replaces the approvals tab of the tracker spreadsheet."
        actions={
          <div className="flex gap-2">
            <Button size="sm" onClick={exportAudit} title="Every submission, finding decision, comment and approval event, timestamped">
              Export audit log (CSV)
            </Button>
            <Button size="sm" variant="primary" onClick={exportRegister}>
              Export register (CSV)
            </Button>
          </div>
        }
      />
      <div className="space-y-4 px-6 py-5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex rounded-md border border-line bg-surface p-0.5">
            {FILTERS.map((x) => (
              <button
                key={x.id}
                onClick={() => router.replace(`/register?f=${x.id}`)}
                className={cx("rounded px-2.5 py-1 text-[12px]", f === x.id ? "bg-ink text-white" : "text-ink-2 hover:bg-sunken")}
              >
                {x.label} <span className={cx("tnum", f === x.id ? "text-white/70" : "text-ink-3")}>{counts[x.id]}</span>
              </button>
            ))}
          </div>
          <input className={cx(inputCls, "w-72 py-1 text-[12px]")} placeholder="Search code, ID, title, partner" value={q} onChange={(e) => setQ(e.target.value)} />
          <span className="text-[12px] text-ink-3">
            Mortgage approvals run 30 days (rates move daily). Everything else runs 90 days unless the reviewer sets otherwise.
          </span>
        </div>

        <Card pad={false}>
          {rows.length === 0 ? (
            <Empty>Nothing in this view.</Empty>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-[12.5px]">
                <thead>
                  <tr className="border-b border-line text-left text-[11px] tracking-wide text-ink-3 uppercase">
                    <th className="px-4 py-2 font-medium">Approval code</th>
                    <th className="px-2 py-2 font-medium">Asset</th>
                    <th className="px-2 py-2 font-medium">Product</th>
                    <th className="px-2 py-2 font-medium">Partner</th>
                    <th className="px-2 py-2 font-medium">Approved</th>
                    <th className="px-2 py-2 font-medium">Expires</th>
                    <th className="px-2 py-2 font-medium">Rate sheet</th>
                    <th className="px-4 py-2 font-medium">Conditions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {rows.slice(0, limit).map((s) => (
                    <RegisterRow key={s.id} s={s} now={now} />
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {rows.length > limit && (
            <div className="border-t border-line px-4 py-2 text-center">
              <button className="text-[12px] text-accent-ink hover:underline" onClick={() => setLimit((l) => l + 100)}>
                Show more ({rows.length - limit} remaining)
              </button>
            </div>
          )}
        </Card>
        <p className="text-[12px] text-ink-3">
          Rows without a link are pre-pilot records imported from the tracker spreadsheet: outcome, dates and code only. Illustrative data.
        </p>
      </div>
    </div>
  );
}

function RegisterRow({ s, now }: { s: Submission; now: Date }) {
  const a = s.approval!;
  const st = approvalState(s, now);
  const days = Math.round((new Date(a.expiresAt).getTime() - now.getTime()) / 86400000);
  const stale = a.rateSheetId !== CURRENT_RATE_SHEET.id;
  const recert = s.status === "in_review" && s.events.some((e) => e.type === "recertified");
  return (
    <tr className="hover:bg-sunken/40">
      <td className="px-4 py-2 whitespace-nowrap">
        <Mono className={cx(st === "expired" && "text-ink-3 line-through")}>{a.code}</Mono>
      </td>
      <td className="max-w-[340px] px-2 py-2">
        {s.historical ? (
          <span className="block truncate text-ink-2">
            <span className="mr-1.5 font-mono text-[11px] text-ink-3">{s.id}</span>
            {s.title}
          </span>
        ) : (
          <Link href={`/review/${s.id}`} className="block truncate hover:underline">
            <span className="mr-1.5 font-mono text-[11px] text-ink-3">{s.id}</span>
            {s.title}
          </Link>
        )}
        <span className="mt-0.5 flex items-center gap-1.5">
          <ChannelTag c={s.channel} />
          {recert && <StatusBadge s="in_review" />}
          {recert && <span className="text-[11px] text-ink-3">re-certification</span>}
        </span>
      </td>
      <td className="px-2 py-2">
        <ProductTag p={s.product} />
      </td>
      <td className="px-2 py-2 text-ink-2">{affiliate(s.affiliateId)?.name ?? <span className="text-ink-3">Owned</span>}</td>
      <td className="px-2 py-2 whitespace-nowrap">
        <div className="tnum">{fmtDate(a.approvedAt)}</div>
        <div className="text-[11px] text-ink-3">
          <PersonChip id={a.approvedBy} />
        </div>
      </td>
      <td className="px-2 py-2 whitespace-nowrap">
        <div className={cx("tnum", st === "expired" ? "text-ink-3" : st === "expiring" ? "font-medium text-major-ink" : "")}>{fmtDate(a.expiresAt)}</div>
        <div className={cx("text-[11px]", st === "expired" ? "text-ink-3" : st === "expiring" ? "text-major-ink" : "text-ink-3")}>
          {st === "expired" ? `expired ${-days}d ago` : `in ${days}d`}
        </div>
      </td>
      <td className="px-2 py-2 whitespace-nowrap">
        <Mono className={stale && st !== "expired" ? "text-major-ink" : "text-ink-2"}>{a.rateSheetId}</Mono>
        {stale && st !== "expired" && <div className="text-[11px] text-major-ink">not current</div>}
      </td>
      <td className="max-w-[260px] px-4 py-2 text-[12px] text-ink-2">
        {a.conditions.length ? <span title={a.conditions.join("\n")}>{a.conditions.length === 1 ? a.conditions[0] : `${a.conditions.length} conditions`}</span> : <span className="text-ink-3">None</span>}
      </td>
    </tr>
  );
}
