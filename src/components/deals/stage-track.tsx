import { Check, CircleX, Trophy } from "lucide-react";
import { OPEN_STAGES, STAGE_LABEL, STAGE_PROBABILITY, isClosedStage, type Stage } from "@/domain/stages";
import { cn } from "../ui";

/** The lifecycle as a stepper: four open stages, then the outcome. */
export function StageTrack({ stage, previousStage }: { stage: Stage; previousStage: Stage | null }) {
  const closed = isClosedStage(stage);
  const reached = closed ? OPEN_STAGES.length : OPEN_STAGES.indexOf(stage as (typeof OPEN_STAGES)[number]);
  const steps = [
    ...OPEN_STAGES.map((s) => ({ label: STAGE_LABEL[s], sub: `${STAGE_PROBABILITY[s]}% chance` })),
    { label: closed ? STAGE_LABEL[stage] : "Won / Lost", sub: closed ? (stage === "WON" ? "Closed · won" : "Closed · lost") : "Final outcome" },
  ];

  return (
    <div>
      <ol className="flex items-start">
        {steps.map((s, i) => {
          const done = i < reached;
          const current = i === reached;
          const isOutcome = i === OPEN_STAGES.length;
          const circle =
            isOutcome && closed
              ? stage === "WON" ? "bg-emerald-500 text-white ring-emerald-100" : "bg-rose-500 text-white ring-rose-100"
              : current ? "bg-brand-600 text-white ring-brand-100" : done ? "bg-brand-600 text-white ring-transparent" : "bg-white text-slate-400 ring-transparent border border-slate-300";
          return (
            <li key={s.label} className="relative flex flex-1 flex-col items-center text-center">
              {i > 0 && <span className={cn("absolute top-3.5 right-1/2 h-0.5 w-full", i <= reached ? "bg-brand-600" : "bg-slate-200")} aria-hidden />}
              <span className={cn("relative z-10 grid h-7 w-7 place-items-center rounded-full text-xs font-semibold ring-4", circle)}>
                {isOutcome && closed ? (stage === "WON" ? <Trophy className="h-3.5 w-3.5" /> : <CircleX className="h-3.5 w-3.5" />) : done ? <Check className="h-3.5 w-3.5" /> : i + 1}
              </span>
              <span className={cn("mt-2 text-xs font-medium sm:text-[13px]", current || (isOutcome && closed) ? "text-slate-900" : done ? "text-slate-700" : "text-slate-400")}>{s.label}</span>
              <span className="hidden text-[11px] text-slate-400 sm:block">{s.sub}</span>
            </li>
          );
        })}
      </ol>
      {closed && previousStage && (
        <p className="mt-3 text-center text-xs text-slate-500">Closed from {STAGE_LABEL[previousStage]}. If a manager reopens it, it goes back there.</p>
      )}
    </div>
  );
}
