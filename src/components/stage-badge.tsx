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

export function StageBadge({ stage }: { stage: Stage }) {
  return (
    <Badge tone={TONE[stage]}>
      <span className={`h-1.5 w-1.5 rounded-full ${STAGE_BAR_COLOR[stage]}`} />
      {STAGE_LABEL[stage]}
    </Badge>
  );
}
