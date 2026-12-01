import { prisma } from "../db";
import type { Actor } from "../access";
import { dealScope } from "../access";
import { notFound } from "../errors";
import type { DealEventType, DealStage } from "@prisma/client";

export type TimelineEvent = {
  id: string;
  type: DealEventType;
  at: string;
  actor: { id: string; name: string };
  fromStage: DealStage | null;
  toStage: DealStage | null;
  reason: string | null;
  fromOwner: { id: string; name: string } | null;
  toOwner: { id: string; name: string } | null;
  subjectUser: { id: string; name: string } | null;
  note: string | null;
  metadata: unknown;
};

/** Newest first. Read-only: there is no API to change or remove an event. */
export async function getTimeline(actor: Actor, dealId: string): Promise<TimelineEvent[]> {
  const visible = await prisma.deal.findFirst({ where: { AND: [{ id: dealId }, dealScope(actor)] }, select: { id: true } });
  if (!visible) throw notFound("Deal");

  const user = { select: { id: true, name: true } };
  const rows = await prisma.dealEvent.findMany({
    where: { dealId },
    orderBy: { id: "desc" },
    include: { actor: user, fromOwner: user, toOwner: user, subjectUser: user },
  });
  return rows.map((e) => ({
    id: e.id.toString(),
    type: e.type,
    at: e.createdAt.toISOString(),
    actor: e.actor,
    fromStage: e.fromStage,
    toStage: e.toStage,
    reason: e.reason,
    fromOwner: e.fromOwner,
    toOwner: e.toOwner,
    subjectUser: e.subjectUser,
    note: e.note,
    metadata: e.metadata,
  }));
}
