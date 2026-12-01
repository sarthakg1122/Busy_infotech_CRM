import { STAGE_LABEL, type Stage } from "@/domain/stages";
import { Badge } from "./ui";

const TONE: Record<Stage, Parameters<typeof Badge>[0]["tone"]> = {
  NEW: "slate",
  QUALIFIED: "sky",
  PROPOSAL: "violet",
  NEGOTIATION: "amber",
  WON: "green",
  LOST: "red",
};

export const STAGE_BAR_COLOR: Record<Stage, string> = {
  NEW: "bg-slate-400",
  QUALIFIED: "bg-sky-500",
  PROPOSAL: "bg-violet-500",
  NEGOTIATION: "bg-amber-500",
  WON: "bg-emerald-500",
  LOST: "bg-rose-500",
};

export const STAGE_TEXT_COLOR: Record<Stage, string> = {
  NEW: "text-slate-600",
  QUALIFIED: "text-sky-700",
  PROPOSAL: "text-violet-700",
  NEGOTIATION: "text-amber-700",
  WON: "text-emerald-700",
  LOST: "text-rose-700",
};

export function StageDot({ stage, className = "" }: { stage: Stage; className?: string }) {
  return <span className={`inline-block h-2 w-2 shrink-0 rounded-full ${STAGE_BAR_COLOR[stage]} ${className}`} />;
}

export function StageBadge({ stage }: { stage: Stage }) {
  return (
    <Badge tone={TONE[stage]}>
      <StageDot stage={stage} className="h-1.5 w-1.5" />
      {STAGE_LABEL[stage]}
    </Badge>
  );
}
