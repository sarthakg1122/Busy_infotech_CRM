# Submission

## Links

- **GitHub repository:** https://github.com/sarthakg1122/Busy_infotech_CRM
- **Live application:** https://busy-infotech-crm.vercel.app

## Notes for the reviewer

- **Where it runs:** the whole Next.js app (pages + API) is on Vercel; the PostgreSQL database is on
  Render. Both are free tiers. Checked on 2 Dec 2026: all four demo logins, every main page, the CSV
  export, and that illegal stage moves and manager-only actions are refused.
- **Backup URL:** https://busy-crm.onrender.com runs the same code on the same database. It sleeps when
  idle and has taken 40-80 seconds to wake, so please use the Vercel link first.
- If a page shows "This page could not load", wait a moment and retry.
- Demo data was seeded on 2 Dec 2026 with 8 weeks of history ending that day. It is shared and live, so
  other visitors may have changed some deals.
- **Submission channel:** the README says the repo + live URL + this file are the whole submission
  with "no separate form", but the recruiter's email also lists a Google Form
  (forms.gle/uR54czVkSxWJsoPRA). Both are being done: this file is complete per the README, and the
  form is filled in separately with the same two links.
- Amounts are INR; "today", "this month" and weeks are computed in Asia/Kolkata (weeks start Monday).
- Win probabilities per stage (10/25/50/75/100/0 %) are **my assumption**; the brief requires fixed
  probabilities but doesn't give values. They live in one place: `src/domain/stages.ts`.

### Things worth trying
| To see… | Do this |
|---|---|
| Server rejects a skipped stage | Any New deal → call `POST /api/deals/<id>/stage {"toStage":"NEGOTIATION"}`, or just note the UI only offers one step |
| Backward move needs a reason | A Proposal/Negotiation deal → **Back to …** → submit empty: the server's message appears |
| Reopen to the exact previous stage | *Plant-wide inventory module* (Vertex Auto): won, then reopened by the manager to Negotiation, with reason, in its timeline |
| Collaborators | *Multi-branch billing setup (12 stores)* (Sundaram Textiles): owned by Ravi; Asha and Kiran collaborate; Asha moved it back with a reason |
| Rep can't see others' deals | Log in as Kiran, open a deal id that belongs to Ravi only: "Not found" |
| Bulk partial success | Manager → All deals → tick a mix of open and Won/Lost deals → **Advance stage** |
| Alert returns after date change | *Clinic chain e-invoicing integration* (Nimbus): its timeline shows the dismissal, then a date change; it's back in Overdue alerts |
| Archived company keeps its deals | Manager → Archived companies → *Monsoon Media* |
| Audit can't be edited | No edit/delete in the UI or API; a DB trigger rejects UPDATE/DELETE on `deal_events` (`tests/deals-lifecycle.test.ts`) |

## Demo credentials

On the live demo the login page has **one-click buttons** for each account below. To type them
instead, all accounts use the password **`Demo@1234`** (the `SEED_DEMO_PASSWORD` used when seeding).

| Role | Email | Password |
|------|-------|----------|
| Sales manager (Meera Kapoor) | manager@crm.example | Demo@1234 |
| Sales rep (Ravi Sharma) | ravi@crm.example | Demo@1234 |
| Sales rep (Asha Nair) | asha@crm.example | Demo@1234 |
| Sales rep (Kiran Patel) | kiran@crm.example | Demo@1234 |

## Stack

| Layer | What you used | Why |
|-------|---------------|-----|
| Frontend | Next.js 15 App Router (React 19 server + client components), Tailwind CSS 4, Recharts | Server components render straight from the service layer, so filtering/pagination are server-side by construction; Tailwind for a consistent, quick-to-build design system |
| Backend | Next.js route handlers → a framework-free service layer (TypeScript, Zod validation, jose JWT sessions, bcrypt) | One deployable, no CORS; every rule lives in `src/server/services` + `src/domain`, testable without HTTP (decisions.md #1) |
| Database | PostgreSQL via Prisma 6 | Relational data with real FKs, NUMERIC money, CHECK constraints and a trigger for the append-only audit log |
| Hosting | Vercel (app) + Render (Postgres), free tiers | Next.js deploys natively on Vercel and wakes much faster than a sleeping Render web service; Render provides the free managed Postgres |

## Goal checklist

| # | Goal | Status | Notes |
|---|---|---|---|
| 1 | Accounts and roles | Done | Email/password, bcrypt, httpOnly JWT cookie; role and active status re-read from DB every request. Rep scope is part of every query; invisible records return 404. Manager-only actions rejected server-side (tested). No sign-up by design. |
| 2 | Companies | Done | Name, industry, website (required, http/https only) and owning rep. Create/edit (reps edit their own; only managers change owner); manager archive/restore; archived view for managers; archiving touches only `archived_at`, so deals keep working and still count in the pipeline. No new deals on archived companies. |
| 3 | Deals inside companies | Done | NUMERIC(14,2), validated as a string, never a float; create/edit/delete (soft delete keeps history); company page lists the viewer's deals. Interpretation: closed deals' details lock until reopened (decisions.md #13). |
| 4 | Lifecycle with rules | Done | `checkTransition()` covers every one of the 36 stage pairs (tested); one step forward; Negotiation → Won/Lost; one step back with a required reason; closed deals locked; manager reopen returns to `previous_stage`; every rejection has a message. Concurrent closes can't both win. |
| 5 | Collaborators | Done | Join table with composite PK; owner/manager only; owner, managers, inactive users and duplicates rejected; collaborators see and update the deal and see it in their list. |
| 6 | Finding deals | Done | Search over title + company name, filters for company/stage/owner, sort by value/close date/updated (asc/desc), page size 10–100 with total and page count. All in SQL; sort fields are whitelisted. |
| 7 | Bulk actions + CSV | Done | Manager bulk reassign and bulk advance, one transaction per deal, per-deal success/rejection with reason; Negotiation deals need an explicit Won/Lost outcome. CSV of all open deals in scope with weighted value, generated server-side, formula-injection safe. |
| 8 | Dashboard | Done | Open deals, weighted pipeline, won/lost this month (IST), open deals by stage and by owner, won per week for 8 Monday-start weeks. Reps see their own scope. All computed from the DB. |
| 9 | History you cannot rewrite | Done | Creation, stage changes (old/new, reason, actor), reassignments, collaborator changes, notes, edits (before/after), alert dismissals, deletes. No update/delete path in code, and a DB trigger rejects UPDATE/DELETE (tested). |
| 10 | Past-due alerts | Done | Overdue = open and expected close < today (IST). Every viewer sees alerts for the overdue deals they can see (reps: owned + collaborating; manager: team) in the sidebar badge and alerts page; only the owner can dismiss. Dismissal stores the due date dismissed, so a changed date that passes again re-raises it (the brief's exact scenario is a test). Reassignment re-arms it for the new owner. |

## How much time did you actually spend?

About 2 hours of wall-clock time on 1 Dec 2026, including the UI redesign, in an AI-assisted session (Claude Code wrote the
code under my direction; details and every correction it needed are in `docs/ai-prompts.md`). That
is far below the 12-hour budget, and the commit timestamps show it; nothing was backdated.
Deployment and my own hands-on review of the live app are additional time not counted here.

## What would you do next, with another 12 hours?

1. Move the database to a host whose free tier does not expire, with a connection pooler for serverless.
2. Browser end-to-end tests (Playwright) for the main flows. The service layer is well covered;
   the UI is only covered by manual screenshots.
3. Trigram indexes for search and keyset pagination (the first things to break at 100×, see schema.md).
4. Login rate limiting and a separate non-owner DB role for the app, so even the app's own
   credentials can't drop the audit trigger.
5. A restore for soft-deleted deals, and optimistic locking on plain edits (stage moves already have it).
6. Stretch: quarterly forecast from weighted pipeline by expected close month.

## What are you least happy with in this codebase, and why?

- **The UI has no automated tests.** Rules are tested hard at the service layer, but a broken button
  wiring would only be caught by a person or a screenshot.
- **Rounding can differ by paise between views.** The dashboard rounds the total weighted value once;
  the CSV rounds per row. Correct by each definition, but a spreadsheet sum can be a few paise off
  the dashboard. A product decision was needed and I documented it instead of making one.
- **Immutability has one escape hatch:** the trigger blocks UPDATE/DELETE but not TRUNCATE, and the
  table owner could drop it. On a single-role free tier the app is the owner.
- **A global mutable clock** (`server/clock.ts`) is simple and made the seed and tests possible, but
  it's global state; passing `now` explicitly would be cleaner.
