"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { FindingCard, SEVS } from "@/components/findings";
import { Button, Card, cx, Empty, inputCls, Mono, PageHeader, PersonChip, ProductTag, SevCounts, Stat } from "@/components/ui";
import { CURRENT_RATE_SHEET, person, PRODUCTS } from "@/lib/catalog";
import { useNow } from "@/lib/hooks";
import { approvalState, placementScore } from "@/lib/metrics";
import { countBySeverity } from "@/lib/rules/engine";
import { affiliate, AFFILIATES } from "@/lib/seed/affiliates";
import { type Notice, useStore } from "@/lib/store";
import { addBusinessHours, fmtDate, relTime } from "@/lib/time";
import type { Finding, Placement, ProductId, ScanResult, Submission } from "@/lib/types";

async function postScan(body: { url: string; product: ProductId; approvedText?: string; approvedCode?: string }): Promise<ScanResult> {
  try {
    const res = await fetch("/api/scan", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    if (!res.ok && res.status !== 200) {
      const j = await res.json().catch(() => ({}));
      return { at: new Date().toISOString(), ok: false, excerpt: "", findings: [], error: j.error ?? `Scanner returned HTTP ${res.status}` };
    }
    return (await res.json()) as ScanResult;
  } catch (e) {
    return { at: new Date().toISOString(), ok: false, excerpt: "", findings: [], error: (e as Error).message };
  }
}

function approvedFor(p: Placement, subs: Submission[]) {
  const s = subs.find((x) => x.id === p.approvedSubmissionId);
  const v = s?.versions[s.versions.length - 1];
  return { s, text: v ? v.fields.map((f) => f.text).join("\n") : undefined };
}

function Score({ v }: { v: number | null }) {
  if (v === null) return <span className="text-ink-3">n/a</span>;
  return <span className={cx("font-semibold tnum", v >= 90 ? "text-good" : v >= 70 ? "text-major-ink" : "text-blocker-ink")}>{v}</span>;
}

export default function MonitoringPage() {
  const placements = useStore((s) => s.placements);
  const subs = useStore((s) => s.submissions);
  const notices = useStore((s) => s.notices);
  const recordScan = useStore((s) => s.recordScan);
  const now = useNow();
  const [sel, setSel] = useState<string | null>(placements[0]?.id ?? null);
  const [busy, setBusy] = useState<Set<string>>(new Set());
  const [adhoc, setAdhoc] = useState<{ url: string; product: ProductId; result?: ScanResult; busy?: boolean }>({ url: "", product: "personal_loan" });

  const scan = async (p: Placement) => {
    setBusy((b) => new Set(b).add(p.id));
    const { s, text } = approvedFor(p, subs);
    const r = await postScan({ url: new URL(p.url, window.location.origin).toString(), product: p.product, approvedText: text, approvedCode: s?.approval?.code });
    recordScan(p.id, r);
    setBusy((b) => {
      const n = new Set(b);
      n.delete(p.id);
      return n;
    });
  };
  const scanAll = async () => {
    for (const p of placements) await scan(p);
  };

  const scanned = placements.filter((p) => p.lastScan?.ok);
  const withIssues = scanned.filter((p) => (placementScore(p) ?? 100) < 80);
  const openNotices = notices.filter((n) => n.status !== "resolved");
  const selected = placements.find((p) => p.id === sel);

  return (
    <div>
      <PageHeader
        title="Partner monitoring"
        sub="Approved copy drifts once it leaves the building. Each scan fetches the live partner page, pulls out the ClearPath block, re-runs the rulebook against today's rate sheet and diffs it against the approved version."
        actions={
          <Button variant="primary" size="sm" onClick={scanAll} disabled={busy.size > 0}>
            {busy.size ? `Scanning ${placements.length - busy.size + 1}/${placements.length}…` : "Scan all placements"}
          </Button>
        }
      />
      <div className="space-y-4 px-6 py-5">
        <Card>
          <div className="grid grid-cols-2 gap-6 md:grid-cols-4">
            <Stat label="Placements monitored" value={placements.length} sub={`${AFFILIATES.length} partners under agreement`} />
            <Stat label="Scanned" value={`${scanned.length}/${placements.length}`} sub={scanned.length ? `last ${relTime(scanned.map((p) => p.lastScan!.at).sort().at(-1)!, now.getTime())}` : "not yet run. Scan all to start"} />
            <Stat label="Placements with issues" value={<span className={withIssues.length ? "text-blocker-ink" : ""}>{withIssues.length}</span>} sub="score below 80" />
            <Stat label="Open remediation notices" value={openNotices.length} sub={openNotices.length ? `${openNotices.filter((n) => new Date(n.dueAt) < now).length} past cure date` : "none outstanding"} />
          </div>
        </Card>

        <Card pad={false} title="Placements" action={<span className="text-[12px] text-ink-3">In production this runs nightly on a cron; here it runs on demand.</span>}>
          <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-[12.5px]">
            <thead>
              <tr className="border-b border-line text-left text-[11px] tracking-wide text-ink-3 uppercase">
                <th className="px-4 py-2 font-medium">Partner / page</th>
                <th className="px-2 py-2 font-medium">Product</th>
                <th className="px-2 py-2 font-medium">Should be running</th>
                <th className="px-2 py-2 font-medium">Last scan</th>
                <th className="px-2 py-2 font-medium">Findings</th>
                <th className="px-2 py-2 text-right font-medium">Drift</th>
                <th className="px-2 py-2 text-right font-medium">Score</th>
                <th className="px-4 py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {placements.map((p) => {
                const { s } = approvedFor(p, subs);
                const ast = s ? approvalState(s, now) : null;
                const r = p.lastScan;
                return (
                  <tr key={p.id} onClick={() => setSel(p.id)} className={cx("cursor-pointer", sel === p.id ? "bg-accent-wash/50" : "hover:bg-sunken/40")}>
                    <td className="px-4 py-2">
                      <div className="font-medium">{affiliate(p.affiliateId)?.name}</div>
                      <div className="max-w-[300px] truncate font-mono text-[11px] text-ink-3">{p.url}</div>
                    </td>
                    <td className="px-2 py-2">
                      <ProductTag p={p.product} />
                    </td>
                    <td className="px-2 py-2 whitespace-nowrap">
                      {s?.approval ? (
                        <>
                          <Mono>{s.approval.code}</Mono>
                          <div className={cx("text-[11px]", ast === "expired" ? "font-medium text-blocker-ink" : ast === "expiring" ? "text-major-ink" : "text-ink-3")}>
                            {ast === "expired" ? `approval expired ${fmtDate(s.approval.expiresAt)}` : `valid to ${fmtDate(s.approval.expiresAt)}`}
                          </div>
                        </>
                      ) : (
                        <span className="text-ink-3">No approved creative</span>
                      )}
                    </td>
                    <td className="px-2 py-2 whitespace-nowrap text-ink-2">{busy.has(p.id) ? "scanning…" : r ? (r.ok ? relTime(r.at, now.getTime()) : <span className="text-blocker-ink">failed</span>) : <span className="text-ink-3">never</span>}</td>
                    <td className="px-2 py-2">{r?.ok ? r.findings.length ? <SevCounts c={countBySeverity(r.findings)} compact /> : <span className="text-good">clean</span> : null}</td>
                    <td className="px-2 py-2 text-right tnum">{r?.ok && r.driftScore !== undefined ? <span className={r.driftScore > 0.05 ? "text-major-ink" : "text-ink-2"}>{Math.round(r.driftScore * 100)}%</span> : null}</td>
                    <td className="px-2 py-2 text-right">{r ? <Score v={placementScore(p)} /> : null}</td>
                    <td className="px-4 py-2 text-right">
                      <Button
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSel(p.id);
                          scan(p);
                        }}
                        disabled={busy.has(p.id)}
                      >
                        {r ? "Rescan" : "Scan"}
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          </div>
        </Card>

        {selected && <PlacementDetail key={selected.id} p={selected} sub={approvedFor(selected, subs)} busy={busy.has(selected.id)} onScan={() => scan(selected)} notices={notices.filter((n) => n.placementId === selected.id)} />}

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <Card title="Partner scorecard">
            <table className="w-full text-[12.5px]">
              <thead>
                <tr className="border-b border-line text-left text-[11px] tracking-wide text-ink-3 uppercase">
                  <th className="py-1.5 font-medium">Partner</th>
                  <th className="py-1.5 font-medium">Type</th>
                  <th className="py-1.5 text-right font-medium">Placements</th>
                  <th className="py-1.5 text-right font-medium">Notices</th>
                  <th className="py-1.5 text-right font-medium">Avg score</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {AFFILIATES.map((a) => {
                  const ps = placements.filter((p) => p.affiliateId === a.id);
                  const scores = ps.map(placementScore).filter((x): x is number => x !== null);
                  const avg = scores.length ? Math.round(scores.reduce((x, y) => x + y, 0) / scores.length) : null;
                  return (
                    <tr key={a.id}>
                      <td className="py-1.5">
                        <div className="font-medium">{a.name}</div>
                        <div className="text-[11px] text-ink-3">agreement {fmtDate(a.agreementSigned)}</div>
                      </td>
                      <td className="py-1.5 text-ink-2 capitalize">{a.type.replace("_", " ")}</td>
                      <td className="py-1.5 text-right tnum">{ps.length || <span className="text-ink-3">0</span>}</td>
                      <td className="py-1.5 text-right tnum">{notices.filter((n) => n.affiliateId === a.id).length}</td>
                      <td className="py-1.5 text-right">{ps.length ? <Score v={avg} /> : <span className="text-[11px] text-ink-3">{a.type === "influencer" ? "posts reviewed pre-publication" : "n/a"}</span>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Card>

          <Card title="Check any page">
            <p className="mb-3 text-[12px] text-ink-2">
              Paste a public URL (a partner page, a competitor&apos;s page, a page you found in a search) and run the same rulebook against it. Pages that tag the ClearPath block with <Mono>data-advertiser=&quot;clearpath&quot;</Mono> are scanned precisely; otherwise the scanner pulls the text around brand mentions.
            </p>
            <form
              className="flex flex-wrap gap-2"
              onSubmit={async (e) => {
                e.preventDefault();
                if (!adhoc.url.trim()) return;
                setAdhoc((a) => ({ ...a, busy: true, result: undefined }));
                const url = /^https?:\/\//i.test(adhoc.url.trim()) ? adhoc.url.trim() : adhoc.url.trim().startsWith("/") ? new URL(adhoc.url.trim(), window.location.origin).toString() : `https://${adhoc.url.trim()}`;
                const r = await postScan({ url, product: adhoc.product });
                setAdhoc((a) => ({ ...a, busy: false, result: r }));
              }}
            >
              <input className={cx(inputCls, "min-w-[220px] flex-1")} placeholder="https://… or /partners/loanpilot/best-debt-consolidation-loans" value={adhoc.url} onChange={(e) => setAdhoc((a) => ({ ...a, url: e.target.value }))} />
              <select className={cx(inputCls, "w-auto")} value={adhoc.product} onChange={(e) => setAdhoc((a) => ({ ...a, product: e.target.value as ProductId }))}>
                {Object.entries(PRODUCTS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.short}
                  </option>
                ))}
              </select>
              <Button type="submit" variant="primary" disabled={adhoc.busy || !adhoc.url.trim()}>
                {adhoc.busy ? "Scanning…" : "Scan"}
              </Button>
            </form>
            {adhoc.result && (
              <div className="mt-3">
                {!adhoc.result.ok ? (
                  <div className="rounded bg-blocker-wash px-3 py-2 text-[12px] text-blocker-ink">{adhoc.result.error}</div>
                ) : (
                  <>
                    <div className="mb-2 flex items-center justify-between text-[12px]">
                      <span className="truncate text-ink-2">{adhoc.result.pageTitle ?? adhoc.result.url}</span>
                      <span className="shrink-0 text-ink-3">extracted by {adhoc.result.extraction === "tagged" ? "ClearPath tag" : adhoc.result.extraction === "brand" ? "brand mentions" : "whole page"}</span>
                    </div>
                    {adhoc.result.note ? (
                      <div className="rounded bg-sunken px-3 py-2 text-[12px] text-ink-2">{adhoc.result.note}</div>
                    ) : adhoc.result.findings.length ? (
                      <div className="scroll-thin max-h-[420px] space-y-2 overflow-y-auto">
                        {SEVS.flatMap((sv) => adhoc.result!.findings.filter((f) => f.severity === sv)).map((f) => (
                          <FindingCard key={f.id} f={f} active={false} onSelect={() => {}} canAct={false} />
                        ))}
                      </div>
                    ) : (
                      <div className="rounded bg-good-wash px-3 py-2 text-[12px] text-good">No rulebook findings in the extracted text.</div>
                    )}
                  </>
                )}
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}

function Highlighted({ text, findings, active, onSelect }: { text: string; findings: Finding[]; active: string | null; onSelect: (id: string) => void }) {
  const spans = findings.filter((f) => f.start !== undefined && f.end !== undefined && f.end! <= text.length).sort((a, b) => a.start! - b.start!);
  const out: React.ReactNode[] = [];
  let i = 0;
  for (const f of spans) {
    if (f.start! < i) continue;
    out.push(text.slice(i, f.start));
    out.push(
      <mark key={f.id} className={cx("hl", `hl-${f.severity}`, active === f.id && "hl-active")} onClick={() => onSelect(f.id)}>
        {text.slice(f.start, f.end)}
      </mark>,
    );
    i = f.end!;
  }
  out.push(text.slice(i));
  return <div className="text-[12.5px] leading-relaxed whitespace-pre-wrap text-ink">{out}</div>;
}

function PlacementDetail({ p, sub, busy, onScan, notices }: { p: Placement; sub: { s?: Submission; text?: string }; busy: boolean; onScan: () => void; notices: Notice[] }) {
  const r = p.lastScan;
  const a = affiliate(p.affiliateId)!;
  const [active, setActive] = useState<string | null>(null);
  const [tab, setTab] = useState<"live" | "diff">("live");
  const [composing, setComposing] = useState(false);
  const now = useNow();
  const me = useStore((s) => s.me);
  const addNotice = useStore((s) => s.addNotice);
  const setNoticeStatus = useStore((s) => s.setNoticeStatus);
  const ast = sub.s ? approvalState(sub.s, now) : null;

  const issues = useMemo(() => {
    if (!r?.ok) return [];
    const out: string[] = [];
    if (ast === "expired") out.push(`Approval ${sub.s!.approval!.code} expired on ${fmtDate(sub.s!.approval!.expiresAt)}. The placement must come down or be re-approved.`);
    if (r.driftScore !== undefined && r.driftScore > 0.05) out.push(`The live copy differs from approved copy ${sub.s?.approval?.code ?? ""} (${Math.round(r.driftScore * 100)}% of the text changed).`);
    if (r.codeFound === false) out.push(`The approval code ${r.approvedCode} is missing from the page.`);
    for (const f of SEVS.flatMap((sv) => r.findings.filter((x) => x.severity === sv)).filter((f) => f.severity !== "advisory")) out.push(`${f.title}${f.quote ? `: "${f.quote}"` : ""}`);
    return out;
  }, [r, ast, sub.s]);

  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const due = addBusinessHours(now, 16);

  const compose = () => {
    setSubject(`Action required by ${fmtDate(due.toISOString())}: ClearPath placement on ${a.name}`);
    setBody(
      [
        `Hi ${a.name} team,`,
        ``,
        `Our monitoring found the ClearPath placement at ${new URL(p.url, window.location.origin).toString()} is not running approved copy. Under section 7.2 of our marketing agreement (signed ${fmtDate(a.agreementSigned)}), copy about ClearPath products must match the version we approved.`,
        ``,
        `What we found on ${fmtDate(r!.at, true)}:`,
        ...issues.map((x) => `  • ${x}`),
        ``,
        sub.s?.approval && ast !== "expired"
          ? `Please restore approved copy ${sub.s.approval.code} verbatim (attached) or pause the placement by ${fmtDate(due.toISOString())}. If you'd like to change the copy, send the new version to us for review first. Most reviews come back the same day.`
          : `Please pause the placement by ${fmtDate(due.toISOString())}. We'll send new approved copy shortly.`,
        ``,
        `Thanks,`,
        `${person(me)?.name ?? "ClearPath Compliance"}, ClearPath Financial Marketing Compliance`,
      ].join("\n"),
    );
    setComposing(true);
  };

  return (
    <Card
      title={
        <span className="flex items-center gap-2">
          {a.name}
          <span className="font-mono text-[11px] font-normal text-ink-3">{p.url}</span>
        </span>
      }
      action={
        <div className="flex items-center gap-2">
          <a href={p.url} target="_blank" rel="noreferrer" className="text-[12px] text-accent-ink hover:underline">
            Open page ↗
          </a>
          {sub.s && (
            <Link href={`/review/${sub.s.id}`} className="text-[12px] text-accent-ink hover:underline">
              Approved asset {sub.s.id}
            </Link>
          )}
        </div>
      }
      pad={false}
    >
      {!r ? (
        <Empty>
          Not scanned yet.{" "}
          <button className="text-accent-ink hover:underline" onClick={onScan} disabled={busy}>
            {busy ? "Scanning…" : "Scan now"}
          </button>
        </Empty>
      ) : !r.ok ? (
        <div className="px-4 py-4 text-[12.5px] text-blocker-ink">Scan failed: {r.error}</div>
      ) : (
        <div className="grid lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
          <div className="border-b border-line lg:border-r lg:border-b-0">
            <div className="flex items-center gap-1 border-b border-line px-3 pt-2">
              {(["live", "diff"] as const).map((t) => (
                <button key={t} onClick={() => setTab(t)} className={cx("-mb-px border-b-2 px-2 pb-2 text-[12.5px]", tab === t ? "border-ink font-medium text-ink" : "border-transparent text-ink-3 hover:text-ink-2")}>
                  {t === "live" ? "Live copy" : `Changes vs approved${r.driftScore !== undefined ? ` (${Math.round(r.driftScore * 100)}%)` : ""}`}
                </button>
              ))}
              <span className="ml-auto pb-2 text-[11px] text-ink-3">
                {r.pageTitle ? `${r.pageTitle} · ` : ""}HTTP {r.httpStatus} · {fmtDate(r.at, true)}
              </span>
            </div>
            <div className="scroll-thin max-h-[460px] overflow-y-auto px-4 py-3">
              {tab === "live" ? (
                <>
                  <Highlighted text={r.excerpt} findings={r.findings} active={active} onSelect={setActive} />
                  <div className="mt-3 flex flex-wrap gap-3 border-t border-line pt-2 text-[11px] text-ink-3">
                    <span>Extracted by {r.extraction === "tagged" ? <Mono>data-advertiser=&quot;clearpath&quot;</Mono> : r.extraction === "brand" ? "brand mentions" : "whole page"}</span>
                    {r.approvedCode && <span className={r.codeFound ? "text-good" : "font-medium text-blocker-ink"}>{r.codeFound ? `✓ approval code ${r.approvedCode} present` : `✗ approval code ${r.approvedCode} missing`}</span>}
                    <span>checked against {r.rateSheetId ?? CURRENT_RATE_SHEET.id}</span>
                  </div>
                </>
              ) : r.diff ? (
                <div className="text-[12.5px] leading-relaxed whitespace-pre-wrap">
                  {r.diff.map((d, i) => (d.added ? <ins key={i} className="diff-add">{d.value}</ins> : d.removed ? <del key={i} className="diff-del">{d.value}</del> : <span key={i}>{d.value}</span>))}
                </div>
              ) : (
                <div className="text-[12px] text-ink-3">No approved creative linked to this placement, so there&apos;s nothing to diff against.</div>
              )}
            </div>
          </div>
          <div className="flex flex-col">
            <div className="flex items-center justify-between border-b border-line px-4 py-2">
              <span className="text-[12.5px] font-medium">
                Score <Score v={placementScore(p)} /> <span className="font-normal text-ink-3">· {r.findings.length} finding{r.findings.length === 1 ? "" : "s"}</span>
              </span>
              <div className="flex gap-2">
                <Button size="sm" onClick={onScan} disabled={busy}>
                  {busy ? "Scanning…" : "Rescan"}
                </Button>
                <Button size="sm" variant="danger" onClick={compose} disabled={!issues.length}>
                  Send remediation notice
                </Button>
              </div>
            </div>
            {ast === "expired" && (
              <div className="border-b border-line bg-blocker-wash px-4 py-2 text-[12px] text-blocker-ink">
                Approval {sub.s!.approval!.code} expired {fmtDate(sub.s!.approval!.expiresAt)} but the placement is still live.
              </div>
            )}
            {composing && (
              <form
                className="space-y-2 border-b border-line bg-plane px-4 py-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  addNotice({ placementId: p.id, affiliateId: a.id, by: me, dueAt: due.toISOString(), subject, body });
                  setComposing(false);
                }}
              >
                <div className="text-[12px] text-ink-3">
                  To {a.contact} · cc {person(a.ownerId)?.name} (partnerships) · cure by {fmtDate(due.toISOString())}
                </div>
                <input className={cx(inputCls, "text-[12px]")} value={subject} onChange={(e) => setSubject(e.target.value)} />
                <textarea className={cx(inputCls, "text-[12px]")} rows={12} value={body} onChange={(e) => setBody(e.target.value)} />
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-ink-3">Demo: the notice is logged to this placement, not emailed.</span>
                  <div className="flex gap-2">
                    <Button size="sm" variant="ghost" type="button" onClick={() => setComposing(false)}>
                      Cancel
                    </Button>
                    <Button size="sm" variant="primary" type="submit">
                      Send notice
                    </Button>
                  </div>
                </div>
              </form>
            )}
            {notices.length > 0 && (
              <div className="border-b border-line px-4 py-2">
                <div className="mb-1 text-[11px] tracking-wide text-ink-3 uppercase">Notices</div>
                {notices.map((n) => (
                  <div key={n.id} className="flex items-center gap-2 py-1 text-[12px]">
                    <span className={cx("rounded px-1.5 py-px text-[11px] font-medium", n.status === "resolved" ? "bg-good-wash text-good" : n.status === "acknowledged" ? "bg-sunken text-ink-2" : new Date(n.dueAt) < now ? "bg-blocker-wash text-blocker-ink" : "bg-major-wash text-major-ink")}>
                      {n.status === "sent" && new Date(n.dueAt) < now ? "overdue" : n.status}
                    </span>
                    <span className="min-w-0 flex-1 truncate" title={n.body}>
                      {n.subject}
                    </span>
                    <span className="text-ink-3">
                      <PersonChip id={n.by} />
                    </span>
                    {n.status !== "resolved" && (
                      <Button size="sm" variant="ghost" onClick={() => setNoticeStatus(n.id, n.status === "sent" ? "acknowledged" : "resolved")}>
                        Mark {n.status === "sent" ? "acknowledged" : "resolved"}
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}
            <div className="scroll-thin max-h-[460px] space-y-2 overflow-y-auto p-3">
              {r.findings.length === 0 && <div className="rounded bg-good-wash px-3 py-3 text-[12px] text-good">No rulebook findings on the live copy.</div>}
              {SEVS.flatMap((sv) => r.findings.filter((f) => f.severity === sv)).map((f) => (
                <FindingCard key={f.id} f={f} active={active === f.id} onSelect={() => setActive(f.id)} canAct={false} />
              ))}
            </div>
          </div>
        </div>
      )}
    </Card>
  );
}
