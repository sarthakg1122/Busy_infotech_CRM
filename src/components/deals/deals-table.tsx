"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CheckCircle2, X, XCircle } from "lucide-react";
import type { Stage } from "@/domain/stages";
import { formatDate, formatINR } from "@/domain/format";
import { StageBadge } from "../stage-badge";
import { Badge, Button, cn } from "../ui";
import { api } from "../api-client";

type Deal = {
  id: string;
  title: string;
  value: string;
  weightedValue: string;
  probability: number;
  stage: Stage;
  isOpen: boolean;
  expectedCloseDate: string;
  updatedAt: string;
  owner: { id: string; name: string };
  company: { id: string; name: string; archived: boolean };
  involvement: "owner" | "collaborator" | "manager";
};

type BulkResponse = {
  succeeded: number;
  rejected: number;
  results: { dealId: string; title: string | null; status: "succeeded" | "rejected"; message: string }[];
};

export function DealsTable({
  deals,
  isManager,
  reps,
  headers,
}: {
  deals: Deal[];
  isManager: boolean;
  reps: { id: string; name: string }[];
  headers: { value: React.ReactNode; expectedCloseDate: React.ReactNode; updatedAt: React.ReactNode };
}) {
  const router = useRouter();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [ownerId, setOwnerId] = useState("");
  const [outcome, setOutcome] = useState<"" | "WON" | "LOST">("");
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState<(BulkResponse & { action: string }) | null>(null);
  const [error, setError] = useState<string | null>(null);

  const allChecked = deals.length > 0 && deals.every((d) => selected.has(d.id));
  const toggle = (id: string) => setSelected((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const toggleAll = () => setSelected(allChecked ? new Set() : new Set(deals.map((d) => d.id)));
  const selectedDeals = deals.filter((d) => selected.has(d.id));
  const hasNegotiation = selectedDeals.some((d) => d.stage === "NEGOTIATION");
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());

  async function run(action: "reassign" | "advance") {
    setError(null);
    if (action === "reassign" && !ownerId) return setError("Choose who the selected deals should be reassigned to.");
    const owner = reps.find((r) => r.id === ownerId)?.name;
    const prompt =
      action === "reassign"
        ? `Reassign ${selected.size} deal(s) to ${owner}?`
        : `Advance ${selected.size} deal(s) one stage?${hasNegotiation ? (outcome ? ` Negotiation deals will be marked ${outcome === "WON" ? "Won" : "Lost"}.` : " Negotiation deals have no outcome selected and will be rejected.") : ""}`;
    if (!window.confirm(prompt)) return;

    setBusy(true);
    try {
      const body = action === "reassign" ? { dealIds: [...selected], ownerId } : { dealIds: [...selected], negotiationOutcome: outcome || null };
      const res = await api<BulkResponse>(`/api/deals/bulk/${action}`, { body });
      setReport({ ...res, action: action === "reassign" ? `Reassign to ${owner}` : "Advance one stage" });
      setSelected(new Set());
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="border-t border-slate-100">
      {isManager && selected.size > 0 && (
        <div className="flex flex-col gap-3 border-b border-brand-100 bg-brand-50/60 px-4 py-3 lg:flex-row lg:items-center">
          <span className="text-sm font-medium text-brand-700">{selected.size} selected</span>
          <div className="flex flex-wrap items-center gap-2">
            <select value={ownerId} onChange={(e) => setOwnerId(e.target.value)} className="input w-44 py-1.5" aria-label="New owner">
              <option value="">New owner…</option>
              {reps.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
            </select>
            <Button size="sm" variant="primary" disabled={busy} onClick={() => run("reassign")}>Reassign</Button>
          </div>
          <div className="hidden h-6 w-px bg-brand-100 lg:block" />
          <div className="flex flex-wrap items-center gap-2">
            {hasNegotiation && (
              <select value={outcome} onChange={(e) => setOutcome(e.target.value as "" | "WON" | "LOST")} className="input w-56 py-1.5" aria-label="Outcome for Negotiation deals">
                <option value="">Negotiation outcome: not set</option>
                <option value="WON">Negotiation → Won</option>
                <option value="LOST">Negotiation → Lost</option>
              </select>
            )}
            <Button size="sm" variant="primary" disabled={busy} onClick={() => run("advance")}>Advance stage</Button>
          </div>
          <Button size="sm" variant="ghost" className="lg:ml-auto" onClick={() => setSelected(new Set())}>Clear</Button>
        </div>
      )}
      {error && <div className="border-b border-rose-100 bg-rose-50 px-4 py-2 text-sm text-rose-700">{error}</div>}
      {report && <BulkReport report={report} onClose={() => setReport(null)} />}

      <div className="overflow-x-auto">
        <table className="w-full min-w-[880px]">
          <thead className="border-b border-slate-100 bg-slate-50/60">
            <tr>
              {isManager && (
                <th className="w-10 px-4">
                  <input type="checkbox" checked={allChecked} onChange={toggleAll} aria-label="Select all on this page" className="h-4 w-4 rounded border-slate-300" />
                </th>
              )}
              <th className="th">Deal</th>
              <th className="th">Stage</th>
              <th className="th">Owner</th>
              <th className="th text-right">{headers.value}</th>
              <th className="th text-right">Weighted</th>
              <th className="th">{headers.expectedCloseDate}</th>
              <th className="th">{headers.updatedAt}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {deals.map((d) => {
              const overdue = d.isOpen && d.expectedCloseDate < today;
              return (
                <tr key={d.id} className={cn("hover:bg-slate-50", selected.has(d.id) && "bg-brand-50/40")}>
                  {isManager && (
                    <td className="px-4">
                      <input type="checkbox" checked={selected.has(d.id)} onChange={() => toggle(d.id)} aria-label={`Select ${d.title}`} className="h-4 w-4 rounded border-slate-300" />
                    </td>
                  )}
                  <td className="td max-w-xs">
                    <Link href={`/deals/${d.id}`} className="block truncate font-medium text-slate-900 hover:text-brand-700">{d.title}</Link>
                    <div className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-slate-500">
                      <Link href={`/companies/${d.company.id}`} className="hover:text-slate-800">{d.company.name}</Link>
                      {d.company.archived && <Badge className="py-0 text-[10px]">Archived</Badge>}
                      {d.involvement === "collaborator" && <Badge tone="violet" className="py-0 text-[10px]">Collaborator</Badge>}
                    </div>
                  </td>
                  <td className="td"><StageBadge stage={d.stage} /></td>
                  <td className="td whitespace-nowrap">{d.owner.name}</td>
                  <td className="td text-right font-medium whitespace-nowrap text-slate-900 tabular">{formatINR(d.value, { paise: false })}</td>
                  <td className="td text-right whitespace-nowrap tabular text-slate-500">
                    {formatINR(d.weightedValue, { paise: false })}
                    <div className="text-[11px] text-slate-400">{d.probability}%</div>
                  </td>
                  <td className="td whitespace-nowrap">
                    <span className={overdue ? "font-medium text-rose-600" : ""}>{formatDate(d.expectedCloseDate)}</span>
                    {overdue && <div className="text-[11px] text-rose-500">Overdue</div>}
                  </td>
                  <td className="td whitespace-nowrap text-slate-500">{formatDate(d.updatedAt)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function BulkReport({ report, onClose }: { report: BulkResponse & { action: string }; onClose: () => void }) {
  return (
    <div className="border-b border-slate-200 bg-white px-4 py-4">
      <div className="mb-3 flex items-start justify-between">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">{report.action}: results</h3>
          <p className="text-xs text-slate-500">
            <span className="font-medium text-emerald-700">{report.succeeded} succeeded</span> ·{" "}
            <span className={cn("font-medium", report.rejected ? "text-rose-700" : "text-slate-500")}>{report.rejected} rejected</span>. Successful changes were kept even where others were rejected.
          </p>
        </div>
        <button onClick={onClose} className="rounded p-1 text-slate-400 hover:bg-slate-100" aria-label="Dismiss results"><X className="h-4 w-4" /></button>
      </div>
      <ul className="max-h-64 divide-y divide-slate-100 overflow-auto rounded-lg border border-slate-200">
        {report.results.map((r) => (
          <li key={r.dealId} className="flex items-start gap-2.5 px-3 py-2 text-sm">
            {r.status === "succeeded" ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /> : <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />}
            <div className="min-w-0">
              <Link href={`/deals/${r.dealId}`} className="font-medium text-slate-900 hover:text-brand-700">{r.title ?? "Unknown deal"}</Link>
              <div className={cn("text-xs", r.status === "succeeded" ? "text-slate-500" : "text-rose-700")}>{r.message}</div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
