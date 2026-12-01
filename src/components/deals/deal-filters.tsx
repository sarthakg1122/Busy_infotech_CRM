"use client";

import { useRouter } from "next/navigation";
import { useRef } from "react";
import { Search } from "lucide-react";
import { STAGES, STAGE_LABEL } from "@/domain/stages";
import { Button } from "../ui";

type Option = { id: string; name: string };
type Params = { q: string; companyId?: string; ownerId?: string; stage?: string; involvement?: string; openOnly: boolean; sort: string; dir: string; pageSize: number };

/**
 * A plain GET form: every filter ends up in the URL, and the server page does
 * the actual searching. Selects submit immediately; the search box on Enter.
 */
export function DealFilters({ params, companies, owners, isManager }: { params: Params; companies: Option[]; owners: Option[]; isManager: boolean }) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);

  function submit() {
    const form = new FormData(formRef.current!);
    const qs = new URLSearchParams();
    for (const [k, v] of form.entries()) if (typeof v === "string" && v !== "" && !(k === "openOnly" && v === "false")) qs.set(k, v);
    router.push(`/deals?${qs.toString()}`);
  }

  return (
    <form
      ref={formRef}
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-12"
    >
      <input type="hidden" name="sort" value={params.sort} />
      <input type="hidden" name="dir" value={params.dir} />
      <input type="hidden" name="pageSize" value={params.pageSize} />
      <div className="relative sm:col-span-2 lg:col-span-4">
        <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input name="q" defaultValue={params.q} placeholder="Search deal title or company…" className="input pl-9" aria-label="Search deals" />
      </div>
      <select name="companyId" defaultValue={params.companyId ?? ""} onChange={submit} className="input lg:col-span-2" aria-label="Company">
        <option value="">All companies</option>
        {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
      </select>
      <select name="stage" defaultValue={params.stage ?? ""} onChange={submit} className="input lg:col-span-2" aria-label="Stage">
        <option value="">All stages</option>
        {STAGES.map((s) => <option key={s} value={s}>{STAGE_LABEL[s]}</option>)}
      </select>
      <select name="ownerId" defaultValue={params.ownerId ?? ""} onChange={submit} className="input lg:col-span-2" aria-label="Owner">
        <option value="">All owners</option>
        {owners.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
      </select>
      {isManager ? (
        <select name="openOnly" defaultValue={params.openOnly ? "true" : "false"} onChange={submit} className="input lg:col-span-1" aria-label="Open or all">
          <option value="false">All</option>
          <option value="true">Open</option>
        </select>
      ) : (
        <select name="involvement" defaultValue={params.involvement ?? ""} onChange={submit} className="input lg:col-span-1" aria-label="My role on the deal">
          <option value="">Any role</option>
          <option value="owner">Owner</option>
          <option value="collaborator">Collaborator</option>
        </select>
      )}
      <Button type="submit" variant="secondary" className="lg:col-span-1">Search</Button>
    </form>
  );
}
