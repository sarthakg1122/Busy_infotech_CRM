/**
 * Demo data, created by calling the real services with a simulated clock.
 *
 * Nothing is inserted behind the services' backs: every deal was created,
 * moved stage by stage, reassigned, noted and closed through the same code a
 * user hits, so the history obeys the same rules and every change has its
 * audit event. All dates are relative to when the seed runs, so the 8-week
 * chart and overdue alerts look right whenever it is (re)seeded.
 *
 * Run on an empty database: `npx prisma migrate reset` (or `npm run db:seed`
 * right after `prisma migrate deploy`). Requires SEED_DEMO_PASSWORD.
 */
import { prisma } from "../src/server/db";
import { setClock, resetClock } from "../src/server/clock";
import { hashPassword } from "../src/server/auth/password";
import type { Actor } from "../src/server/access";
import { createCompany, setCompanyArchived } from "../src/server/services/companies";
import { createDeal, updateDeal } from "../src/server/services/deals";
import { changeStage, reopenDeal } from "../src/server/services/lifecycle";
import { addCollaborator } from "../src/server/services/collaborators";
import { reassignDeal } from "../src/server/services/ownership";
import { addNote } from "../src/server/services/notes";
import { dismissAlert } from "../src/server/services/alerts";
import { OPEN_STAGES, type Stage } from "../src/domain/stages";
import { addDays, businessDate, startOfBusinessDay } from "../src/domain/business-time";

// ------------------------------------------------------------------ helpers

const REAL_NOW = new Date();
const TODAY = businessDate(REAL_NOW);

/** Deterministic PRNG so every seed produces the same data shape. */
function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(14);
const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(rand() * xs.length)];
const between = (a: number, b: number) => a + Math.floor(rand() * (b - a + 1));

/** An instant `days` ago at a working hour in IST, never in the future. */
function daysAgo(days: number, hour = 11, minute = 0): Date {
  const start = startOfBusinessDay(addDays(TODAY, -days));
  const t = new Date(start.getTime() + (hour * 60 + minute) * 60_000);
  return t > REAL_NOW ? new Date(REAL_NOW.getTime() - 60_000) : t;
}
const dateIn = (days: number) => addDays(TODAY, days);

async function asOf<T>(when: Date, fn: () => Promise<T>): Promise<T> {
  setClock(() => when);
  return fn();
}

/** Move a deal forward one stage at a time, spreading the steps between two instants. */
async function advance(actor: Actor, dealId: string, from: Stage, to: Stage, startDaysAgo: number, endDaysAgo: number) {
  const path: Stage[] = [];
  const target = to === "WON" || to === "LOST" ? "NEGOTIATION" : to;
  const fromIdx = OPEN_STAGES.indexOf(from as (typeof OPEN_STAGES)[number]);
  for (let i = fromIdx + 1; i <= OPEN_STAGES.indexOf(target as (typeof OPEN_STAGES)[number]); i++) path.push(OPEN_STAGES[i]);
  if (to === "WON" || to === "LOST") path.push(to);
  for (let i = 0; i < path.length; i++) {
    const d = Math.round(startDaysAgo - ((startDaysAgo - endDaysAgo) * (i + 1)) / path.length);
    await asOf(daysAgo(Math.max(endDaysAgo, d), between(10, 17), between(0, 59)), () => changeStage(actor, dealId, { toStage: path[i] }));
  }
}

// --------------------------------------------------------------------- data

const COMPANIES = [
  { name: "Sundaram Textiles", industry: "Textiles & Apparel", website: "sundaramtextiles.example" },
  { name: "Ganga Agro Foods", industry: "Food Processing", website: "gangaagro.example" },
  { name: "Bluepeak Logistics", industry: "Logistics", website: "bluepeak.example" },
  { name: "Nimbus Health Clinics", industry: "Healthcare", website: "nimbushealth.example" },
  { name: "Vertex Auto Components", industry: "Automotive", website: "vertexauto.example" },
  { name: "Orchid Hospitality", industry: "Hospitality", website: "orchidhotels.example" },
  { name: "Kaveri Pharma Distributors", industry: "Pharmaceuticals", website: "kaveripharma.example" },
  { name: "Saffron Retail", industry: "Retail", website: "saffronretail.example" },
  { name: "Helix Engineering Works", industry: "Manufacturing", website: "helixeng.example" },
  { name: "Tarang Solar", industry: "Renewable Energy", website: "tarangsolar.example" },
  { name: "Monsoon Media", industry: "Media", website: "monsoonmedia.example" },
];

const PRODUCTS = [
  "Annual accounting licence",
  "GST compliance suite",
  "Inventory module rollout",
  "Multi-branch billing setup",
  "Payroll add-on",
  "Cloud migration",
  "Support & AMC renewal",
  "POS terminals",
  "Warehouse management pilot",
  "Analytics dashboard",
  "E-invoicing integration",
  "Data backup service",
];

const BACKWARD_REASONS = [
  "Customer requested a revised quotation",
  "Decision maker changed; need to re-qualify",
  "Budget approval pushed to next quarter",
  "Scope changed after site visit",
];

const NOTES = [
  "Demo went well; finance head wants a phased rollout.",
  "Shared pricing for 3 branches. Follow up on Friday.",
  "They are comparing us with two other vendors.",
  "Asked for references from the same industry.",
  "Procurement needs the vendor registration form.",
  "Call scheduled with the CFO next week.",
];

// --------------------------------------------------------------------- main

async function main() {
  const password = process.env.SEED_DEMO_PASSWORD;
  if (!password) throw new Error("Set SEED_DEMO_PASSWORD before seeding.");
  if ((await prisma.user.count()) > 0) {
    throw new Error("Database already has users. Seed only an empty database (e.g. after `prisma migrate reset`).");
  }

  const passwordHash = await hashPassword(password);
  const mk = async (name: string, email: string, role: "MANAGER" | "REP"): Promise<Actor> => {
    const u = await prisma.user.create({ data: { name, email, role, passwordHash, createdAt: daysAgo(70, 9), updatedAt: daysAgo(70, 9) } });
    return { id: u.id, name: u.name, email: u.email, role: u.role };
  };
  const meera = await mk("Meera Kapoor", "manager@crm.example", "MANAGER");
  const ravi = await mk("Ravi Sharma", "ravi@crm.example", "REP");
  const asha = await mk("Asha Nair", "asha@crm.example", "REP");
  const kiran = await mk("Kiran Patel", "kiran@crm.example", "REP");
  const reps = [ravi, asha, kiran];

  // Companies, created ~9-10 weeks ago and owned round-robin.
  const companies: { id: string; name: string; owner: Actor }[] = [];
  for (const [i, c] of COMPANIES.entries()) {
    const owner = reps[i % reps.length];
    const created = await asOf(daysAgo(68 - i, 10), () => createCompany(owner, c));
    companies.push({ id: created.id, name: c.name, owner });
  }
  const byName = (n: string) => companies.find((c) => c.name === n)!;

  // ---------------------------------------------------------- story deals
  // Each one demonstrates a rule from the brief; see SUBMISSION.md.

  // Backward move with a reason (goal 4) + collaborators (goal 5).
  const s1 = byName("Sundaram Textiles");
  const backward = await asOf(daysAgo(40, 10), () =>
    createDeal(s1.owner, { companyId: s1.id, title: "Multi-branch billing setup (12 stores)", value: "1850000.00", expectedCloseDate: dateIn(18) }),
  );
  await asOf(daysAgo(39, 11), () => addCollaborator(s1.owner, backward.id, { userId: asha.id }));
  await advance(s1.owner, backward.id, "NEW", "NEGOTIATION", 38, 12);
  await asOf(daysAgo(9, 15, 20), () => changeStage(asha, backward.id, { toStage: "PROPOSAL", reason: "Customer requested a revised quotation with 3-year pricing" }));
  await asOf(daysAgo(9, 15, 40), () => addNote(asha, backward.id, { note: "Revised quote due Monday. They want AMC bundled." }));
  await asOf(daysAgo(8, 10), () => addCollaborator(s1.owner, backward.id, { userId: kiran.id }));

  // Won, then reopened by the manager back to Negotiation (goal 4 reopen).
  const s2 = byName("Vertex Auto Components");
  const reopened = await asOf(daysAgo(50, 10), () =>
    createDeal(s2.owner, { companyId: s2.id, title: "Plant-wide inventory module", value: "2400000.00", expectedCloseDate: dateIn(10) }),
  );
  await advance(s2.owner, reopened.id, "NEW", "WON", 48, 14);
  await asOf(daysAgo(6, 12), () => reopenDeal(meera, reopened.id, { reason: "PO was cancelled by their head office; renegotiating" }));
  await asOf(daysAgo(6, 12, 30), () => addNote(meera, reopened.id, { note: "Reopened after PO cancellation. Kiran to support on pricing." }));
  await asOf(daysAgo(6, 13), () => addCollaborator(meera, reopened.id, { userId: kiran.id }));

  // Reassigned by the manager (goal 1/3 reassignment).
  const s3 = byName("Bluepeak Logistics");
  const reassigned = await asOf(daysAgo(35, 10), () =>
    createDeal(s3.owner, { companyId: s3.id, title: "Warehouse management pilot (Bhiwandi)", value: "760000.00", expectedCloseDate: dateIn(25) }),
  );
  await advance(s3.owner, reassigned.id, "NEW", "QUALIFIED", 33, 30);
  await asOf(daysAgo(20, 16), () => reassignDeal(meera, reassigned.id, { ownerId: ravi.id }));
  await asOf(daysAgo(20, 16, 10), () => addNote(meera, reassigned.id, { note: "Moving to Ravi: he handled Bluepeak's sister company." }));
  await advance(ravi, reassigned.id, "QUALIFIED", "PROPOSAL", 15, 15);

  // Overdue alert: dismissed, then the date moved and passed again -> alert is back (goal 10).
  const s4 = byName("Nimbus Health Clinics");
  const realerted = await asOf(daysAgo(45, 10), () =>
    createDeal(s4.owner, { companyId: s4.id, title: "Clinic chain e-invoicing integration", value: "540000.00", expectedCloseDate: dateIn(-20) }),
  );
  await advance(s4.owner, realerted.id, "NEW", "PROPOSAL", 44, 25);
  await asOf(daysAgo(18, 10), () => dismissAlert(s4.owner, realerted.id));
  await asOf(daysAgo(18, 10, 5), () => updateDeal(s4.owner, realerted.id, { expectedCloseDate: dateIn(-3) }));
  await asOf(daysAgo(18, 10, 10), () => addNote(s4.owner, realerted.id, { note: "Legal review delayed; pushed close date." }));

  // Overdue and still dismissed (not on the alert list, but still overdue in the deal list).
  const s5 = byName("Orchid Hospitality");
  const dismissed = await asOf(daysAgo(30, 10), () =>
    createDeal(s5.owner, { companyId: s5.id, title: "POS terminals for 4 resorts", value: "325000.00", expectedCloseDate: dateIn(-4) }),
  );
  await advance(s5.owner, dismissed.id, "NEW", "QUALIFIED", 29, 22);
  await asOf(daysAgo(2, 11), () => dismissAlert(s5.owner, dismissed.id));

  // Lost, with the reason recorded (the "deleted from the sheet" problem in the brief).
  const s6 = byName("Saffron Retail");
  const lost = await asOf(daysAgo(42, 10), () =>
    createDeal(s6.owner, { companyId: s6.id, title: "Loyalty programme add-on", value: "410000.00", expectedCloseDate: dateIn(-10) }),
  );
  await advance(s6.owner, lost.id, "NEW", "NEGOTIATION", 41, 13);
  await asOf(daysAgo(12, 17), () => addNote(s6.owner, lost.id, { note: "Lost on price: competitor offered 18% lower with free onboarding." }));
  await asOf(daysAgo(12, 17, 5), () => changeStage(s6.owner, lost.id, { toStage: "LOST" }));

  // Archived company whose deals still exist (goal 2).
  const s7 = byName("Monsoon Media");
  const archivedDeal = await asOf(daysAgo(55, 10), () =>
    createDeal(s7.owner, { companyId: s7.id, title: "Newsroom licence renewal", value: "150000.00", expectedCloseDate: dateIn(-30) }),
  );
  await advance(s7.owner, archivedDeal.id, "NEW", "LOST", 54, 31);
  await asOf(daysAgo(29, 12), () => setCompanyArchived(meera, s7.id, true));

  // Closed on seed day, so "won/lost this month" are never empty even when seeded on the 1st.
  const s8 = byName("Tarang Solar");
  const wonToday = await asOf(daysAgo(26, 10), () =>
    createDeal(s8.owner, { companyId: s8.id, title: "Rooftop project billing & GST suite", value: "1250000.00", expectedCloseDate: dateIn(0) }),
  );
  await advance(s8.owner, wonToday.id, "NEW", "NEGOTIATION", 25, 3);
  await asOf(daysAgo(0, 10), () => changeStage(s8.owner, wonToday.id, { toStage: "WON" }));
  const s9 = byName("Kaveri Pharma Distributors");
  const lostToday = await asOf(daysAgo(21, 10), () =>
    createDeal(s9.owner, { companyId: s9.id, title: "Batch-tracking inventory upgrade", value: "690000.00", expectedCloseDate: dateIn(2) }),
  );
  await advance(s9.owner, lostToday.id, "NEW", "NEGOTIATION", 20, 4);
  await asOf(daysAgo(0, 9, 30), () => addNote(s9.owner, lostToday.id, { note: "Customer is staying on their current vendor for another year." }));
  await asOf(daysAgo(0, 9, 31), () => changeStage(s9.owner, lostToday.id, { toStage: "LOST" }));

  // ------------------------------------------------------- filler pipeline
  // ~40 more deals spread across companies, owners and stages, with ~14 won
  // across the last 8 weeks so the weekly chart has real data.
  const active = companies.filter((c) => c.name !== "Monsoon Media");
  const finals: Stage[] = [
    ...Array(15).fill("WON"),
    ...Array(5).fill("LOST"),
    ...Array(6).fill("NEW"),
    ...Array(6).fill("QUALIFIED"),
    ...Array(5).fill("PROPOSAL"),
    ...Array(5).fill("NEGOTIATION"),
  ];
  for (const [i, final] of finals.entries()) {
    const company = pick(active);
    // Mostly the company owner; sometimes a colleague works a deal at another rep's account.
    const owner = rand() < 0.75 ? company.owner : pick(reps);
    const closed = final === "WON" || final === "LOST";
    const closeAgo = closed ? between(0, 54) : 0;
    const createdAgo = closed ? closeAgo + between(8, 20) : between(3, 45);
    // Open deals: a few are already past their expected close date (overdue), the rest in the future.
    const overdue = !closed && i % 5 === 0;
    const expected = closed ? dateIn(-closeAgo + between(-3, 5)) : overdue ? dateIn(-between(1, 12)) : dateIn(between(5, 75));
    const value = (between(6, 500) * 5000).toFixed(2);

    // A rep can only create deals in companies they can see, so a deal for a rep at
    // someone else's account is created by the manager and assigned to that rep.
    const creator = owner.id === company.owner.id ? owner : meera;
    const deal = await asOf(daysAgo(createdAgo, between(9, 12)), () =>
      createDeal(creator, { companyId: company.id, title: pick(PRODUCTS), value, expectedCloseDate: expected, ownerId: owner.id }),
    );
    if (rand() < 0.3) {
      const helper = pick(reps.filter((r) => r.id !== owner.id));
      await asOf(daysAgo(createdAgo, 13), () => addCollaborator(owner, deal.id, { userId: helper.id }));
    }
    if (final !== "NEW") await advance(owner, deal.id, "NEW", final, createdAgo - 1, closed ? closeAgo : Math.max(0, createdAgo - 10));
    if (rand() < 0.5) await asOf(daysAgo(closed ? closeAgo : Math.max(0, createdAgo - 2), 18), () => addNote(owner, deal.id, { note: pick(NOTES) }));
    // An occasional open deal slips back a stage, with a reason.
    if (!closed && final !== "NEW" && rand() < 0.25) {
      const back = OPEN_STAGES[OPEN_STAGES.indexOf(final as (typeof OPEN_STAGES)[number]) - 1];
      await asOf(daysAgo(0, 9, between(0, 59)), () => changeStage(owner, deal.id, { toStage: back, reason: pick(BACKWARD_REASONS) }));
    }
  }

  resetClock();
  const [deals, events] = await Promise.all([prisma.deal.count(), prisma.dealEvent.count()]);
  console.log(`Seeded 4 users, ${companies.length} companies, ${deals} deals, ${events} timeline events (today = ${TODAY} IST).`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
