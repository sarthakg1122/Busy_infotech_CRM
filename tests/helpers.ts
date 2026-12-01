import type { Role } from "@prisma/client";
import { prisma } from "@/server/db";
import { setClock } from "@/server/clock";
import type { Actor } from "@/server/access";
import { createCompany } from "@/server/services/companies";
import { createDeal } from "@/server/services/deals";
import { changeStage } from "@/server/services/lifecycle";
import type { Stage } from "@/domain/stages";
import { OPEN_STAGES } from "@/domain/stages";

let n = 0;

export async function makeUser(role: Role, name?: string, opts: { isActive?: boolean } = {}): Promise<Actor> {
  n += 1;
  const u = await prisma.user.create({
    data: { name: name ?? `${role === "MANAGER" ? "Manager" : "Rep"} ${n}`, email: `user${n}-${Date.now()}@test.in`, passwordHash: "x", role, isActive: opts.isActive ?? true },
  });
  return { id: u.id, name: u.name, email: u.email, role: u.role };
}

export async function makeTeam() {
  const manager = await makeUser("MANAGER", "Meera Manager");
  const ravi = await makeUser("REP", "Ravi Rep");
  const asha = await makeUser("REP", "Asha Rep");
  const kiran = await makeUser("REP", "Kiran Rep");
  return { manager, ravi, asha, kiran };
}

export async function makeCompany(owner: Actor, name = `Company ${++n}`) {
  return createCompany(owner, { name, industry: "Software", website: "example.com" });
}

export async function makeDeal(
  owner: Actor,
  opts: { companyId?: string; title?: string; value?: string; expectedCloseDate?: string; stage?: Stage } = {},
) {
  const companyId = opts.companyId ?? (await makeCompany(owner)).id;
  const { id } = await createDeal(owner, {
    companyId,
    title: opts.title ?? `Deal ${++n}`,
    value: opts.value ?? "100000.00",
    expectedCloseDate: opts.expectedCloseDate ?? "2027-01-31",
  });
  if (opts.stage) await moveTo(owner, id, opts.stage);
  return { id, companyId };
}

/** Walk a deal forward through the real lifecycle until it reaches `stage`. */
export async function moveTo(actor: Actor, dealId: string, stage: Stage) {
  const target = stage === "WON" || stage === "LOST" ? "NEGOTIATION" : stage;
  const path = OPEN_STAGES.slice(1, OPEN_STAGES.indexOf(target) + 1);
  for (const s of path) await changeStage(actor, dealId, { toStage: s });
  if (stage === "WON" || stage === "LOST") await changeStage(actor, dealId, { toStage: stage });
}

export function at(iso: string) {
  setClock(() => new Date(iso));
}

export async function events(dealId: string) {
  return prisma.dealEvent.findMany({ where: { dealId }, orderBy: { id: "asc" } });
}
