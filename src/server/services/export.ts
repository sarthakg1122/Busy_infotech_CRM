/**
 * Pipeline CSV (brief, goal 7): every open deal the viewer can see, with its
 * company, stage, value and stage-weighted value. Built on the server from the
 * database, not from whatever page of the table happens to be on screen.
 */
import { prisma } from "../db";
import { type Actor, dealScope } from "../access";
import { OPEN_STAGES, STAGE_LABEL, STAGE_PROBABILITY } from "@/domain/stages";
import { toMoneyString, weightedValue } from "@/domain/money";
import { dateOnlyFromDb } from "@/domain/business-time";

/**
 * RFC 4180 quoting, plus a guard against spreadsheet formula injection: a cell
 * starting with = + - @ (e.g. a deal titled "=HYPERLINK(...)") is prefixed with
 * an apostrophe so Excel/Sheets show it as text instead of executing it.
 */
export function csvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export const CSV_HEADER = ["Company", "Deal", "Stage", "Owner", "Expected close date", "Value (INR)", "Win probability (%)", "Weighted value (INR)"];

export async function exportPipelineCsv(actor: Actor): Promise<string> {
  const deals = await prisma.deal.findMany({
    where: { AND: [dealScope(actor), { stage: { in: [...OPEN_STAGES] } }] },
    orderBy: [{ company: { name: "asc" } }, { stage: "asc" }, { title: "asc" }, { id: "asc" }],
    select: {
      title: true,
      value: true,
      stage: true,
      expectedCloseDate: true,
      company: { select: { name: true } },
      owner: { select: { name: true } },
    },
  });

  const lines = [CSV_HEADER.map(csvCell).join(",")];
  for (const d of deals) {
    lines.push(
      [
        d.company.name,
        d.title,
        STAGE_LABEL[d.stage],
        d.owner.name,
        dateOnlyFromDb(d.expectedCloseDate),
        toMoneyString(d.value),
        String(STAGE_PROBABILITY[d.stage]),
        weightedValue(d.value, d.stage).toFixed(2),
      ]
        .map(csvCell)
        .join(","),
    );
  }
  return lines.join("\r\n") + "\r\n";
}
