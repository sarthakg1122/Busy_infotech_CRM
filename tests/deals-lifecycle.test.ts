import { describe, expect, it } from "vitest";
import { prisma } from "@/server/db";
import { createDeal, deleteDeal, getDealDetail, listDeals, updateDeal } from "@/server/services/deals";
import { changeStage, reopenDeal } from "@/server/services/lifecycle";
import { addCollaborator, removeCollaborator } from "@/server/services/collaborators";
import { reassignDeal } from "@/server/services/ownership";
import { addNote } from "@/server/services/notes";
import { getTimeline } from "@/server/services/timeline";
import { events, makeCompany, makeDeal, makeTeam, makeUser, moveTo } from "./helpers";

describe("deals (goal 3)", () => {
  it("stores the value as an exact decimal", async () => {
    const { ravi } = await makeTeam();
    const { id } = await makeDeal(ravi, { value: "1234567890.12" });
    const raw = await prisma.$queryRaw<{ value: string; t: string }[]>`SELECT value::text AS value, pg_typeof(value)::text AS t FROM deals WHERE id = ${id}::uuid`;
    expect(raw[0]).toEqual({ value: "1234567890.12", t: "numeric" });
    expect((await getDealDetail(ravi, id)).value).toBe("1234567890.12");
  });

  it.each([
    [{ value: "-5" }, "negative"],
    [{ value: "0" }, "zero"],
    [{ value: "10.123" }, "3 decimals"],
    [{ value: "1e5" }, "exponent"],
    [{ value: "abc" }, "text"],
    [{ value: "9999999999999" }, "too large"],
    [{ title: "" }, "empty title"],
    [{ expectedCloseDate: "2026-02-30" }, "impossible date"],
    [{ companyId: "not-a-uuid" }, "bad company id"],
  ] as Array<[Record<string, string>, string]>)("rejects invalid input: %o (%s)", async (override) => {
    const { ravi } = await makeTeam();
    const c = await makeCompany(ravi);
    await expect(createDeal(ravi, { companyId: c.id, title: "T", value: "100", expectedCloseDate: "2027-01-01", ...override })).rejects.toMatchObject({ status: 422 });
  });

  it("accepts '1,00,000.50' style input and stores 100000.50", async () => {
    const { ravi } = await makeTeam();
    const c = await makeCompany(ravi);
    const { id } = await createDeal(ravi, { companyId: c.id, title: "T", value: "1,00,000.50", expectedCloseDate: "2027-01-01" });
    expect((await getDealDetail(ravi, id)).value).toBe("100000.50");
  });

  it("rep owns what they create and cannot create for someone else; manager must pick a rep", async () => {
    const { manager, ravi, asha } = await makeTeam();
    const c = await makeCompany(ravi);
    await expect(createDeal(ravi, { companyId: c.id, title: "T", value: "1", expectedCloseDate: "2027-01-01", ownerId: asha.id })).rejects.toMatchObject({ status: 403 });
    await expect(createDeal(manager, { companyId: c.id, title: "T", value: "1", expectedCloseDate: "2027-01-01" })).rejects.toMatchObject({ status: 422 });
    const { id } = await createDeal(manager, { companyId: c.id, title: "T", value: "1", expectedCloseDate: "2027-01-01", ownerId: asha.id });
    expect((await getDealDetail(manager, id)).owner.id).toBe(asha.id);
  });

  it("a rep cannot create a deal in a company they cannot see", async () => {
    const { ravi, asha } = await makeTeam();
    const c = await makeCompany(asha);
    await expect(createDeal(ravi, { companyId: c.id, title: "T", value: "1", expectedCloseDate: "2027-01-01" })).rejects.toMatchObject({ status: 404 });
  });

  it("plain edit cannot change owner or stage", async () => {
    const { ravi, asha } = await makeTeam();
    const { id } = await makeDeal(ravi);
    await expect(updateDeal(ravi, id, { ownerId: asha.id })).rejects.toMatchObject({ status: 422 });
    await expect(updateDeal(ravi, id, { stage: "WON" })).rejects.toMatchObject({ status: 422 });
  });

  it("edits are recorded with before/after values; no-op edits record nothing", async () => {
    const { ravi } = await makeTeam();
    const { id } = await makeDeal(ravi, { value: "100.00" });
    await updateDeal(ravi, id, { value: "100" });
    expect(await events(id)).toHaveLength(1);
    await updateDeal(ravi, id, { value: "250.50", title: "Bigger" });
    const last = (await events(id)).at(-1)!;
    expect(last.type).toBe("DETAILS_UPDATED");
    expect(last.metadata).toMatchObject({ changes: { value: { from: "100.00", to: "250.50" }, title: { to: "Bigger" } } });
  });

  it("soft delete: owner or manager only; deal vanishes from lists but keeps its history", async () => {
    const { manager, ravi, asha } = await makeTeam();
    const { id } = await makeDeal(ravi);
    await addCollaborator(ravi, id, { userId: asha.id });
    await expect(deleteDeal(asha, id)).rejects.toMatchObject({ status: 403 });
    await deleteDeal(ravi, id);
    expect((await listDeals(manager, {})).total).toBe(0);
    await expect(getDealDetail(manager, id)).rejects.toMatchObject({ status: 404 });
    expect((await events(id)).map((e) => e.type)).toEqual(["CREATED", "COLLABORATOR_ADDED", "DELETED"]);
  });
});

describe("stage lifecycle (goal 4)", () => {
  it("walks every legal forward step and records each one", async () => {
    const { ravi } = await makeTeam();
    const { id } = await makeDeal(ravi);
    for (const to of ["QUALIFIED", "PROPOSAL", "NEGOTIATION", "WON"] as const) {
      await changeStage(ravi, id, { toStage: to });
    }
    const deal = await prisma.deal.findUniqueOrThrow({ where: { id } });
    expect(deal).toMatchObject({ stage: "WON", previousStage: "NEGOTIATION" });
    expect(deal.closedAt).not.toBeNull();
    const stageEvents = (await events(id)).filter((e) => e.type === "STAGE_CHANGED");
    expect(stageEvents.map((e) => `${e.fromStage}->${e.toStage}`)).toEqual(["NEW->QUALIFIED", "QUALIFIED->PROPOSAL", "PROPOSAL->NEGOTIATION", "NEGOTIATION->WON"]);
    expect(stageEvents.every((e) => e.actorId === ravi.id)).toBe(true);
  });

  it("Negotiation -> Lost is legal", async () => {
    const { ravi } = await makeTeam();
    const { id } = await makeDeal(ravi, { stage: "LOST" });
    expect((await prisma.deal.findUniqueOrThrow({ where: { id } })).stage).toBe("LOST");
  });

  it.each([
    ["NEW", "PROPOSAL"],
    ["NEW", "NEGOTIATION"],
    ["NEW", "WON"],
    ["QUALIFIED", "NEGOTIATION"],
    ["PROPOSAL", "WON"],
  ] as const)("server rejects skipping %s -> %s, deal unchanged, nothing logged", async (from, to) => {
    const { ravi } = await makeTeam();
    const { id } = await makeDeal(ravi, { stage: from });
    const before = (await events(id)).length;
    await expect(changeStage(ravi, id, { toStage: to })).rejects.toMatchObject({ status: 422, message: expect.stringMatching(/skip|only be marked/i) });
    expect((await prisma.deal.findUniqueOrThrow({ where: { id } })).stage).toBe(from);
    expect(await events(id)).toHaveLength(before);
  });

  it("backward: one step with a reason is recorded; without a reason or two steps is rejected", async () => {
    const { ravi } = await makeTeam();
    const { id } = await makeDeal(ravi, { stage: "NEGOTIATION" });
    await expect(changeStage(ravi, id, { toStage: "PROPOSAL" })).rejects.toMatchObject({ code: "REASON_REQUIRED" });
    await expect(changeStage(ravi, id, { toStage: "PROPOSAL", reason: "  " })).rejects.toMatchObject({ code: "REASON_REQUIRED" });
    await expect(changeStage(ravi, id, { toStage: "NEW", reason: "start over" })).rejects.toMatchObject({ code: "BACKWARD_TOO_FAR" });

    await changeStage(ravi, id, { toStage: "PROPOSAL", reason: "Customer requested a revised quotation" });
    const e = (await events(id)).at(-1)!;
    expect(e).toMatchObject({ type: "STAGE_CHANGED", fromStage: "NEGOTIATION", toStage: "PROPOSAL", reason: "Customer requested a revised quotation" });

    await changeStage(ravi, id, { toStage: "QUALIFIED", reason: "Budget not confirmed" });
    await changeStage(ravi, id, { toStage: "NEW", reason: "Contact left the company" });
    expect((await prisma.deal.findUniqueOrThrow({ where: { id } })).stage).toBe("NEW");
  });

  it("closed deals are locked for everyone, including the manager, until reopened", async () => {
    const { manager, ravi } = await makeTeam();
    const { id } = await makeDeal(ravi, { stage: "WON" });
    for (const actor of [ravi, manager]) {
      await expect(changeStage(actor, id, { toStage: "NEGOTIATION", reason: "oops" })).rejects.toMatchObject({ code: "DEAL_CLOSED" });
      await expect(changeStage(actor, id, { toStage: "LOST" })).rejects.toMatchObject({ code: "DEAL_CLOSED" });
    }
    await expect(updateDeal(ravi, id, { value: "1" })).rejects.toMatchObject({ code: "DEAL_CLOSED" });
    // ...but notes are still allowed (explaining why it closed is the point).
    await expect(addNote(ravi, id, { note: "Signed after the 3rd demo" })).resolves.toBeDefined();
  });

  it("only a manager can reopen, and it returns to the exact stage before closing", async () => {
    const { manager, ravi } = await makeTeam();
    const { id } = await makeDeal(ravi, { stage: "LOST" });
    await expect(reopenDeal(ravi, id)).rejects.toMatchObject({ status: 403 });

    await reopenDeal(manager, id, { reason: "Customer came back" });
    let deal = await prisma.deal.findUniqueOrThrow({ where: { id } });
    expect(deal).toMatchObject({ stage: "NEGOTIATION", closedAt: null });
    expect((await events(id)).at(-1)).toMatchObject({ type: "REOPENED", fromStage: "LOST", toStage: "NEGOTIATION", actorId: manager.id });

    // It can be worked again and closed again, and reopened again correctly.
    await changeStage(ravi, id, { toStage: "PROPOSAL", reason: "re-quote" });
    await changeStage(ravi, id, { toStage: "NEGOTIATION" });
    await changeStage(ravi, id, { toStage: "WON" });
    await reopenDeal(manager, id);
    deal = await prisma.deal.findUniqueOrThrow({ where: { id } });
    expect(deal.stage).toBe("NEGOTIATION");
  });

  it("reopening an open deal is rejected", async () => {
    const { manager, ravi } = await makeTeam();
    const { id } = await makeDeal(ravi, { stage: "PROPOSAL" });
    await expect(reopenDeal(manager, id)).rejects.toMatchObject({ code: "CANNOT_REOPEN" });
  });

  it("two concurrent moves from the same stage: exactly one wins", async () => {
    const { ravi, asha } = await makeTeam();
    const { id } = await makeDeal(ravi, { stage: "NEGOTIATION" });
    await addCollaborator(ravi, id, { userId: asha.id });
    const results = await Promise.allSettled([
      changeStage(ravi, id, { toStage: "WON" }),
      changeStage(asha, id, { toStage: "LOST" }),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect((await events(id)).filter((e) => e.type === "STAGE_CHANGED" && e.fromStage === "NEGOTIATION")).toHaveLength(1);
  });
});

describe("collaborators (goal 5)", () => {
  it("owner adds a collaborator who can then see and update the deal", async () => {
    const { ravi, asha } = await makeTeam();
    const { id } = await makeDeal(ravi);
    await expect(getDealDetail(asha, id)).rejects.toMatchObject({ status: 404 });
    await addCollaborator(ravi, id, { userId: asha.id });
    await updateDeal(asha, id, { title: "Updated by collaborator" });
    await changeStage(asha, id, { toStage: "QUALIFIED" });
    expect((await listDeals(asha, {})).items.map((d) => [d.title, d.involvement])).toEqual([["Updated by collaborator", "collaborator"]]);
  });

  it("only owner or manager can add/remove; collaborators and outsiders cannot", async () => {
    const { manager, ravi, asha, kiran } = await makeTeam();
    const { id } = await makeDeal(ravi);
    await addCollaborator(ravi, id, { userId: asha.id });
    await expect(addCollaborator(asha, id, { userId: kiran.id })).rejects.toMatchObject({ status: 403 });
    await expect(removeCollaborator(asha, id, asha.id)).rejects.toMatchObject({ status: 403 });
    await expect(addCollaborator(kiran, id, { userId: kiran.id })).rejects.toMatchObject({ status: 404 });
    await addCollaborator(manager, id, { userId: kiran.id });
    await removeCollaborator(manager, id, asha.id);
    await removeCollaborator(ravi, id, kiran.id);
    expect((await events(id)).map((e) => e.type)).toEqual(["CREATED", "COLLABORATOR_ADDED", "COLLABORATOR_ADDED", "COLLABORATOR_REMOVED", "COLLABORATOR_REMOVED"]);
    await expect(getDealDetail(asha, id)).rejects.toMatchObject({ status: 404 });
  });

  it("rejects duplicates, the owner, managers and inactive users", async () => {
    const { manager, ravi, asha } = await makeTeam();
    const gone = await makeUser("REP", "Gone", { isActive: false });
    const { id } = await makeDeal(ravi);
    await addCollaborator(ravi, id, { userId: asha.id });
    await expect(addCollaborator(ravi, id, { userId: asha.id })).rejects.toMatchObject({ status: 409 });
    await expect(addCollaborator(ravi, id, { userId: ravi.id })).rejects.toMatchObject({ status: 422 });
    await expect(addCollaborator(ravi, id, { userId: manager.id })).rejects.toMatchObject({ status: 422 });
    await expect(addCollaborator(ravi, id, { userId: gone.id })).rejects.toMatchObject({ status: 422 });
    expect(await prisma.dealCollaborator.count({ where: { dealId: id } })).toBe(1);
  });

  it("the database itself refuses a duplicate collaborator row", async () => {
    const { ravi, asha } = await makeTeam();
    const { id } = await makeDeal(ravi);
    await prisma.dealCollaborator.create({ data: { dealId: id, userId: asha.id, addedById: ravi.id } });
    await expect(prisma.dealCollaborator.create({ data: { dealId: id, userId: asha.id, addedById: ravi.id } })).rejects.toThrow();
  });
});

describe("reassignment", () => {
  it("manager only; recorded with old and new owner; new owner leaves the collaborator list", async () => {
    const { manager, ravi, asha } = await makeTeam();
    const { id } = await makeDeal(ravi);
    await addCollaborator(ravi, id, { userId: asha.id });
    await expect(reassignDeal(ravi, id, { ownerId: asha.id })).rejects.toMatchObject({ status: 403 });
    await reassignDeal(manager, id, { ownerId: asha.id });
    const detail = await getDealDetail(manager, id);
    expect(detail.owner.id).toBe(asha.id);
    expect(detail.collaborators).toEqual([]);
    expect((await events(id)).at(-1)).toMatchObject({ type: "OWNER_CHANGED", fromOwnerId: ravi.id, toOwnerId: asha.id, actorId: manager.id });
    // Ravi lost access: he is neither owner nor collaborator now.
    await expect(getDealDetail(ravi, id)).rejects.toMatchObject({ status: 404 });
    await expect(reassignDeal(manager, id, { ownerId: asha.id })).rejects.toMatchObject({ code: "ALREADY_OWNER" });
  });
});

describe("audit timeline (goal 9)", () => {
  it("records creation, stage moves with reasons, reassignment, collaborators and notes, newest first", async () => {
    const { manager, ravi, asha } = await makeTeam();
    const { id } = await makeDeal(ravi, { value: "500000" });
    await changeStage(ravi, id, { toStage: "QUALIFIED" });
    await addCollaborator(ravi, id, { userId: asha.id });
    await changeStage(asha, id, { toStage: "NEW", reason: "Wrong contact" });
    await addNote(ravi, id, { note: "Called the CFO" });
    await reassignDeal(manager, id, { ownerId: asha.id });

    const tl = await getTimeline(manager, id);
    // Asha was a collaborator, so becoming owner also removes her from collaborators (logged first).
    expect(tl.map((e) => e.type)).toEqual(["OWNER_CHANGED", "COLLABORATOR_REMOVED", "NOTE_ADDED", "STAGE_CHANGED", "COLLABORATOR_ADDED", "STAGE_CHANGED", "CREATED"]);
    expect(tl[3]).toMatchObject({ actor: { name: asha.name }, fromStage: "QUALIFIED", toStage: "NEW", reason: "Wrong contact" });
    expect(tl[2].note).toBe("Called the CFO");
    expect(tl[6].metadata).toMatchObject({ value: "500000.00" });
  });

  it("the database rejects UPDATE and DELETE of events, even through Prisma", async () => {
    const { ravi } = await makeTeam();
    const { id } = await makeDeal(ravi);
    const [e] = await events(id);
    await expect(prisma.dealEvent.update({ where: { id: e.id }, data: { note: "rewritten" } })).rejects.toThrow(/append-only/);
    await expect(prisma.dealEvent.delete({ where: { id: e.id } })).rejects.toThrow(/append-only/);
    await expect(prisma.dealEvent.deleteMany({})).rejects.toThrow(/append-only/);
    await expect(prisma.$executeRawUnsafe(`UPDATE deal_events SET reason = 'x'`)).rejects.toThrow(/append-only/);
    expect(await events(id)).toHaveLength(1);
  });

  it("a hard delete of a deal with history is impossible (FK RESTRICT)", async () => {
    const { ravi } = await makeTeam();
    const { id } = await makeDeal(ravi);
    await expect(prisma.deal.delete({ where: { id } })).rejects.toThrow();
  });

  it("a failed mutation leaves no event behind (same transaction)", async () => {
    const { ravi } = await makeTeam();
    const { id } = await makeDeal(ravi);
    await expect(changeStage(ravi, id, { toStage: "WON" })).rejects.toThrow();
    expect(await events(id)).toHaveLength(1);
  });

  it("a rep cannot read the timeline of a deal they can't see", async () => {
    const { ravi, asha } = await makeTeam();
    const { id } = await makeDeal(ravi);
    await expect(getTimeline(asha, id)).rejects.toMatchObject({ status: 404 });
  });
});

describe("move helper sanity", () => {
  it("moveTo reaches every stage", async () => {
    const { ravi } = await makeTeam();
    for (const s of ["NEW", "QUALIFIED", "PROPOSAL", "NEGOTIATION", "WON", "LOST"] as const) {
      const { id } = await makeDeal(ravi);
      await moveTo(ravi, id, s);
      expect((await prisma.deal.findUniqueOrThrow({ where: { id } })).stage).toBe(s);
    }
  });
});
