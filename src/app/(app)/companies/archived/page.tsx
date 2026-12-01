import type { Metadata } from "next";
import { Archive } from "lucide-react";
import { requirePageUser } from "@/server/auth/current-user";
import { listCompanies } from "@/server/services/companies";
import { Card, EmptyState, ErrorBanner, PageHeader } from "@/components/ui";
import { CompaniesTable } from "@/components/companies/companies-table";
import { Pagination } from "@/components/pagination";
import { AppError } from "@/server/errors";

export const metadata: Metadata = { title: "Archived companies" };

export default async function ArchivedCompaniesPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const user = await requirePageUser();
  const page = Math.max(1, Number((await searchParams).page) || 1);
  let result;
  try {
    result = await listCompanies(user, { archived: "true", page });
  } catch (e) {
    if (e instanceof AppError && e.status === 403) {
      return (<><PageHeader title="Archived companies" /><ErrorBanner message={e.message} /></>);
    }
    throw e;
  }
  return (
    <>
      <PageHeader title="Archived companies" description="Hidden from everyday lists. Their deals and history are untouched; restore a company from its page." />
      <Card>
        {result.items.length === 0 ? (
          <EmptyState icon={<Archive className="h-5 w-5" />} title="Nothing archived" description="Archived companies will appear here." />
        ) : (
          <CompaniesTable companies={result.items} showArchived />
        )}
        <Pagination page={result.page} totalPages={result.totalPages} total={result.total} pageSize={result.pageSize} hrefFor={(p) => `/companies/archived?page=${p}`} />
      </Card>
    </>
  );
}
