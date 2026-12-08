// Regression checks for the rule engine. Run with `pnpm test`.
// Each case is a real failure pattern (or a known false positive we fixed); if one of these
// changes, a reviewer would see different findings, so it should be a deliberate change.

import assert from "node:assert/strict";
import { CURRENT_RATE_SHEET, rateSheetById } from "../src/lib/catalog";
import { impliedApr } from "../src/lib/finance";
import { LIBRARY, representativeExample } from "../src/lib/library";
import { analyze } from "../src/lib/rules/engine";
import { APPROVED, fieldsFor, HEROES } from "../src/lib/seed/heroes";
import type { Finding, Severity } from "../src/lib/types";

let passed = 0;
const failures: string[] = [];
function check(name: string, fn: () => void) {
  try {
    fn();
    passed++;
  } catch (e) {
    failures.push(`✗ ${name}\n    ${(e as Error).message.split("\n")[0]}`);
  }
}

const ids = (fs: Finding[]) => new Set(fs.map((f) => f.ruleId));
const serious = (fs: Finding[]) => fs.filter((f) => (["blocker", "major"] as Severity[]).includes(f.severity));
const lib = (id: string) => LIBRARY.find((l) => l.id === id)!.text;
const has = (fs: Finding[], rule: string) => assert.ok(ids(fs).has(rule), `expected ${rule}, got [${[...ids(fs)].join(", ")}]`);
const lacks = (fs: Finding[], rule: string) => assert.ok(!ids(fs).has(rule), `did not expect ${rule}`);

// ── Library math ────────────────────────────────────────────────────────────
check("representative example APR reconciles within the 1026.22 tolerance", () => {
  const ex = representativeExample();
  const apr = impliedApr(ex.principal - ex.fee, ex.pmt, ex.n)!;
  assert.ok(Math.abs(apr - ex.apr) <= 0.125, `stated ${ex.apr}, computed ${apr}`);
});

check("library disclosures pass their own pre-check", () => {
  const fs = analyze({
    product: "personal_loan",
    channel: "landing_page",
    fields: fieldsFor({
      hero: "Consolidate credit card balances into one fixed monthly payment.",
      body: `Check your rate in minutes; it won't affect your credit score.¹ Fixed rates from ${CURRENT_RATE_SHEET.personalLoan.aprMin.toFixed(2)}% APR to ${CURRENT_RATE_SHEET.personalLoan.aprMax.toFixed(2)}% APR. No prepayment penalty.`,
      disclosures: ["¹" + lib("DISC-PL-SOFT"), lib("DISC-PL-APR"), lib("DISC-PL-REPEX"), lib("DISC-PL-FEE"), lib("DISC-SUBJECT")].join("\n"),
    }),
  });
  assert.equal(serious(fs).length, 0, serious(fs).map((f) => `${f.ruleId}: ${f.quote}`).join("; "));
});

// ── Known violations ────────────────────────────────────────────────────────
check("deceptive email: subject, guarantee, no-credit-check, off-sheet rate, trigger term", () => {
  const fs = analyze({
    product: "personal_loan",
    channel: "email",
    fields: fieldsFor({
      subject: "RE: Your loan is approved, pay off holiday bills",
      body: "Borrow $10,000 and pay just $199/month. Guaranteed approval, no credit check, and no fees. Rates as low as 5.99%! Act now, offer ends Sunday.",
      footer: "ClearPath Financial. Unsubscribe",
    }),
  });
  for (const r of ["CANSPAM", "UDAAP-GUARANTEE", "UDAAP-NO-CREDIT-CHECK", "RATESHEET", "TILA-CE-TRIGGER", "UDAAP-FEES"]) has(fs, r);
});

check("card SMS: 0% without 'intro', missing go-to APR, no STOP", () => {
  const fs = analyze({ product: "credit_card", channel: "sms", fields: fieldsFor({ body: "Get 0% APR for 18 months on purchases + no fees! Apply now: bit.ly/cp-card" }) });
  has(fs, "TILA-OE-PROMO");
  has(fs, "TCPA-SMS");
});

check("'Bad credit? No problem' is an approval-likelihood claim", () => {
  const fs = analyze({ product: "personal_loan", channel: "social_paid", fields: fieldsFor({ primary: "Bad credit? No problem. Get approved in minutes." }) });
  assert.equal(fs.filter((f) => f.ruleId === "UDAAP-APPROVAL-SPEED").length, 2);
});

check("VA-style mortgage mailer: government affiliation and 'counselor'", () => {
  const fs = analyze({
    product: "mortgage_prequal",
    channel: "direct_mail",
    fields: fieldsFor({ front: "Official notice: a new VA program for veterans. Our VA-approved counselors can lower your payment." }),
  });
  has(fs, "MTG-GOV");
  has(fs, "MTG-MISREP");
});

// ── Known false positives that must stay fixed ───────────────────────────────
check("'No down payment' is not a Reg Z trigger term (1026.24(d) comment 1.ii)", () => {
  const fs = analyze({ product: "mortgage_prequal", channel: "display", fields: fieldsFor({ headline: "VA loans with no down payment for eligible veterans." }) });
  assert.ok(!fs.some((f) => f.ruleId === "TILA-CE-TRIGGER" && /down/i.test(f.quote ?? "")), "flagged 'no down payment' as a trigger");
});

check("a promo rate in the subject line doesn't count as the first listing", () => {
  const hero = HEROES.find((h) => h.id === "MR-26-1477")!;
  const fs = analyze({ product: hero.product, channel: hero.channel, fields: fieldsFor(hero.versions.at(-1)!.fields), audience: hero.audience });
  lacks(fs, "TILA-OE-PROMO");
});

// ── Seeded scenarios behave as the walkthrough says ──────────────────────────
check("MR-26-1462 v2 catches the APR typo and 'no hidden fees'", () => {
  const hero = HEROES.find((h) => h.id === "MR-26-1462")!;
  const fs = analyze({ product: hero.product, channel: hero.channel, fields: fieldsFor(hero.versions.at(-1)!.fields), audience: hero.audience });
  has(fs, "TILA-REPEX-MATH");
  has(fs, "UDAAP-FEES");
});

for (const id of ["MR-26-1467", "MR-26-1477"]) {
  check(`${id} is clean (Express lane example)`, () => {
    const hero = HEROES.find((h) => h.id === id)!;
    const fs = analyze({ product: hero.product, channel: hero.channel, fields: fieldsFor(hero.versions.at(-1)!.fields), audience: hero.audience });
    assert.equal(serious(fs).length, 0, serious(fs).map((f) => `${f.ruleId}: ${f.quote}`).join("; "));
  });
}

for (const hero of APPROVED) {
  check(`${hero.id} was clean on the rate sheet it was approved under`, () => {
    const fs = analyze({ product: hero.product, channel: hero.channel, fields: fieldsFor(hero.versions.at(-1)!.fields), audience: hero.audience, rateSheet: rateSheetById(hero.approved!.rateSheetId) });
    const blockers = fs.filter((f) => f.severity === "blocker");
    assert.equal(blockers.length, 0, blockers.map((f) => `${f.ruleId}: ${f.quote}`).join("; "));
  });
}

check("Card Compass approval breaks on the current rate sheet (re-certification case)", () => {
  const hero = APPROVED.find((h) => h.id === "MR-26-1352")!;
  const fs = analyze({ product: hero.product, channel: hero.channel, fields: fieldsFor(hero.versions.at(-1)!.fields), audience: hero.audience, rateSheet: CURRENT_RATE_SHEET });
  has(fs, "RATESHEET");
});

console.log(`${passed} passed, ${failures.length} failed`);
if (failures.length) {
  console.log(failures.join("\n"));
  process.exit(1);
}
