/**
 * The only code that writes to deal_events. It takes a transaction client, so
 * an event is always committed (or rolled back) together with the change it
 * describes. There is intentionally no update or delete function here, and the
 * database trigger rejects UPDATE/DELETE on the table even if someone tries.
 */
import type { DealEventType, DealStage, Prisma } from "@prisma/client";
import type { Tx } from "./db";
import { now } from "./clock";

export type NewEvent = {
  dealId: string;
  actorId: string;
  type: DealEventType;
  fromStage?: DealStage | null;
  toStage?: DealStage | null;
  reason?: string | null;
  fromOwnerId?: string | null;
  toOwnerId?: string | null;
  subjectUserId?: string | null;
  note?: string | null;
  metadata?: Prisma.InputJsonValue;
};

export async function recordEvent(tx: Tx, event: NewEvent): Promise<void> {
  await tx.dealEvent.create({ data: { ...event, createdAt: now() } });
}
