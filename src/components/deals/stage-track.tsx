import { Check } from "lucide-react";
import { OPEN_STAGES, STAGE_LABEL, STAGE_PROBABILITY, isClosedStage, type Stage } from "@/domain/stages";
import { cn } from "../ui";

/** Visual progress: the four open stages, then the outcome. */
export function StageTrack({ stage, previousStage }: { stage: Stage; previousStage: Stage | null }) {
  const closed = isClosedStage(stage);
  const reached = closed ? OPEN_STAGES.length : OPEN_STAGES.indexOf(stage as (typeof OPEN_STAGES)[number]);
  const steps = [...OPEN_STAGES.map((s) => ({ key: s as Stage, label: STAGE_LABEL[s] })), { key: (closed ? stage : "WON") as Stage, label: closed ? STAGE_LABEL[stage] : "Won / Lost" }];

  return (
    <ol className="grid grid-cols-5 gap-1.5">
      {steps.map((s, i) => {
        const done = i < reached;
        const current = i === reached;
        const isOutcome = i === OPEN_STAGES.length;
        const tone =
          isOutcome && closed
            ? stage === "WON" ? "bg-emerald-500 text-white" : "bg-rose-500 text-white"
            : current ? "bg-brand-600 text-white" : done ? "bg-brand-100 text-brand-700" : "bg-slate-100 text-slate-400";
        return (
          <li key={s.label} className="min-w-0">
            <div className={cn("flex h-9 items-center justify-center gap-1 rounded-md px-1 text-xs font-semibold", tone)}>
              {done && !isOutcome && <Check className="h-3.5 w-3.5 shrink-0" />}
              <span className="truncate">{s.label}</span>
            </div>
            <div className="mt-1 text-center text-[11px] text-slate-400">{isOutcome && !closed ? "100% / 0%" : `${STAGE_PROBABILITY[s.key]}%`}</div>
          </li>
        );
      })}
      {closed && previousStage && <li className="col-span-5 mt-1 text-xs text-slate-500">Closed from {STAGE_LABEL[previousStage]}. Reopening returns it there.</li>}
    </ol>
  );
}
