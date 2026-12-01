import type { Metadata } from "next";
import Link from "next/link";
import { CircleCheck, CircleX, Download, Handshake, TrendingUp } from "lucide-react";
import { requirePageUser } from "@/server/auth/current-user";
import { getDashboard } from "@/server/services/dashboard";
import { Card, CardHeader, EmptyState, PageHeader, buttonClass } from "@/components/ui";
import { STAGE_BAR_COLOR } from "@/components/stage-badge";
import { WeeklyWonChart } from "@/components/weekly-won-chart";
import { STAGE_LABEL, STAGE_PROBABILITY } from "@/domain/stages";
import { formatDate, formatINR, formatINRCompact } from "@/domain/format";

export const metadata: Metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const user = await requirePageUser();
  const d = await getDashboard(user);
  const maxStage = Math.max(1, ...d.byStage.map((s) => s.count));
  const maxOwner = Math.max(1, ...d.byOwner.map((o) => o.count));
  const month = new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${d.today}T00:00:00Z`));

  return (
    <>
      <PageHeader
        title={`Good to see you, ${user.name.split(" ")[0]}`}
        description={
          d.scope === "team"
            ? "Whole-team pipeline. Figures update as deals change."
            : "Your pipeline: deals you own or collaborate on."
        }
        actions={
          <a href="/api/deals/export" className={buttonClass("secondary")}>
            <Download className="h-4 w-4" /> Export open pipeline (CSV)
          </a>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi icon={<Handshake className="h-4 w-4" />} label="Open deals" value={String(d.openCount)} sub={`${formatINRCompact(d.openValue)} total value`} href="/deals?openOnly=true" />
        <Kpi
          icon={<TrendingUp className="h-4 w-4" />}
          label="Weighted pipeline"
          value={formatINRCompact(d.weightedPipeline)}
          sub={<span title={formatINR(d.weightedPipeline)}>{formatINR(d.weightedPipeline, { paise: false })} · value × stage probability</span>}
          accent
        />
        <Kpi icon={<CircleCheck className="h-4 w-4" />} label="Won this month" value={String(d.wonThisMonth)} sub={month} href="/deals?stage=WON&sort=updatedAt" tone="green" />
        <Kpi icon={<CircleX className="h-4 w-4" />} label="Lost this month" value={String(d.lostThisMonth)} sub={month} href="/deals?stage=LOST&sort=updatedAt" tone="red" />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-5">
        <Card className="xl:col-span-3">
          <CardHeader
            title="Deals won per week"
            subtitle={`Last 8 weeks, ${formatDate(d.weeklyWon[0].weekStart)} – ${formatDate(d.weeklyWon[7].weekEnd)} · weeks start Monday (IST)`}
          />
          <div className="px-3 pt-4 pb-2">
            <WeeklyWonChart data={d.weeklyWon} />
          </div>
        </Card>

        <Card className="xl:col-span-2">
          <CardHeader title="Open deals by stage" subtitle="Count, value and weighted value" />
          <div className="space-y-4 px-5 py-5">
            {d.byStage.map((s) => (
              <Link key={s.stage} href={`/deals?stage=${s.stage}`} className="group block">
                <div className="mb-1.5 flex items-baseline justify-between text-sm">
                  <span className="font-medium text-slate-700 group-hover:text-brand-700">
                    {STAGE_LABEL[s.stage]} <span className="text-xs font-normal text-slate-400">· {STAGE_PROBABILITY[s.stage]}%</span>
                  </span>
                  <span className="tabular text-slate-500">
                    <span className="font-semibold text-slate-900">{s.count}</span> · {formatINRCompact(s.value)}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-slate-100">
                  <div className={`h-2 rounded-full ${STAGE_BAR_COLOR[s.stage]}`} style={{ width: `${(s.count / maxStage) * 100}%` }} />
                </div>
                <div className="mt-1 text-right text-xs text-slate-400 tabular">weighted {formatINRCompact(s.weightedValue)}</div>
              </Link>
            ))}
          </div>
        </Card>
      </div>

      <Card className="mt-6">
        <CardHeader title="Open deals by owner" subtitle={d.scope === "team" ? "Where the open pipeline sits across the team" : "Owners of the open deals you can see"} />
        {d.byOwner.length === 0 ? (
          <EmptyState title="No open deals" description="Open deals will show up here by owner." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="border-b border-slate-100">
                <tr>
                  <th className="th">Owner</th>
                  <th className="th w-1/3">Open deals</th>
                  <th className="th text-right">Value</th>
                  <th className="th text-right">Weighted</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {d.byOwner.map((o) => (
                  <tr key={o.ownerId} className="hover:bg-slate-50">
                    <td className="td font-medium text-slate-900">
                      <Link href={`/deals?ownerId=${o.ownerId}&openOnly=true`} className="hover:text-brand-700">{o.name}</Link>
                    </td>
                    <td className="td">
                      <div className="flex items-center gap-3">
                        <div className="h-2 flex-1 rounded-full bg-slate-100">
                          <div className="h-2 rounded-full bg-brand-500" style={{ width: `${(o.count / maxOwner) * 100}%` }} />
                        </div>
                        <span className="w-6 text-right font-semibold tabular text-slate-900">{o.count}</span>
                      </div>
                    </td>
                    <td className="td text-right tabular">{formatINR(o.value, { paise: false })}</td>
                    <td className="td text-right tabular">{formatINR(o.weightedValue, { paise: false })}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}

function Kpi({ icon, label, value, sub, href, accent, tone }: { icon: React.ReactNode; label: string; value: string; sub: React.ReactNode; href?: string; accent?: boolean; tone?: "green" | "red" }) {
  const iconTone = tone === "green" ? "bg-emerald-50 text-emerald-600" : tone === "red" ? "bg-rose-50 text-rose-600" : accent ? "bg-brand-600 text-white" : "bg-brand-50 text-brand-600";
  const body = (
    <Card className={`h-full p-5 ${href ? "transition-shadow hover:shadow-md" : ""}`}>
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium text-slate-500">{label}</span>
        <span className={`rounded-lg p-1.5 ${iconTone}`}>{icon}</span>
      </div>
      <div className="mt-3 text-3xl font-semibold tracking-tight tabular">{value}</div>
      <div className="mt-1 truncate text-xs text-slate-500">{sub}</div>
    </Card>
  );
  return href ? <Link href={href}>{body}</Link> : body;
}
