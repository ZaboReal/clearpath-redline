"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Card, Mono, PageHeader } from "@/components/ui";
import { RULES } from "@/lib/rules/rulebook";

const SOURCES: { group: string; items: { label: string; url: string }[] }[] = [
  {
    group: "Regulations encoded in the rulebook",
    items: [
      { label: "Reg Z 12 CFR 1026.16: open-end advertising (credit cards, intro APRs)", url: "https://www.ecfr.gov/current/title-12/part-1026/section-1026.16" },
      { label: "Reg Z 12 CFR 1026.24: closed-end advertising (personal loans, mortgages)", url: "https://www.ecfr.gov/current/title-12/part-1026/section-1026.24" },
      { label: "Reg Z 12 CFR 1026.22: APR accuracy tolerance", url: "https://www.ecfr.gov/current/title-12/part-1026/section-1026.22" },
      { label: "Reg N 12 CFR 1014.3: Mortgage Acts and Practices, prohibited representations", url: "https://www.ecfr.gov/current/title-12/part-1014/section-1014.3" },
      { label: "FCRA 15 U.S.C. 1681m(d) and 12 CFR 1022.54: prescreened-offer notices", url: "https://www.ecfr.gov/current/title-12/part-1022/section-1022.54" },
      { label: "Reg B 12 CFR 1002.4(b): discouraging prospective applicants", url: "https://www.ecfr.gov/current/title-12/part-1002/section-1002.4" },
      { label: "Fair Housing Act ads: 24 CFR 100.75", url: "https://www.ecfr.gov/current/title-24/subtitle-B/chapter-I/subchapter-A/part-100/subpart-B/section-100.75" },
      { label: "CAN-SPAM: 16 CFR Part 316", url: "https://www.ecfr.gov/current/title-16/chapter-I/subchapter-C/part-316" },
      { label: "TCPA: 47 CFR 64.1200", url: "https://www.ecfr.gov/current/title-47/chapter-I/subchapter-B/part-64/subpart-L/section-64.1200" },
      { label: "FTC Endorsement Guides: 16 CFR Part 255", url: "https://www.ecfr.gov/current/title-16/chapter-I/subchapter-B/part-255" },
    ],
  },
  {
    group: "Enforcement and exam findings that shaped the checks",
    items: [
      { label: "FTC v. LendingClub (2021): 'no hidden fees' with deducted origination fees", url: "https://www.ftc.gov/news-events/news/press-releases/2021/07/lendingclub-agrees-pay-18-million-settle-ftc-charges" },
      { label: "FTC v. Credit Karma (2022): 'pre-approved' offers that weren't", url: "https://www.ftc.gov/news-events/news/press-releases/2022/09/ftc-takes-action-stop-credit-karma-tricking-consumers-allegedly-false-pre-approved-credit-offers" },
      { label: "CFPB 2020 VA-mailer sweep: government look-alikes, 'fixed' ARMs, missing Reg Z terms", url: "https://www.consumerfinance.gov/about-us/newsroom/cfpb-settles-eighth-mortgage-company-deceptive-loan-advertisements-servicemembers-veterans/" },
      { label: "CFPB v. Townstone (7th Cir. 2024): ECOA reaches prospective applicants", url: "https://www.consumerfinance.gov/enforcement/actions/townstone-financial-inc-and-barry-sturner/" },
      { label: "Federal Reserve, Consumer Compliance Outlook: common Reg Z ad violations", url: "https://www.consumercomplianceoutlook.org/articles/2021/first-issue-2021/understanding-regulation-zs-advertising-requirements" },
      { label: "CFPB v. T3Leads (2020): lenders answer for third-party marketing", url: "https://www.consumerfinance.gov/about-us/newsroom/cfpb-takes-action-against-lead-aggregators-for-online-trafficking-of-personal-information/" },
    ],
  },
];

export default function AboutPage() {
  const [ai, setAi] = useState<{ configured: boolean; provider: string | null } | null>(null);
  useEffect(() => {
    fetch("/api/review")
      .then((r) => r.json())
      .then(setAi)
      .catch(() => setAi({ configured: false, provider: null }));
  }, []);

  return (
    <div>
      <PageHeader title="About this build" sub="Redline: a marketing compliance review workspace for ClearPath Financial (fictional), built for the Promptarmor take-home." />
      <div className="mx-auto max-w-[920px] space-y-4 px-6 py-5 text-[13px] leading-relaxed">
        <Card title="The problem, and where the time actually goes">
          <p className="text-ink-2">
            The brief: ClearPath&apos;s compliance marketing team reviews every ad, email, mailer, landing page and affiliate placement in Excel and email, and it&apos;s holding back growth. Throughput in a review team is
            reviewers × hours ÷ (minutes per review × rounds per asset), plus the time assets spend waiting. A spreadsheet and inbox make every term worse:
          </p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-ink-2">
            <li>
              <b className="text-ink">Rounds.</b> Most rejections are mechanical (an APR missing next to a payment, an intro rate without the go-to rate, numbers that don&apos;t match the current rate sheet). Each one costs a full round trip.
            </li>
            <li>
              <b className="text-ink">Waiting.</b> One FIFO queue, so a one-line SMS reminder waits behind a prescreened mailer.
            </li>
            <li>
              <b className="text-ink">Re-reading.</b> On resubmission the reviewer re-reads the whole asset because the email thread doesn&apos;t say what changed.
            </li>
            <li>
              <b className="text-ink">Rework after approval.</b> Approvals have no expiry or link to pricing, so a rate change silently breaks live copy, and affiliates edit approved copy without anyone noticing.
            </li>
          </ul>
        </Card>

        <Card title="What Redline does about each">
          <ol className="list-decimal space-y-1.5 pl-5 text-ink-2">
            <li>
              <b className="text-ink">Pre-check while drafting.</b> A deterministic rulebook ({RULES.length} rules) runs as the marketer types and highlights the exact words, with the citation and a pre-cleared replacement. Mechanical issues get fixed before a reviewer sees them. <Link href="/submit" className="text-accent-ink hover:underline">New submission</Link>
            </li>
            <li>
              <b className="text-ink">Risk-tier routing.</b> Clean, low-risk assets go to an Express lane (4 business hours). Mortgage, prescreen, influencer, affiliate and fair-lending-sensitive work goes to Enhanced review with senior sign-off. Work is assigned to the least-loaded reviewer in the pool.
            </li>
            <li>
              <b className="text-ink">Findings, not comments.</b> Reviewers require or dismiss findings (dismissals need a reason, kept in the audit log). Requesting changes composes the message from required findings.
            </li>
            <li>
              <b className="text-ink">Delta re-review.</b> Resubmissions show a word-level diff and which findings were resolved or introduced.
            </li>
            <li>
              <b className="text-ink">Optional AI second pass.</b> Claude reads for net impression and implied claims the rules can&apos;t see. Every quote it returns is checked against the asset text, and it can&apos;t approve anything on its own.
            </li>
            <li>
              <b className="text-ink">Approvals with memory.</b> Each approval has a code, an expiry and the rate sheet it was checked against. <Link href="/register" className="text-accent-ink hover:underline">Register</Link> exports to CSV, along with a full audit log.
            </li>
            <li>
              <b className="text-ink">Library tied to the rate sheet.</b> Disclosures are generated from current pricing, and a new rate sheet flags every live approval it breaks for re-certification. <Link href="/library" className="text-accent-ink hover:underline">Library</Link>
            </li>
            <li>
              <b className="text-ink">Partner monitoring.</b> Scans live affiliate pages, diffs them against approved copy, checks for the approval code, and drafts the remediation notice. <Link href="/monitoring" className="text-accent-ink hover:underline">Monitoring</Link>
            </li>
          </ol>
        </Card>

        <Card title="A five-minute walkthrough">
          <ol className="list-decimal space-y-1.5 pl-5 text-ink-2">
            <li>
              As <b className="text-ink">Priya Raman</b> (reviewer), open <Link href="/review/MR-26-1462" className="font-mono text-accent-ink hover:underline">MR-26-1462</Link>. It&apos;s on round 2: check the Changes tab, then the representative example, which states a 17.15% APR when its own payments work out to 18.15%.
            </li>
            <li>
              Open <Link href="/review/MR-26-1466" className="font-mono text-accent-ink hover:underline">MR-26-1466</Link> (&ldquo;Bad credit? No problem&rdquo;). Require the blockers, then Request changes and see the message it composes.
            </li>
            <li>
              Switch the persona (bottom left) to <b className="text-ink">Nina Castellanos</b> and open <Link href="/review/MR-26-1465" className="font-mono text-accent-ink hover:underline">MR-26-1465</Link>, which was sent back. Apply the suggested replacements, watch the live pre-check clear, and resubmit.
            </li>
            <li>
              On <Link href="/submit" className="text-accent-ink hover:underline">New submission</Link>, load an example draft and edit it. The pre-check, risk tier and SLA update as you type.
            </li>
            <li>
              On <Link href="/monitoring" className="text-accent-ink hover:underline">Partner monitoring</Link>, click Scan all. LoanPilot rewrote the approved copy, Card Compass dropped the go-to APR, and HomeKeys is running an expired approval with a VA-seal image.
            </li>
            <li>
              On <Link href="/library#impact" className="text-accent-ink hover:underline">Library</Link>, re-certify the Card Compass listing approved on an older rate sheet.
            </li>
          </ol>
        </Card>

        <Card title="Assumptions">
          <ul className="list-disc space-y-1 pl-5 text-ink-2">
            <li>ClearPath is a non-bank lender supervised by the CFPB and state regulators. Federal rules only; state-specific disclosures (e.g. California and New York licensing language) are out of scope.</li>
            <li>Four compliance analysts plus fair-lending counsel review roughly 40 assets a week across 11 channels, from four marketing teams and an affiliate partnerships team managing five partners.</li>
            <li>Pricing publishes a rate sheet; marketing may only advertise terms on the sheet in effect. Mortgage approvals expire after 30 days because rates move daily; everything else after 90.</li>
            <li>The rulebook is a first-line screen, not legal advice. A human reviewer makes every decision, and senior sign-off is required for Enhanced-tier approvals.</li>
            <li>Affiliate agreements require partners to run approved copy verbatim with the approval code, and to cure deviations within two business days of notice.</li>
          </ul>
        </Card>

        <Card title="What's real and what's illustrative">
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <div className="mb-1 font-medium">Real</div>
              <ul className="list-disc space-y-1 pl-5 text-ink-2">
                <li>Regulations, citations and enforcement precedents</li>
                <li>The rule engine, including APR math checked to the 1026.22 tolerance</li>
                <li>The scanner: it fetches any public URL over HTTP (with an SSRF guard), extracts the ClearPath block and runs the rulebook</li>
                <li>The AI review route (Claude, structured output, quote verification)</li>
                <li>Every action you take: routing, findings, decisions, approvals, notices, audit log</li>
              </ul>
            </div>
            <div>
              <div className="mb-1 font-medium">Illustrative</div>
              <ul className="list-disc space-y-1 pl-5 text-ink-2">
                <li>ClearPath Financial, its people, partners and rate sheets</li>
                <li>Partner pages, served by this app under <Mono>/partners/*</Mono> so the scanner has something to drift-check</li>
                <li>
                  Twelve weeks of history (about 600 decisions, seeded PRNG) behind the Overview charts. The &ldquo;before&rdquo; numbers are an assumed spreadsheet baseline, not a measurement.
                </li>
              </ul>
            </div>
          </div>
          <p className="mt-3 text-[12px] text-ink-3">
            Data lives in your browser (localStorage), so every visitor gets their own copy of the workspace. &ldquo;Reset demo data&rdquo; in the sidebar restores it. The production data model is in <Mono>docs/schema.sql</Mono> in the repo.
          </p>
        </Card>

        <Card title="AI review status">
          {ai === null ? (
            <span className="text-ink-3">Checking…</span>
          ) : ai.configured ? (
            <p className="text-ink-2">
              Configured ({ai.provider === "anthropic" ? "Anthropic API" : "Vercel AI Gateway"}). Run it from any review with &ldquo;Run AI review&rdquo;. If the provider rejects the call, the panel says so and the deterministic findings still work.
            </p>
          ) : (
            <p className="text-ink-2">
              Not configured on this deployment. Set <Mono>ANTHROPIC_API_KEY</Mono> (or <Mono>AI_GATEWAY_API_KEY</Mono>) in the environment. Everything else works without it.
            </p>
          )}
        </Card>

        <Card title="A note on the name">
          <p className="text-ink-2">
            ClearPath Financial is the fictional company from the brief. A real mortgage lender, ClearPath Lending, was one of eight lenders in the CFPB&apos;s 2020 VA-advertising settlements, and that sweep is cited as a precedent in the rulebook. The two are unrelated.
          </p>
        </Card>

        <Card title="Sources">
          <div className="space-y-3">
            {SOURCES.map((g) => (
              <div key={g.group}>
                <div className="mb-1 font-medium">{g.group}</div>
                <ul className="space-y-0.5">
                  {g.items.map((s) => (
                    <li key={s.url}>
                      <a href={s.url} target="_blank" rel="noreferrer" className="text-accent-ink hover:underline">
                        {s.label} ↗
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
