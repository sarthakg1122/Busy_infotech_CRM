import { OPEN_STAGES } from "./stages";
import { dateOnlyFromDb, type DateOnly } from "./business-time";

/**
 * Is this deal's past-due alert active today?
 * Open, not deleted, due date before today, and not dismissed *for this due date*.
 */
export function isAlertActive(
  deal: { stage: string; expectedCloseDate: Date; alertDismissedForDate: Date | null; deletedAt?: Date | null },
  today: DateOnly,
): boolean {
  if (deal.deletedAt) return false;
  if (!(OPEN_STAGES as readonly string[]).includes(deal.stage)) return false;
  const due = dateOnlyFromDb(deal.expectedCloseDate);
  if (!(due < today)) return false;
  return deal.alertDismissedForDate === null || dateOnlyFromDb(deal.alertDismissedForDate) !== due;
}
