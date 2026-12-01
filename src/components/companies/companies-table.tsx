import Link from "next/link";
import { ExternalLink } from "lucide-react";
import type { CompanyRow } from "@/server/services/companies";
import { formatDate } from "@/domain/format";
import { Person } from "../ui";

export function CompaniesTable({ companies, showArchived }: { companies: CompanyRow[]; showArchived?: boolean }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[720px]">
        <thead className="border-b border-slate-100">
          <tr>
            <th className="th">Company</th>
            <th className="th">Industry</th>
            <th className="th">Owner</th>
            <th className="th text-right">Deals you can see</th>
            <th className="th">{showArchived ? "Archived" : "Updated"}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {companies.map((c) => (
            <tr key={c.id} className="hover:bg-slate-50">
              <td className="td">
                <Link href={`/companies/${c.id}`} className="font-medium text-slate-900 hover:text-brand-700">{c.name}</Link>
                {c.website && (
                  <a href={c.website} target="_blank" rel="noopener noreferrer" className="mt-0.5 flex items-center gap-1 text-xs text-slate-500 hover:text-brand-600">
                    {c.website.replace(/^https?:\/\//, "")} <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </td>
              <td className="td">{c.industry}</td>
              <td className="td"><Person name={c.owner.name} size="xs" /></td>
              <td className="td text-right font-medium tabular">{c.visibleDealCount}</td>
              <td className="td text-slate-500">{formatDate(showArchived && c.archivedAt ? c.archivedAt : c.updatedAt)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
