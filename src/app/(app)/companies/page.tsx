import type { Metadata } from "next";
import { Building2, Plus, Search } from "lucide-react";
import { requirePageUser } from "@/server/auth/current-user";
import { listCompanies } from "@/server/services/companies";
import { Card, EmptyState, LinkButton, PageHeader } from "@/components/ui";
import { CompaniesTable } from "@/components/companies/companies-table";
import { Pagination } from "@/components/pagination";

export const metadata: Metadata = { title: "Companies" };

export default async function CompaniesPage({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  const user = await requirePageUser();
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const result = await listCompanies(user, { q: sp.q ?? "", page });
  const href = (p: number) => `/companies?${new URLSearchParams({ ...(sp.q ? { q: sp.q } : {}), page: String(p) })}`;

  return (
    <>
      <PageHeader
        title="Companies"
        description={user.role === "MANAGER" ? "The customers and prospects the team sells to. One company can have many deals." : "Companies you own, and companies where you work on a deal. One company can have many deals."}
        actions={<LinkButton href="/companies/new" variant="primary"><Plus className="h-4 w-4" /> New company</LinkButton>}
      />
      <Card>
        <form className="flex gap-2 p-4" action="/companies">
          <div className="relative flex-1 sm:max-w-sm">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input name="q" defaultValue={sp.q} placeholder="Search companies…" className="input pl-9" aria-label="Search companies" />
          </div>
        </form>
        {result.items.length === 0 ? (
          <div className="border-t border-slate-100">
            <EmptyState icon={<Building2 className="h-5 w-5" />} title={sp.q ? "No companies match" : "No companies yet"} description={sp.q ? "Try another name." : "Add a company, then create deals inside it."} />
          </div>
        ) : (
          <div className="border-t border-slate-100"><CompaniesTable companies={result.items} /></div>
        )}
        <Pagination page={result.page} totalPages={result.totalPages} total={result.total} pageSize={result.pageSize} hrefFor={href} />
      </Card>
    </>
  );
}
