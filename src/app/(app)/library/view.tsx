"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Button, Card, ChannelTag, cx, Mono, PageHeader, PersonChip, ProductTag, SevCounts } from "@/components/ui";
import { CURRENT_RATE_SHEET, RATE_SHEETS } from "@/lib/catalog";
import { useHashScroll, useNow } from "@/lib/hooks";
import { LIBRARY, type LibraryItem } from "@/lib/library";
import { approvalState } from "@/lib/metrics";
import { analyze, countBySeverity } from "@/lib/rules/engine";
import { useStore } from "@/lib/store";
import { fmtDate } from "@/lib/time";
import type { RateSheet, Submission } from "@/lib/types";

const pct = (n: number) => `${n.toFixed(2)}%`;
const usd = (n: number) => `$${n.toLocaleString("en-US")}`;

function sheetRows(rs: RateSheet): { group: string; label: string; value: string }[] {
  const pl = rs.personalLoan;
  const cc = rs.creditCard;
  return [
    { group: "Personal loan", label: "APR range (with autopay)", value: `${pct(pl.aprMin)} to ${pct(pl.aprMax)}` },
    { group: "Personal loan", label: "Autopay discount", value: `${pl.autopayDiscount.toFixed(2)} pts` },
    { group: "Personal loan", label: "Origination fee", value: `${pl.originationFeeMin}% to ${pl.originationFeeMax}%` },
    { group: "Personal loan", label: "Amounts", value: `${usd(pl.amountMin)} to ${usd(pl.amountMax)}` },
    { group: "Personal loan", label: "Terms", value: pl.termMonths.join(", ") + " months" },
    { group: "Credit card", label: "Intro APR, purchases", value: `0% for ${cc.introPurchaseMonths} months` },
    { group: "Credit card", label: "Intro APR, balance transfers", value: `0% for ${cc.introBtMonths} months` },
    { group: "Credit card", label: "Go-to APR", value: `${pct(cc.goToAprMin)} to ${pct(cc.goToAprMax)} variable` },
    { group: "Credit card", label: "Balance transfer fee", value: `${cc.btFeeIntroPct}% intro, then ${cc.btFeePct}% (min $${cc.btFeeMin})` },
    { group: "Credit card", label: "Cash advance / penalty APR", value: `${pct(cc.cashAdvanceApr)} / ${pct(cc.penaltyApr)}` },
    { group: "Credit card", label: "Annual fee · cash back", value: `$${cc.annualFee} · ${cc.cashBackPct}%` },
    { group: "Secured card", label: "APR · min deposit", value: `${pct(rs.securedCard.apr)} variable · ${usd(rs.securedCard.minDeposit)}` },
    ...rs.mortgage.products.map((m) => ({
      group: `Mortgage (as of ${fmtDate(rs.mortgage.asOf)})`,
      label: m.name,
      value: `${m.rate.toFixed(3)}% rate · ${m.apr.toFixed(3)}% APR · ${m.points} pts`,
    })),
  ];
}

function snippet(text: string) {
  return text.replace(/\s+/g, " ").trim().split(" ").slice(0, 6).join(" ").toLowerCase();
}

export default function LibraryPage() {
  useHashScroll();
  const router = useRouter();
  const subs = useStore((s) => s.submissions);
  const startRecert = useStore((s) => s.startRecert);
  const now = useNow();
  const [cmpId, setCmpId] = useState(RATE_SHEETS[RATE_SHEETS.length - 2]?.id ?? CURRENT_RATE_SHEET.id);
  const prev = RATE_SHEETS.find((r) => r.id === cmpId) ?? CURRENT_RATE_SHEET;
  const cur = sheetRows(CURRENT_RATE_SHEET);
  const old = sheetRows(prev);
  const changed = cur.filter((r, i) => old[i]?.value !== r.value).length;

  const impact = useMemo(() => {
    return subs
      .filter((s) => s.approval && (s.status === "approved" || s.status === "approved_with_changes") && approvalState(s, now) !== "expired" && s.approval.rateSheetId !== CURRENT_RATE_SHEET.id)
      .map((s) => {
        const last = s.versions[s.versions.length - 1];
        const fs = analyze({ product: s.product, channel: s.channel, fields: last.fields, audience: s.audience, rateSheet: CURRENT_RATE_SHEET });
        return { s, fs, breaks: fs.filter((f) => f.ruleId === "RATESHEET") };
      })
      .sort((a, b) => b.breaks.length - a.breaks.length);
  }, [subs, now]);
  const recerts = subs.filter((s) => s.status === "in_review" && s.events.some((e) => e.type === "recertified"));

  const usedIn = useMemo(() => {
    const m: Record<string, Submission[]> = {};
    for (const item of LIBRARY) {
      const key = snippet(item.text);
      m[item.id] = subs.filter((s) => s.versions.length && s.versions[s.versions.length - 1].fields.some((f) => f.text.replace(/\s+/g, " ").toLowerCase().includes(key)));
    }
    return m;
  }, [subs]);

  const disclosures = LIBRARY.filter((l) => l.kind === "disclosure");
  const claims = LIBRARY.filter((l) => l.kind === "claim");

  return (
    <div>
      <PageHeader
        title="Library & rate sheet"
        sub="Pre-cleared disclosures and claims are generated from the rate sheet in effect, so the numbers in approved language always reconcile. When pricing changes, every live approval checked against an older sheet is re-tested."
      />
      <div className="space-y-4 px-6 py-5">
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
          <Card
            title={
              <span>
                Rate sheet <Mono>{CURRENT_RATE_SHEET.id}</Mono> <span className="font-normal text-ink-3">effective {fmtDate(CURRENT_RATE_SHEET.effective)}</span>
              </span>
            }
            action={
              <label className="flex items-center gap-1.5 text-[12px] text-ink-3">
                compare with
                <select className="rounded border border-line-2 bg-surface px-1 py-0.5 text-[12px] text-ink" value={cmpId} onChange={(e) => setCmpId(e.target.value)}>
                  {RATE_SHEETS.filter((r) => r.id !== CURRENT_RATE_SHEET.id).map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.id}
                    </option>
                  ))}
                </select>
              </label>
            }
            pad={false}
          >
            <table className="w-full text-[12.5px]">
              <tbody>
                {cur.map((r, i) => {
                  const was = old[i]?.value;
                  const diff = was !== undefined && was !== r.value;
                  const groupStart = i === 0 || cur[i - 1].group !== r.group;
                  return (
                    <tr key={r.group + r.label} className={cx(groupStart && "border-t border-line")}>
                      <td className="w-[130px] px-4 py-1.5 align-top text-[11px] text-ink-3">{groupStart ? r.group : ""}</td>
                      <td className="py-1.5 pr-2 text-ink-2">{r.label}</td>
                      <td className="py-1.5 pr-4 text-right tnum">
                        {diff && <del className="diff-del mr-1.5 text-[11.5px]">{was}</del>}
                        <span className={diff ? "diff-add rounded px-0.5 font-medium" : ""}>{r.value}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <div className="border-t border-line px-4 py-2 text-[12px] text-ink-3">
              {changed} value{changed === 1 ? "" : "s"} changed since {prev.id}. Rate sheets are published by Treasury/Pricing; Redline imports them and regenerates the library.
            </div>
          </Card>

          <Card
            title={
              <span id="impact" className="scroll-mt-4">
                Rate-sheet impact on live approvals
              </span>
            }
            action={<span className="text-[12px] text-ink-3">{impact.length} approvals checked against an older sheet</span>}
            pad={false}
          >
            {impact.length === 0 && recerts.length === 0 ? (
              <div className="px-4 py-8 text-center text-[12.5px] text-ink-3">Every live approval was checked against {CURRENT_RATE_SHEET.id}.</div>
            ) : (
              <ul className="divide-y divide-line">
                {impact.map(({ s, fs, breaks }) => (
                  <li key={s.id} className="flex items-start gap-3 px-4 py-2.5">
                    <div className="min-w-0 flex-1">
                      <Link href={`/review/${s.id}`} className="block truncate text-[13px] font-medium hover:underline">
                        <span className="mr-1.5 font-mono text-[11px] font-normal text-ink-3">{s.id}</span>
                        {s.title}
                      </Link>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[12px] text-ink-3">
                        <Mono>{s.approval!.code}</Mono> · approved on <Mono>{s.approval!.rateSheetId}</Mono> · expires {fmtDate(s.approval!.expiresAt)}
                      </div>
                      {breaks.length > 0 ? (
                        <div className="mt-1 space-y-0.5">
                          {breaks.map((f) => (
                            <div key={f.id} className="text-[12px] text-blocker-ink">
                              “{f.quote}” {f.replacement ? <>→ <span className="rounded bg-good-wash px-1 text-good">{f.replacement}</span></> : null}
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="mt-1 text-[12px] text-good">Advertised terms still match {CURRENT_RATE_SHEET.id}. No re-certification needed.</div>
                      )}
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1.5">
                      {fs.length > 0 && <SevCounts c={countBySeverity(fs)} compact />}
                      {breaks.length > 0 && (
                        <Button
                          size="sm"
                          variant="primary"
                          onClick={() => {
                            startRecert(s.id);
                            router.push(`/review/${s.id}`);
                          }}
                        >
                          Re-certify
                        </Button>
                      )}
                    </div>
                  </li>
                ))}
                {recerts.map((s) => (
                  <li key={s.id} className="flex items-center gap-3 px-4 py-2.5 text-[12.5px]">
                    <span className="rounded bg-accent-wash px-1.5 py-px text-[11px] font-medium text-accent-ink">Re-certifying</span>
                    <Link href={`/review/${s.id}`} className="min-w-0 flex-1 truncate hover:underline">
                      <span className="mr-1.5 font-mono text-[11px] text-ink-3">{s.id}</span>
                      {s.title}
                    </Link>
                    <PersonChip id={s.assigneeId} />
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <Card title={`Pre-cleared disclosures · ${disclosures.length}`} pad={false}>
          <div className="divide-y divide-line">
            {disclosures.map((l) => (
              <LibRow key={l.id} l={l} used={usedIn[l.id] ?? []} />
            ))}
          </div>
        </Card>

        <Card title={`Substantiated claims · ${claims.length}`} action={<span className="text-[12px] text-ink-3">FTC Act §5 requires a reasonable basis before a claim runs</span>} pad={false}>
          <div className="divide-y divide-line">
            {claims.map((l) => (
              <LibRow key={l.id} l={l} used={usedIn[l.id] ?? []} />
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}

function LibRow({ l, used }: { l: LibraryItem; used: Submission[] }) {
  const [copied, setCopied] = useState(false);
  return (
    <div id={l.id} className="grid scroll-mt-4 gap-4 px-4 py-3 md:grid-cols-[220px_minmax(0,1fr)_200px]">
      <div>
        <Mono className="text-ink">{l.id}</Mono>
        <div className="mt-0.5 text-[13px] font-medium">{l.title}</div>
        <div className="mt-1 flex flex-wrap gap-1">
          {l.products === "all" ? <span className="text-[11px] text-ink-3">All products</span> : l.products.map((p) => <span key={p} className="text-[11px]"><ProductTag p={p} /></span>)}
        </div>
        {l.channels && (
          <div className="mt-1 flex flex-wrap gap-1">
            {l.channels.map((c) => (
              <ChannelTag key={c} c={c} />
            ))}
          </div>
        )}
      </div>
      <div className="min-w-0">
        <div className="rounded border border-line bg-plane px-3 py-2 text-[12.5px] leading-relaxed whitespace-pre-wrap">{l.text}</div>
        <div className="mt-1.5 text-[12px] text-ink-2">
          <span className="text-ink-3">When to use: </span>
          {l.usage}
        </div>
        {l.substantiation && (
          <div className="mt-1 text-[12px] text-ink-2">
            <span className="text-ink-3">Substantiation on file: </span>
            {l.substantiation}
          </div>
        )}
      </div>
      <div className="space-y-1 text-[12px] text-ink-3">
        <button
          className="text-accent-ink hover:underline"
          onClick={() => {
            navigator.clipboard?.writeText(l.text);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
        >
          {copied ? "Copied" : "Copy text"}
        </button>
        <div>
          Owner <PersonChip id={l.owner} />
        </div>
        <div>Reviewed {fmtDate(l.lastReviewed)}</div>
        {l.source && <div className="text-[11px]">Source: {l.source}</div>}
        <div>
          {used.length ? (
            <span title={used.map((s) => `${s.id} ${s.title}`).join("\n")}>
              In {used.length} asset{used.length === 1 ? "" : "s"}: {used.slice(0, 3).map((s, i) => (
                <span key={s.id}>
                  {i ? ", " : ""}
                  <Link href={`/review/${s.id}`} className="font-mono text-[11px] text-accent-ink hover:underline">
                    {s.id.slice(3)}
                  </Link>
                </span>
              ))}
              {used.length > 3 ? ` +${used.length - 3}` : ""}
            </span>
          ) : (
            "Not used in current assets"
          )}
        </div>
      </div>
    </div>
  );
}
