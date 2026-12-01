# Decisions

Each entry is a choice that actually shaped this codebase, with the alternative that was on the table.

## Decision 1: One Next.js app instead of a separate API server + SPA

- **Chose:** a single Next.js (App Router) app. Server components and `/api` route handlers both
  call the same service layer (`src/server/services`). Deployed as one unit.
- **Rejected:** the brief's suggested split (Express API on Render, React SPA on Vercel).
- **Why:** the split buys nothing here and costs CORS, two deploys, two environment configs, cookie
  domain issues, and a Render free tier that sleeps. The separation that matters, business rules
  apart from HTTP apart from UI, is kept in code: services take `(actor, input)` and import nothing
  from Next, so they are unit-tested directly and could be moved behind Express unchanged.
- **Trade-off:** coupled to Next's conventions (async params, server components). Server components
  call services in-process, so the JSON API is exercised by client components and curl, not by every page.

## Decision 2: Rep visibility lives inside the query (`dealScope`), not in post-filtering or route guards

- **Chose:** `dealScope(actor)` / `companyScope(actor)` return a Prisma `where` fragment
  (`owner = me OR EXISTS collaborator = me`) that every read ANDs in: list, count, dashboard,
  CSV, alerts, single-deal load.
- **Rejected:** (a) role checks in route middleware, which can't express "own or collaborate"; (b)
  fetching then filtering in JS, which breaks pagination counts and is easy to forget once.
- **Why:** goal 1 says the difference must be enforced on the server, and goals 6/7/8 all need the
  *same* notion of "deals this person can see". Writing it once means the dashboard can't leak a
  number the deal list hides. Invisible records return **404, not 403**, so a rep can't probe ids.
- **Trade-off:** the `OR EXISTS` is the first thing that would need rework at scale (see schema.md).

## Decision 3: Overdue-alert dismissal stores *which due date* was dismissed

- **Chose:** `deals.alert_dismissed_for_date DATE`. Dismissing copies the current
  `expected_close_date` into it. An alert is active when the deal is open, `expected_close_date <
  today (IST)`, and `alert_dismissed_for_date IS DISTINCT FROM expected_close_date`. Editing the close
  date also sets the column back to NULL, and reassignment clears it (the new owner hasn't seen it).
- **Rejected:** `is_dismissed BOOLEAN`, which can never come back, the exact failure the brief describes;
  and `dismissed_at TIMESTAMP` compared against "when did the date last change", which needs a
  second timestamp or an event-log query, and gets subtle when the date is moved and moved back.
- **Why:** the brief's rule is "dismissal applies to this due date". Storing the due date models
  that directly. The comparison alone already re-arms the alert when the date moves; the NULL
  reset additionally covers moving the date away and back to the same old day. Nothing is
  scheduled: alerts are computed, not stored.
- **Trade-off:** one dismissal per deal (the owner's), not per user. Fine because only the owner can
  dismiss, and the dismissal is the owner saying "I know"; everyone else who can see the deal sees
  the alert until then (see decision 11 for who sees it).

## Decision 4: Audit immutability enforced by the database, and notes are just events

- **Chose:** `deal_events` is append-only. The app has one writer (`recordEvent`, inside the same
  transaction as the change), no update/delete code path, **and** a Postgres trigger that raises on
  any UPDATE or DELETE. Notes are `NOTE_ADDED` events, with no `notes` table. FKs to events are
  `ON DELETE RESTRICT`, so a deal with history cannot be hard-deleted; "delete deal" is a soft delete.
- **Rejected:** app-only immutability (one careless `prisma.dealEvent.update` in the future and the
  guarantee is gone); a separate editable `notes` table (then "notes can't be edited" is a UI promise).
- **Why:** goal 9 says *including by sales managers*. A trigger is the only layer a future
  code path can't route around. Tests prove UPDATE/DELETE fail through Prisma and raw SQL.
- **Trade-off:** the trigger blocks row UPDATE/DELETE but not `TRUNCATE` (test resets use it), and
  the table owner could drop the trigger. In production the app should connect as a role that
  doesn't own the table; with a single free-tier role that isn't done here. Stated in schema.md.

## Decision 5: Bulk actions reuse the single-deal service, one transaction per deal

- **Chose:** `bulkAdvance`/`bulkReassign` loop over the selected ids and call `changeStage` /
  `reassignDeal`, the same functions the deal page uses, each in its own transaction, collecting
  `{dealId, status, message}` per deal. Negotiation deals need an explicit `negotiationOutcome`
  (Won/Lost) from the manager or they are rejected with that reason.
- **Rejected:** one transaction for the whole batch (one bad deal rolls back the rest, against the
  brief); a single `UPDATE … WHERE id IN (…)` (bypasses the stage machine and writes no per-deal events);
  picking Won for Negotiation deals (the brief never says which outcome).
- **Why:** partial success is the requirement, and reusing the single-deal path means bulk can't
  drift from the rules. Every success has its normal audit event.
- **Trade-off:** N small transactions instead of one statement. Capped at 100 ids per request,
  which is fine at this scale.

## Decision 6: Exact money end to end: NUMERIC in the DB, strings on the wire, decimal.js in between

- **Chose:** `NUMERIC(14,2)` with CHECK `> 0`; API accepts and returns amounts as strings; weighted
  value = `Decimal(value) × pct / 100`, rounded half-up to paise; INR formatting works on the
  string (Indian grouping) rather than `Number`.
- **Rejected:** FLOAT/DOUBLE; integer paise (also exact, but every display/input needs ×100 and the
  brief says "exact decimal amount").
- **Why:** a test shows the difference: ₹0.30 at 25% is ₹0.075, which half-up rounds to ₹0.08, while
  float arithmetic gives 0.07499… → ₹0.07.
- **Trade-off:** the dashboard rounds the *total* weighted value once; the CSV rounds *each row*. Row
  sums in a spreadsheet can differ from the dashboard by a few paise. Documented rather than hidden.

## Decision 7: Stage probabilities are a constant in code, not a table

- **Chose:** `STAGE_PROBABILITY = {NEW: 10, QUALIFIED: 25, PROPOSAL: 50, NEGOTIATION: 75, WON: 100, LOST: 0}`
  in `src/domain/stages.ts`. **These numbers are my assumption**; the brief requires fixed
  probabilities but doesn't give values.
- **Rejected:** a `stage_probabilities` table editable by managers.
- **Why:** the brief says *fixed*. A table adds an admin screen, a cache question, and historical
  ambiguity (does changing 50%→60% rewrite last month's weighted pipeline?). One constant, imported
  everywhere, is easy to change in a single commit.

## Decision 8: Stage moves use a conditional UPDATE (`… WHERE stage = <the stage we validated>`)

- **Chose:** after `checkTransition(from, to)` passes, the update includes `stage = from` in its WHERE
  clause; zero rows updated means someone else moved the deal first, so 409 "reload and try again".
- **Rejected:** plain read-then-write (two people closing the same Negotiation deal as Won and Lost
  would both "succeed" and leave contradictory events); `SERIALIZABLE` transactions (heavier, and
  need retry loops).
- **Why:** it is the cheapest correct guard for the one race that can corrupt the lifecycle. A test
  fires Won and Lost concurrently and asserts exactly one wins.

## Decision 9: Seed through the real services with an injectable clock

- **Chose:** services read time from `server/clock.ts` (`now()`), which tests and the seed replace.
  The seed script calls `createDeal`, `changeStage`, `reassignDeal`, `dismissAlert`, … as of
  simulated past dates, relative to when it runs.
- **Rejected:** SQL fixtures / `prisma.deal.createMany` with hand-written events.
- **Why:** hand-written fixtures can contain histories the app would never allow (skipped stages,
  missing events) and would go stale (the 8-week chart would be empty a month later). Driving the real
  services means the demo data passed the same rules. It found a real interaction: the seed tried
  to have a rep create a deal at another rep's company, and the service correctly refused (404).
  The seed now does that through the manager.
- **Trade-off:** a module-level mutable clock is global state. Acceptable because only tests and the
  seed set it.

## Decision 10: How the test suite gets a clean database

- **Chose (finally):** `prisma migrate deploy` once per run (only applies pending migrations), then
  `TRUNCATE … RESTART IDENTITY CASCADE` before every test, with test files run serially.
- **Rejected (originally chosen):** `prisma migrate reset --force` in the global setup, i.e. drop and
  rebuild the test DB from migrations on every run.
- **Why:** tests must hit real Postgres. Half the rules (CHECKs, the audit trigger, unique
  collaborator pairs, `ILIKE` search) only exist there, so mocking Prisma would test nothing.
- **Later reversed:** the first version used `migrate reset`. On the first run Prisma refused, because
  it detects AI coding agents and blocks `reset` without explicit human consent. Rather than set the
  consent variable to get around a safety check, I looked again at what the reset was for, and it
  wasn't needed: per-test TRUNCATE already gives isolation, and `migrate deploy` (non-destructive)
  keeps the schema current. This works because the audit trigger had been written from the start
  to block UPDATE/DELETE but not TRUNCATE. The setup also refuses to run against a URL without "test" in it.

## Decision 11: Who sees an overdue alert

- **Chose (finally):** every overdue open deal the viewer can see appears in their alerts and badge:
  owned *and* collaborating deals for a rep, the whole team for a manager. Only the owner can dismiss.
- **Rejected (originally chosen):** reps see alerts only for deals they own.
- **Why:** the first version reasoned "only the owner can act on it, so only the owner should be
  nagged". Re-reading the brief line by line before submitting, goal 10 says "**any** open deal whose
  expected close date has passed appears in an alerts area". A collaborator who updates the deal
  is exactly who should know it slipped.
- **Later reversed:** changed from owner-only to visibility-scoped (`alertWhere` now ANDs
  `dealScope(actor)`), the test renamed to "everyone who can see the deal sees the alert; only the
  owner can dismiss it", and the deal page shows non-owners the banner without a dismiss button.

## Decision 12: Company website optional → required

- **Chose (finally):** website is required (`NOT NULL`, validated as an http(s) URL).
- **Rejected (originally chosen):** optional, on the reasoning that small prospects may not have one.
- **Why / Later reversed:** the brief says companies are created "with a name, an industry, a website,
  and an owning sales rep". Making a listed field optional was my product opinion overriding the
  spec, so it was reversed with a second migration (`*_company_website_required`) rather than by
  editing the first one, so the history shows the change.

## Decision 13: Closed deals' details are locked, not only their stage

- **Chose:** a Won/Lost deal's title, value and close date can't be edited until a manager reopens it.
  Notes are still allowed (explaining why a deal was lost is the point of notes).
- **Rejected:** locking only the stage, which is the minimum the brief states ("closes to further
  stage changes").
- **Why:** editing a Won deal's value would silently change "won this month" revenue after the fact,
  which is the "quietly rewritten" problem the brief opens with. Reopen is one click for a manager
  and leaves a timeline entry. This is an interpretation beyond the brief, stated here so it isn't
  mistaken for a missing feature.
