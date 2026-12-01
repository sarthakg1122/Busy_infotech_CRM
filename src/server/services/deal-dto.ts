/**
 * Shapes sent to pages and API clients. Decimals become strings and dates become
 * ISO strings, so nothing lossy (or non-serialisable) crosses to the browser.
 */
import type { DealStage, Prisma } from "@prisma/client";
import { weightedValue, toMoneyString } from "@/domain/money";
import { STAGE_PROBABILITY, isOpenStage } from "@/domain/stages";
import { dateOnlyFromDb } from "@/domain/business-time";
import type { Actor } from "../access";

export const dealSummarySelect = {
  id: true,
  title: true,
  value: true,
  stage: true,
  expectedCloseDate: true,
  updatedAt: true,
  ownerId: true,
  owner: { select: { id: true, name: true } },
  company: { select: { id: true, name: true, archivedAt: true } },
} satisfies Prisma.DealSelect;

type SummaryRow = Prisma.DealGetPayload<{ select: typeof dealSummarySelect }>;

export type DealSummary = {
  id: string;
  title: string;
  value: string;
  weightedValue: string;
  probability: number;
  stage: DealStage;
  isOpen: boolean;
  expectedCloseDate: string;
  updatedAt: string;
  owner: { id: string; name: string };
  company: { id: string; name: string; archived: boolean };
  /** How the viewer relates to the deal; "manager" for a manager who is not involved. */
  involvement: "owner" | "collaborator" | "manager";
};

export function toDealSummary(d: SummaryRow, actor: Actor): DealSummary {
  return {
    id: d.id,
    title: d.title,
    value: toMoneyString(d.value),
    weightedValue: weightedValue(d.value, d.stage).toFixed(2),
    probability: STAGE_PROBABILITY[d.stage],
    stage: d.stage,
    isOpen: isOpenStage(d.stage),
    expectedCloseDate: dateOnlyFromDb(d.expectedCloseDate),
    updatedAt: d.updatedAt.toISOString(),
    owner: d.owner,
    company: { id: d.company.id, name: d.company.name, archived: d.company.archivedAt !== null },
    involvement: d.ownerId === actor.id ? "owner" : actor.role === "MANAGER" ? "manager" : "collaborator",
  };
}
