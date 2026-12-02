# Pipeline CRM: BUSY Infotech take-home #14 (Sales CRM)

A sales CRM for one manager and a team of reps: companies, deals with a strict stage lifecycle,
collaborators, server-side search, bulk actions with per-deal results, a weighted-pipeline dashboard,
an audit timeline that can't be rewritten, and overdue alerts that come back when a new date passes.

- **Start here:** [`SUBMISSION.md`](SUBMISSION.md) (links, demo logins, goal checklist)
- The original brief: [`docs/assignment-brief.md`](docs/assignment-brief.md)
- Design docs: [architecture](docs/architecture.md) · [schema](docs/schema.md) ·
  [decisions](docs/decisions.md) · [plan](docs/plan.md) · [AI prompts](docs/ai-prompts.md)

## Stack

Next.js 15 (App Router, TypeScript) · Tailwind CSS 4 · Prisma 6 · PostgreSQL · Zod · jose (JWT) ·
bcryptjs · Recharts · Vitest.

## Run it locally

Requirements: Node 20+, a PostgreSQL 14+ server.

```bash
npm install
cp .env.example .env            # then fill in the values (see below)
createdb crm_dev                # or any empty database; point DATABASE_URL/DIRECT_URL at it
npx prisma migrate deploy       # create tables, constraints, audit trigger
npm run db:seed                 # demo users, companies, ~50 deals with 8 weeks of history
npm run dev                     # http://localhost:3000
```

Log in with any account from `SUBMISSION.md` (password = your `SEED_DEMO_PASSWORD`).

### Environment variables

| Name | Used for |
|---|---|
| `DATABASE_URL` | Postgres URL the app uses (a pooled URL is fine; on Neon add `?pgbouncer=true&connection_limit=1` for serverless) |
| `DIRECT_URL` | Non-pooled URL for `prisma migrate` (same as `DATABASE_URL` locally) |
| `SESSION_SECRET` | ≥ 32 random chars to sign session cookies (`openssl rand -base64 48`) |
| `SEED_DEMO_PASSWORD` | Password given to every seeded demo account (seed only) |
| `NEXT_PUBLIC_DEMO_PASSWORD` | Optional, public demo only: shows one-click demo-account buttons on the login page. Set it to the same value as `SEED_DEMO_PASSWORD`; leave unset for a real deployment. Read at build time |
| `TEST_DATABASE_URL` | Tests only: a **disposable** database whose name contains `test` (or put it in `.env.test`) |

## Tests

```bash
createdb crm_test
echo 'TEST_DATABASE_URL="postgresql://USER@localhost:5432/crm_test"' > .env.test
npm test          # 142 tests: domain rules + services against real Postgres
npm run typecheck
```

Tests run against a real database on purpose: CHECK constraints, the audit trigger, the unique
collaborator key and the search query only exist there.

## Project layout

```
prisma/
  schema.prisma              tables, enums, indexes
  migrations/…_init/         generated SQL + hand-written CHECKs and the append-only trigger
  seed.ts                    demo data, created through the real services with a simulated clock
src/
  domain/                    pure rules, no DB: stages.ts (state machine, probabilities), money.ts,
                             business-time.ts (IST calendar), alerts.ts, format.ts
  server/
    access.ts                who can see/do what: dealScope(), companyScope(), can*()
    audit.ts                 the only writer of deal_events
    http.ts                  apiRoute(): auth, same-origin check, JSON, error mapping
    auth/                    password hashing, session token, current user
    services/                every business operation: fn(actor, input)
  app/
    api/**/route.ts          JSON API (thin wrappers around services)
    (app)/**/page.tsx        pages (server components calling services)
    login/
  components/                UI; client components call the API
tests/                       Vitest suites
```

## API (all JSON, all require the session cookie)

| Method & path | Who | What |
|---|---|---|
| `POST /api/auth/login`, `/logout` | anyone | sign in / out |
| `GET /api/deals?q&companyId&ownerId&stage&sort&dir&page&pageSize` | all | unified, scoped, paginated list |
| `POST /api/deals` · `GET/PATCH/DELETE /api/deals/:id` | scoped | create / read / edit / soft-delete |
| `POST /api/deals/:id/stage {toStage, reason?}` | owner, collaborator, manager | one-step move |
| `POST /api/deals/:id/reopen` | manager | back to the stage before closing |
| `POST /api/deals/:id/owner {ownerId}` | manager | reassign |
| `POST /api/deals/:id/collaborators {userId}` · `DELETE …/collaborators/:userId` | owner, manager | |
| `POST /api/deals/:id/notes {note}` · `GET /api/deals/:id/timeline` | scoped | append-only |
| `POST /api/deals/:id/alert-dismissal` | deal owner | dismiss this due date's alert |
| `POST /api/deals/bulk/reassign {dealIds, ownerId}` · `…/bulk/advance {dealIds, negotiationOutcome?}` | manager | per-deal results |
| `GET /api/deals/export` | scoped | CSV of open deals |
| `GET /api/dashboard` · `GET /api/alerts` | scoped | metrics / active alerts |
| `GET/POST /api/companies` · `GET/PATCH /api/companies/:id` · `POST …/archive`, `…/restore` | scoped; archive = manager | |

Errors look like `{"error": {"code": "SKIPS_STAGES", "message": "Stages cannot be skipped: …"}}`.

## Deploying (free tiers)

**What is live:** app on Vercel (https://busy-infotech-crm.vercel.app), database on Render. With Render
Postgres, use its External URL plus `?sslmode=require&connection_limit=3` for `DATABASE_URL` and
`?sslmode=require` for `DIRECT_URL`; do not add `pgbouncer=true`. The Neon steps below are an alternative.

1. **Database**: create a Postgres database on Neon (or Supabase). Copy the pooled and direct URLs.
2. **Schema + demo data**, from your machine:
   ```bash
   DATABASE_URL="<direct url>" DIRECT_URL="<direct url>" npx prisma migrate deploy
   DATABASE_URL="<direct url>" DIRECT_URL="<direct url>" SEED_DEMO_PASSWORD="<password>" npm run db:seed
   ```
3. **App**: import the GitHub repo in Vercel (framework: Next.js; the build command comes from
   `package.json`: `prisma generate && next build`). Set `DATABASE_URL` (pooled, with
   `?pgbouncer=true&connection_limit=1`), `DIRECT_URL`, `SESSION_SECRET`, and for the reviewer demo
   `NEXT_PUBLIC_DEMO_PASSWORD` (same as the seed password). Deploy.
4. Open the URL in a private window and log in as the manager and as a rep.

### Alternative: Render (database + app on one provider)

`render.yaml` is a Render Blueprint: **New → Blueprint →** this repo creates a free Postgres database
and a free web service, wires `DATABASE_URL`/`DIRECT_URL`, generates `SESSION_SECRET`, and runs
`prisma migrate deploy` on every build. Then seed once from your machine with the database's
**External** connection string:

```bash
DATABASE_URL="<external url>?sslmode=require" DIRECT_URL="<external url>?sslmode=require" \
SEED_DEMO_PASSWORD="Demo@1234" npm run db:seed
```

Free Render web services sleep after ~15 minutes idle (first request then takes up to a minute), and
free Render Postgres databases expire after a limited period; check Render's current free-tier terms.

To re-seed later (dates are relative to seed time), empty the database first
(`npx prisma migrate reset`, run by a person), then `npm run db:seed`.
