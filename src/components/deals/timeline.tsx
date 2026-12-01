import { ArrowLeftRight, BellOff, Pencil, Plus, RotateCcw, StickyNote, Trash2, UserMinus, UserPlus, Users } from "lucide-react";
import type { TimelineEvent } from "@/server/services/timeline";
import { STAGE_LABEL } from "@/domain/stages";
import { formatDate, formatDateTime, formatINR } from "@/domain/format";
import { Avatar, EmptyState, cn } from "../ui";

const FIELD_LABEL: Record<string, string> = { title: "Title", value: "Value", expectedCloseDate: "Expected close date" };

function describe(e: TimelineEvent): { icon: React.ReactNode; tone: string; text: React.ReactNode; body?: React.ReactNode } {
  const who = <span className="font-medium text-slate-900">{e.actor.name}</span>;
  const meta = (e.metadata ?? {}) as Record<string, unknown>;
  switch (e.type) {
    case "CREATED":
      return { icon: <Plus className="h-3.5 w-3.5" />, tone: "bg-brand-100 text-brand-700", text: <>{who} created the deal{meta.value ? <> worth <span className="font-medium">{formatINR(String(meta.value), { paise: false })}</span></> : null}{e.toOwner ? <>, owned by {e.toOwner.name}</> : null}</> };
    case "STAGE_CHANGED": {
      const backward = meta.direction === "backward";
      return {
        icon: <ArrowLeftRight className="h-3.5 w-3.5" />,
        tone: backward ? "bg-amber-100 text-amber-700" : e.toStage === "WON" ? "bg-emerald-100 text-emerald-700" : e.toStage === "LOST" ? "bg-rose-100 text-rose-700" : "bg-sky-100 text-sky-700",
        text: <>{who} {backward ? "moved the deal back" : "moved the deal"} from <b>{STAGE_LABEL[e.fromStage!]}</b> to <b>{STAGE_LABEL[e.toStage!]}</b></>,
        body: e.reason ? <><span className="font-medium text-slate-700">Reason:</span> {e.reason}</> : undefined,
      };
    }
    case "REOPENED":
      return { icon: <RotateCcw className="h-3.5 w-3.5" />, tone: "bg-violet-100 text-violet-700", text: <>{who} reopened the deal: <b>{STAGE_LABEL[e.fromStage!]}</b> → <b>{STAGE_LABEL[e.toStage!]}</b></>, body: e.reason ? <><span className="font-medium text-slate-700">Reason:</span> {e.reason}</> : undefined };
    case "OWNER_CHANGED":
      return { icon: <Users className="h-3.5 w-3.5" />, tone: "bg-indigo-100 text-indigo-700", text: <>{who} reassigned the deal from <b>{e.fromOwner?.name}</b> to <b>{e.toOwner?.name}</b></> };
    case "COLLABORATOR_ADDED":
      return { icon: <UserPlus className="h-3.5 w-3.5" />, tone: "bg-slate-100 text-slate-600", text: <>{who} added <b>{e.subjectUser?.name}</b> as a collaborator</> };
    case "COLLABORATOR_REMOVED":
      return { icon: <UserMinus className="h-3.5 w-3.5" />, tone: "bg-slate-100 text-slate-600", text: meta.cause === "became_owner" ? <><b>{e.subjectUser?.name}</b> stopped being a collaborator (now the owner)</> : <>{who} removed <b>{e.subjectUser?.name}</b> as a collaborator</> };
    case "NOTE_ADDED":
      return { icon: <StickyNote className="h-3.5 w-3.5" />, tone: "bg-yellow-100 text-yellow-700", text: <>{who} added a note</>, body: <span className="whitespace-pre-wrap">{e.note}</span> };
    case "DETAILS_UPDATED": {
      const changes = (meta.changes ?? {}) as Record<string, { from: string; to: string }>;
      const show = (k: string, v: string) => (k === "value" ? formatINR(v) : k === "expectedCloseDate" ? formatDate(v) : v);
      return {
        icon: <Pencil className="h-3.5 w-3.5" />,
        tone: "bg-slate-100 text-slate-600",
        text: <>{who} edited the deal</>,
        body: (
          <ul className="space-y-0.5">
            {Object.entries(changes).map(([k, c]) => (
              <li key={k}><span className="text-slate-500">{FIELD_LABEL[k] ?? k}:</span> <s className="text-slate-400">{show(k, c.from)}</s> → {show(k, c.to)}</li>
            ))}
          </ul>
        ),
      };
    }
    case "ALERT_DISMISSED":
      return { icon: <BellOff className="h-3.5 w-3.5" />, tone: "bg-slate-100 text-slate-600", text: <>{who} dismissed the overdue alert for close date {meta.expectedCloseDate ? formatDate(String(meta.expectedCloseDate)) : ""}</> };
    case "DELETED":
      return { icon: <Trash2 className="h-3.5 w-3.5" />, tone: "bg-rose-100 text-rose-700", text: <>{who} deleted the deal</> };
  }
}

export function Timeline({ events }: { events: TimelineEvent[] }) {
  if (events.length === 0) return <EmptyState title="No activity yet" />;
  return (
    <ol className="px-5 py-5">
      {events.map((e, i) => {
        const d = describe(e);
        return (
          <li key={e.id} className="relative flex gap-3 pb-5 last:pb-0">
            {i < events.length - 1 && <span className="absolute top-7 bottom-0 left-[13px] w-px bg-slate-200" aria-hidden />}
            <span className={cn("relative z-10 grid h-7 w-7 shrink-0 place-items-center rounded-full", d.tone)}>{d.icon}</span>
            <div className="min-w-0 flex-1 pt-0.5">
              <p className="text-[13px] leading-relaxed text-slate-600">{d.text}</p>
              {d.body && <div className="mt-1.5 rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2 text-[13px] text-slate-700">{d.body}</div>}
              <time dateTime={e.at} className="mt-1 flex items-center gap-1.5 text-xs text-slate-400"><Avatar name={e.actor.name} size="xs" /> {formatDateTime(e.at)}</time>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
