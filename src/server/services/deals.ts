/**
 * Deal CRUD and the unified, server-side deal list.
 * Stage changes live in lifecycle.ts; collaborators in collaborators.ts.
 */
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { prisma, type Tx } from "../db";
import { now } from "../clock";
import { type Actor, canManageDeal, canWorkOnDeal, companyScope, dealScope, isManager } from "../access";
import { forbidden, invalid, notFound, ruleViolation } from "../errors";
import { boolParam, parse } from "../validation";
import { recordEvent } from "../audit";
import { assertActiveRep } from "./users";
import { dealSummarySelect, toDealSummary } from "./deal-dto";
import { MONEY_PATTERN, Decimal, toMoneyString, weightedValue } from "@/domain/money";
import { STAGES, STAGE_PROBABILITY, isClosedStage, isOpenStage, availableMoves, STAGE_LABEL } from "@/domain/stages";
import { businessDate, dateOnlyFromDb, dateOnlyToDb, isValidDateOnly } from "@/domain/business-time";
import { isAlertActive } from "@/domain/alerts";

// ---------------------------------------------------------------- validation

const money = z
  .union([z.string(), z.number()])
  .transform((v) => String(v).trim().replace(/,/g, ""))
  // One refine, not two: Zod runs every chained refine even after one fails, and
  // `new Decimal("abc")` throws, which turned bad input into a 500 (caught by tests).
  .refine((v) => MONEY_PATTERN.test(v) && new Decimal(v).gt(0), "Value must be an amount greater than zero, with at most 2 decimal places");

const dateOnly = z.string().refine(isValidDateOnly, "Use a valid date (YYYY-MM-DD)");

const createInput = z.object({
  companyId: z.string().uuid("Choose a company"),
  title: z.string().trim().min(1, "Title is required").max(200),
  value: money,
  expectedCloseDate: dateOnly,
  ownerId: z.string().uuid().optional(),
});

const updateInput = z
  .object({
    title: z.string().trim().min(1, "Title is required").max(200),
    value: money,
    expectedCloseDate: dateOnly,
  })
  .partial()
  .strict(); // owner/stage/company cannot be changed through a plain edit

// ------------------------------------------------------------------ loading

const actionSelect = {
  id: true,
  title: true,
  value: true,
  stage: true,
  previousStage: true,
  ownerId: true,
  companyId: true,
  expectedCloseDate: true,
  alertDismissedForDate: true,
  collaborators: { select: { userId: true } },
} satisfies Prisma.DealSelect;

export type DealForAction = Prisma.DealGetPayload<{ select: typeof actionSelect }> & { collaboratorIds: string[] };

/**
 * Load a deal the actor is allowed to see, inside a transaction, or 404.
 * Callers then check the specific permission they need.
 */
export async function loadDealForAction(tx: Tx, actor: Actor, dealId: string): Promise<DealForAction> {
  if (!z.string().uuid().safeParse(dealId).success) throw notFound("Deal");
  const deal = await tx.deal.findFirst({ where: { AND: [{ id: dealId }, dealScope(actor)] }, select: actionSelect });
  if (!deal) throw notFound("Deal");
  return { ...deal, collaboratorIds: deal.collaborators.map((c) => c.userId) };
}

// ------------------------------------------------------------------- create

export async function createDeal(actor: Actor, rawInput: unknown) {
  const input = parse(createInput, rawInput);

  return prisma.$transaction(async (tx) => {
    const company = await tx.company.findFirst({ where: { AND: [{ id: input.companyId }, companyScope(actor)] } });
    if (!company) throw notFound("Company");
    if (company.archivedAt) throw ruleViolation("COMPANY_ARCHIVED", "New deals cannot be added to an archived company. Restore it first.");

    // Reps own the deals they create; a manager assigns the owning rep.
    let ownerId = actor.id;
    if (isManager(actor)) {
      if (!input.ownerId) throw invalid("Choose the sales rep who will own this deal.");
      ownerId = input.ownerId;
    } else if (input.ownerId && input.ownerId !== actor.id) {
      throw forbidden("Sales reps can only create deals they own. A manager can reassign it later.");
    }
    await assertActiveRep(tx, ownerId, "deal owner");

    const t = now();
    const deal = await tx.deal.create({
      data: {
        companyId: company.id,
        title: input.title,
        value: input.value,
        expectedCloseDate: dateOnlyToDb(input.expectedCloseDate),
        ownerId,
        stage: "NEW",
        createdAt: t,
        updatedAt: t,
      },
      select: { id: true, value: true },
    });
    await recordEvent(tx, {
      dealId: deal.id,
      actorId: actor.id,
      type: "CREATED",
      toStage: "NEW",
      toOwnerId: ownerId,
      metadata: { title: input.title, value: toMoneyString(deal.value), expectedCloseDate: input.expectedCloseDate },
    });
    return { id: deal.id };
  });
}

// ------------------------------------------------------------------- update

export async function updateDeal(actor: Actor, dealId: string, rawInput: unknown) {
  const input = parse(updateInput, rawInput);

  return prisma.$transaction(async (tx) => {
    const deal = await loadDealForAction(tx, actor, dealId);
    if (!canWorkOnDeal(actor, deal)) throw forbidden("Only the owner, a collaborator or a manager can edit this deal.");
    if (isClosedStage(deal.stage)) {
      throw ruleViolation(
        "DEAL_CLOSED",
        `This deal is closed (${STAGE_LABEL[deal.stage]}), so its details are locked. A sales manager must reopen it first.`,
      );
    }

    const changes: Record<string, { from: string; to: string }> = {};
    const data: Prisma.DealUpdateInput = {};
    if (input.title !== undefined && input.title !== deal.title) {
      changes.title = { from: deal.title, to: input.title };
      data.title = input.title;
    }
    if (input.value !== undefined && !new Decimal(input.value).eq(deal.value)) {
      changes.value = { from: toMoneyString(deal.value), to: toMoneyString(input.value) };
      data.value = input.value;
    }
    const oldDate = dateOnlyFromDb(deal.expectedCloseDate);
    if (input.expectedCloseDate !== undefined && input.expectedCloseDate !== oldDate) {
      changes.expectedCloseDate = { from: oldDate, to: input.expectedCloseDate };
      data.expectedCloseDate = dateOnlyToDb(input.expectedCloseDate);
      // A dismissal applies to one due date. A new due date starts with no dismissal.
      data.alertDismissedForDate = null;
    }
    if (Object.keys(changes).length === 0) return { id: deal.id, changed: false };

    data.updatedAt = now();
    await tx.deal.update({ where: { id: deal.id }, data });
    await recordEvent(tx, { dealId: deal.id, actorId: actor.id, type: "DETAILS_UPDATED", metadata: { changes } });
    return { id: deal.id, changed: true };
  });
}

// ------------------------------------------------------------------- delete

/** Soft delete: the deal leaves every list and metric, but its history stays. */
export async function deleteDeal(actor: Actor, dealId: string) {
  return prisma.$transaction(async (tx) => {
    const deal = await loadDealForAction(tx, actor, dealId);
    if (!canManageDeal(actor, deal)) throw forbidden("Only the deal's owner or a sales manager can delete it.");
    const t = now();
    await tx.deal.update({ where: { id: deal.id }, data: { deletedAt: t, updatedAt: t } });
    await recordEvent(tx, { dealId: deal.id, actorId: actor.id, type: "DELETED", fromStage: deal.stage });
    return { id: deal.id };
  });
}

// ------------------------------------------------------------------- detail

export async function getDealDetail(actor: Actor, dealId: string) {
  if (!z.string().uuid().safeParse(dealId).success) throw notFound("Deal");
  const d = await prisma.deal.findFirst({
    where: { AND: [{ id: dealId }, dealScope(actor)] },
    include: {
      company: { select: { id: true, name: true, industry: true, website: true, archivedAt: true } },
      owner: { select: { id: true, name: true } },
      collaborators: {
        orderBy: { createdAt: "asc" },
        select: { createdAt: true, user: { select: { id: true, name: true } }, addedBy: { select: { name: true } } },
      },
    },
  });
  if (!d) throw notFound("Deal");

  const facts = { ownerId: d.ownerId, collaboratorIds: d.collaborators.map((c) => c.user.id) };
  const canWork = canWorkOnDeal(actor, facts);
  const open = isOpenStage(d.stage);
  const today = businessDate(now());
  const moves = availableMoves(d.stage);

  return {
    id: d.id,
    title: d.title,
    value: toMoneyString(d.value),
    weightedValue: weightedValue(d.value, d.stage).toFixed(2),
    probability: STAGE_PROBABILITY[d.stage],
    stage: d.stage,
    previousStage: d.previousStage,
    isOpen: open,
    closedAt: d.closedAt?.toISOString() ?? null,
    expectedCloseDate: dateOnlyFromDb(d.expectedCloseDate),
    isOverdue: open && dateOnlyFromDb(d.expectedCloseDate) < today,
    alertActive: isAlertActive(d, today),
    createdAt: d.createdAt.toISOString(),
    updatedAt: d.updatedAt.toISOString(),
    company: { id: d.company.id, name: d.company.name, industry: d.company.industry, website: d.company.website, archived: d.company.archivedAt !== null },
    owner: d.owner,
    collaborators: d.collaborators.map((c) => ({ id: c.user.id, name: c.user.name, addedBy: c.addedBy.name, addedAt: c.createdAt.toISOString() })),
    permissions: {
      canEdit: canWork && open,
      canChangeStage: canWork && open,
      canAddNote: canWork,
      canManageCollaborators: canManageDeal(actor, facts),
      canDelete: canManageDeal(actor, facts),
      canReassign: isManager(actor),
      canReopen: isManager(actor) && !open,
      canDismissAlert: d.ownerId === actor.id,
    },
    moves: canWork && open ? moves : { forward: [], backward: null },
  };
}

// --------------------------------------------------------------------- list

export const SORT_FIELDS = ["updatedAt", "value", "expectedCloseDate"] as const;

export const listInput = z.object({
  q: z.string().trim().max(100).optional().default(""),
  companyId: z.string().uuid().optional().or(z.literal("").transform(() => undefined)),
  ownerId: z.string().uuid().optional().or(z.literal("").transform(() => undefined)),
  stage: z.enum(STAGES).optional().or(z.literal("").transform(() => undefined)),
  /** Rep-only convenience filter on the unified list. */
  involvement: z.enum(["owner", "collaborator"]).optional().or(z.literal("").transform(() => undefined)),
  openOnly: boolParam,
  // Whitelisted: the sort column is never interpolated from user input.
  sort: z.enum(SORT_FIELDS).optional().default("updatedAt"),
  dir: z.enum(["asc", "desc"]).optional().default("desc"),
  page: z.coerce.number().int().min(1).max(10_000).optional().default(1),
  pageSize: z.coerce.number().int().refine((n) => [10, 20, 50, 100].includes(n), "pageSize must be 10, 20, 50 or 100").optional().default(20),
});

export type DealListParams = z.infer<typeof listInput>;

export function buildDealListWhere(actor: Actor, p: DealListParams): Prisma.DealWhereInput {
  const and: Prisma.DealWhereInput[] = [dealScope(actor)];
  if (p.q) {
    and.push({
      OR: [
        { title: { contains: p.q, mode: "insensitive" } },
        { company: { name: { contains: p.q, mode: "insensitive" } } },
      ],
    });
  }
  if (p.companyId) and.push({ companyId: p.companyId });
  if (p.ownerId) and.push({ ownerId: p.ownerId });
  if (p.stage) and.push({ stage: p.stage });
  if (p.openOnly) and.push({ stage: { notIn: ["WON", "LOST"] } });
  if (p.involvement === "owner") and.push({ ownerId: actor.id });
  if (p.involvement === "collaborator") and.push({ collaborators: { some: { userId: actor.id } } });
  return { AND: and };
}

/**
 * Search, filter, sort and paginate in one database round trip (count + page
 * in a single transaction). The browser only ever receives one page.
 */
export async function listDeals(actor: Actor, rawInput: unknown) {
  const p = parse(listInput, rawInput);
  const where = buildDealListWhere(actor, p);
  // id as a tie-breaker keeps page boundaries stable when sort values repeat.
  const orderBy: Prisma.DealOrderByWithRelationInput[] = [{ [p.sort]: p.dir }, { id: "asc" }];

  const [total, rows] = await prisma.$transaction([
    prisma.deal.count({ where }),
    prisma.deal.findMany({ where, orderBy, skip: (p.page - 1) * p.pageSize, take: p.pageSize, select: dealSummarySelect }),
  ]);

  return {
    items: rows.map((r) => toDealSummary(r, actor)),
    page: p.page,
    pageSize: p.pageSize,
    total,
    totalPages: Math.max(1, Math.ceil(total / p.pageSize)),
    params: p,
  };
}

/** Companies and owners for the list's filter dropdowns, limited to what the actor can see. */
export async function dealFilterOptions(actor: Actor) {
  const [companies, owners] = await Promise.all([
    prisma.company.findMany({ where: companyScope(actor), select: { id: true, name: true }, orderBy: { name: "asc" } }),
    prisma.user.findMany({
      where: { role: "REP", ownedDeals: { some: dealScope(actor) } },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
  ]);
  return { companies, owners };
}
