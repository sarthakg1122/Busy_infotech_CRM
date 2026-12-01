/**
 * Money helpers. Amounts travel as decimal strings ("125000.50") between the
 * database, the server and the browser, and arithmetic uses Prisma's Decimal
 * (decimal.js), so no amount ever passes through a binary float.
 */
import { Prisma } from "@prisma/client";
import { STAGE_PROBABILITY, type Stage } from "./stages";

export const Decimal = Prisma.Decimal;
export type Decimal = Prisma.Decimal;

/** Up to 12 integer digits and 2 decimals, matching NUMERIC(14,2). */
export const MONEY_PATTERN = /^\d{1,12}(\.\d{1,2})?$/;

/** Weighted value = value × stage probability, rounded half-up to paise. */
export function weightedValue(value: Prisma.Decimal.Value, stage: Stage): Prisma.Decimal {
  return new Decimal(value)
    .mul(STAGE_PROBABILITY[stage])
    .div(100)
    .toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
}

export function toMoneyString(value: Prisma.Decimal.Value): string {
  return new Decimal(value).toFixed(2);
}
