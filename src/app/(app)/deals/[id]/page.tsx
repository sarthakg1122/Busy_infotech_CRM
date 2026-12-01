import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AlarmClock, ChevronRight, ExternalLink } from "lucide-react";
import { requirePageUser } from "@/server/auth/current-user";
import { getDealDetail } from "@/server/services/deals";
import { getTimeline } from "@/server/services/timeline";
import { listActiveReps } from "@/server/services/users";
import { AppError } from "@/server/errors";
import { Badge, Card, CardHeader, PageHeader, PropertyRow } from "@/components/ui";
import { StageBadge } from "@/components/stage-badge";
import { StageTrack } from "@/components/deals/stage-track";
import { StageActions } from "@/components/deals/stage-actions";
import { DealToolbar } from "@/components/deals/deal-toolbar";
import { OwnerPanel } from "@/components/deals/owner-panel";
import { CollaboratorsPanel } from "@/components/deals/collaborators-panel";
import { Timeline } from "@/components/deals/timeline";
import { NoteComposer } from "@/components/deals/note-composer";
import { DismissAlertButton } from "@/components/deals/dismiss-alert-button";
import { formatDate, formatDateTime, formatINR } from "@/domain/format";

export const metadata: Metadata = { title: "Deal" };

export default async function DealPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requirePageUser();
  let deal;
  try {
    deal = await getDealDetail(user, id);
  } catch (e) {
    if (e instanceof AppError && e.status === 404) notFound();
    throw e;
  }
  const [events, reps] = await Promise.all([getTimeline(user, id), listActiveReps(user)]);

  return (
    <>
      <PageHeader
        eyebrow={
          <span className="flex items-center gap-1">
            <Link href="/deals" className="hover:text-slate-900">Deals</Link>
            <ChevronRight className="h-3 w-3 text-slate-400" />
            <Link href={`/companies/${deal.company.id}`} className="hover:text-slate-900">{deal.company.name}</Link>
            {deal.company.archived && <Badge className="ml-1 h-4 px-1.5 text-[10px]">Archived company</Badge>}
          </span>
        }
        title={deal.title}
        description={
          <span className="inline-flex flex-wrap items-center gap-2">
            <StageBadge stage={deal.stage} />
            <span className="font-medium text-slate-700 tabular">{formatINR(deal.value, { paise: false })}</span>
            <span className="text-slate-300">·</span>
            <span>Owned by {deal.owner.name}</span>
            {deal.isOverdue && <Badge tone="red"><AlarmClock className="h-3 w-3" /> Overdue</Badge>}
          </span>
        }
        actions={<DealToolbar deal={{ id: deal.id, title: deal.title, value: deal.value, expectedCloseDate: deal.expectedCloseDate }} canEdit={deal.permissions.canEdit} canDelete={deal.permissions.canDelete} />}
      />

      {deal.alertActive && (
        <div className="mb-6 flex flex-col gap-3 rounded-xl border border-rose-200 bg-rose-50/70 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-start gap-2 text-[13px] text-rose-800">
            <AlarmClock className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              <span className="font-semibold">Past its expected close date ({formatDate(deal.expectedCloseDate)}).</span>{" "}
              {deal.permissions.canDismissAlert
                ? "Move the date, close the deal, or dismiss this alert. If you change the date and it passes again, the alert comes back."
                : `Only the owner (${deal.owner.name}) can dismiss this alert.`}
            </span>
          </p>
          {deal.permissions.canDismissAlert && <DismissAlertButton dealId={deal.id} />}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader title="Deal stage" subtitle="Where this deal is in the sales process." />
            <div className="space-y-6 px-5 pt-2 pb-5">
              <StageTrack stage={deal.stage} previousStage={deal.previousStage} />
              <div className="border-t border-slate-100 pt-5">
                <StageActions
                  dealId={deal.id}
                  stage={deal.stage}
                  previousStage={deal.previousStage}
                  moves={deal.moves}
                  canChangeStage={deal.permissions.canChangeStage}
                  canReopen={deal.permissions.canReopen}
                />
              </div>
            </div>
          </Card>

          <Card>
            <CardHeader title="Activity" subtitle="Everything that happened to this deal. This history is permanent: nobody, including managers, can edit or delete it." />
            {deal.permissions.canAddNote && (
              <div className="border-y border-slate-100 bg-slate-50/50 px-5 py-4">
                <NoteComposer dealId={deal.id} />
              </div>
            )}
            <Timeline events={events} />
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Details" />
            <dl className="pb-2">
              <PropertyRow label="Value"><span className="font-semibold tabular">{formatINR(deal.value)}</span></PropertyRow>
              <PropertyRow label="Chance of winning"><span className="tabular">{deal.probability}%</span> <span className="text-slate-400">({deal.isOpen ? "from its stage" : deal.stage === "WON" ? "won" : "lost"})</span></PropertyRow>
              <PropertyRow label="Weighted value">
                <span className="tabular">{formatINR(deal.weightedValue)}</span>
              </PropertyRow>
              <PropertyRow label="Expected close">
                <span className={deal.isOverdue ? "font-medium text-rose-600" : ""}>{formatDate(deal.expectedCloseDate)}</span>
              </PropertyRow>
              <PropertyRow label="Company">
                <Link href={`/companies/${deal.company.id}`} className="font-medium hover:text-brand-700">{deal.company.name}</Link>
                <div className="text-xs text-slate-500">{deal.company.industry}</div>
              </PropertyRow>
              {deal.company.website && (
                <PropertyRow label="Website">
                  <a href={deal.company.website} target="_blank" rel="noopener noreferrer" className="inline-flex max-w-full items-center gap-1 truncate text-brand-600 hover:underline">
                    <span className="truncate">{deal.company.website.replace(/^https?:\/\//, "")}</span> <ExternalLink className="h-3 w-3 shrink-0" />
                  </a>
                </PropertyRow>
              )}
              <PropertyRow label="Created"><span className="text-slate-600">{formatDateTime(deal.createdAt)}</span></PropertyRow>
              <PropertyRow label="Last updated"><span className="text-slate-600">{formatDateTime(deal.updatedAt)}</span></PropertyRow>
            </dl>
          </Card>

          <OwnerPanel dealId={deal.id} owner={deal.owner} canReassign={deal.permissions.canReassign} reps={reps} />
          <CollaboratorsPanel dealId={deal.id} ownerId={deal.owner.id} collaborators={deal.collaborators} canManage={deal.permissions.canManageCollaborators} reps={reps} />
        </div>
      </div>
    </>
  );
}
