/**
 * Stage changes and manager reopen. The legality rules themselves are in
 * src/domain/stages.ts; this file applies them to a real deal, inside a
 * transaction, with the matching audit event.
 */
import { z } from "zod";
import type { DealStage } from "@prisma/client";
import { prisma } from "../db";
import { now } from "../clock";
import { type Actor, canWorkOnDeal, requireManager } from "../access";
import { conflict, forbidden, ruleViolation } from "../errors";
import { parse } from "../validation";
import { recordEvent } from "../audit";
import { loadDealForAction } from "./deals";
import { STAGES, checkTransition, isClosedStage, reopenTarget, REASON_MAX_LENGTH } from "@/domain/stages";

const transitionInput = z.object({
  toStage: z.enum(STAGES),
  reason: z.string().max(REASON_MAX_LENGTH * 2).optional().nullable(),
});

export type TransitionOutcome = { id: string; fromStage: DealStage; toStage: DealStage };

export async function changeStage(actor: Actor, dealId: string, rawInput: unknown): Promise<TransitionOutcome> {
  const { toStage, reason } = parse(transitionInput, rawInput);

  return prisma.$transaction(async (tx) => {
    const deal = await loadDealForAction(tx, actor, dealId);
    if (!canWorkOnDeal(actor, deal)) {
      throw forbidden("Only the deal's owner, a collaborator or a sales manager can change its stage.");
    }

    const check = checkTransition(deal.stage, toStage, reason);
    if (!check.ok) throw ruleViolation(check.code, check.message);

    const closing = isClosedStage(toStage);
    const t = now();
    // Conditional update: only succeeds if the stage is still what we validated
    // against. Two people clicking at once cannot both move the deal.
    const { count } = await tx.deal.updateMany({
      where: { id: deal.id, stage: deal.stage, deletedAt: null },
      data: { stage: toStage, previousStage: deal.stage, closedAt: closing ? t : null, updatedAt: t },
    });
    if (count === 0) throw conflict("This deal was changed by someone else just now. Reload and try again.");

    await recordEvent(tx, {
      dealId: deal.id,
      actorId: actor.id,
      type: "STAGE_CHANGED",
      fromStage: deal.stage,
      toStage,
      reason: check.direction === "backward" ? reason!.trim() : null,
      metadata: { direction: check.direction },
    });
    return { id: deal.id, fromStage: deal.stage, toStage };
  });
}

const reopenInput = z.object({ reason: z.string().trim().max(REASON_MAX_LENGTH).optional().nullable() });

/** Manager only: a closed deal goes back to the exact stage it was in before it closed. */
export async function reopenDeal(actor: Actor, dealId: string, rawInput: unknown = {}): Promise<TransitionOutcome> {
  requireManager(actor, "reopen a closed deal");
  const { reason } = parse(reopenInput, rawInput ?? {});

  return prisma.$transaction(async (tx) => {
    const deal = await loadDealForAction(tx, actor, dealId);
    const target = reopenTarget(deal.stage, deal.previousStage);
    if (!target.ok) throw ruleViolation("CANNOT_REOPEN", target.message);

    const t = now();
    const { count } = await tx.deal.updateMany({
      where: { id: deal.id, stage: deal.stage, deletedAt: null },
      data: { stage: target.to, previousStage: deal.stage, closedAt: null, updatedAt: t },
    });
    if (count === 0) throw conflict("This deal was changed by someone else just now. Reload and try again.");

    await recordEvent(tx, {
      dealId: deal.id,
      actorId: actor.id,
      type: "REOPENED",
      fromStage: deal.stage,
      toStage: target.to,
      reason: reason || null,
    });
    return { id: deal.id, fromStage: deal.stage, toStage: target.to };
  });
}
