import type { Metadata } from "next";
import Link from "next/link";
import { ArrowDown, ArrowUp, ArrowUpDown, Download, Plus, SearchX } from "lucide-react";
import { requirePageUser } from "@/server/auth/current-user";
import { dealFilterOptions, listDeals, type DealListParams } from "@/server/services/deals";
import { listActiveReps } from "@/server/services/users";
import { AppError } from "@/server/errors";
import { Card, EmptyState, ErrorBanner, LinkButton, PageHeader, buttonClass } from "@/components/ui";
import { DealFilters } from "@/components/deals/deal-filters";
import { DealsTable } from "@/components/deals/deals-table";
import { Pagination } from "@/components/pagination";

export const metadata: Metadata = { title: "Deals" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function DealsPage({ searchParams }: { searchParams: SearchParams }) {
  const user = await requirePageUser();
  const raw = Object.fromEntries(Object.entries(await searchParams).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v]).filter(([, v]) => v !== undefined));

  let result: Awaited<ReturnType<typeof listDeals>> | null = null;
  let error: string | null = null;
  try {
    result = await listDeals(user, raw);
  } catch (e) {
    if (!(e instanceof AppError)) throw e;
    error = `Some filters were invalid and were ignored: ${e.message}`;
    result = await listDeals(user, {});
  }
  const [options, reps] = await Promise.all([dealFilterOptions(user), user.role === "MANAGER" ? listActiveReps(user) : Promise.resolve([])]);
  const p = result.params;
  const isManager = user.role === "MANAGER";

  const hrefWith = (patch: Partial<Record<keyof DealListParams, string | number | undefined>>) => {
    const qs = new URLSearchParams();
    const merged: Record<string, unknown> = { ...raw, ...patch };
    for (const [k, v] of Object.entries(merged)) if (v !== undefined && v !== "" && v !== null) qs.set(k, String(v));
    return `/deals?${qs.toString()}`;
  };
  const sortHeader = (field: DealListParams["sort"], label: string, align: "left" | "right" = "left") => {
    const active = p.sort === field;
    const nextDir = active && p.dir === "desc" ? "asc" : "desc";
    const Icon = !active ? ArrowUpDown : p.dir === "desc" ? ArrowDown : ArrowUp;
    return (
      <Link href={hrefWith({ sort: field, dir: nextDir, page: 1 })} className={`inline-flex items-center gap-1 hover:text-slate-900 ${active ? "text-slate-900" : ""} ${align === "right" ? "flex-row-reverse" : ""}`}>
        {label} <Icon className="h-3 w-3" />
      </Link>
    );
  };

  return (
    <>
      <PageHeader
        title={isManager ? "All deals" : "My deals"}
        description={isManager ? "Every deal across every company. Tick deals to reassign or advance them in bulk." : "Every deal you own or collaborate on, across all your companies."}
        actions={
          <>
            <a href="/api/deals/export" className={buttonClass("secondary")} title="Every open deal you can see, with weighted value">
              <Download className="h-4 w-4" /> Export CSV
            </a>
            <LinkButton href="/deals/new" variant="primary">
              <Plus className="h-4 w-4" /> New deal
            </LinkButton>
          </>
        }
      />
      {error && <div className="mb-4"><ErrorBanner message={error} /></div>}

      <Card>
        <DealFilters params={p} companies={options.companies} owners={options.owners} isManager={isManager} />
        <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/50 px-4 py-2 text-xs text-slate-500">
          <span>
            <span className="font-semibold text-slate-900 tabular">{result.total}</span> {result.total === 1 ? "deal" : "deals"}
          </span>
          <span className="hidden sm:inline">Click a column header to sort · searched and paged on the server</span>
        </div>
        {result.items.length === 0 ? (
          <div className="border-t border-slate-100">
            <EmptyState
              icon={<SearchX className="h-5 w-5" />}
              title="No deals match"
              description={p.q || p.stage || p.companyId || p.ownerId ? "Try a different search or clear the filters." : "Create the first deal to get the pipeline going."}
              action={<LinkButton href="/deals">Clear filters</LinkButton>}
            />
          </div>
        ) : (
          <DealsTable
            deals={result.items}
            isManager={isManager}
            reps={reps}
            headers={{ value: sortHeader("value", "Value", "right"), expectedCloseDate: sortHeader("expectedCloseDate", "Close date"), updatedAt: sortHeader("updatedAt", "Updated") }}
          />
        )}
        <Pagination page={result.page} totalPages={result.totalPages} total={result.total} pageSize={result.pageSize} hrefFor={(page) => hrefWith({ page })} />
      </Card>
    </>
  );
}
