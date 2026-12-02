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

**Honest summary:** the build was not spread over a week. It was done on 1 Dec 2026 in one
continuous AI-assisted session (Claude Code doing the typing, me directing and reviewing; see
`ai-prompts.md`). Wall-clock time from unpacking the zip to the docs commit was roughly **1 hour**, and about 2 hours including the later requirement re-check and UI redesign,
far under the 12-hour estimate, because the agent writes code much faster than a person. The
commit timestamps are real and show that compressed timeline; nothing was backdated.

### Order actually followed (matches the commit log)

| Time (IST) | Step | vs. plan |
|---|---|---|
| 18:05–18:21 | Read the brief, templates, PDF and email screenshots; chose stack; first commit = untouched brief | as planned |
| 18:21–18:48 | Schema + migration (CHECKs, append-only trigger), domain rules, auth/RBAC, all services and API routes | slices 1–5 written in one sitting, then committed as five logical commits once they type-checked; the commit times are identical for that reason |
| 18:48–18:53 | Tests against real Postgres (142); one real bug found and fixed in its own commit | as planned (before UI) |
| 18:53–18:58 | UI pages; seed through the real services | UI was partly drafted while npm/Postgres were downloading, then finished here |
| 18:58–19:05 | Production build, headless-Chrome screenshots of every main screen and of the bulk/backward-move flows; mobile title fix | not in the original plan; added because screenshots are the only way to check the UI without a person clicking |
| 19:05– | Docs (architecture, decisions, this file, ai-prompts), SUBMISSION.md, README | as planned |

### What took longer than expected
- **Tooling, not code**: a slow network made `npm install` and `brew install postgresql` take ~25
  minutes, and two overlapping installs corrupted `node_modules` (see ai-prompts.md #4).
- **Test database setup**: Prisma refused `migrate reset` under an AI agent; the approach was changed
  (decisions.md #10).

### What was cut or deferred
- **Deployment** was not done in the 1 Dec build session because it needed hosting accounts. It was done
  on 2 Dec: database on Render, app on Vercel, with a Render web service kept as a backup.
- No stretch goals. Not built on purpose (architecture.md, "What I decided not to build"): deleted-deal
  restore, login rate limiting, optimistic locking for plain edits, real-time updates.

### Deviation from the 12-hour plan
The plan's order held (rules → tests → UI → seed → docs). The time didn't: the estimate assumed a
person typing. The time saved went into things the plan didn't budget for: a full 36-pair test of the
stage machine, a concurrency test for simultaneous Won/Lost, and browser screenshots of every screen.
