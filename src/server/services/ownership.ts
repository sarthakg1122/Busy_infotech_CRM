import { z } from "zod";
import { prisma } from "../db";
import { now } from "../clock";
import { type Actor, requireManager } from "../access";
import { ruleViolation } from "../errors";
import { parse } from "../validation";
import { recordEvent } from "../audit";
import { loadDealForAction } from "./deals";
import { assertActiveRep } from "./users";

const reassignInput = z.object({ ownerId: z.string().uuid("Choose the new owner") });

/**
 * Manager only. Also:
 *  - if the new owner was a collaborator, that row is removed (an owner is never
 *    also a collaborator), with its own event;
 *  - any overdue-alert dismissal is cleared, because the dismissal was the old
 *    owner's decision and the new owner has not seen the alert.
 */
export async function reassignDeal(actor: Actor, dealId: string, rawInput: unknown) {
  requireManager(actor, "reassign deals");
  const { ownerId } = parse(reassignInput, rawInput);

  return prisma.$transaction(async (tx) => {
    const deal = await loadDealForAction(tx, actor, dealId);
    const newOwner = await assertActiveRep(tx, ownerId, "new owner");
    if (deal.ownerId === ownerId) {
      throw ruleViolation("ALREADY_OWNER", `This deal is already owned by ${newOwner.name}.`);
    }

    const t = now();
    if (deal.collaboratorIds.includes(ownerId)) {
      await tx.dealCollaborator.delete({ where: { dealId_userId: { dealId: deal.id, userId: ownerId } } });
      await recordEvent(tx, {
        dealId: deal.id,
        actorId: actor.id,
        type: "COLLABORATOR_REMOVED",
        subjectUserId: ownerId,
        metadata: { cause: "became_owner" },
      });
    }
    await tx.deal.update({ where: { id: deal.id }, data: { ownerId, alertDismissedForDate: null, updatedAt: t } });
    await recordEvent(tx, { dealId: deal.id, actorId: actor.id, type: "OWNER_CHANGED", fromOwnerId: deal.ownerId, toOwnerId: ownerId });
    return { id: deal.id, fromOwnerId: deal.ownerId, toOwnerId: ownerId };
  });
}
