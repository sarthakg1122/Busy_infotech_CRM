# AI prompts

AI was used heavily, in two tools, in this order:

1. **Gemini** (chat), to understand the recruiter email and the brief before starting.
2. **Claude Code** (an agent with terminal access, model Claude Opus), which wrote the code, tests,
   seed and docs in this repository from one long instruction plus short follow-ups. Every commit
   since the first is co-authored by it (see the `Co-Authored-By` trailers).

For each prompt: what was asked, what came back, and what was wrong or had to be corrected.

---

## 1. Understanding the assignment (Gemini)

### Prompt
> (pasted the recruiter email) "Summarize this email in bullet points clearly and describe what to do and how to do"

then `yes`, then `i have attached the readme file` (with README.md attached).

### What I got
A summary of the email, a 5-step "what to do" list, a restatement of the 10 goals as "critical rules",
and a 6-session × 2h plan (schema/auth → CRUD → state machine → search/bulk → dashboard/alerts →
deploy/docs).

### What was wrong / what I changed
- **Submission instructions conflict.** Gemini listed a Google Form as a required deliverable
  (it is in the recruiter's email). The README says "That's the whole submission … no separate form."
  I treated the README as the authority for what's in the repo and flagged the form separately
  instead of silently picking one (see SUBMISSION.md).
- **Alert dismissal suggestion was under-specified.** For goal 10 it suggested storing
  "`dismissed_for_date` (or `dismissed_at`)" as if they were interchangeable. A `dismissed_at`
  timestamp on its own can't tell whether the due date changed after the dismissal, so it doesn't
  meet the rule. We used the due-date version and wrote down why (decisions.md #3).
- **Its plan had no testing session at all.** Tests were moved ahead of the UI in our plan
  (docs/plan.md), because the rules are only "done" when an illegal move is proven to be rejected.
- **It assumed the Render + Vercel split.** Replaced with one Next.js app (decisions.md #1).

---

## 2. Building the app (Claude Code)

### Prompt
One long instruction (~6,000 words), abridged here. Full headings in order:

> Act as a senior full-stack engineer … I have uploaded the assignment ZIP and a PDF summary …
> **inspect both files** … README.md is the primary authority … there is one discrepancy you must
> notice (README: no separate form; recruiter email: Google Form) … do not invent requirements.
> Then, for each of the 10 goals, a detailed spec (e.g. *"Store deal value using an exact decimal
> database type … NEVER use FLOAT"*, *"Do not implement dismissal as a permanent is_dismissed flag"*,
> *"Negotiation has two possible outcomes … never arbitrarily choose one"*, *"Where practical, add
> database-level protection against UPDATE and DELETE on the audit records"*), a suggested schema,
> UI layout, stack suggestion (Next.js/Prisma/Postgres), seed requirements, a test list per goal,
> what each doc must contain, git expectations (*"Do not fabricate Git history or timestamps"*),
> deployment order, and *"never fabricate credentials, deployment URLs, Git history, test results
> or documentation evidence."*

Follow-ups during the session, verbatim or nearly so:
- "dont create any artifact or anything" (keep everything in the repo/local; nothing published elsewhere)
- two screenshots of the recruiter email (deadline 3 Dec 2026, Google Form link)
- "also use ur own brain before making it … i would have to explain the project"
- on git identity: use my own GitHub account (Ryanrezzz) and push to `sarthakg1122/Busy_infotech_CRM`
- "it say commit independently" → commit after each meaningful step
- "if i push all at once then push time will be same na" → answered: commit timestamps are what
  GitHub history shows; pushed after each commit once write access was granted.

### What I got
The repository as it is: schema + migration with CHECKs and the audit trigger, the domain module,
services, API, UI, seed, 142 tests, and these docs. The agent ran everything locally (Postgres 17,
`tsc`, Vitest, `next build`, headless-Chrome screenshots) rather than just writing files.

### What was wrong, and how it was caught
These are real mistakes in the agent's own output during this session, in the order they happened:

1. **A made-up bcrypt hash.** For timing-safe login the first version hard-coded a "dummy" bcrypt
   string that wasn't a valid hash; `bcrypt.compare` against it can fail fast, which defeats the
   point. *Caught on review* before running. Fixed by generating a real hash at startup
   (`src/server/auth/password.ts`).
2. **`z.coerce.boolean()` reads `"false"` as `true`.** `?archived=false` would have shown archived
   companies. *Caught on review.* Replaced with an explicit `boolParam`; a test now checks
   `archived: "false"`.
3. **Wrong rejection message in bulk advance.** For closed deals it called `changeStage(WON → WON)`,
   which reports "already in Won" instead of "closed". *Caught on review.* Rewritten so each case
   (missing, closed, Negotiation without outcome) has its own explicit message; covered by tests.
4. **Two npm installs ran concurrently** and one pruned the other's packages, so `npx prisma` silently
   downloaded **Prisma 8** (a release candidate with different commands) instead of the pinned 6.19.3.
   *Caught* when `prisma migrate dev` printed "is a Prisma 7 command and is not available in Prisma 8".
   Fixed with a single clean install.
5. **Prisma `not:` doesn't accept a column reference.** The alert query compared two columns with
   `{ not: prisma.deal.fields.expectedCloseDate }`. *Caught by `tsc`.* Rewritten as
   `NOT: { equals: fieldRef }` plus an explicit NULL branch.
6. **`prisma migrate reset` in the test setup was refused** (Prisma blocks it for AI agents). The agent
   did not bypass the guard; it replaced the reset with `migrate deploy` + per-test TRUNCATE.
   (decisions.md #10, the reversed decision.)
7. **The money validator turned bad input into a 500.** It chained two `.refine()`s; Zod runs both even
   after the first fails, so `new Decimal("abc")` threw inside the second. *Caught by a test*
   (`rejects invalid input: { value: 'abc' }` expected 422, got an exception). Fixed in its own commit
   ("Fix 500 on non-numeric deal value").
8. **A test expectation was wrong, not the code.** The timeline test didn't expect the extra
   `COLLABORATOR_REMOVED` event when a deal is reassigned to someone who was a collaborator. The code
   was behaving as designed; the test was corrected and now documents that behaviour.
9. **The seed broke a rule.** It had reps create deals at companies owned by other reps, which they
   can't see, so the service returned 404. *Caught by running the seed.* The seed now has the
   manager create such deals and assign them (the rule stays).
10. **A sentence in decisions.md overclaimed.** The first draft of decision #10 said the
    TRUNCATE-not-blocked trigger design was a *consequence* of the reversal; it was actually
    written that way earlier. *Caught on re-reading the doc* and corrected before committing.

### Follow-up: "read the readme file and crossverify u r fulfilling all the requirements"

**What I got:** a sentence-by-sentence re-read of the 10 goals against the code. It found two real
gaps in the agent's own earlier work, plus the missing live URL:
- **Goal 10 was implemented too narrowly.** Reps only saw alerts for deals they *own*; the brief says
  "**any** open deal whose expected close date has passed appears". Fixed: alerts are now scoped to
  what the viewer can see (decisions.md #11).
- **Goal 2: website had been made optional**, though the brief lists it as a company field. Fixed
  with a new migration making it NOT NULL (decisions.md #12).
- Closed-deal detail locking was flagged as an *interpretation* beyond the brief and documented
  (decisions.md #13) rather than changed.

**Also run before that:** a 10-point checklist (manager sees all, rep blocked from others' deals,
no stage skipping, backward needs reason, reopen to previous stage, collaborators, bulk per-deal
results, CSV, dashboard = DB, alert re-appears), verified end to end over HTTP against the running app
with every number cross-checked by an independent SQL query. All passed.

### Follow-up: UI redesign ("Linear + Attio inspiration… keep it simple so I can explain it to HR")

**What I got:** a redesign of the presentation layer only (no backend, schema or API changes): new
design tokens and shared components (avatars, info notes, property rows), a grouped sidebar with
a "Your access" card explaining the role rules, a dashboard built around a "Pipeline by stage" flow
that explains the lifecycle and weighted value in one picture, stage tabs and a floating bulk-action
bar on the deals list, a stepper and "What can happen next" on the deal page, and one-click demo
logins (only when `NEXT_PUBLIC_DEMO_PASSWORD` is set). Checked with typecheck, the 142 tests, a
production build, the 10-point HTTP verification and headless-Chrome screenshots at desktop, tablet
and phone widths.

**What was wrong, and how it was caught:**
- The demo-login hints said "Sees only *his* own deals", guessing pronouns for the demo people.
  Caught on screenshot review; reworded to "the deals they own or collaborate on".
- On phones the weekly chart's week labels overlapped ("16 Nov23 NoThis week") because every label
  was forced on. Caught on the mobile screenshot; Recharts now skips labels that don't fit.
- "Closed as **Won** ." had stray gaps because flex spacing applied to the bold word. Caught on
  screenshot; text wrapped in a span.
- Browser runs intermittently logged a React streaming error (`$RS … parentNode`) and once a
  hydration error (#418), not reproducible on demand. One confusion was self-inflicted: running
  `next dev` in the same folder overwrote the production build the test server was using. The
  remaining suspect was the Inter font loaded at runtime from an external site (rsms.me), which also
  made one page load stall. Switched to `next/font` (downloaded at build, served by the app). After
  that: 0 errors in 45 consecutive page loads and three full screenshot passes. Not proven to be
  the cause, since the error never reproduced on demand.

### Follow-up: deploying to Render and Vercel (2 Dec)

**What I got:** a Render Blueprint, then step-by-step instructions for Render and Vercel.

**What went wrong:**
- The first Render deploy was live but every demo login failed: the tables existed, the data did not.
- The free Render service has no shell, so the seed was added to the build command for one deploy. A
  second deploy then failed with "Database already has users". That is the seed's own duplicate guard;
  the data was already complete (51 deals, 11 companies).
- Vercel ran its functions in Virginia while the database is in Oregon. Found from the `x-vercel-id`
  response header; `vercel.json` now pins the region to Portland.

### What I verified myself
<!-- Fill this in honestly before submitting: what you personally read, ran, or clicked through. -->
- [ ] Read `src/domain/stages.ts` and can explain every rejection path.
- [ ] Read `src/server/access.ts` and the request path in architecture.md.
- [ ] Ran `npm test` locally.
- [ ] Logged in as manager and as a rep on the live URL and tried the illegal moves by hand.
