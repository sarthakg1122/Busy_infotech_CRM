/**
 * Who may see and do what. Every service goes through these helpers, so the
 * visibility rule for a rep is written exactly once and is applied inside the
 * database query itself (not by filtering results afterwards).
 *
 * Visibility rule (brief, goal 1):
 *  - Manager: every company and every (non-deleted) deal.
 *  - Rep: deals they own or collaborate on; companies they own, plus companies
 *    containing at least one deal they own or collaborate on. Opening such a
 *    company still shows only the rep's own/collaborating deals in it.
 */
import type { Prisma, Role } from "@prisma/client";
import { forbidden } from "./errors";

export type Actor = { id: string; name: string; email: string; role: Role };

export const isManager = (actor: Actor) => actor.role === "MANAGER";

export function requireManager(actor: Actor, action: string): void {
  if (!isManager(actor)) throw forbidden(`Only a sales manager can ${action}.`);
}

/** Deals the actor may see. Always excludes soft-deleted deals. */
export function dealScope(actor: Actor): Prisma.DealWhereInput {
  if (isManager(actor)) return { deletedAt: null };
  return {
    deletedAt: null,
    OR: [{ ownerId: actor.id }, { collaborators: { some: { userId: actor.id } } }],
  };
}

/** Companies the actor may see (archived or not; callers add the archive filter). */
export function companyScope(actor: Actor): Prisma.CompanyWhereInput {
  if (isManager(actor)) return {};
  return {
    OR: [{ ownerId: actor.id }, { deals: { some: dealScope(actor) } }],
  };
}

type DealAccessFacts = { ownerId: string; collaboratorIds: string[] };

/** Owner, collaborator or manager may edit details, change stage and add notes. */
export function canWorkOnDeal(actor: Actor, deal: DealAccessFacts): boolean {
  return isManager(actor) || deal.ownerId === actor.id || deal.collaboratorIds.includes(actor.id);
}

/** Adding/removing collaborators and deleting: owner or manager only (brief, goal 5). */
export function canManageDeal(actor: Actor, deal: DealAccessFacts): boolean {
  return isManager(actor) || deal.ownerId === actor.id;
}

/** Reps can edit companies they own; managers can edit any. */
export function canEditCompany(actor: Actor, company: { ownerId: string }): boolean {
  return isManager(actor) || company.ownerId === actor.id;
}
