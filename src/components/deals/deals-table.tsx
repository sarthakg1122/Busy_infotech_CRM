"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowRight, CheckCircle2, UserRoundCog, X, XCircle } from "lucide-react";
import type { Stage } from "@/domain/stages";
import { formatDate, formatINR } from "@/domain/format";
import { StageBadge } from "../stage-badge";
import { Badge, Button, Person, cn } from "../ui";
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
  const hasNegotiation = deals.some((d) => selected.has(d.id) && d.stage === "NEGOTIATION");
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());

  async function run(action: "reassign" | "advance") {
    setError(null);
    if (action === "reassign" && !ownerId) return setError("Choose who the selected deals should be reassigned to.");
    const owner = reps.find((r) => r.id === ownerId)?.name;
    const prompt =
      action === "reassign"
        ? `Reassign ${selected.size} deal(s) to ${owner}?`
        : `Move ${selected.size} deal(s) forward one stage?${hasNegotiation ? (outcome ? ` Negotiation deals will be marked ${outcome === "WON" ? "Won" : "Lost"}.` : " Negotiation deals have no outcome selected and will be rejected.") : ""}`;
    if (!window.confirm(prompt)) return;

    setBusy(true);
    try {
      const body = action === "reassign" ? { dealIds: [...selected], ownerId } : { dealIds: [...selected], negotiationOutcome: outcome || null };
      const res = await api<BulkResponse>(`/api/deals/bulk/${action}`, { body });
      setReport({ ...res, action: action === "reassign" ? `Reassign to ${owner}` : "Move forward one stage" });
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
      {report && <BulkReport report={report} onClose={() => setReport(null)} />}

      <div className="overflow-x-auto">
        <table className="w-full min-w-[900px]">
          <thead className="border-b border-slate-100">
            <tr>
              {isManager && (
                <th className="w-10 pl-4">
                  <input type="checkbox" checked={allChecked} onChange={toggleAll} aria-label="Select all on this page" className="h-4 w-4 rounded border-slate-300 accent-brand-600" />
                </th>
              )}
              <th className="th">Deal</th>
              <th className="th">Stage</th>
              <th className="th text-right">{headers.value}</th>
              <th className="th text-right">Weighted</th>
              <th className="th">Owner</th>
              <th className="th">{headers.expectedCloseDate}</th>
              <th className="th">{headers.updatedAt}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {deals.map((d) => {
              const overdue = d.isOpen && d.expectedCloseDate < today;
              const isSelected = selected.has(d.id);
              return (
                <tr
                  key={d.id}
                  onClick={(e) => {
                    // Whole row opens the deal, except when clicking a link or checkbox inside it.
                    if ((e.target as HTMLElement).closest("a,input,button")) return;
                    router.push(`/deals/${d.id}`);
                  }}
                  className={cn("cursor-pointer transition-colors hover:bg-slate-50/80", isSelected && "bg-brand-50/50 hover:bg-brand-50/70")}
                >
                  {isManager && (
                    <td className="pl-4">
                      <input type="checkbox" checked={isSelected} onChange={() => toggle(d.id)} aria-label={`Select ${d.title}`} className="h-4 w-4 rounded border-slate-300 accent-brand-600" />
                    </td>
                  )}
                  <td className="td max-w-[18rem]">
                    <Link href={`/deals/${d.id}`} className="block truncate font-medium text-slate-900 hover:text-brand-700">{d.title}</Link>
                    <div className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-slate-500">
                      <Link href={`/companies/${d.company.id}`} className="truncate hover:text-slate-800">{d.company.name}</Link>
                      {d.company.archived && <Badge className="h-4 px-1.5 text-[10px]">Archived</Badge>}
                      {d.involvement === "collaborator" && <Badge tone="violet" className="h-4 px-1.5 text-[10px]">Collaborator</Badge>}
                    </div>
                  </td>
                  <td className="td"><StageBadge stage={d.stage} /></td>
                  <td className="td text-right font-medium whitespace-nowrap text-slate-900 tabular">{formatINR(d.value, { paise: false })}</td>
                  <td className="td text-right whitespace-nowrap tabular text-slate-500">
                    {formatINR(d.weightedValue, { paise: false })}
                    <span className="ml-1 text-[11px] text-slate-400">({d.probability}%)</span>
                  </td>
                  <td className="td max-w-[11rem] whitespace-nowrap"><Person name={d.owner.name} size="xs" /></td>
                  <td className="td whitespace-nowrap tabular">
                    {overdue ? (
                      <span className="inline-flex items-center gap-1.5 font-medium text-rose-600">
                        {formatDate(d.expectedCloseDate)} <Badge tone="red" className="h-[18px] px-1.5 text-[10px]">Overdue</Badge>
                      </span>
                    ) : (
                      formatDate(d.expectedCloseDate)
                    )}
                  </td>
                  <td className="td whitespace-nowrap text-slate-500 tabular">{formatDate(d.updatedAt)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Floating bulk-action bar (managers only). */}
      {isManager && selected.size > 0 && (
        <div className="fixed inset-x-0 bottom-4 z-30 flex justify-center px-4 lg:pl-60">
          <div className="w-full max-w-4xl rounded-xl border border-slate-700 bg-slate-900 p-2.5 text-white shadow-2xl shadow-slate-900/30">
            <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
              <div className="flex items-center gap-2 px-1.5">
                <span className="rounded-md bg-white/10 px-2 py-0.5 text-[13px] font-semibold tabular">{selected.size}</span>
                <span className="text-[13px] text-slate-300">selected</span>
              </div>
              <div className="flex flex-1 flex-wrap items-center gap-2">
                <div className="flex items-center gap-1.5 rounded-lg bg-white/5 p-1">
                  <UserRoundCog className="ml-1 h-4 w-4 text-slate-400" />
                  <select value={ownerId} onChange={(e) => setOwnerId(e.target.value)} className="h-7 rounded-md border-0 bg-transparent px-1 text-[13px] text-white focus:ring-0" aria-label="New owner">
                    <option value="" className="text-slate-900">Reassign to…</option>
                    {reps.map((r) => <option key={r.id} value={r.id} className="text-slate-900">{r.name}</option>)}
                  </select>
                  <Button size="sm" variant="primary" disabled={busy} onClick={() => run("reassign")}>Reassign</Button>
                </div>
                <div className="flex items-center gap-1.5 rounded-lg bg-white/5 p-1">
                  {hasNegotiation && (
                    <select value={outcome} onChange={(e) => setOutcome(e.target.value as "" | "WON" | "LOST")} className="h-7 rounded-md border-0 bg-transparent px-1 text-[13px] text-white focus:ring-0" aria-label="Outcome for Negotiation deals">
                      <option value="" className="text-slate-900">Negotiation → ?</option>
                      <option value="WON" className="text-slate-900">Negotiation → Won</option>
                      <option value="LOST" className="text-slate-900">Negotiation → Lost</option>
                    </select>
                  )}
                  <Button size="sm" variant="primary" disabled={busy} onClick={() => run("advance")}>
                    Move forward one stage <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
              <button onClick={() => { setSelected(new Set()); setError(null); }} className="self-end rounded-md p-1.5 text-slate-400 hover:bg-white/10 hover:text-white lg:self-auto" aria-label="Clear selection">
                <X className="h-4 w-4" />
              </button>
            </div>
            {error && <p className="mt-2 rounded-md bg-rose-500/15 px-2.5 py-1.5 text-[13px] text-rose-200">{error}</p>}
          </div>
        </div>
      )}
    </div>
  );
}

function BulkReport({ report, onClose }: { report: BulkResponse & { action: string }; onClose: () => void }) {
  return (
    <div className="border-b border-slate-100 bg-slate-50/60 px-4 py-4">
      <div className="mb-3 flex items-start justify-between gap-4">
        <div>
          <h3 className="text-[13px] font-semibold text-slate-900">{report.action}: result for each deal</h3>
          <p className="mt-0.5 text-xs text-slate-500">
            <span className="font-medium text-emerald-700">{report.succeeded} done</span> ·{" "}
            <span className={cn("font-medium", report.rejected ? "text-rose-700" : "text-slate-500")}>{report.rejected} not allowed</span>. Deals that were allowed were changed; the others were left as they were, with the reason below.
          </p>
        </div>
        <button onClick={onClose} className="rounded p-1 text-slate-400 hover:bg-slate-200/60" aria-label="Dismiss results"><X className="h-4 w-4" /></button>
      </div>
      <ul className="max-h-64 divide-y divide-slate-100 overflow-auto rounded-lg border border-slate-200 bg-white">
        {report.results.map((r) => (
          <li key={r.dealId} className="flex items-start gap-2.5 px-3 py-2">
            {r.status === "succeeded" ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /> : <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />}
            <div className="min-w-0 text-[13px]">
              <Link href={`/deals/${r.dealId}`} className="font-medium text-slate-900 hover:text-brand-700">{r.title ?? "Unknown deal"}</Link>
              <div className={cn("text-xs", r.status === "succeeded" ? "text-slate-500" : "text-rose-700")}>{r.message}</div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
