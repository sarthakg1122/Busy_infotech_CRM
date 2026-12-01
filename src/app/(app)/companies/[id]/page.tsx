import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Archive, ExternalLink, Handshake, Pencil, Plus } from "lucide-react";
import { requirePageUser } from "@/server/auth/current-user";
import { getCompany } from "@/server/services/companies";
import { AppError } from "@/server/errors";
import { Badge, Card, CardHeader, EmptyState, LinkButton, PageHeader, Person } from "@/components/ui";
import { StageBadge } from "@/components/stage-badge";
import { ArchiveButton } from "@/components/companies/archive-button";
import { formatDate, formatINR } from "@/domain/format";

export const metadata: Metadata = { title: "Company" };

export default async function CompanyPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requirePageUser();
  let c;
  try {
    c = await getCompany(user, id);
  } catch (e) {
    if (e instanceof AppError && e.status === 404) notFound();
    throw e;
  }
  const archived = c.archivedAt !== null;

  return (
    <>
      <PageHeader
        eyebrow={<Link href="/companies" className="hover:text-slate-900">Companies</Link>}
        title={c.name}
        description={
          <span className="inline-flex flex-wrap items-center gap-2">
            <span>{c.industry}</span>
            <span className="text-slate-300">·</span>
            <span>Owned by {c.owner.name}</span>
            {c.website && (
              <>
                <span className="text-slate-300">·</span>
                <a href={c.website} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-brand-600 hover:underline">
                  {c.website.replace(/^https?:\/\//, "")} <ExternalLink className="h-3 w-3" />
                </a>
              </>
            )}
            {archived && <Badge tone="amber"><Archive className="h-3 w-3" /> Archived {formatDate(c.archivedAt!)}</Badge>}
          </span>
        }
        actions={
          <>
            {c.permissions.canArchive && <ArchiveButton companyId={c.id} archived={archived} />}
            {c.permissions.canEdit && <LinkButton href={`/companies/${c.id}/edit`}><Pencil className="h-4 w-4" /> Edit</LinkButton>}
            {c.permissions.canAddDeal && <LinkButton href={`/deals/new?companyId=${c.id}`} variant="primary"><Plus className="h-4 w-4" /> New deal</LinkButton>}
          </>
        }
      />
      {archived && (
        <div className="mb-6 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-[13px] text-amber-900">
          This company is archived: it is hidden from company lists and no new deals can be added. Its deals below are kept and still count in the pipeline.
        </div>
      )}
      <Card>
        <CardHeader
          title="Deals"
          subtitle={user.role === "MANAGER" ? "Every deal at this company" : "Deals at this company that you own or collaborate on"}
        />
        {c.deals.length === 0 ? (
          <EmptyState icon={<Handshake className="h-5 w-5" />} title="No deals yet" description={c.permissions.canAddDeal ? "Create the first deal for this company." : undefined} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px]">
              <thead className="border-b border-slate-100">
                <tr>
                  <th className="th">Deal</th>
                  <th className="th">Stage</th>
                  <th className="th">Owner</th>
                  <th className="th text-right">Value</th>
                  <th className="th">Close date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {c.deals.map((d) => (
                  <tr key={d.id} className="hover:bg-slate-50">
                    <td className="td"><Link href={`/deals/${d.id}`} className="font-medium text-slate-900 hover:text-brand-700">{d.title}</Link></td>
                    <td className="td"><StageBadge stage={d.stage} /></td>
                    <td className="td"><Person name={d.owner.name} size="xs" /></td>
                    <td className="td text-right font-medium tabular">{formatINR(d.value, { paise: false })}</td>
                    <td className="td">{formatDate(d.expectedCloseDate)}</td>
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
