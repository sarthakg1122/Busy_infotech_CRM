# Plan

## Up-front plan (written before building)

Build order is "rules first, screens last": the assessment is about rules that must hold even when
someone bypasses the UI, so the database and service layer come before any page.

| # | Slice | Why at this point |
|---|-------|-------------------|
| 1 | Schema + migration with DB-level guards (CHECKs, append-only trigger on `deal_events`) | Every later slice writes to these tables; getting money types, `previous_stage` and the audit table right first avoids migrations later. |
| 2 | Pure domain module: stage machine, probabilities, money, business dates | Goal 4 is the heart of the brief; as pure functions it can be unit-tested exhaustively without a DB. |
| 3 | Auth + RBAC (`dealScope` / `companyScope`) + error handling | Every service needs "who is asking"; writing the scope once means search, dashboard, CSV and alerts can't disagree about visibility. |
| 4 | Services: companies, deals, lifecycle, collaborators, notes, reassignment, timeline | Goals 2, 3, 4, 5, 9. Each mutation + its audit event in one transaction. |
| 5 | Services: list/search/paginate, bulk actions, CSV, dashboard, alerts | Goals 6, 7, 8, 10. Built on top of slice 4 (bulk reuses the single-deal services). |
| 6 | Tests against a real Postgres | Rules are only "done" when a test proves the illegal path is rejected. |
| 7 | UI | Thin: server components call the same services; client components call the API. |
| 8 | Seed through the real services with a simulated clock, docs, deploy | Demo data that went through the same rules as real usage. |

Estimate: ~12 h total (2 + 1 + 1.5 + 2 + 1.5 + 1.5 + 2 + 1, roughly).

Cut first if short on time: nice-to-have UI (mobile polish, inline editing), then the archived-company
view polish. Never cut: server-side enforcement of goals 1, 4, 7 (partial success), 9 and 10.

## What actually happened

_(filled in at the end — see below)_
