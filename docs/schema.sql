-- Redline: production data model (Postgres).
-- The demo keeps this same shape in browser localStorage (src/lib/store.ts) so every
-- visitor gets an isolated workspace. This is what it would look like behind an API.

create type product_id as enum ('personal_loan', 'credit_card', 'secured_card', 'mortgage_prequal');
create type channel as enum ('email', 'sms', 'social_paid', 'influencer', 'display', 'search_ad', 'landing_page',
                             'direct_mail', 'affiliate_listing', 'video_script', 'radio_script');
create type severity as enum ('blocker', 'major', 'minor', 'advisory');
create type risk_tier as enum ('express', 'standard', 'enhanced');
create type submission_status as enum ('in_review', 'changes_requested', 'approved', 'approved_with_changes', 'rejected', 'withdrawn');
create type finding_state as enum ('open', 'required', 'dismissed', 'resolved');

create table people (
  id          text primary key,
  name        text not null,
  title       text not null,
  team        text not null check (team in ('compliance', 'legal', 'marketing', 'partnerships')),
  is_senior   boolean not null default false          -- may approve Enhanced-tier work
);

-- Published by Pricing. Library text and rate checks are derived from the sheet in effect.
create table rate_sheets (
  id          text primary key,                        -- e.g. RS-2026-12-01
  effective   date not null unique,
  terms       jsonb not null                           -- personalLoan / creditCard / securedCard / mortgage
);

create table affiliates (
  id                text primary key,
  name              text not null,
  type              text not null check (type in ('comparison_site', 'publisher', 'influencer', 'lead_generator')),
  contact_email     text not null,
  agreement_signed  date not null,
  owner_id          text not null references people(id)
);

create table submissions (
  id            text primary key,                      -- MR-26-1462
  title         text not null,
  product       product_id not null,
  channel       channel not null,
  submitter_id  text not null references people(id),
  affiliate_id  text references affiliates(id),
  audience      text not null default '',
  reach         text,
  launch_date   timestamptz not null,
  status        submission_status not null default 'in_review',
  tier          risk_tier not null,
  tier_reasons  text[] not null default '{}',
  assignee_id   text references people(id),
  sla_due_at    timestamptz not null,
  decided_at    timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index submissions_queue on submissions (status, sla_due_at) where status = 'in_review';
create index submissions_assignee on submissions (assignee_id) where status = 'in_review';

-- Every submission and resubmission is an immutable version.
create table versions (
  submission_id  text not null references submissions(id) on delete cascade,
  n              int  not null,
  created_by     text not null references people(id),
  created_at     timestamptz not null default now(),
  note           text,
  fields         jsonb not null,                       -- [{key, label, text}]
  ai_meta        jsonb not null default '{"status":"not_run"}',
  primary key (submission_id, n)
);

create table findings (
  id             text not null,
  submission_id  text not null,
  version_n      int  not null,
  rule_id        text not null,                        -- rulebook id, e.g. TILA-OE-PROMO
  source         text not null check (source in ('rule', 'ai')),
  severity       severity not null,
  title          text not null,
  message        text not null,
  citation       text not null,
  field_key      text,
  span_start     int,
  span_end       int,
  quote          text,
  replacement    text,
  library_ref    text,
  confidence     real,
  state          finding_state not null default 'open',
  state_note     text,                                 -- dismissal reason is mandatory (enforced in API)
  primary key (submission_id, version_n, id),
  foreign key (submission_id, version_n) references versions(submission_id, n) on delete cascade
);
create index findings_rule on findings (rule_id, state);

create table approvals (
  code           text primary key,                     -- printed on the asset: CP-26-1462-A2
  submission_id  text not null references submissions(id),
  version_n      int  not null,
  approved_by    text not null references people(id),
  approved_at    timestamptz not null default now(),
  expires_at     timestamptz not null,
  rate_sheet_id  text not null references rate_sheets(id),
  conditions     text[] not null default '{}',
  superseded_by  text references approvals(code)
);
create index approvals_expiry on approvals (expires_at) where superseded_by is null;

create table comments (
  id             text primary key,
  submission_id  text not null references submissions(id) on delete cascade,
  version_n      int  not null,
  author_id      text not null references people(id),
  body           text not null,
  created_at     timestamptz not null default now()
);

-- Append-only. Exported for exams; never updated or deleted.
create table audit_events (
  id             bigserial primary key,
  submission_id  text not null references submissions(id),
  version_n      int,
  actor_id       text not null,
  type           text not null,
  detail         text not null,
  at             timestamptz not null default now()
);
create index audit_by_submission on audit_events (submission_id, at);
revoke update, delete on audit_events from public;

create table placements (
  id                       text primary key,
  affiliate_id             text not null references affiliates(id),
  url                      text not null,
  product                  product_id not null,
  approved_submission_id   text references submissions(id)
);

-- One row per scan; the nightly cron writes here.
create table placement_scans (
  id             bigserial primary key,
  placement_id   text not null references placements(id),
  at             timestamptz not null default now(),
  ok             boolean not null,
  http_status    int,
  extraction     text,
  excerpt        text,
  findings       jsonb not null default '[]',
  drift_score    real,
  code_found     boolean,
  rate_sheet_id  text references rate_sheets(id),
  error          text
);
create index scans_latest on placement_scans (placement_id, at desc);

create table remediation_notices (
  id             text primary key,
  placement_id   text not null references placements(id),
  affiliate_id   text not null references affiliates(id),
  sent_by        text not null references people(id),
  subject        text not null,
  body           text not null,
  due_at         timestamptz not null,
  status         text not null default 'sent' check (status in ('sent', 'acknowledged', 'resolved')),
  created_at     timestamptz not null default now()
);
