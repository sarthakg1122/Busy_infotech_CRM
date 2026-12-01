import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight, CircleCheck, CircleX, Download, Handshake, TrendingUp } from "lucide-react";
import { requirePageUser } from "@/server/auth/current-user";
import { getDashboard } from "@/server/services/dashboard";
import { Card, CardHeader, EmptyState, InfoNote, PageHeader, Person, buttonClass } from "@/components/ui";
import { STAGE_BAR_COLOR, StageDot } from "@/components/stage-badge";
import { WeeklyWonChart } from "@/components/weekly-won-chart";
import { STAGE_LABEL, STAGE_PROBABILITY } from "@/domain/stages";
import { formatDate, formatINR, formatINRCompact } from "@/domain/format";

export const metadata: Metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const user = await requirePageUser();
  const d = await getDashboard(user);
  const maxOwner = Math.max(1, ...d.byOwner.map((o) => o.count));
  const month = new Intl.DateTimeFormat("en-IN", { month: "long", timeZone: "UTC" }).format(new Date(`${d.today}T00:00:00Z`));

  return (
    <>
      <PageHeader
        title="Dashboard"
        description={
          d.scope === "team"
            ? `The whole team's pipeline, as of today (${formatDate(d.today)}).`
            : `Your pipeline: deals you own or collaborate on, as of today (${formatDate(d.today)}).`
        }
        actions={
          <a href="/api/deals/export" className={buttonClass("secondary")}>
            <Download className="h-4 w-4" /> Export open deals (CSV)
          </a>
        }
      />

      {/* Headline numbers, each with one sentence saying what it means. */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi icon={<Handshake className="h-4 w-4" />} tone="blue" label="Open deals" value={String(d.openCount)} explain="Deals still being worked on (not yet won or lost)." href="/deals?openOnly=true" />
        <Kpi
          icon={<TrendingUp className="h-4 w-4" />}
          tone="brand"
          label="Weighted pipeline"
          value={formatINRCompact(d.weightedPipeline)}
          title={formatINR(d.weightedPipeline)}
          explain="What the open deals are realistically worth: each deal's value × its chance of winning."
        />
        <Kpi icon={<CircleCheck className="h-4 w-4" />} tone="green" label={`Won in ${month}`} value={String(d.wonThisMonth)} explain="Deals marked Won this month." href="/deals?stage=WON" />
        <Kpi icon={<CircleX className="h-4 w-4" />} tone="red" label={`Lost in ${month}`} value={String(d.lostThisMonth)} explain="Deals marked Lost this month." href="/deals?stage=LOST" />
      </div>

      {/* The pipeline as a flow: this one picture explains the whole lifecycle. */}
      <Card className="mt-6">
        <CardHeader
          title="Pipeline by stage"
          subtitle="Every deal moves left to right, one step at a time. Each stage has a fixed chance of winning, which is how the weighted value is calculated."
        />
        <div className="grid grid-cols-1 gap-2 px-5 pb-5 sm:grid-cols-2 lg:grid-cols-[repeat(4,minmax(0,1fr))_auto]">
          {d.byStage.map((s, i) => (
            <Link key={s.stage} href={`/deals?stage=${s.stage}`} className="group relative rounded-lg border border-slate-200 bg-slate-50/50 p-3.5 transition-colors hover:border-brand-200 hover:bg-brand-50/40">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-[13px] font-medium text-slate-700">
                  <StageDot stage={s.stage} /> {STAGE_LABEL[s.stage]}
                </span>
                <span className="rounded bg-white px-1.5 py-0.5 text-[11px] font-medium text-slate-500 ring-1 ring-slate-200">{STAGE_PROBABILITY[s.stage]}% chance</span>
              </div>
              <div className="mt-3 flex items-baseline gap-1.5">
                <span className="text-2xl font-semibold tracking-tight tabular">{s.count}</span>
                <span className="text-xs text-slate-500">{s.count === 1 ? "deal" : "deals"}</span>
              </div>
              <div className="mt-2 space-y-0.5 text-xs text-slate-500 tabular">
                <div className="flex justify-between"><span>Value</span><span className="text-slate-700">{formatINRCompact(s.value)}</span></div>
                <div className="flex justify-between"><span>Weighted</span><span className="font-medium text-slate-900">{formatINRCompact(s.weightedValue)}</span></div>
              </div>
              <div className="mt-3 h-1 rounded-full bg-slate-200/70">
                <div className={`h-1 rounded-full ${STAGE_BAR_COLOR[s.stage]}`} style={{ width: `${d.openCount ? (s.count / d.openCount) * 100 : 0}%` }} />
              </div>
              {i < 3 && <ChevronRight className="absolute top-1/2 -right-[13px] z-10 hidden h-4 w-4 -translate-y-1/2 rounded-full bg-white text-slate-400 ring-1 ring-slate-200 lg:block" />}
            </Link>
          ))}
          <div className="flex flex-row gap-2 lg:flex-col">
            <Link href="/deals?stage=WON" className="flex flex-1 items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50/60 px-3 py-2 text-[13px] font-medium text-emerald-800 hover:bg-emerald-50">
              <CircleCheck className="h-4 w-4" /> Won <span className="ml-auto text-[11px] font-normal text-emerald-700">100%</span>
            </Link>
            <Link href="/deals?stage=LOST" className="flex flex-1 items-center gap-2 rounded-lg border border-rose-200 bg-rose-50/60 px-3 py-2 text-[13px] font-medium text-rose-800 hover:bg-rose-50">
              <CircleX className="h-4 w-4" /> Lost <span className="ml-auto text-[11px] font-normal text-rose-700">0%</span>
            </Link>
          </div>
        </div>
        <div className="border-t border-slate-100 px-5 py-3">
          <InfoNote>A deal can only be marked Won or Lost from Negotiation. It can step back one stage, with a written reason. Once Won or Lost it is locked; only a manager can reopen it.</InfoNote>
        </div>
      </Card>

      <div className="mt-6 grid gap-6 xl:grid-cols-5">
        <Card className="xl:col-span-3">
          <CardHeader
            title="Deals won per week"
            subtitle={`Last 8 weeks (${formatDate(d.weeklyWon[0].weekStart)} – ${formatDate(d.weeklyWon[7].weekEnd)}). Weeks start on Monday.`}
          />
          <div className="px-3 pb-3">
            <WeeklyWonChart data={d.weeklyWon} />
          </div>
        </Card>

        <Card className="xl:col-span-2">
          <CardHeader title="Open deals by owner" subtitle={d.scope === "team" ? "Who is carrying the open pipeline." : "Owners of the open deals you can see."} />
          {d.byOwner.length === 0 ? (
            <EmptyState title="No open deals" description="Open deals will show up here, grouped by owner." />
          ) : (
            <ul className="space-y-4 px-5 pt-1 pb-5">
              {d.byOwner.map((o) => (
                <li key={o.ownerId}>
                  <Link href={`/deals?ownerId=${o.ownerId}&openOnly=true`} className="group block">
                    <div className="flex items-center justify-between gap-3 text-[13px]">
                      <span className="min-w-0 font-medium text-slate-800 group-hover:text-brand-700"><Person name={o.name} /></span>
                      <span className="shrink-0 text-slate-500 tabular">
                        <span className="font-semibold text-slate-900">{o.count}</span> deals · {formatINRCompact(o.weightedValue)} weighted
                      </span>
                    </div>
                    <div className="mt-2 h-1.5 rounded-full bg-slate-100">
                      <div className="h-1.5 rounded-full bg-brand-500" style={{ width: `${(o.count / maxOwner) * 100}%` }} />
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}

const KPI_TONES = {
  blue: "bg-brand-50 text-brand-600",
  brand: "bg-brand-600 text-white",
  green: "bg-emerald-50 text-emerald-600",
  red: "bg-rose-50 text-rose-600",
};

function Kpi({ icon, label, value, explain, href, tone, title }: { icon: React.ReactNode; label: string; value: string; explain: string; href?: string; tone: keyof typeof KPI_TONES; title?: string }) {
  const body = (
    <Card className={`h-full p-4 ${href ? "transition-all hover:-translate-y-px hover:shadow-md" : ""}`}>
      <div className="flex items-center gap-2">
        <span className={`grid h-7 w-7 place-items-center rounded-lg ${KPI_TONES[tone]}`}>{icon}</span>
        <span className="text-[13px] font-medium text-slate-600">{label}</span>
      </div>
      <div className="mt-3 text-[28px] leading-none font-semibold tracking-tight tabular" title={title}>{value}</div>
      <p className="mt-2 text-xs leading-relaxed text-slate-500">{explain}</p>
    </Card>
  );
  return href ? <Link href={href} className="block">{body}</Link> : body;
}
