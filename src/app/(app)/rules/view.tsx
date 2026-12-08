"use client";

import { useMemo, useState } from "react";
import { cx, inputCls, Mono, PageHeader, ProductTag, SevBadge } from "@/components/ui";
import { CHANNELS } from "@/lib/catalog";
import { useAllSubmissions, useHashScroll } from "@/lib/hooks";
import { topRules } from "@/lib/metrics";
import { RULES, type Rule, type RuleFamily } from "@/lib/rules/rulebook";
import { REDLINE_WEEKS } from "@/lib/seed/history";
import { useStore } from "@/lib/store";

const DETECTION: Record<Rule["detection"], { label: string; cls: string; tip: string }> = {
  rule: { label: "Deterministic", cls: "bg-sunken text-ink-2", tip: "Checked by code in the pre-check on every keystroke. Same input, same answer." },
  ai: { label: "AI review", cls: "bg-ai-wash text-ai-ink", tip: "Needs judgment (net impression, implied claims). Only the model pass raises it, and every quote is verified against the asset." },
  both: { label: "Rule + AI", cls: "bg-accent-wash text-accent-ink", tip: "Code catches the literal pattern; the model catches paraphrases." },
};

export default function RulesPage() {
  useHashScroll();
  const all = useAllSubmissions();
  const anchor = useStore((s) => s.anchor);
  const [q, setQ] = useState("");
  const hits = useMemo(() => {
    const since = new Date(new Date(anchor).getTime() - REDLINE_WEEKS * 7 * 86400000);
    return Object.fromEntries(topRules(all, since, 999).map((r) => [r.id, r.n]));
  }, [all, anchor]);

  const families = useMemo(() => {
    const m = new Map<RuleFamily, Rule[]>();
    for (const r of RULES) {
      const hay = `${r.id} ${r.title} ${r.citation} ${r.requirement} ${r.precedents?.map((p) => p.name).join(" ") ?? ""}`.toLowerCase();
      if (q && !hay.includes(q.toLowerCase())) continue;
      m.set(r.family, [...(m.get(r.family) ?? []), r]);
    }
    return [...m.entries()];
  }, [q]);

  const precedentCount = new Set(RULES.flatMap((r) => r.precedents?.map((p) => p.name) ?? [])).size;

  return (
    <div>
      <PageHeader
        title="Rulebook"
        sub={`${RULES.length} rules across ${new Set(RULES.map((r) => r.family)).size} families, each tied to a regulation and, where one exists, the enforcement action that made it concrete (${precedentCount} cited). Findings link here.`}
        actions={<input className={cx(inputCls, "w-64 py-1 text-[12px]")} placeholder="Search rules, citations, cases" value={q} onChange={(e) => setQ(e.target.value)} />}
      />
      <div className="grid gap-6 px-6 py-5 lg:grid-cols-[200px_minmax(0,1fr)]">
        <nav className="hidden lg:block">
          <div className="sticky top-4 space-y-0.5 text-[12.5px]">
            {families.map(([f, rs]) => (
              <a key={f} href={`#fam-${f.replace(/\W+/g, "-")}`} className="flex justify-between rounded px-2 py-1 text-ink-2 hover:bg-sunken hover:text-ink">
                <span className="truncate">{f}</span>
                <span className="text-ink-3 tnum">{rs.length}</span>
              </a>
            ))}
            <div className="mt-4 border-t border-line px-2 pt-3 text-[11.5px] leading-relaxed text-ink-3">
              Counts are assets a reviewer sent back under each rule in the last {REDLINE_WEEKS} weeks.
            </div>
          </div>
        </nav>
        <div className="space-y-6">
          {families.map(([fam, rs]) => (
            <section key={fam} id={`fam-${fam.replace(/\W+/g, "-")}`} className="scroll-mt-4">
              <h2 className="mb-2 text-[13px] font-semibold tracking-wide text-ink-2 uppercase">{fam}</h2>
              <div className="space-y-2">
                {rs.map((r) => (
                  <article key={r.id} id={r.id} className="scroll-mt-4 rounded-lg border border-line bg-surface px-4 py-3 target:border-ink target:shadow-[0_0_0_1px_var(--ink)]">
                    <div className="flex flex-wrap items-center gap-2">
                      <Mono className="text-ink-3">{r.id}</Mono>
                      <SevBadge s={r.severity} />
                      <span className={cx("rounded px-1.5 py-px text-[11px]", DETECTION[r.detection].cls)} title={DETECTION[r.detection].tip}>
                        {DETECTION[r.detection].label}
                      </span>
                      <span className="ml-auto text-[12px] text-ink-3 tnum" title={`Assets sent back under this rule in the last ${REDLINE_WEEKS} weeks`}>
                        {hits[r.id] ? `${hits[r.id]} sent back / ${REDLINE_WEEKS}wk` : "none sent back recently"}
                      </span>
                    </div>
                    <h3 className="mt-1 text-[14px] font-semibold">{r.title}</h3>
                    <p className="mt-1 text-[12.5px] leading-relaxed text-ink-2">{r.requirement}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px]">
                      <a href={r.url} target="_blank" rel="noreferrer" className="text-accent-ink hover:underline">
                        § {r.citation} ↗
                      </a>
                      <span className="text-ink-3">
                        {r.products === "all" ? (
                          "All products"
                        ) : (
                          <span className="inline-flex gap-2">
                            {r.products.map((p) => (
                              <ProductTag key={p} p={p} />
                            ))}
                          </span>
                        )}
                      </span>
                      <span className="text-ink-3">{r.channels === "all" ? "All channels" : r.channels.map((c) => CHANNELS[c].label).join(", ")}</span>
                    </div>
                    {r.precedents && r.precedents.length > 0 && (
                      <div className="mt-2.5 space-y-1 border-t border-line pt-2">
                        {r.precedents.map((p) => (
                          <div key={p.name} className="text-[12px] leading-snug">
                            <a href={p.url} target="_blank" rel="noreferrer" className="font-medium text-ink hover:text-accent-ink hover:underline">
                              {p.name} ({p.year}) ↗
                            </a>{" "}
                            <span className="text-ink-2">{p.summary}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </article>
                ))}
              </div>
            </section>
          ))}
          {families.length === 0 && <div className="py-10 text-center text-[13px] text-ink-3">No rules match “{q}”.</div>}
        </div>
      </div>
    </div>
  );
}
