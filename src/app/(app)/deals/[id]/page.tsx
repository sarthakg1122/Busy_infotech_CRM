import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AlarmClock, Building2, CalendarDays, ExternalLink } from "lucide-react";
import { requirePageUser } from "@/server/auth/current-user";
import { getDealDetail } from "@/server/services/deals";
import { getTimeline } from "@/server/services/timeline";
import { listActiveReps } from "@/server/services/users";
import { AppError } from "@/server/errors";
import { Badge, Card, CardHeader, PageHeader } from "@/components/ui";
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
          <Link href={`/companies/${deal.company.id}`} className="inline-flex items-center gap-1 hover:text-slate-900">
            <Building2 className="h-3.5 w-3.5" /> {deal.company.name}
            {deal.company.archived && <Badge className="ml-1 py-0 text-[10px]">Archived company</Badge>}
          </Link>
        }
        title={deal.title}
        description={
          <span className="inline-flex flex-wrap items-center gap-2">
            <StageBadge stage={deal.stage} />
            {!deal.isOpen && deal.closedAt && <span>Closed {formatDateTime(deal.closedAt)}</span>}
            {deal.isOverdue && <Badge tone="red"><AlarmClock className="h-3 w-3" /> Overdue since {formatDate(deal.expectedCloseDate)}</Badge>}
          </span>
        }
        actions={<DealToolbar deal={{ id: deal.id, title: deal.title, value: deal.value, expectedCloseDate: deal.expectedCloseDate }} canEdit={deal.permissions.canEdit} canDelete={deal.permissions.canDelete} />}
      />

      {deal.alertActive && (
        <div className="mb-6 flex flex-col gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-rose-800">
            <span className="font-semibold">This deal is past its expected close date</span> ({formatDate(deal.expectedCloseDate)}).{" "}
            {deal.permissions.canDismissAlert
              ? "Move the date, close the deal, or dismiss the alert."
              : `Only the owner (${deal.owner.name}) can dismiss this alert.`}
          </p>
          {deal.permissions.canDismissAlert && <DismissAlertButton dealId={deal.id} />}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader title="Stage" subtitle="Deals move one stage at a time. Moving back needs a reason. Won/Lost are final until a manager reopens." />
            <div className="px-5 py-5">
              <StageTrack stage={deal.stage} previousStage={deal.previousStage} />
              <div className="mt-5">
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
            <CardHeader title="Activity" subtitle="Permanent record. Entries cannot be edited or deleted, by anyone." />
            {deal.permissions.canAddNote && (
              <div className="border-b border-slate-100 px-5 py-4">
                <NoteComposer dealId={deal.id} />
              </div>
            )}
            <Timeline events={events} />
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Deal value" />
            <dl className="divide-y divide-slate-100 text-sm">
              <Row label="Value"><span className="text-base font-semibold tabular">{formatINR(deal.value)}</span></Row>
              <Row label={`Weighted (${deal.probability}%)`}><span className="tabular">{formatINR(deal.weightedValue)}</span></Row>
              <Row label="Expected close">
                <span className={`inline-flex items-center gap-1.5 ${deal.isOverdue ? "font-medium text-rose-600" : ""}`}>
                  <CalendarDays className="h-3.5 w-3.5" /> {formatDate(deal.expectedCloseDate)}
                </span>
              </Row>
              <Row label="Created">{formatDateTime(deal.createdAt)}</Row>
              <Row label="Last updated">{formatDateTime(deal.updatedAt)}</Row>
            </dl>
          </Card>

          <OwnerPanel dealId={deal.id} owner={deal.owner} canReassign={deal.permissions.canReassign} reps={reps} />
          <CollaboratorsPanel dealId={deal.id} ownerId={deal.owner.id} collaborators={deal.collaborators} canManage={deal.permissions.canManageCollaborators} reps={reps} />

          <Card>
            <CardHeader title="Company" />
            <div className="space-y-1 px-5 py-4 text-sm">
              <Link href={`/companies/${deal.company.id}`} className="font-medium text-slate-900 hover:text-brand-700">{deal.company.name}</Link>
              <div className="text-slate-500">{deal.company.industry}</div>
              {deal.company.website && (
                <a href={deal.company.website} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-brand-600 hover:underline">
                  {deal.company.website.replace(/^https?:\/\//, "")} <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 px-5 py-3">
      <dt className="text-slate-500">{label}</dt>
      <dd className="text-right text-slate-900">{children}</dd>
    </div>
  );
}
