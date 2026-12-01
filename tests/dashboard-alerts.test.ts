import { describe, expect, it } from "vitest";
import { getDashboard } from "@/server/services/dashboard";
import { countActiveAlerts, dismissAlert, listActiveAlerts } from "@/server/services/alerts";
import { updateDeal, getDealDetail } from "@/server/services/deals";
import { changeStage, reopenDeal } from "@/server/services/lifecycle";
import { reassignDeal } from "@/server/services/ownership";
import { addCollaborator } from "@/server/services/collaborators";
import { at, makeCompany, makeDeal, makeTeam } from "./helpers";

describe("dashboard (goal 8)", () => {
  it("brief's worked example: weighted pipeline is the sum of value × stage probability", async () => {
    const { manager, ravi } = await makeTeam();
    const c = await makeCompany(ravi);
    await makeDeal(ravi, { companyId: c.id, value: "1000000", stage: "NEGOTIATION" }); // 75% -> 7,50,000
    await makeDeal(ravi, { companyId: c.id, value: "500000", stage: "PROPOSAL" }); //   50% -> 2,50,000
    await makeDeal(ravi, { companyId: c.id, value: "200000", stage: "QUALIFIED" }); //  25% ->   50,000
    await makeDeal(ravi, { companyId: c.id, value: "999999", stage: "WON" }); // closed: excluded
    const d = await getDashboard(manager);
    expect(d.openCount).toBe(3);
    expect(d.weightedPipeline).toBe("1050000.00");
    expect(d.openValue).toBe("1700000.00");
  });

  it("breaks open deals down by stage and owner", async () => {
    const { manager, ravi, asha } = await makeTeam();
    await makeDeal(ravi, { value: "100" });
    await makeDeal(ravi, { value: "200", stage: "PROPOSAL" });
    await makeDeal(asha, { value: "300", stage: "PROPOSAL" });
    await makeDeal(asha, { value: "400", stage: "LOST" });
    const d = await getDashboard(manager);
    expect(d.byStage.map((s) => [s.stage, s.count, s.value])).toEqual([
      ["NEW", 1, "100.00"],
      ["QUALIFIED", 0, "0.00"],
      ["PROPOSAL", 2, "500.00"],
      ["NEGOTIATION", 0, "0.00"],
    ]);
    expect(d.byOwner.map((o) => [o.name, o.count, o.value, o.weightedValue])).toEqual([
      ["Ravi Rep", 2, "300.00", "110.00"],
      ["Asha Rep", 1, "300.00", "150.00"],
    ]);
  });

  it("won/lost this month use IST month boundaries and closed_at", async () => {
    const { manager, ravi } = await makeTeam();
    const a = await makeDeal(ravi, { stage: "NEGOTIATION" });
    const b = await makeDeal(ravi, { stage: "NEGOTIATION" });
    const c = await makeDeal(ravi, { stage: "NEGOTIATION" });
    at("2026-11-30T18:00:00Z"); // 23:30 IST, 30 Nov -> November
    await changeStage(ravi, a.id, { toStage: "WON" });
    at("2026-11-30T19:00:00Z"); // 00:30 IST, 1 Dec -> December (still 30 Nov in UTC!)
    await changeStage(ravi, b.id, { toStage: "WON" });
    at("2026-12-05T10:00:00Z");
    await changeStage(ravi, c.id, { toStage: "LOST" });

    at("2026-12-10T10:00:00Z");
    const d = await getDashboard(manager);
    expect(d.wonThisMonth).toBe(1);
    expect(d.lostThisMonth).toBe(1);

    // A reopened deal no longer counts as won.
    await reopenDeal(manager, b.id);
    expect((await getDashboard(manager)).wonThisMonth).toBe(0);
  });

  it("won-per-week chart: 8 Monday-start IST weeks ending with the current week", async () => {
    const { manager, ravi } = await makeTeam();
    const deals = await Promise.all(Array.from({ length: 5 }, () => makeDeal(ravi, { stage: "NEGOTIATION" })));
    const winAt = async (i: number, iso: string) => { at(iso); await changeStage(ravi, deals[i].id, { toStage: "WON" }); };
    await winAt(0, "2026-10-01T10:00:00Z"); // before the window
    await winAt(1, "2026-10-12T05:00:00Z"); // Mon 12 Oct: first week in window
    await winAt(2, "2026-11-29T19:00:00Z"); // Mon 30 Nov 00:30 IST (Sun in UTC): current week
    await winAt(3, "2026-12-01T10:00:00Z"); // current week
    await winAt(4, "2026-11-29T17:00:00Z"); // Sun 29 Nov 22:30 IST: previous week

    at("2026-12-01T12:00:00Z");
    const d = await getDashboard(manager);
    expect(d.weeklyWon).toHaveLength(8);
    expect(d.weeklyWon[0]).toEqual({ weekStart: "2026-10-12", weekEnd: "2026-10-18", count: 1 });
    expect(d.weeklyWon[6]).toEqual({ weekStart: "2026-11-23", weekEnd: "2026-11-29", count: 1 });
    expect(d.weeklyWon[7]).toEqual({ weekStart: "2026-11-30", weekEnd: "2026-12-06", count: 2 });
    expect(d.weeklyWon.reduce((n, w) => n + w.count, 0)).toBe(4);
  });

  it("a rep's dashboard only counts deals they own or collaborate on", async () => {
    const { manager, ravi, asha } = await makeTeam();
    await makeDeal(ravi, { value: "1000" });
    const shared = await makeDeal(asha, { value: "2000" });
    await makeDeal(asha, { value: "4000" });
    await addCollaborator(asha, shared.id, { userId: ravi.id });
    const mine = await getDashboard(ravi);
    expect(mine.scope).toBe("mine");
    expect(mine.openCount).toBe(2);
    expect(mine.openValue).toBe("3000.00");
    expect((await getDashboard(manager)).openCount).toBe(3);
  });
});

describe("past-due alerts (goal 10)", () => {
  it("open overdue deals alert; closed, future and due-today deals do not", async () => {
    const { ravi } = await makeTeam();
    at("2026-11-01T10:00:00Z");
    await makeDeal(ravi, { title: "overdue", expectedCloseDate: "2026-11-25" });
    await makeDeal(ravi, { title: "closed overdue", expectedCloseDate: "2026-11-25", stage: "WON" });
    await makeDeal(ravi, { title: "due today", expectedCloseDate: "2026-12-01" });
    await makeDeal(ravi, { title: "future", expectedCloseDate: "2026-12-10" });
    at("2026-12-01T05:00:00Z");
    const alerts = await listActiveAlerts(ravi);
    expect(alerts.map((a) => [a.title, a.daysOverdue])).toEqual([["overdue", 6]]);
    expect(await countActiveAlerts(ravi)).toBe(1);
  });

  it("THE edge case: dismiss, move the date, let it pass again -> the alert returns", async () => {
    const { ravi } = await makeTeam();
    at("2026-11-01T10:00:00Z");
    const { id } = await makeDeal(ravi, { expectedCloseDate: "2026-11-25" });

    at("2026-11-26T10:00:00Z"); // overdue
    expect(await countActiveAlerts(ravi)).toBe(1);
    await dismissAlert(ravi, id);
    expect(await countActiveAlerts(ravi)).toBe(0);

    at("2026-11-28T10:00:00Z"); // still overdue for 25 Nov, still dismissed
    expect(await countActiveAlerts(ravi)).toBe(0);
    await updateDeal(ravi, id, { expectedCloseDate: "2026-12-10" });
    expect(await countActiveAlerts(ravi)).toBe(0); // not overdue yet

    at("2026-12-10T12:00:00Z"); // due today: not yet past
    expect(await countActiveAlerts(ravi)).toBe(0);
    at("2026-12-11T00:30:00Z"); // 11 Dec 06:00 IST: passed again
    expect(await countActiveAlerts(ravi)).toBe(1);
    expect((await getDealDetail(ravi, id)).alertActive).toBe(true);
  });

  it("moving the date to another past date also re-raises the alert", async () => {
    const { ravi } = await makeTeam();
    at("2026-11-01T10:00:00Z");
    const { id } = await makeDeal(ravi, { expectedCloseDate: "2026-11-20" });
    at("2026-11-26T10:00:00Z");
    await dismissAlert(ravi, id);
    await updateDeal(ravi, id, { expectedCloseDate: "2026-11-22" });
    expect(await countActiveAlerts(ravi)).toBe(1);
  });

  it("everyone who can see the deal sees the alert; only the owner can dismiss it", async () => {
    const { manager, ravi, asha, kiran } = await makeTeam();
    at("2026-11-01T10:00:00Z");
    const { id } = await makeDeal(ravi, { expectedCloseDate: "2026-11-02" });
    await addCollaborator(ravi, id, { userId: asha.id });
    at("2026-11-10T10:00:00Z");
    await expect(dismissAlert(manager, id)).rejects.toMatchObject({ status: 403 });
    await expect(dismissAlert(asha, id)).rejects.toMatchObject({ status: 403 });
    expect(await countActiveAlerts(manager)).toBe(1);
    expect(await countActiveAlerts(asha)).toBe(1); // collaborator sees it ("any open deal")
    expect((await listActiveAlerts(manager))[0].canDismiss).toBe(false);
    expect((await listActiveAlerts(asha))[0].canDismiss).toBe(false);
    expect(await countActiveAlerts(kiran)).toBe(0); // not involved: can't see the deal, so no alert
    await dismissAlert(ravi, id);
    expect(await countActiveAlerts(asha)).toBe(0); // owner's dismissal hides it for everyone
  });

  it("dismissal persists, and closing the deal clears the alert", async () => {
    const { ravi } = await makeTeam();
    at("2026-11-01T10:00:00Z");
    const a = await makeDeal(ravi, { expectedCloseDate: "2026-11-02" });
    const b = await makeDeal(ravi, { expectedCloseDate: "2026-11-02", stage: "NEGOTIATION" });
    at("2026-11-10T10:00:00Z");
    await dismissAlert(ravi, a.id);
    await expect(dismissAlert(ravi, a.id)).rejects.toMatchObject({ code: "NO_ACTIVE_ALERT" });
    await changeStage(ravi, b.id, { toStage: "LOST" });
    expect(await countActiveAlerts(ravi)).toBe(0);
  });

  it("reassignment re-arms a dismissed alert for the new owner", async () => {
    const { manager, ravi, asha } = await makeTeam();
    at("2026-11-01T10:00:00Z");
    const { id } = await makeDeal(ravi, { expectedCloseDate: "2026-11-02" });
    at("2026-11-10T10:00:00Z");
    await dismissAlert(ravi, id);
    await reassignDeal(manager, id, { ownerId: asha.id });
    expect(await countActiveAlerts(asha)).toBe(1);
  });
});
