import { describe, expect, it } from "vitest";
import { weightedValue, Decimal } from "@/domain/money";
import { formatINR } from "@/domain/format";
import { businessDate, startOfBusinessDay, startOfWeek, startOfMonth, startOfNextMonth, isValidDateOnly } from "@/domain/business-time";

describe("weightedValue", () => {
  it("multiplies by the stage probability exactly", () => {
    expect(weightedValue("1000000.00", "NEGOTIATION").toFixed(2)).toBe("750000.00");
    expect(weightedValue("500000.00", "PROPOSAL").toFixed(2)).toBe("250000.00");
    expect(weightedValue("200000.00", "QUALIFIED").toFixed(2)).toBe("50000.00");
    expect(weightedValue("123.45", "WON").toFixed(2)).toBe("123.45");
    expect(weightedValue("123.45", "LOST").toFixed(2)).toBe("0.00");
  });

  it("does not suffer float drift", () => {
    // 0.1 + 0.2 style problems: as floats, 0.07 * 3 = 0.21000000000000002
    const total = ["0.07", "0.07", "0.07"].reduce((s, v) => s.add(v), new Decimal(0));
    expect(total.toFixed(2)).toBe("0.21");
    // 0.30 * 25% = 0.075 -> rounds half-up to 0.08 (a float gives 0.07499999...)
    expect(weightedValue("0.30", "QUALIFIED").toFixed(2)).toBe("0.08");
  });

  it("handles the largest allowed amount", () => {
    expect(weightedValue("999999999999.99", "PROPOSAL").toFixed(2)).toBe("500000000000.00");
  });
});

describe("formatINR", () => {
  it("uses Indian grouping", () => {
    expect(formatINR("1234567.5")).toBe("₹12,34,567.50");
    expect(formatINR("100000")).toBe("₹1,00,000.00");
    expect(formatINR("999")).toBe("₹999.00");
    expect(formatINR("890000.00", { paise: false })).toBe("₹8,90,000");
  });
});

describe("business time (Asia/Kolkata)", () => {
  it("'today' follows IST, not UTC", () => {
    // 20:00 UTC on 30 Nov is 01:30 IST on 1 Dec.
    expect(businessDate(new Date("2026-11-30T20:00:00Z"))).toBe("2026-12-01");
    expect(businessDate(new Date("2026-11-30T18:00:00Z"))).toBe("2026-11-30");
  });
  it("start of an IST day is 18:30 UTC the day before", () => {
    expect(startOfBusinessDay("2026-12-01").toISOString()).toBe("2026-11-30T18:30:00.000Z");
  });
  it("weeks start on Monday", () => {
    expect(startOfWeek("2026-12-01")).toBe("2026-11-30"); // Tuesday -> Monday
    expect(startOfWeek("2026-11-30")).toBe("2026-11-30");
    expect(startOfWeek("2026-12-06")).toBe("2026-11-30"); // Sunday
  });
  it("month boundaries", () => {
    expect(startOfMonth("2026-12-17")).toBe("2026-12-01");
    expect(startOfNextMonth("2026-12-17")).toBe("2027-01-01");
  });
  it("validates calendar dates", () => {
    expect(isValidDateOnly("2026-02-29")).toBe(false);
    expect(isValidDateOnly("2028-02-29")).toBe(true);
    expect(isValidDateOnly("2026-13-01")).toBe(false);
    expect(isValidDateOnly("1 Dec 2026")).toBe(false);
  });
});
