import { z } from "zod";
import { prisma } from "../db";
import { now } from "../clock";
import { type Actor, canEditCompany, companyScope, dealScope, isManager, requireManager } from "../access";
import { forbidden, notFound } from "../errors";
import { boolParam, parse } from "../validation";
import { assertActiveRep } from "./users";
import { toDealSummary, dealSummarySelect, type DealSummary } from "./deal-dto";

/**
 * Required: the brief lists the website among the fields a company is created with.
 * Only http(s) URLs are accepted: the website is rendered as a link, so `javascript:` must never get in.
 */
const website = z
  .string({ error: "Website is required" })
  .trim()
  .min(1, "Website is required")
  .max(300)
  .transform((v) => (/^https?:\/\//i.test(v) ? v : `https://${v}`))
  .refine((v) => {
    try {
      const u = new URL(v);
      return (u.protocol === "http:" || u.protocol === "https:") && u.hostname.includes(".");
    } catch {
      return false;
    }
  }, "Enter a valid website, e.g. example.com");

const companyInput = z.object({
  name: z.string({ error: "Name is required" }).trim().min(1, "Name is required").max(200),
  industry: z.string({ error: "Industry is required" }).trim().min(1, "Industry is required").max(100),
  website,
  ownerId: z.string().uuid().optional(),
});

const listInput = z.object({
  q: z.string().trim().max(100).optional().default(""),
  archived: boolParam,
  page: z.coerce.number().int().min(1).optional().default(1),
  pageSize: z.coerce.number().int().min(1).max(100).optional().default(20),
});

export type CompanyRow = {
  id: string;
  name: string;
  industry: string;
  website: string;
  owner: { id: string; name: string };
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
  visibleDealCount: number;
};

export async function listCompanies(actor: Actor, rawInput: unknown) {
  const input = parse(listInput, rawInput);
  if (input.archived) requireManager(actor, "view archived companies");

  const where = {
    AND: [
      companyScope(actor),
      { archivedAt: input.archived ? { not: null } : null },
      input.q ? { name: { contains: input.q, mode: "insensitive" as const } } : {},
    ],
  };
  const [total, rows] = await prisma.$transaction([
    prisma.company.count({ where }),
    prisma.company.findMany({
      where,
      orderBy: [{ name: "asc" }, { id: "asc" }],
      skip: (input.page - 1) * input.pageSize,
      take: input.pageSize,
      include: {
        owner: { select: { id: true, name: true } },
        _count: { select: { deals: { where: dealScope(actor) } } },
      },
    }),
  ]);

  const items: CompanyRow[] = rows.map((c) => ({
    id: c.id,
    name: c.name,
    industry: c.industry,
    website: c.website,
    owner: c.owner,
    archivedAt: c.archivedAt?.toISOString() ?? null,
    createdAt: c.createdAt.toISOString(),
    updatedAt: c.updatedAt.toISOString(),
    visibleDealCount: c._count.deals,
  }));
  return { items, page: input.page, pageSize: input.pageSize, total, totalPages: Math.max(1, Math.ceil(total / input.pageSize)) };
}

export type CompanyDetail = CompanyRow & {
  deals: DealSummary[];
  permissions: { canEdit: boolean; canArchive: boolean; canAddDeal: boolean };
};

/** A company and the deals in it that the actor may see. Archived companies are still reachable by link. */
export async function getCompany(actor: Actor, id: string): Promise<CompanyDetail> {
  if (!z.string().uuid().safeParse(id).success) throw notFound("Company");
  const c = await prisma.company.findFirst({
    where: { AND: [{ id }, companyScope(actor)] },
    include: { owner: { select: { id: true, name: true } } },
  });
  if (!c) throw notFound("Company");

  const deals = await prisma.deal.findMany({
    where: { AND: [{ companyId: id }, dealScope(actor)] },
    orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
    select: dealSummarySelect,
  });

  return {
    id: c.id,
    name: c.name,
    industry: c.industry,
    website: c.website,
    owner: c.owner,
    archivedAt: c.archivedAt?.toISOString() ?? null,
    createdAt: c.createdAt.toISOString(),
    updatedAt: c.updatedAt.toISOString(),
    visibleDealCount: deals.length,
    deals: deals.map((d) => toDealSummary(d, actor)),
    permissions: {
      canEdit: canEditCompany(actor, c),
      canArchive: isManager(actor),
      canAddDeal: c.archivedAt === null,
    },
  };
}

export async function createCompany(actor: Actor, rawInput: unknown) {
  const input = parse(companyInput, rawInput);
  // A rep always owns what they create; a manager must pick the owning rep.
  let ownerId = actor.id;
  if (isManager(actor)) {
    if (!input.ownerId) throw forbidden("Choose the sales rep who will own this company.");
    ownerId = input.ownerId;
  } else if (input.ownerId && input.ownerId !== actor.id) {
    throw forbidden("Sales reps can only create companies they own.");
  }
  await assertActiveRep(prisma, ownerId, "company owner");

  const t = now();
  return prisma.company.create({
    data: { name: input.name, industry: input.industry, website: input.website, ownerId, createdAt: t, updatedAt: t },
    select: { id: true },
  });
}

export async function updateCompany(actor: Actor, id: string, rawInput: unknown) {
  const input = parse(companyInput.partial(), rawInput);
  const company = await prisma.company.findFirst({ where: { AND: [{ id }, companyScope(actor)] } });
  if (!company) throw notFound("Company");
  if (!canEditCompany(actor, company)) throw forbidden("Only the company's owner or a sales manager can edit it.");

  if (input.ownerId !== undefined && input.ownerId !== company.ownerId) {
    requireManager(actor, "change a company's owner");
    await assertActiveRep(prisma, input.ownerId, "company owner");
  }

  return prisma.company.update({
    where: { id },
    data: {
      name: input.name,
      industry: input.industry,
      website: input.website,
      ownerId: input.ownerId,
      updatedAt: now(),
    },
    select: { id: true },
  });
}

/** Archiving hides the company from default lists. Its deals are not touched. */
export async function setCompanyArchived(actor: Actor, id: string, archived: boolean) {
  requireManager(actor, archived ? "archive companies" : "restore companies");
  const company = await prisma.company.findUnique({ where: { id }, select: { id: true, archivedAt: true } });
  if (!company) throw notFound("Company");
  const t = now();
  return prisma.company.update({
    where: { id },
    data: { archivedAt: archived ? (company.archivedAt ?? t) : null, updatedAt: t },
    select: { id: true, archivedAt: true },
  });
}

/** Active companies the actor can add deals to (for the new-deal form). */
export async function companyOptionsForNewDeal(actor: Actor) {
  return prisma.company.findMany({
    where: { AND: [companyScope(actor), { archivedAt: null }] },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });
}
