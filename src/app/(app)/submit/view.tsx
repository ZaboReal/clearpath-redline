"use client";

import { useRouter } from "next/navigation";
import { useDeferredValue, useMemo, useState } from "react";
import { FindingCard, SEVS } from "@/components/findings";
import { Button, Card, cx, Field, inputCls, PageHeader, SevCounts, TierBadge } from "@/components/ui";
import { CHANNELS, person, PRODUCTS } from "@/lib/catalog";
import { LIBRARY } from "@/lib/library";
import { pickReviewer, routeSubmission, slaDue, TIER_META } from "@/lib/routing";
import { analyze, countBySeverity } from "@/lib/rules/engine";
import { AFFILIATES } from "@/lib/seed/affiliates";
import { HEROES } from "@/lib/seed/heroes";
import { toFields } from "@/lib/seed";
import { fieldLabel, useStore } from "@/lib/store";
import { fmtDate } from "@/lib/time";
import type { Channel, ProductId } from "@/lib/types";

const PRODUCT_CHANNELS: Record<ProductId, Channel[]> = {
  personal_loan: Object.keys(CHANNELS) as Channel[],
  credit_card: Object.keys(CHANNELS) as Channel[],
  secured_card: Object.keys(CHANNELS) as Channel[],
  mortgage_prequal: (Object.keys(CHANNELS) as Channel[]).filter((c) => c !== "sms"),
};

function inDays(n: number) {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
}

export default function SubmitPage() {
  const router = useRouter();
  const create = useStore((s) => s.create);
  const subs = useStore((s) => s.submissions);
  const [title, setTitle] = useState("");
  const [product, setProduct] = useState<ProductId>("personal_loan");
  const [channel, setChannel] = useState<Channel>("email");
  const [affiliateId, setAffiliateId] = useState("");
  const [audience, setAudience] = useState("");
  const [launch, setLaunch] = useState(inDays(5));
  const [reach, setReach] = useState("");
  const [values, setValues] = useState<Record<string, string>>({});
  const [active, setActive] = useState<string | null>(null);

  const fields = useMemo(() => toFields(channel, values).filter((f) => CHANNELS[channel].fields.some((d) => d.key === f.key)), [channel, values]);
  const deferred = useDeferredValue(fields);
  const deferredAud = useDeferredValue(audience);
  const findings = useMemo(() => analyze({ product, channel, fields: deferred, audience: deferredAud }), [product, channel, deferred, deferredAud]);
  const counts = countBySeverity(findings);
  const route = routeSubmission({ product, channel, findings, affiliateId: affiliateId || undefined });
  const reviewer = pickReviewer(route.tier, subs.filter((s) => s.status === "in_review"));
  const due = slaDue(route.tier, new Date());
  const hasContent = fields.some((f) => f.text.trim());
  const launchBeforeSla = new Date(launch + "T09:00:00") < due;
  const relevantLib = LIBRARY.filter((l) => l.kind === "disclosure" && (l.products === "all" || l.products.includes(product)) && (!l.channels || l.channels.includes(channel)));

  const loadExample = (id: string) => {
    const h = HEROES.find((x) => x.id === id);
    if (!h) return;
    setTitle(h.title + " (copy)");
    setProduct(h.product);
    setChannel(h.channel);
    setAffiliateId(h.affiliateId ?? "");
    setAudience(h.audience);
    setReach(h.reach ?? "");
    setValues({ ...h.versions[0].fields });
  };

  const insert = (key: string, text: string) => setValues((v) => ({ ...v, [key]: v[key]?.trim() ? `${v[key].trimEnd()}\n${text}` : text }));

  return (
    <div>
      <PageHeader
        title="New submission"
        sub="Pre-check runs as you type, so you can fix the obvious issues before a reviewer ever sees them. Clean pre-checks route to the Express lane."
        actions={
          <select className={cx(inputCls, "w-64 py-1 text-[12px]")} value="" onChange={(e) => loadExample(e.target.value)} aria-label="Load an example draft">
            <option value="">Load an example draft…</option>
            {HEROES.map((h) => (
              <option key={h.id} value={h.id}>
                {h.title}
              </option>
            ))}
          </select>
        }
      />
      <div className="grid gap-5 px-6 py-5 lg:grid-cols-[minmax(0,1fr)_420px]">
        <div className="space-y-4">
          <Card title="Brief">
            <div className="grid gap-3 md:grid-cols-2">
              <div className="md:col-span-2">
                <Field label="Title">
                  <input className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Personal loan: January win-back email" />
                </Field>
              </div>
              <Field label="Product">
                <select
                  className={inputCls}
                  value={product}
                  onChange={(e) => {
                    const p = e.target.value as ProductId;
                    setProduct(p);
                    if (!PRODUCT_CHANNELS[p].includes(channel)) setChannel("email");
                  }}
                >
                  {Object.entries(PRODUCTS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Channel">
                <select className={inputCls} value={channel} onChange={(e) => setChannel(e.target.value as Channel)}>
                  {PRODUCT_CHANNELS[product].map((c) => (
                    <option key={c} value={c}>
                      {CHANNELS[c].label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Partner / creator" hint="optional">
                <select className={inputCls} value={affiliateId} onChange={(e) => setAffiliateId(e.target.value)}>
                  <option value="">None: ClearPath-owned channel</option>
                  {AFFILIATES.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({a.type.replace("_", " ")})
                    </option>
                  ))}
                </select>
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Launch date">
                  <input type="date" className={inputCls} value={launch} onChange={(e) => setLaunch(e.target.value)} />
                </Field>
                <Field label="Reach / spend" hint="optional">
                  <input className={inputCls} value={reach} onChange={(e) => setReach(e.target.value)} placeholder="e.g. 120k sends" />
                </Field>
              </div>
              <div className="md:col-span-2">
                <Field label="Audience & targeting" hint="checked for protected-class targeting">
                  <input className={inputCls} value={audience} onChange={(e) => setAudience(e.target.value)} placeholder="e.g. Opted-in prospects, Meta special ad category, US-wide" />
                </Field>
              </div>
            </div>
          </Card>

          <Card title={`Copy: ${CHANNELS[channel].label}`} action={<span className="text-[12px] text-ink-3">Highlights appear in the pre-check panel</span>}>
            <div className="space-y-3">
              {CHANNELS[channel].fields.map((d) => {
                const fc = findings.filter((f) => f.fieldKey === d.key);
                return (
                  <div key={d.key}>
                    <Field
                      label={d.label}
                      hint={
                        <span className="flex items-center gap-2">
                          {d.hint}
                          {fc.length > 0 && <SevCounts c={countBySeverity(fc)} compact />}
                        </span>
                      }
                    >
                      <textarea
                        className={cx(inputCls, "font-[inherit]")}
                        rows={d.rows ?? 1}
                        value={values[d.key] ?? ""}
                        onChange={(e) => setValues((v) => ({ ...v, [d.key]: e.target.value }))}
                      />
                    </Field>
                    {["footer", "disclosure", "disclosures", "disclaimer", "back", "supers", "body", "caption", "listing"].includes(d.key) && relevantLib.length > 0 && (
                      <div className="mt-1 flex flex-wrap items-center gap-1 text-[11px] text-ink-3">
                        Insert:
                        {relevantLib.map((l) => (
                          <button key={l.id} type="button" title={l.text} onClick={() => insert(d.key, l.text)} className="rounded border border-line-2 bg-surface px-1.5 py-px text-ink-2 hover:border-accent hover:text-accent-ink">
                            {l.id}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </Card>
        </div>

        <div className="lg:sticky lg:top-4 lg:self-start">
          <Card
            title="Pre-check"
            action={hasContent ? <SevCounts c={counts} compact /> : <span className="text-[12px] text-ink-3">waiting for copy</span>}
            pad={false}
          >
            <div className="border-b border-line px-4 py-3">
              <div className="flex items-center gap-2">
                <TierBadge t={route.tier} />
                <span className="text-[12px] text-ink-2">
                  SLA {TIER_META[route.tier].slaHours}h business time · decision by <b>{fmtDate(due.toISOString(), true)}</b>
                </span>
              </div>
              <div className="mt-1 text-[12px] text-ink-3">{route.reasons.join(" · ")}</div>
              {route.tier === "standard" && (counts.blocker > 0 || counts.major > 0) && channel !== "direct_mail" && product !== "mortgage_prequal" && (
                <div className="mt-1.5 text-[12px] text-good">Fix the blockers and majors below and this routes to Express (4h).</div>
              )}
              {launchBeforeSla && <div className="mt-1.5 text-[12px] font-medium text-blocker-ink">Launch date is before the review SLA. Move the date or flag it to compliance.</div>}
            </div>
            <div className="scroll-thin max-h-[calc(100vh-280px)] space-y-2 overflow-y-auto p-3">
              {!hasContent && <div className="py-6 text-center text-[12px] text-ink-3">Paste or write copy on the left, or load an example draft.</div>}
              {hasContent && !findings.length && <div className="rounded-md bg-good-wash px-3 py-3 text-[12px] text-good">No findings. This will route to a reviewer for a quick read.</div>}
              {SEVS.flatMap((sv) => findings.filter((f) => f.severity === sv)).map((f) => (
                <FindingCard key={f.id} f={f} active={active === f.id} onSelect={() => setActive(f.id)} canAct={false} fieldLabel={f.fieldKey ? fieldLabel(channel, f.fieldKey) : undefined} />
              ))}
            </div>
            <div className="flex items-center justify-between gap-2 border-t border-line px-4 py-3">
              <span className="text-[12px] text-ink-3">Routes to {person(reviewer)?.name} · least-loaded in pool</span>
              <Button
                variant="primary"
                disabled={!title.trim() || !hasContent}
                onClick={() => {
                  const id = create({ title: title.trim(), product, channel, affiliateId: affiliateId || undefined, audience, launchDate: new Date(launch + "T09:00:00").toISOString(), reach: reach || undefined, fields });
                  router.push(`/review/${id}`);
                }}
              >
                Submit for review
              </Button>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
