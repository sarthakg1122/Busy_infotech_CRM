/**
 * Bulk actions (brief, goal 7). Each selected deal is processed in its own
 * transaction by the same single-deal service a user would hit, so the rules,
 * permission checks and audit events are identical. One ineligible deal never
 * rolls back the others; the caller gets a result line per deal.
 */
import { z } from "zod";
import { prisma } from "../db";
import { type Actor, requireManager } from "../access";
import { AppError, notFound } from "../errors";
import { parse } from "../validation";
import { changeStage } from "./lifecycle";
import { reassignDeal } from "./ownership";
import { assertActiveRep } from "./users";
import { STAGE_LABEL, nextForwardStage, isClosedStage, type Stage } from "@/domain/stages";

export const BULK_LIMIT = 100;

export type BulkResult = {
  dealId: string;
  title: string | null;
  status: "succeeded" | "rejected";
  message: string;
};

const dealIds = z
  .array(z.string().uuid())
  .min(1, "Select at least one deal")
  .max(BULK_LIMIT, `Select at most ${BULK_LIMIT} deals at a time`)
  .transform((ids) => [...new Set(ids)]);

async function titlesFor(ids: string[]) {
  const rows = await prisma.deal.findMany({ where: { id: { in: ids }, deletedAt: null }, select: { id: true, title: true, stage: true } });
  return new Map(rows.map((r) => [r.id, r]));
}

async function runEach(ids: string[], fn: (id: string) => Promise<string>): Promise<BulkResult[]> {
  const known = await titlesFor(ids);
  const results: BulkResult[] = [];
  for (const id of ids) {
    const title = known.get(id)?.title ?? null;
    try {
      results.push({ dealId: id, title, status: "succeeded", message: await fn(id) });
    } catch (e) {
      if (e instanceof AppError) {
        results.push({ dealId: id, title, status: "rejected", message: e.message });
      } else {
        console.error("bulk action failed unexpectedly", { dealId: id, error: e });
        results.push({ dealId: id, title, status: "rejected", message: "Unexpected server error; this deal was not changed." });
      }
    }
  }
  return results;
}

function summarise(results: BulkResult[]) {
  const succeeded = results.filter((r) => r.status === "succeeded").length;
  return { results, succeeded, rejected: results.length - succeeded };
}

const reassignInput = z.object({ dealIds, ownerId: z.string().uuid("Choose the new owner") });

export async function bulkReassign(actor: Actor, rawInput: unknown) {
  requireManager(actor, "bulk-reassign deals");
  const input = parse(reassignInput, rawInput);
  // Validate the target once up front: if the new owner is invalid, every deal would fail for the same reason.
  const owner = await assertActiveRep(prisma, input.ownerId, "new owner");
  return summarise(
    await runEach(input.dealIds, async (id) => {
      await reassignDeal(actor, id, { ownerId: owner.id });
      return `Reassigned to ${owner.name}.`;
    }),
  );
}

const advanceInput = z.object({
  dealIds,
  /**
   * Negotiation has two possible next stages. The manager must say which one to
   * apply to selected Negotiation deals; we never guess. Without it, those deals
   * are rejected with an explanation.
   */
  negotiationOutcome: z.enum(["WON", "LOST"]).optional().nullable(),
});

export async function bulkAdvance(actor: Actor, rawInput: unknown) {
  requireManager(actor, "bulk-advance deals");
  const input = parse(advanceInput, rawInput);
  const known = await titlesFor(input.dealIds);

  return summarise(
    await runEach(input.dealIds, async (id) => {
      const current = known.get(id)?.stage as Stage | undefined;
      if (!current) throw notFound("Deal");
      if (isClosedStage(current)) {
        throw new AppError(422, "DEAL_CLOSED", `This deal is closed (${STAGE_LABEL[current]}) and cannot advance. A manager must reopen it first.`);
      }
      let toStage: Stage | null = nextForwardStage(current);
      if (current === "NEGOTIATION") {
        if (!input.negotiationOutcome) {
          throw new AppError(422, "OUTCOME_REQUIRED", "This deal is in Negotiation: choose Won or Lost as the outcome to advance it.");
        }
        toStage = input.negotiationOutcome;
      }
      // changeStage re-reads the deal and re-checks the transition inside its own transaction,
      // so a deal that moved since `known` was loaded is rejected (409), not silently skipped twice.
      const result = await changeStage(actor, id, { toStage: toStage! });
      return `${STAGE_LABEL[result.fromStage]} → ${STAGE_LABEL[result.toStage]}`;
    }),
  );
}
