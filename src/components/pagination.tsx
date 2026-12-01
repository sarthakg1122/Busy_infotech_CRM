import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "./ui";

export function Pagination({ page, totalPages, total, pageSize, hrefFor }: { page: number; totalPages: number; total: number; pageSize: number; hrefFor: (page: number) => string }) {
  if (total === 0) return null;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  const pages = Array.from(new Set([1, page - 1, page, page + 1, totalPages])).filter((n) => n >= 1 && n <= totalPages).sort((a, b) => a - b);

  const item = "inline-flex h-8 min-w-8 items-center justify-center rounded-md px-2 text-sm";
  return (
    <div className="flex flex-col items-center justify-between gap-3 border-t border-slate-100 px-4 py-3 sm:flex-row">
      <p className="text-xs text-slate-500">
        Showing <span className="font-medium text-slate-900 tabular">{from}–{to}</span> of <span className="font-medium text-slate-900 tabular">{total}</span> · page {page} of {totalPages}
      </p>
      <nav className="flex items-center gap-1" aria-label="Pagination">
        {page > 1 ? (
          <Link href={hrefFor(page - 1)} className={cn(item, "text-slate-600 hover:bg-slate-100")} aria-label="Previous page"><ChevronLeft className="h-4 w-4" /></Link>
        ) : (
          <span className={cn(item, "text-slate-300")}><ChevronLeft className="h-4 w-4" /></span>
        )}
        {pages.map((n, i) => (
          <span key={n} className="flex items-center">
            {i > 0 && n - pages[i - 1] > 1 && <span className="px-1 text-slate-400">…</span>}
            <Link href={hrefFor(n)} aria-current={n === page ? "page" : undefined} className={cn(item, n === page ? "bg-brand-600 font-semibold text-white" : "text-slate-600 hover:bg-slate-100")}>{n}</Link>
          </span>
        ))}
        {page < totalPages ? (
          <Link href={hrefFor(page + 1)} className={cn(item, "text-slate-600 hover:bg-slate-100")} aria-label="Next page"><ChevronRight className="h-4 w-4" /></Link>
        ) : (
          <span className={cn(item, "text-slate-300")}><ChevronRight className="h-4 w-4" /></span>
        )}
      </nav>
    </div>
  );
}
