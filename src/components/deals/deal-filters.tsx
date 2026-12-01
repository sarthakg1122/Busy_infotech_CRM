"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef } from "react";
import { Search, X } from "lucide-react";
import { STAGES, STAGE_LABEL } from "@/domain/stages";
import { cn } from "../ui";
import { StageDot } from "../stage-badge";

type Option = { id: string; name: string };
type Params = { q: string; companyId?: string; ownerId?: string; stage?: string; involvement?: string; openOnly: boolean; sort: string; dir: string; pageSize: number };

/**
 * Every filter lives in the URL; the server page does the actual searching.
 * Stage is a row of tabs (easier to scan than a dropdown); the rest are compact selects.
 */
export function DealFilters({ params, companies, owners, isManager }: { params: Params; companies: Option[]; owners: Option[]; isManager: boolean }) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);

  const qsFrom = (patch: Record<string, string | undefined>) => {
    const qs = new URLSearchParams();
    const base: Record<string, string | undefined> = {
      q: params.q || undefined,
      companyId: params.companyId,
      ownerId: params.ownerId,
      stage: params.stage,
      involvement: params.involvement,
      openOnly: params.openOnly ? "true" : undefined,
      sort: params.sort,
      dir: params.dir,
      pageSize: String(params.pageSize),
    };
    for (const [k, v] of Object.entries({ ...base, ...patch })) if (v) qs.set(k, v);
    return `/deals?${qs.toString()}`;
  };

  function submit() {
    const form = new FormData(formRef.current!);
    const patch: Record<string, string | undefined> = {};
    for (const k of ["q", "companyId", "ownerId", "involvement", "openOnly"]) {
      const v = form.get(k);
      patch[k] = typeof v === "string" && v !== "" && !(k === "openOnly" && v === "false") ? v : undefined;
    }
    router.push(qsFrom(patch));
  }

  const tabs: Array<{ key?: string; label: string }> = [{ label: "All" }, ...STAGES.map((s) => ({ key: s, label: STAGE_LABEL[s] }))];
  const hasFilters = Boolean(params.q || params.companyId || params.ownerId || params.stage || params.involvement || params.openOnly);

  return (
    <div>
      <nav className="-mb-px flex gap-1 overflow-x-auto border-b border-slate-100 px-3" aria-label="Filter by stage">
        {tabs.map((t) => {
          const active = (params.stage ?? undefined) === t.key;
          return (
            <Link
              key={t.label}
              href={qsFrom({ stage: t.key })}
              className={cn(
                "flex h-10 shrink-0 items-center gap-1.5 border-b-2 px-2.5 text-[13px] font-medium transition-colors",
                active ? "border-brand-600 text-slate-900" : "border-transparent text-slate-500 hover:text-slate-800",
              )}
            >
              {t.key && <StageDot stage={t.key as (typeof STAGES)[number]} className="h-1.5 w-1.5" />}
              {t.label}
            </Link>
          );
        })}
      </nav>
      <form
        ref={formRef}
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        className="flex flex-col gap-2 p-3 lg:flex-row lg:items-center"
      >
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input name="q" defaultValue={params.q} placeholder="Search by deal title or company name, then press Enter" className="input pl-9" aria-label="Search deals" />
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:flex">
          <select name="companyId" defaultValue={params.companyId ?? ""} onChange={submit} className="input lg:w-44" aria-label="Company">
            <option value="">Any company</option>
            {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <select name="ownerId" defaultValue={params.ownerId ?? ""} onChange={submit} className="input lg:w-40" aria-label="Owner">
            <option value="">Any owner</option>
            {owners.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
          </select>
          {isManager ? (
            <select name="openOnly" defaultValue={params.openOnly ? "true" : "false"} onChange={submit} className="input lg:w-36" aria-label="Open or all">
              <option value="false">All statuses</option>
              <option value="true">Open only</option>
            </select>
          ) : (
            <select name="involvement" defaultValue={params.involvement ?? ""} onChange={submit} className="input lg:w-40" aria-label="My role on the deal">
              <option value="">Owner or collaborator</option>
              <option value="owner">I own it</option>
              <option value="collaborator">I collaborate</option>
            </select>
          )}
        </div>
        {hasFilters && (
          <Link href="/deals" className="inline-flex h-9 items-center gap-1 rounded-lg px-2 text-[13px] text-slate-500 hover:bg-slate-100 hover:text-slate-900">
            <X className="h-3.5 w-3.5" /> Clear
          </Link>
        )}
      </form>
    </div>
  );
}
