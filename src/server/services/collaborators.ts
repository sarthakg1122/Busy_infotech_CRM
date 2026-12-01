import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "../db";
import { now } from "../clock";
import { type Actor, canManageDeal } from "../access";
import { conflict, forbidden, invalid, notFound } from "../errors";
import { parse } from "../validation";
import { recordEvent } from "../audit";
import { loadDealForAction } from "./deals";
import { assertActiveRep } from "./users";

const addInput = z.object({ userId: z.string().uuid("Choose a sales rep") });

export async function addCollaborator(actor: Actor, dealId: string, rawInput: unknown) {
  const { userId } = parse(addInput, rawInput);

  return prisma.$transaction(async (tx) => {
    const deal = await loadDealForAction(tx, actor, dealId);
    if (!canManageDeal(actor, deal)) throw forbidden("Only the deal's owner or a sales manager can add collaborators.");
    if (userId === deal.ownerId) throw invalid("The deal's owner cannot also be a collaborator.");
    if (deal.collaboratorIds.includes(userId)) throw conflict("That sales rep is already a collaborator on this deal.");
    const user = await assertActiveRep(tx, userId, "collaborator");

    try {
      await tx.dealCollaborator.create({ data: { dealId: deal.id, userId, addedById: actor.id, createdAt: now() } });
    } catch (e) {
      // The composite primary key is the real guard against duplicates (e.g. two simultaneous adds).
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
        throw conflict("That sales rep is already a collaborator on this deal.");
      }
      throw e;
    }
    await tx.deal.update({ where: { id: deal.id }, data: { updatedAt: now() } });
    await recordEvent(tx, { dealId: deal.id, actorId: actor.id, type: "COLLABORATOR_ADDED", subjectUserId: user.id });
    return { dealId: deal.id, userId };
  });
}

export async function removeCollaborator(actor: Actor, dealId: string, userId: string) {
  return prisma.$transaction(async (tx) => {
    const deal = await loadDealForAction(tx, actor, dealId);
    if (!canManageDeal(actor, deal)) throw forbidden("Only the deal's owner or a sales manager can remove collaborators.");
    if (!deal.collaboratorIds.includes(userId)) throw notFound("Collaborator");

    await tx.dealCollaborator.delete({ where: { dealId_userId: { dealId: deal.id, userId } } });
    await tx.deal.update({ where: { id: deal.id }, data: { updatedAt: now() } });
    await recordEvent(tx, { dealId: deal.id, actorId: actor.id, type: "COLLABORATOR_REMOVED", subjectUserId: userId });
    return { dealId: deal.id, userId };
  });
}
