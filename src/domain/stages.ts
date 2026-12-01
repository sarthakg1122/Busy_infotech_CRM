/**
 * The deal lifecycle, as pure functions with no database or framework imports.
 *
 * This file is the single source of truth for which stage moves are legal.
 * The server calls `checkTransition` before every stage change; the UI calls
 * `availableMoves` only to decide which buttons to show. The UI is never
 * trusted: a hand-crafted request still goes through `checkTransition`.
 */

export const STAGES = ["NEW", "QUALIFIED", "PROPOSAL", "NEGOTIATION", "WON", "LOST"] as const;
export type Stage = (typeof STAGES)[number];

/** Open stages in pipeline order. Index = position in the forward path. */
export const OPEN_STAGES = ["NEW", "QUALIFIED", "PROPOSAL", "NEGOTIATION"] as const;
export type OpenStage = (typeof OPEN_STAGES)[number];

export const CLOSED_STAGES = ["WON", "LOST"] as const;
export type ClosedStage = (typeof CLOSED_STAGES)[number];

/**
 * Win probability per stage, in whole percent. Used to weight deal value.
 * The brief requires a fixed probability per stage but does not give numbers;
 * these are our assumption (docs/decisions.md). Change them here only.
 */
export const STAGE_PROBABILITY: Record<Stage, number> = {
  NEW: 10,
  QUALIFIED: 25,
  PROPOSAL: 50,
  NEGOTIATION: 75,
  WON: 100,
  LOST: 0,
};

export const STAGE_LABEL: Record<Stage, string> = {
  NEW: "New",
  QUALIFIED: "Qualified",
  PROPOSAL: "Proposal",
  NEGOTIATION: "Negotiation",
  WON: "Won",
  LOST: "Lost",
};

export const REASON_MAX_LENGTH = 500;

export function isStage(value: unknown): value is Stage {
  return typeof value === "string" && (STAGES as readonly string[]).includes(value);
}

export function isClosedStage(stage: Stage): stage is ClosedStage {
  return stage === "WON" || stage === "LOST";
}

export function isOpenStage(stage: Stage): stage is OpenStage {
  return !isClosedStage(stage);
}

function openIndex(stage: OpenStage): number {
  return OPEN_STAGES.indexOf(stage);
}

export type TransitionResult =
  | { ok: true; direction: "forward" | "backward" }
  | { ok: false; code: TransitionErrorCode; message: string };

export type TransitionErrorCode =
  | "SAME_STAGE"
  | "DEAL_CLOSED"
  | "CLOSE_NOT_FROM_NEGOTIATION"
  | "SKIPS_STAGES"
  | "BACKWARD_TOO_FAR"
  | "REASON_REQUIRED"
  | "REASON_TOO_LONG";

/**
 * Decide whether `from -> to` is a legal stage change.
 *
 * Rules (brief, goal 4):
 *  - Forward: exactly one step along New → Qualified → Proposal → Negotiation.
 *  - Negotiation → Won or Lost (the only way to close a deal).
 *  - Backward: exactly one step, and only with a non-empty reason.
 *  - A closed deal (Won/Lost) cannot change stage until a manager reopens it.
 *    Reopening is a separate operation, see `reopenTarget`.
 */
export function checkTransition(from: Stage, to: Stage, reason?: string | null): TransitionResult {
  const fail = (code: TransitionErrorCode, message: string): TransitionResult => ({ ok: false, code, message });

  if (from === to) {
    return fail("SAME_STAGE", `The deal is already in ${STAGE_LABEL[to]}.`);
  }
  if (isClosedStage(from)) {
    return fail(
      "DEAL_CLOSED",
      `This deal is closed (${STAGE_LABEL[from]}). Its stage cannot change until a sales manager reopens it.`,
    );
  }
  if (isClosedStage(to)) {
    if (from !== "NEGOTIATION") {
      return fail(
        "CLOSE_NOT_FROM_NEGOTIATION",
        `A deal can only be marked ${STAGE_LABEL[to]} from Negotiation. It is currently in ${STAGE_LABEL[from]}.`,
      );
    }
    return { ok: true, direction: "forward" };
  }

  const step = openIndex(to) - openIndex(from);
  if (step === 1) return { ok: true, direction: "forward" };

  if (step > 1) {
    const next = OPEN_STAGES[openIndex(from) + 1];
    return fail(
      "SKIPS_STAGES",
      `Stages cannot be skipped: ${STAGE_LABEL[from]} → ${STAGE_LABEL[to]} jumps over ${step - 1} stage(s). The next stage is ${STAGE_LABEL[next]}.`,
    );
  }
  if (step < -1) {
    const back = OPEN_STAGES[openIndex(from) - 1];
    return fail(
      "BACKWARD_TOO_FAR",
      `A deal can only move back one stage at a time. From ${STAGE_LABEL[from]} it can only go back to ${STAGE_LABEL[back]}.`,
    );
  }

  // step === -1: one stage backward, reason required.
  const trimmed = reason?.trim() ?? "";
  if (trimmed.length === 0) {
    return fail(
      "REASON_REQUIRED",
      `Moving a deal backward (${STAGE_LABEL[from]} → ${STAGE_LABEL[to]}) requires a reason.`,
    );
  }
  if (trimmed.length > REASON_MAX_LENGTH) {
    return fail("REASON_TOO_LONG", `The reason must be at most ${REASON_MAX_LENGTH} characters.`);
  }
  return { ok: true, direction: "backward" };
}

/** The single next forward stage, or null when the next move needs a choice (Negotiation) or the deal is closed. */
export function nextForwardStage(from: Stage): OpenStage | null {
  if (isClosedStage(from) || from === "NEGOTIATION") return null;
  return OPEN_STAGES[openIndex(from) + 1];
}

export function previousOpenStage(from: Stage): OpenStage | null {
  if (isClosedStage(from) || from === "NEW") return null;
  return OPEN_STAGES[openIndex(from) - 1];
}

/** Moves the UI may offer from a stage. Derived from the same rules, never a second copy of them. */
export function availableMoves(from: Stage): { forward: Stage[]; backward: Stage | null } {
  const forward = STAGES.filter((to) => {
    const r = checkTransition(from, to, "x");
    return r.ok && r.direction === "forward";
  });
  return { forward, backward: previousOpenStage(from) };
}

/** Where a manager reopen sends a closed deal: the stage it was in immediately before closing. */
export function reopenTarget(stage: Stage, previousStage: Stage | null): { ok: true; to: OpenStage } | { ok: false; message: string } {
  if (!isClosedStage(stage)) {
    return { ok: false, message: `Only closed deals can be reopened. This deal is open (${STAGE_LABEL[stage]}).` };
  }
  if (!previousStage || !isOpenStage(previousStage)) {
    // Guarded by a CHECK constraint too; this is the defensive message if data is ever inconsistent.
    return { ok: false, message: "This deal has no recorded stage before it closed, so it cannot be reopened safely." };
  }
  return { ok: true, to: previousStage };
}
