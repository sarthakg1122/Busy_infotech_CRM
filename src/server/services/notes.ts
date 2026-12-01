import { z } from "zod";
import { prisma } from "../db";
import { now } from "../clock";
import { type Actor, canWorkOnDeal } from "../access";
import { forbidden } from "../errors";
import { parse } from "../validation";
import { recordEvent } from "../audit";
import { loadDealForAction } from "./deals";

const noteInput = z.object({ note: z.string().trim().min(1, "Write something first").max(2000) });

/**
 * A note is just an event on the timeline: there is no separate notes table and
 * therefore nothing to edit or delete later. Notes are allowed on closed deals
 * too, since "why did we lose this?" is exactly what they are for.
 */
export async function addNote(actor: Actor, dealId: string, rawInput: unknown) {
  const { note } = parse(noteInput, rawInput);
  return prisma.$transaction(async (tx) => {
    const deal = await loadDealForAction(tx, actor, dealId);
    if (!canWorkOnDeal(actor, deal)) throw forbidden("Only the owner, a collaborator or a manager can add notes.");
    await tx.deal.update({ where: { id: deal.id }, data: { updatedAt: now() } });
    await recordEvent(tx, { dealId: deal.id, actorId: actor.id, type: "NOTE_ADDED", note });
    return { dealId: deal.id };
  });
}
