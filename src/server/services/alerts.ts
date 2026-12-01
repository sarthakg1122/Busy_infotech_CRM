/**
 * Past-due alerts (brief, goal 10).
 *
 * An alert is not a stored row; it is derived: an open, non-deleted deal whose
 * expected close date is before today (business time zone) is overdue. The
 * owner can dismiss it, which stores *the due date being dismissed* in
 * deals.alert_dismissed_for_date. The alert is active while that stored date
 * differs from the current expected_close_date. So when the close date moves,
 * the old dismissal no longer matches, and once the new date passes the alert
 * is back without any job or extra bookkeeping. (Editing the date also clears
 * the column, so moving the date away and back again re-raises the alert too.)
 */
import type { Prisma } from "@prisma/client";
import { prisma } from "../db";
import { now } from "../clock";
import type { Actor } from "../access";
import { dealScope } from "../access";
import { forbidden, ruleViolation } from "../errors";
import { recordEvent } from "../audit";
import { loadDealForAction } from "./deals";
import { dealSummarySelect, toDealSummary } from "./deal-dto";
import { OPEN_STAGES } from "@/domain/stages";
import { businessDate, dateOnlyFromDb, dateOnlyToDb, type DateOnly } from "@/domain/business-time";
import { isAlertActive } from "@/domain/alerts";

export { isAlertActive };

/**
 * Whose alerts a viewer sees: every overdue open deal they can see (brief: "any open
 * deal whose expected close date has passed appears in an alerts area"). So a rep sees
 * alerts for deals they own *and* deals they collaborate on; a manager sees the team's.
 * Only the owner can dismiss, and a dismissal hides the alert for everyone.
 */
function alertWhere(actor: Actor, today: DateOnly): Prisma.DealWhereInput {
  return {
    AND: [
      dealScope(actor),
      {
        stage: { in: [...OPEN_STAGES] },
        expectedCloseDate: { lt: dateOnlyToDb(today) },
        OR: [
          { alertDismissedForDate: null },
          // column-to-column comparison: dismissed for a different (older) due date
          { NOT: { alertDismissedForDate: { equals: prisma.deal.fields.expectedCloseDate } } },
        ],
      },
    ],
  };
}

export async function countActiveAlerts(actor: Actor): Promise<number> {
  return prisma.deal.count({ where: alertWhere(actor, businessDate(now())) });
}

export async function listActiveAlerts(actor: Actor) {
  const today = businessDate(now());
  const rows = await prisma.deal.findMany({
    where: alertWhere(actor, today),
    orderBy: [{ expectedCloseDate: "asc" }, { id: "asc" }],
    select: dealSummarySelect,
  });
  return rows.map((r) => {
    const summary = toDealSummary(r, actor);
    const daysOverdue = Math.round(
      (dateOnlyToDb(today).getTime() - dateOnlyToDb(summary.expectedCloseDate).getTime()) / 86_400_000,
    );
    return { ...summary, daysOverdue, canDismiss: r.ownerId === actor.id };
  });
}

export async function dismissAlert(actor: Actor, dealId: string) {
  return prisma.$transaction(async (tx) => {
    const deal = await loadDealForAction(tx, actor, dealId);
    if (deal.ownerId !== actor.id) throw forbidden("Only the deal's owner can dismiss its overdue alert.");
    const today = businessDate(now());
    if (!isAlertActive({ ...deal, deletedAt: null }, today)) {
      throw ruleViolation("NO_ACTIVE_ALERT", "This deal has no active overdue alert to dismiss.");
    }
    await tx.deal.update({ where: { id: deal.id }, data: { alertDismissedForDate: deal.expectedCloseDate } });
    await recordEvent(tx, {
      dealId: deal.id,
      actorId: actor.id,
      type: "ALERT_DISMISSED",
      metadata: { expectedCloseDate: dateOnlyFromDb(deal.expectedCloseDate) },
    });
    return { id: deal.id };
  });
}
