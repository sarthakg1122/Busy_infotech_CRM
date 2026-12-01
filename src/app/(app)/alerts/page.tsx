import type { Metadata } from "next";
import Link from "next/link";
import { BellRing } from "lucide-react";
import { requirePageUser } from "@/server/auth/current-user";
import { listActiveAlerts } from "@/server/services/alerts";
import { Card, EmptyState, PageHeader } from "@/components/ui";
import { StageBadge } from "@/components/stage-badge";
import { DismissAlertButton } from "@/components/deals/dismiss-alert-button";
import { formatDate, formatINR } from "@/domain/format";

export const metadata: Metadata = { title: "Overdue alerts" };

export default async function AlertsPage() {
  const user = await requirePageUser();
  const alerts = await listActiveAlerts(user);
  const isManager = user.role === "MANAGER";

  return (
    <>
      <PageHeader
        title="Overdue deals"
        description={
          isManager
            ? "Open deals across the team whose expected close date has passed. Only a deal's owner can dismiss its alert."
            : "Open deals you own or collaborate on whose expected close date has passed. The owner can dismiss an alert for that date; if the date changes and passes again, it comes back."
        }
      />
      <Card>
        {alerts.length === 0 ? (
          <EmptyState icon={<BellRing className="h-5 w-5" />} title="Nothing is overdue" description="When an open deal passes its expected close date, it shows up here." />
        ) : (
          <ul className="divide-y divide-slate-100">
            {alerts.map((a) => (
              <li key={a.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center">
                <div className="flex w-20 shrink-0 flex-col items-start sm:items-center">
                  <span className="text-2xl leading-none font-semibold text-rose-600 tabular">{a.daysOverdue}</span>
                  <span className="text-[11px] text-slate-500">{a.daysOverdue === 1 ? "day late" : "days late"}</span>
                </div>
                <div className="min-w-0 flex-1">
                  <Link href={`/deals/${a.id}`} className="text-[14px] font-medium text-slate-900 hover:text-brand-700">{a.title}</Link>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                    <span>{a.company.name}</span>
                    <StageBadge stage={a.stage} />
                    <span>Due {formatDate(a.expectedCloseDate)}</span>
                    <span className="font-medium text-slate-700 tabular">{formatINR(a.value, { paise: false })}</span>
                    {!a.canDismiss && <span>Owner: {a.owner.name} (only they can dismiss)</span>}
                  </div>
                </div>
                {a.canDismiss && <DismissAlertButton dealId={a.id} size="sm" />}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
