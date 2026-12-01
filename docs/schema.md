# Schema

PostgreSQL 17 locally, managed Postgres in production. Defined in `prisma/schema.prisma`; the first
migration (`prisma/migrations/*_init/migration.sql`) also contains hand-written SQL for the things
Prisma's schema language can't express (CHECK constraints and the audit trigger).

```
users 1───* companies 1───* deals *───* users   (via deal_collaborators)
  │                           │
  │                           └──1───* deal_events  (append-only)
  └──────────── actor / from_owner / to_owner / subject_user ───┘
```

## Tables

### `users`
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| name | varchar(120) | |
| email | varchar(254) UNIQUE | CHECK `email = lower(email)`; login lower-cases input |
| password_hash | text | bcrypt, cost 10 |
| role | enum `Role` (MANAGER, REP) | |
| is_active | boolean, default true | inactive users can't log in, own, or collaborate |
| created_at, updated_at | timestamptz(3) | |

### `companies`
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| name | varchar(200) | not unique (duplicate detection is a stretch goal) |
| industry | varchar(100) | |
| website | varchar(300) NOT NULL | required (brief lists it); app only accepts http(s) URLs since it's rendered as a link. Was nullable in the first migration; made NOT NULL in `*_company_website_required` |
| owner_id | uuid FK → users, RESTRICT | must be an active REP (app rule) |
| archived_at | timestamptz NULL | NULL = active. Archiving touches nothing else |
| created_at, updated_at | timestamptz(3) | |

### `deals`
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| company_id | uuid FK → companies, RESTRICT | exactly one company per deal |
| title | varchar(200) | |
| value | **numeric(14,2)** | CHECK `value > 0`. Never float |
| expected_close_date | **date** | a calendar date, not an instant |
| owner_id | uuid FK → users, RESTRICT | exactly one owner; active REP (app rule) |
| stage | enum `DealStage` | NEW, QUALIFIED, PROPOSAL, NEGOTIATION, WON, LOST |
| previous_stage | enum NULL | stage before the most recent change; for a closed deal, where reopen goes |
| closed_at | timestamptz NULL | CHECK: set **iff** stage is WON/LOST. Drives "won this month" and the weekly chart |
| alert_dismissed_for_date | date NULL | the due date whose overdue alert the owner dismissed (goal 10) |
| deleted_at | timestamptz NULL | soft delete |
| created_at, updated_at | timestamptz(3) | `updated_at` is set by the services (any activity, incl. notes) |

CHECK `deals_closed_has_previous_stage`: a WON/LOST deal must have an open `previous_stage`.

### `deal_collaborators` (many-to-many join)
| Column | Type | Notes |
|---|---|---|
| deal_id | uuid FK → deals | **composite PK (deal_id, user_id)**: no duplicates, even under a race |
| user_id | uuid FK → users | index on user_id for "deals I collaborate on" |
| added_by_id | uuid FK → users | |
| created_at | timestamptz(3) | |

### `deal_events` (append-only audit log)
| Column | Type | Notes |
|---|---|---|
| id | bigserial PK | gives a total order even for events in the same millisecond |
| deal_id | uuid FK → deals, RESTRICT | also makes hard-deleting a deal with history impossible |
| actor_id | uuid FK → users | who did it |
| type | enum | CREATED, DETAILS_UPDATED, STAGE_CHANGED, REOPENED, OWNER_CHANGED, COLLABORATOR_ADDED, COLLABORATOR_REMOVED, NOTE_ADDED, ALERT_DISMISSED, DELETED |
| from_stage, to_stage | enum NULL | |
| reason | varchar(500) NULL | backward-move / reopen reason |
| from_owner_id, to_owner_id | uuid NULL FK → users | reassignment |
| subject_user_id | uuid NULL FK → users | collaborator added/removed |
| note | varchar(2000) NULL | notes live only here |
| metadata | jsonb NULL | e.g. `{changes: {value: {from, to}}}` for edits, `{direction}` for stage moves |
| created_at | timestamptz(3) | |

CHECK `deal_events_shape`: each type must carry its fields (STAGE_CHANGED needs from/to stage, NOTE_ADDED
needs note, OWNER_CHANGED needs both owners, …).
**Trigger `deal_events_append_only`: any UPDATE or DELETE raises an exception.** Covered by tests that
try it through Prisma and through raw SQL.

## One-to-many vs many-to-many

- One-to-many: user → companies (owner), company → deals, user → deals (owner), deal → events,
  user → events (actor).
- Many-to-many: deals ↔ users as collaborators, through `deal_collaborators`.

## Where each rule is enforced, and why there

**In the database**: anything that, if violated, would corrupt the record no matter which code path
did it:
- exact money type and `value > 0`; foreign keys with RESTRICT (nothing cascades away history);
- unique email, unique collaborator pair;
- `closed_at` ⇔ closed stage, closed deals keep `previous_stage` (so reopen always has a target);
- event rows have the fields their type implies; events can't be updated or deleted.

**In application code** (`src/domain`, `src/server/services`): rules that need context the database
doesn't have, or that need a human-readable explanation:
- the stage machine (`checkTransition`): a trigger *could* do it, but the brief requires a message
  explaining why a move was rejected, and the same function drives the UI's buttons;
- who may do what (RBAC needs the signed-in user);
- "owner/collaborator must be an active rep", "owner can't also be a collaborator", "no new deals on
  an archived company", "closed deals' details are locked".

The line is: the DB guarantees the data can't become *inconsistent*; the app decides what's *allowed*.

## Indexes

| Index | Serves |
|---|---|
| `companies(owner_id)` | rep's company scope |
| `companies(archived_at, name)` | default/archived company lists, sorted by name |
| `deals(company_id)` | company page, company filter |
| `deals(owner_id, stage)` | rep scope, owner filter, by-owner dashboard |
| `deals(stage, expected_close_date)` | open-deal metrics, overdue alerts, close-date sort |
| `deals(updated_at)` | default "last updated" sort |
| `deals(closed_at)` | won/lost this month, weekly chart |
| `deal_collaborators(user_id)` | "deals I collaborate on" |
| `deal_events(deal_id, id)` | timeline in order |

## Deliberate denormalisation

- **`previous_stage`** duplicates what the event log already knows. Kept as a column so reopen is a
  single-row read and a CHECK can guarantee it exists. (With today's rules it is always NEGOTIATION
  for a closed deal, since only Negotiation can close. I still store it rather than hard-coding
  that, so reopen stays correct if the lifecycle ever changes.)
- **`closed_at`** is derivable from events; stored so monthly/weekly metrics are an indexed range scan.
- **`alert_dismissed_for_date`** is the only alert state: alerts themselves aren't stored, they are
  computed (`open AND expected_close_date < today AND dismissed_for_date IS DISTINCT FROM expected_close_date`).
- Weighted value is **not** stored: it's `value × probability(stage)`, cheap to compute, and storing
  it would go stale the moment someone changed a probability.

## What breaks first at 100× the data

Today: ~50 deals, ~250 events. At 100×: ~5k deals, ~25k events, which is still small for Postgres. The
things that would go first, in order:
1. **Text search**: `ILIKE '%q%'` on title and company name can't use a B-tree index, so every search
   is a sequential scan plus a join. Fix: `pg_trgm` GIN indexes on `deals.title` and
   `companies.name` (or Postgres full-text search).
2. **Rep scope `OR EXISTS(collaborator)`**: the OR across owner and collaborator stops the planner
   from using one index cleanly. Fix: `UNION` of the two id sets, or a materialised
   "deal_access(user_id, deal_id)" table maintained on owner/collaborator changes.
3. **Offset pagination**: `OFFSET 20000` reads and discards rows. Fix: keyset pagination on
   (sort column, id). We already sort with an id tie-breaker, so the switch is mechanical.
4. **Dashboard on every page load**: `GROUP BY` over all open deals per request. Fix: cache per user
   for a short TTL, or a summary table updated in the same transaction as stage changes.
5. **`deal_events` growth** is the largest table but only read per deal via `(deal_id, id)`, so it
   stays fast; at much larger scale, partition by month.
6. **CSV export** builds the whole file in memory; at large scale it should stream rows.
