/**
 * Dashboard metrics (brief, goal 8). Every number is computed by the database
 * from real rows, scoped with the same dealScope() as the deal list: a manager
 * sees the whole team, a rep sees only deals they own or collaborate on.
 *
 * Time boundaries use the business time zone (Asia/Kolkata):
 *  - "this month" = [1st of this month 00:00 IST, 1st of next month 00:00 IST)
 *  - weeks start Monday 00:00 IST; the chart shows the current week and the 7 before it.
 *  - "won/lost this month" counts deals whose *current* stage is Won/Lost and whose
 *    closed_at is in the month. A deal reopened later stops counting.
 */
import { prisma } from "../db";
import { now } from "../clock";
import { type Actor, dealScope } from "../access";
import { Decimal, weightedValue } from "@/domain/money";
import { OPEN_STAGES, type OpenStage } from "@/domain/stages";
import {
  addDays,
  businessDate,
  startOfBusinessDay,
  startOfMonth,
  startOfNextMonth,
  startOfWeek,
  BUSINESS_TIME_ZONE,
} from "@/domain/business-time";

export const CHART_WEEKS = 8;

export type Dashboard = Awaited<ReturnType<typeof getDashboard>>;

export async function getDashboard(actor: Actor) {
  const scope = dealScope(actor);
  const openWhere = { AND: [scope, { stage: { in: [...OPEN_STAGES] } }] };

  const today = businessDate(now());
  const monthStart = startOfBusinessDay(startOfMonth(today));
  const monthEnd = startOfBusinessDay(startOfNextMonth(today));
  const firstWeek = addDays(startOfWeek(today), -7 * (CHART_WEEKS - 1));
  const chartStart = startOfBusinessDay(firstWeek);

  const [byStageRows, byOwnerRows, wonThisMonth, lostThisMonth, wonRecently] = await Promise.all([
    prisma.deal.groupBy({ by: ["stage"], where: openWhere, _count: { _all: true }, _sum: { value: true } }),
    prisma.deal.groupBy({ by: ["ownerId", "stage"], where: openWhere, _count: { _all: true }, _sum: { value: true } }),
    prisma.deal.count({ where: { AND: [scope, { stage: "WON", closedAt: { gte: monthStart, lt: monthEnd } }] } }),
    prisma.deal.count({ where: { AND: [scope, { stage: "LOST", closedAt: { gte: monthStart, lt: monthEnd } }] } }),
    prisma.deal.findMany({ where: { AND: [scope, { stage: "WON", closedAt: { gte: chartStart } }] }, select: { closedAt: true } }),
  ]);

  // Weighted value per stage = SUM(value) × probability. Exact, because the
  // probability is constant within a stage. Rounded once, at the end.
  const byStage = OPEN_STAGES.map((stage) => {
    const row = byStageRows.find((r) => r.stage === stage);
    const value = new Decimal(row?._sum.value ?? 0);
    return { stage, count: row?._count._all ?? 0, value: value.toFixed(2), weightedValue: weightedValue(value, stage).toFixed(2) };
  });
  const openCount = byStage.reduce((n, s) => n + s.count, 0);
  const weightedPipeline = byStage.reduce((sum, s) => sum.add(s.weightedValue), new Decimal(0));
  const openValue = byStage.reduce((sum, s) => sum.add(s.value), new Decimal(0));

  const ownerIds = [...new Set(byOwnerRows.map((r) => r.ownerId))];
  const owners = await prisma.user.findMany({ where: { id: { in: ownerIds } }, select: { id: true, name: true } });
  const byOwner = owners
    .map((o) => {
      const rows = byOwnerRows.filter((r) => r.ownerId === o.id);
      const count = rows.reduce((n, r) => n + r._count._all, 0);
      const value = rows.reduce((s, r) => s.add(r._sum.value ?? 0), new Decimal(0));
      const weighted = rows.reduce((s, r) => s.add(weightedValue(r._sum.value ?? 0, r.stage as OpenStage)), new Decimal(0));
      return { ownerId: o.id, name: o.name, count, value: value.toFixed(2), weightedValue: weighted.toFixed(2) };
    })
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

  // Bucket won deals into business-time weeks.
  const weeklyWon = Array.from({ length: CHART_WEEKS }, (_, i) => {
    const weekStart = addDays(firstWeek, 7 * i);
    return { weekStart, weekEnd: addDays(weekStart, 6), count: 0 };
  });
  for (const d of wonRecently) {
    const week = startOfWeek(businessDate(d.closedAt!));
    const bucket = weeklyWon.find((w) => w.weekStart === week);
    if (bucket) bucket.count += 1;
  }

  return {
    scope: actor.role === "MANAGER" ? ("team" as const) : ("mine" as const),
    today,
    timeZone: BUSINESS_TIME_ZONE,
    openCount,
    openValue: openValue.toFixed(2),
    weightedPipeline: weightedPipeline.toFixed(2),
    wonThisMonth,
    lostThisMonth,
    byStage,
    byOwner,
    weeklyWon,
  };
}
