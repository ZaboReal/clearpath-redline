# Redline

Marketing compliance review for **ClearPath Financial** (fictional), a national consumer lender selling personal loans, credit cards and mortgage prequalification online and through affiliates. Built for the Promptarmor take-home.

**Live:** https://clearpath-redline.vercel.app · **Start at** `/about` for a five-minute walkthrough.

## The problem

ClearPath's compliance marketing team reviews every email, SMS, ad, mailer, landing page and affiliate placement in a spreadsheet and an inbox, and it's holding back growth. Throughput for a review team is roughly

```
reviewers × hours  ÷  (minutes per review × rounds per asset)  +  time spent waiting in the queue
```

A spreadsheet makes every term worse. Most send-backs are mechanical (a payment with no APR next to it, an intro rate with no go-to rate, a number that isn't on the current rate sheet), so assets go round and round. There's one FIFO queue, so a one-line SMS waits behind a prescreened mailer. Resubmissions get re-read from scratch because the thread doesn't say what changed. And approvals have no memory: no expiry, no link to pricing, no check that the affiliate is still running what was approved.

## What Redline does

| Lever | How | Where |
|---|---|---|
| Fewer rounds | A deterministic rulebook (33 rules, each citing a regulation and the enforcement action behind it) runs **while the marketer types**. It highlights the exact words, explains the problem, and offers pre-cleared replacement text. | `/submit` |
| Less waiting | **Risk-tier routing.** Clean, low-risk work goes to an Express lane (4 business hours). Mortgage, prescreen, influencer, affiliate and fair-lending-sensitive work goes to Enhanced review with senior sign-off. Assignment goes to the least-loaded reviewer. | `/queue` |
| Faster reviews | Findings are anchored to spans of text. Reviewers **Require** or **Dismiss** (with a reason, logged). "Request changes" composes the message from required findings. | `/review/[id]` |
| Faster re-reviews | Word-level diff between versions, plus which findings were resolved, carried over or newly introduced. | Changes tab |
| Judgment calls | Optional **Claude second pass** for net impression and implied claims. Every quote it returns is verified against the asset; it can't approve anything. | AI panel |
| Approvals with memory | Approval code, expiry (30 days for mortgage, 90 otherwise) and the rate sheet it was checked against. CSV export of the register and the full audit log. | `/register` |
| Pricing changes | Library disclosures are generated from the rate sheet, so the math always reconciles. A new sheet flags every live approval it breaks for **re-certification**. | `/library` |
| Affiliate drift | Scans live partner pages, extracts the ClearPath block, re-runs the rulebook, diffs against approved copy, checks for the approval code, and drafts the remediation notice. Also scans any public URL. | `/monitoring` |

The overview at `/` shows today's queue and reviewer load, plus before/after throughput: median time to decision, rounds per asset, first-pass approval rate and decisions per week.

## Five-minute walkthrough

1. As **Priya Raman** (reviewer), open `MR-26-1462`. It's on round 2. Open the Changes tab, then look at the representative example: it states a 17.15% APR, but its own payments work out to 18.15%.
2. Open `MR-26-1466` ("Bad credit? No problem"). Click **Request changes** and read the message it composes.
3. Switch the persona (bottom left) to **Nina Castellanos** and open `MR-26-1465`, which was sent back. Revise it and watch the required changes tick off as you type. Then resubmit.
4. On **New submission**, load an example draft and edit it. Findings, risk tier and SLA update live.
5. On **Partner monitoring**, click **Scan all**. RateScout's copy is unchanged but now off the rate sheet. LoanPilot rewrote the copy. Card Compass dropped the go-to APR. HomeKeys is running an expired approval with a VA-seal image.
6. On **Library**, re-certify the Card Compass listing that was approved on an older rate sheet.

## Assumptions

- ClearPath is a non-bank lender supervised by the CFPB. The rulebook covers **federal** rules: Reg Z (1026.16, 1026.22, 1026.24), Reg N (1014.3), FCRA prescreen (1681m(d), 1022.54), Reg B 1002.4(b) and the FHA ad rule, CAN-SPAM, TCPA (including FCC 26-67), the FTC Endorsement Guides and UDAAP/FTC Act §5. State disclosures are out of scope.
- Four compliance analysts and fair-lending counsel review about 40 assets a week across 11 channels.
- Pricing publishes a rate sheet. Marketing may only advertise terms on the sheet in effect.
- Partners must run approved copy verbatim with the approval code and cure deviations within two business days.
- The rulebook is a first-line screen, not legal advice. A human makes every decision.

## What's real and what's illustrative

**Real:** the regulations, citations and enforcement precedents. The rule engine, including APR math checked against the 1026.22 tolerance. The scanner, which fetches any public URL over HTTP behind an SSRF guard. The AI review route. Every action you take in the app.

**Illustrative:** ClearPath, its people, partners and rate sheets. The partner pages, which this app serves under `/partners/*` so the scanner has real HTML to drift-check. Twelve weeks of decision history (about 600 records from a seeded PRNG) behind the overview charts. The "before" numbers are an assumed spreadsheet baseline, not a measurement.

*Name note:* ClearPath Financial is the brief's fictional company. A real lender, ClearPath Lending, was one of eight in the CFPB's 2020 VA-advertising settlements, which the rulebook cites as a precedent. They're unrelated.

## Architecture

Next.js 16 (App Router, Cache Components), React 19, Tailwind 4, TypeScript. No database: each visitor's workspace lives in `localStorage` (zustand `persist`), seeded on first load, with **Reset demo data** in the sidebar. That keeps the demo isolated per reviewer and free to host. The production data model is in [`docs/schema.sql`](docs/schema.sql).

```
src/lib/rules/rulebook.ts   33 rules: citation, requirement, detection mode, precedents
src/lib/rules/engine.ts     deterministic checks: span-anchored findings with replacements
src/lib/catalog.ts          products, channels, people, rate sheets
src/lib/library.ts          disclosures and claims generated from a rate sheet
src/lib/routing.ts          risk tier, SLA (business hours), reviewer assignment
src/lib/store.ts            workspace state and actions (submit, decide, resubmit, re-certify…)
src/lib/ai/review.ts        Claude second pass: structured output, quote verification
src/lib/scan.ts             partner-page fetch, extraction, diff, approval-code check
src/lib/metrics.ts          cycle time, rounds, SLA, placement score
src/lib/seed/               scenario assets, partner pages, generated history
src/app/(app)/              the workspace pages
src/app/api/review          POST: AI review
src/app/api/scan            POST: scan a URL
src/app/partners/           simulated affiliate pages
scripts/engine-check.ts     rule-engine regression checks (pnpm test)
```

## Running locally

```bash
pnpm install
pnpm dev          # http://localhost:3000
pnpm test         # rule-engine regression checks
pnpm build
```

The AI second pass is optional. Set one of these to enable it:

- `ANTHROPIC_API_KEY`: calls Claude directly.
- `AI_GATEWAY_API_KEY`, or deploy on Vercel with AI Gateway enabled (uses the deployment's OIDC token).

Without either, the AI panel says it isn't configured and everything else works.

## What I'd build next

- SSO and roles; Postgres behind the schema in `docs/schema.sql`; S3 for creative files.
- Intake from where marketers already work: Workfront/Jira, Figma, a Slack shortcut, an email-to-queue address.
- OCR and transcription so images, PDFs and video get the same span-level checks as text.
- Nightly placement scans with alerting, and partner self-service for submitting copy changes.
- Rulebook change control: versioned rules, a test corpus per rule, and reviewer agreement metrics.
- State-specific rules (licensing language, CA and NY disclosures).
