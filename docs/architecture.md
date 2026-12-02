# Architecture

## The moving pieces

```
 Browser ──HTTPS──▶ Next.js app (one deployable) ──Prisma/TCP──▶ PostgreSQL
                     │
                     ├─ middleware.ts         redirect signed-out visitors to /login (convenience only)
                     ├─ app/(app)/**/page.tsx server components: read via services, render HTML
                     ├─ app/api/**/route.ts   JSON endpoints: thin wrappers around services
                     ├─ components/**         client components: forms/buttons → fetch('/api/...')
                     │
                     ├─ server/services/*     business operations: fn(actor, input)
                     │     RBAC + validation + transaction + audit event, all in here
                     ├─ server/access.ts      who can see/do what (dealScope, companyScope, can*)
                     ├─ server/audit.ts       the only writer of deal_events
                     └─ domain/*              pure rules: stage machine, probabilities,
                                              money, business calendar (shared with the UI)
```

There are three pieces: **the browser**, **one Next.js app** (UI plus API in one process), and
**PostgreSQL**. There is no separate backend service, no queue and no cache.

- **Pages** are React Server Components. They run on the server, call the services directly with
  the signed-in user, and send HTML. So "search/filter/paginate on the server" is literal: the
  deals page calls `listDeals(user, searchParams)` and only that page of rows is ever serialised.
- **Interactive bits** (stage buttons, bulk bar, forms) are client components that call the JSON API
  with `fetch`, then `router.refresh()` to re-render the server components with fresh data.
- **API routes** are one-liners: `apiRoute(({ user, params, body }) => service(user, params.id, body))`.
  `apiRoute` handles the session, same-origin check, JSON parsing and error-to-HTTP mapping, so
  routes can't forget them.
- **Services** are where every rule lives. Each takes the actor as its first argument, so it is
  impossible to call one without saying who is asking. Pages and API routes both use them, so the
  screen and the API can't disagree.
- **Domain** is plain TypeScript with no DB or framework imports. `checkTransition()` is the single
  definition of legal stage moves; the UI imports `availableMoves()` (derived from it) only to decide
  which buttons to draw.

## Where each piece runs

| Piece | Local | Production |
|---|---|---|
| Next.js app (pages + API + middleware) | `npm run dev` / `next start` on Node 20+ | Vercel (serverless functions + edge middleware), free tier: https://busy-infotech-crm.vercel.app. `vercel.json` pins functions to Portland (`pdx1`), next to the database. A copy on a Render web service is the backup |
| PostgreSQL | Homebrew Postgres 17 | Render Postgres (Oregon), free tier |
| Migrations / seed | `prisma migrate deploy`, `prisma db seed` from a dev machine against the production URL | same |

Vercel connects to Render over TLS with a small `connection_limit` per instance, because there is no pooler.

## One request end to end: a rep moves a deal back from Negotiation to Proposal

1. On `/deals/<id>`, Ravi clicks **Back to Proposal**, types a reason and submits. The dialog
   (`components/deals/stage-actions.tsx`) sends
   `POST /api/deals/<id>/stage {"toStage":"PROPOSAL","reason":"Customer requested a revised quotation"}`.
   The browser attaches the `crm_session` cookie (httpOnly, SameSite=Lax).
2. `app/api/deals/[id]/stage/route.ts` is `apiRoute(... changeStage(user, params.id, body))`.
   `apiRoute` (`server/http.ts`):
   - rejects the request if its `Origin` doesn't match the host (CSRF guard on top of SameSite);
   - `requireUser()` verifies the JWT signature/expiry, then **loads the user from the DB** and checks
     `is_active`. The role comes from the DB row, not from the token;
   - parses the JSON body.
3. `changeStage()` (`server/services/lifecycle.ts`):
   - validates the body with Zod (`toStage` must be a real stage);
   - opens a transaction;
   - `loadDealForAction()` fetches the deal **with `dealScope(actor)` in the WHERE clause**. If Ravi
     neither owns nor collaborates on it, there is no row, so the response is 404 (the same as a
     nonexistent id, so ids can't be probed);
   - `canWorkOnDeal()`: owner, collaborator or manager;
   - `checkTransition("NEGOTIATION", "PROPOSAL", reason)` → `{ok: true, direction: "backward"}`.
     Without a reason it would return `REASON_REQUIRED` with a sentence explaining why;
   - `UPDATE deals SET stage='PROPOSAL', previous_stage='NEGOTIATION', closed_at=NULL ... WHERE id=? AND stage='NEGOTIATION'`.
     The `stage=` condition means that if someone else moved the deal a moment ago, zero rows
     update and the user gets a 409 instead of a silent overwrite;
   - `recordEvent(tx, {type: STAGE_CHANGED, from, to, reason, actor})` in the same transaction;
   - commit. Either both the stage change and its event exist, or neither does.
4. `apiRoute` returns `200 {"id":…,"fromStage":"NEGOTIATION","toStage":"PROPOSAL"}`. A rule violation
   would be `422 {"error":{"code":"REASON_REQUIRED","message":"Moving a deal backward … requires a reason."}}`,
   which the dialog shows verbatim.
5. The client calls `router.refresh()`. Next re-runs the deal page's server component, which reads
   the deal and `getTimeline()` again. The new timeline entry with the reason appears, the stage
   track updates, and the sidebar's overdue badge (computed in the layout) is recomputed too.

## Authentication and authorisation

- Login: `POST /api/auth/login` → `authenticate()` lower-cases the email and checks the bcrypt hash.
  Unknown email, wrong password and inactive user all get the same message, and unknown emails
  are compared against a dummy hash so the response time doesn't reveal which emails exist.
- Session: an HS256 JWT holding only the user id, in an httpOnly, SameSite=Lax, `Secure`-in-production
  cookie, valid for 8 hours. Stateless, but every request re-reads the user row, so deactivating a
  user or changing their role takes effect on their next click.
- Authorisation is enforced in services, never only in the UI:
  - *visibility* is part of the query (`dealScope`, `companyScope`), so lists, counts, the
    dashboard, the CSV and alerts all share one definition of what a rep can see;
  - *actions* are explicit checks (`requireManager`, `canWorkOnDeal`, `canManageDeal`, `canEditCompany`).
- Middleware only redirects signed-out page visits to `/login`; it is not a security boundary.
- There is no sign-up. Accounts are seeded (the brief wants demo accounts per role, not open registration).

## How the hard rules are handled

| Rule | Where |
|---|---|
| Stage machine + explanatory errors | `domain/stages.ts#checkTransition`, applied in `services/lifecycle.ts` |
| Reopen to the stage before closing | `previous_stage` column + `reopenTarget()`; DB CHECK guarantees closed deals have it |
| Money exactness | `NUMERIC(14,2)`; strings on the wire; `decimal.js` for weighting; half-up to paise |
| Audit can't be rewritten | no update/delete code path; DB trigger rejects UPDATE/DELETE; FK RESTRICT stops hard-deleting deals with history |
| Bulk partial success | `services/bulk.ts` runs each deal through the single-deal service in its own transaction and collects a result per deal |
| Alert re-appears after a date change | `alert_dismissed_for_date` compared against the current `expected_close_date` (see decisions.md) |
| "This month" / weeks | computed in Asia/Kolkata (`domain/business-time.ts`), not server time |

## What I decided not to build, and why

- **Separate backend service (Express on Render) + SPA on Vercel**, as the brief suggests. One
  Next.js app gives the same separation (services vs routes vs UI) without CORS, two deploys, or two
  URLs to keep in sync. The service layer has no Next imports, so it could be lifted into an Express
  app if it ever had to be.
- **Self-registration / password reset / user admin UI.** Not asked for. Demo accounts are seeded.
- **Restore for deleted deals.** Deletes are soft (history survives), but there's no UI to undelete.
- **Real-time updates (websockets).** Pages refresh on your own actions; a colleague's change shows on
  next navigation. The conditional stage update prevents lost updates in the meantime.
- **Optimistic locking on plain edits** (title/value/date). Last write wins there; both writes are
  in the timeline with before/after values, so nothing is lost silently.
- **Rate limiting on login.** Should exist in production; out of scope for a demo on a free tier.
- **Configurable stage probabilities in the database.** They are one constant table in code; see
  decisions.md.
- **Any stretch goal.** The brief says ten solid goals beat ten-plus-extras; none were started.
