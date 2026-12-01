import { describe, expect, it } from "vitest";
import { STAGES, checkTransition, reopenTarget, availableMoves, nextForwardStage, type Stage } from "@/domain/stages";

/** The complete set of legal moves, written out by hand from the brief. */
const LEGAL_FORWARD: Array<[Stage, Stage]> = [
  ["NEW", "QUALIFIED"],
  ["QUALIFIED", "PROPOSAL"],
  ["PROPOSAL", "NEGOTIATION"],
  ["NEGOTIATION", "WON"],
  ["NEGOTIATION", "LOST"],
];
const LEGAL_BACKWARD: Array<[Stage, Stage]> = [
  ["QUALIFIED", "NEW"],
  ["PROPOSAL", "QUALIFIED"],
  ["NEGOTIATION", "PROPOSAL"],
];
const key = (a: Stage, b: Stage) => `${a}->${b}`;

describe("checkTransition: every pair of stages", () => {
  const forward = new Set(LEGAL_FORWARD.map(([a, b]) => key(a, b)));
  const backward = new Set(LEGAL_BACKWARD.map(([a, b]) => key(a, b)));

  for (const from of STAGES) {
    for (const to of STAGES) {
      const k = key(from, to);
      it(k, () => {
        const withReason = checkTransition(from, to, "customer asked for changes");
        if (forward.has(k)) expect(withReason).toEqual({ ok: true, direction: "forward" });
        else if (backward.has(k)) expect(withReason).toEqual({ ok: true, direction: "backward" });
        else expect(withReason.ok).toBe(false);
      });
    }
  }
});

describe("checkTransition: specific rules and messages", () => {
  it.each([
    ["NEW", "PROPOSAL", "SKIPS_STAGES"],
    ["NEW", "NEGOTIATION", "SKIPS_STAGES"],
    ["QUALIFIED", "NEGOTIATION", "SKIPS_STAGES"],
    ["PROPOSAL", "WON", "CLOSE_NOT_FROM_NEGOTIATION"],
    ["NEW", "LOST", "CLOSE_NOT_FROM_NEGOTIATION"],
    ["NEGOTIATION", "NEW", "BACKWARD_TOO_FAR"],
    ["NEGOTIATION", "QUALIFIED", "BACKWARD_TOO_FAR"],
    ["WON", "NEGOTIATION", "DEAL_CLOSED"],
    ["LOST", "NEW", "DEAL_CLOSED"],
    ["WON", "LOST", "DEAL_CLOSED"],
    ["PROPOSAL", "PROPOSAL", "SAME_STAGE"],
  ] as const)("%s -> %s is rejected with %s", (from, to, code) => {
    const r = checkTransition(from, to, "a reason");
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.code).toBe(code);
      expect(r.message.length).toBeGreaterThan(10);
    }
  });

  it("explains which stage is next when skipping", () => {
    const r = checkTransition("NEW", "PROPOSAL");
    expect(!r.ok && r.message).toContain("The next stage is Qualified");
  });

  it.each([undefined, null, "", "   "])("backward move without a reason (%j) is rejected", (reason) => {
    const r = checkTransition("NEGOTIATION", "PROPOSAL", reason);
    expect(r).toMatchObject({ ok: false, code: "REASON_REQUIRED" });
  });

  it("rejects an over-long reason", () => {
    expect(checkTransition("PROPOSAL", "QUALIFIED", "x".repeat(501))).toMatchObject({ ok: false, code: "REASON_TOO_LONG" });
  });

  it("forward moves do not need a reason", () => {
    expect(checkTransition("NEW", "QUALIFIED")).toEqual({ ok: true, direction: "forward" });
  });
});

describe("reopenTarget", () => {
  it("returns the stage before closing", () => {
    expect(reopenTarget("WON", "NEGOTIATION")).toEqual({ ok: true, to: "NEGOTIATION" });
    expect(reopenTarget("LOST", "NEGOTIATION")).toEqual({ ok: true, to: "NEGOTIATION" });
  });
  it("refuses open deals and missing history", () => {
    expect(reopenTarget("PROPOSAL", "QUALIFIED").ok).toBe(false);
    expect(reopenTarget("WON", null).ok).toBe(false);
    expect(reopenTarget("WON", "LOST").ok).toBe(false);
  });
});

describe("UI helpers derive from the same rules", () => {
  it("availableMoves", () => {
    expect(availableMoves("NEW")).toEqual({ forward: ["QUALIFIED"], backward: null });
    expect(availableMoves("NEGOTIATION")).toEqual({ forward: ["WON", "LOST"], backward: "PROPOSAL" });
    expect(availableMoves("WON")).toEqual({ forward: [], backward: null });
  });
  it("nextForwardStage needs a choice at Negotiation", () => {
    expect(nextForwardStage("PROPOSAL")).toBe("NEGOTIATION");
    expect(nextForwardStage("NEGOTIATION")).toBeNull();
    expect(nextForwardStage("LOST")).toBeNull();
  });
});
