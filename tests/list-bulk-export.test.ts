import { describe, expect, it } from "vitest";
import { listDeals } from "@/server/services/deals";
import { bulkAdvance, bulkReassign } from "@/server/services/bulk";
import { addCollaborator } from "@/server/services/collaborators";
import { exportPipelineCsv, csvCell } from "@/server/services/export";
import { prisma } from "@/server/db";
import { at, events, makeCompany, makeDeal, makeTeam } from "./helpers";

describe("unified deal list: search, filter, sort, paginate (goal 6)", () => {
  async function fixture() {
    const team = await makeTeam();
    const { ravi, asha } = team;
    const acme = await makeCompany(ravi, "Acme Corp");
    const globex = await makeCompany(asha, "Globex");
    at("2026-11-01T10:00:00Z");
    await makeDeal(ravi, { companyId: acme.id, title: "Website revamp", value: "300000", expectedCloseDate: "2027-03-01" });
    at("2026-11-02T10:00:00Z");
    await makeDeal(ravi, { companyId: acme.id, title: "ERP rollout", value: "900000", expectedCloseDate: "2027-01-15", stage: "PROPOSAL" });
    at("2026-11-03T10:00:00Z");
    await makeDeal(asha, { companyId: globex.id, title: "Cloud migration", value: "450000", expectedCloseDate: "2027-02-01" });
    at("2026-11-04T10:00:00Z");
    await makeDeal(asha, { companyId: globex.id, title: "Acme-style kiosk", value: "120000", expectedCloseDate: "2026-12-20" });
    return { ...team, acme, globex };
  }
  const titles = (r: Awaited<ReturnType<typeof listDeals>>) => r.items.map((d) => d.title);

  it("text search matches deal title OR company name, case-insensitive", async () => {
    const { manager } = await fixture();
    expect(titles(await listDeals(manager, { q: "acme" })).sort()).toEqual(["Acme-style kiosk", "ERP rollout", "Website revamp"]);
    expect(titles(await listDeals(manager, { q: "CLOUD" }))).toEqual(["Cloud migration"]);
    expect((await listDeals(manager, { q: "nothing-matches" })).total).toBe(0);
  });

  it("filters by company, stage and owner, and combines them", async () => {
    const { manager, ravi, acme } = await fixture();
    expect(titles(await listDeals(manager, { companyId: acme.id })).sort()).toEqual(["ERP rollout", "Website revamp"]);
    expect(titles(await listDeals(manager, { stage: "PROPOSAL" }))).toEqual(["ERP rollout"]);
    expect((await listDeals(manager, { ownerId: ravi.id })).total).toBe(2);
    expect(titles(await listDeals(manager, { ownerId: ravi.id, stage: "NEW", q: "web" }))).toEqual(["Website revamp"]);
  });

  it("sorts by value, expected close date and last update, both directions", async () => {
    const { manager } = await fixture();
    expect(titles(await listDeals(manager, { sort: "value", dir: "desc" }))).toEqual(["ERP rollout", "Cloud migration", "Website revamp", "Acme-style kiosk"]);
    expect(titles(await listDeals(manager, { sort: "value", dir: "asc" }))[0]).toBe("Acme-style kiosk");
    expect(titles(await listDeals(manager, { sort: "expectedCloseDate", dir: "asc" }))).toEqual(["Acme-style kiosk", "ERP rollout", "Cloud migration", "Website revamp"]);
    expect(titles(await listDeals(manager, { sort: "updatedAt", dir: "desc" }))[0]).toBe("Acme-style kiosk");
  });

  it("rejects sort columns outside the whitelist", async () => {
    const { manager } = await fixture();
    await expect(listDeals(manager, { sort: "passwordHash" })).rejects.toMatchObject({ status: 422 });
    await expect(listDeals(manager, { sort: "value; DROP TABLE deals" })).rejects.toMatchObject({ status: 422 });
    await expect(listDeals(manager, { pageSize: "5000" })).rejects.toMatchObject({ status: 422 });
  });

  it("paginates on the server and reports the total", async () => {
    const { ravi } = await makeTeam();
    const c = await makeCompany(ravi);
    for (let i = 0; i < 23; i++) await makeDeal(ravi, { companyId: c.id, title: `Deal ${String(i).padStart(2, "0")}`, value: String(1000 + i) });
    const p1 = await listDeals(ravi, { sort: "value", dir: "asc", pageSize: "10", page: "1" });
    const p3 = await listDeals(ravi, { sort: "value", dir: "asc", pageSize: "10", page: "3" });
    expect(p1).toMatchObject({ total: 23, totalPages: 3, page: 1, pageSize: 10 });
    expect(p1.items).toHaveLength(10);
    expect(p3.items.map((d) => d.title)).toEqual(["Deal 20", "Deal 21", "Deal 22"]);
  });

  it("search and filters never widen a rep's scope", async () => {
    const { ravi, asha, globex } = await fixture();
    expect((await listDeals(ravi, { q: "cloud" })).total).toBe(0);
    expect((await listDeals(ravi, { companyId: globex.id })).total).toBe(0);
    expect((await listDeals(ravi, { ownerId: asha.id })).total).toBe(0);
  });

  it("rep involvement filter separates owned and collaborating deals", async () => {
    const { ravi, asha } = await makeTeam();
    await makeDeal(ravi, { title: "Mine" });
    const theirs = await makeDeal(asha, { title: "Theirs" });
    await addCollaborator(asha, theirs.id, { userId: ravi.id });
    expect(titles(await listDeals(ravi, {})).sort()).toEqual(["Mine", "Theirs"]);
    expect(titles(await listDeals(ravi, { involvement: "owner" }))).toEqual(["Mine"]);
    expect(titles(await listDeals(ravi, { involvement: "collaborator" }))).toEqual(["Theirs"]);
  });
});

describe("bulk actions (goal 7)", () => {
  it("bulk reassign: partial success with a reason per rejected deal, events only for successes", async () => {
    const { manager, ravi, asha } = await makeTeam();
    const a = await makeDeal(ravi, { title: "A" });
    const b = await makeDeal(ravi, { title: "B", stage: "WON" }); // closed deals can still change owner
    const c = await makeDeal(asha, { title: "C" }); // already Asha's
    const missing = "00000000-0000-4000-8000-000000000000";

    const res = await bulkReassign(manager, { dealIds: [a.id, b.id, c.id, missing], ownerId: asha.id });
    expect(res.succeeded).toBe(2);
    expect(res.rejected).toBe(2);
    const byId = Object.fromEntries(res.results.map((r) => [r.dealId, r]));
    expect(byId[a.id].status).toBe("succeeded");
    expect(byId[c.id]).toMatchObject({ status: "rejected", message: expect.stringContaining("already owned") });
    expect(byId[missing]).toMatchObject({ status: "rejected", message: "Deal not found." });

    expect((await events(a.id)).at(-1)).toMatchObject({ type: "OWNER_CHANGED", toOwnerId: asha.id });
    expect((await events(c.id)).some((e) => e.type === "OWNER_CHANGED")).toBe(false);
  });

  it("bulk reassign to an invalid owner fails up front", async () => {
    const { manager, ravi } = await makeTeam();
    const a = await makeDeal(ravi);
    await expect(bulkReassign(manager, { dealIds: [a.id], ownerId: manager.id })).rejects.toMatchObject({ status: 422 });
  });

  it("bulk advance: each eligible deal moves exactly one stage; closed and undecided Negotiation deals are rejected", async () => {
    const { manager, ravi } = await makeTeam();
    const n = await makeDeal(ravi, { title: "new" });
    const p = await makeDeal(ravi, { title: "proposal", stage: "PROPOSAL" });
    const g = await makeDeal(ravi, { title: "negotiation", stage: "NEGOTIATION" });
    const w = await makeDeal(ravi, { title: "won", stage: "WON" });
    const l = await makeDeal(ravi, { title: "lost", stage: "LOST" });

    const res = await bulkAdvance(manager, { dealIds: [n.id, p.id, g.id, w.id, l.id] });
    expect(res).toMatchObject({ succeeded: 2, rejected: 3 });
    const stage = async (id: string) => (await prisma.deal.findUniqueOrThrow({ where: { id } })).stage;
    expect(await stage(n.id)).toBe("QUALIFIED");
    expect(await stage(p.id)).toBe("NEGOTIATION");
    expect(await stage(g.id)).toBe("NEGOTIATION"); // never guessed
    const msg = Object.fromEntries(res.results.map((r) => [r.title, r.message]));
    expect(msg["negotiation"]).toMatch(/choose Won or Lost/);
    expect(msg["won"]).toMatch(/closed \(Won\)/);
    expect(msg["lost"]).toMatch(/closed \(Lost\)/);
  });

  it("bulk advance with an explicit outcome closes Negotiation deals", async () => {
    const { manager, ravi } = await makeTeam();
    const g = await makeDeal(ravi, { stage: "NEGOTIATION" });
    const res = await bulkAdvance(manager, { dealIds: [g.id], negotiationOutcome: "WON" });
    expect(res.results[0]).toMatchObject({ status: "succeeded", message: "Negotiation → Won" });
    expect((await prisma.deal.findUniqueOrThrow({ where: { id: g.id } })).previousStage).toBe("NEGOTIATION");
  });

  it("reps cannot run bulk actions; duplicate ids are processed once", async () => {
    const { manager, ravi, asha } = await makeTeam();
    const a = await makeDeal(ravi);
    await expect(bulkReassign(ravi, { dealIds: [a.id], ownerId: asha.id })).rejects.toMatchObject({ status: 403 });
    await expect(bulkAdvance(ravi, { dealIds: [a.id] })).rejects.toMatchObject({ status: 403 });
    const res = await bulkAdvance(manager, { dealIds: [a.id, a.id] });
    expect(res.results).toHaveLength(1);
    expect((await prisma.deal.findUniqueOrThrow({ where: { id: a.id } })).stage).toBe("QUALIFIED");
  });
});

describe("pipeline CSV (goal 7)", () => {
  it("contains every open deal the viewer can see, with weighted values, and no closed deals", async () => {
    const { manager, ravi, asha } = await makeTeam();
    const c = await makeCompany(ravi, "Acme, Inc.");
    await makeDeal(ravi, { companyId: c.id, title: "Open one", value: "1000000", stage: "NEGOTIATION" });
    await makeDeal(ravi, { companyId: c.id, title: "Closed one", value: "5", stage: "WON" });
    await makeDeal(asha, { title: "Asha's", value: "200000", stage: "QUALIFIED" });

    const csv = await exportPipelineCsv(manager);
    const lines = csv.trim().split("\r\n");
    expect(lines[0]).toBe("Company,Deal,Stage,Owner,Expected close date,Value (INR),Win probability (%),Weighted value (INR)");
    expect(lines).toHaveLength(3);
    expect(csv).toContain('"Acme, Inc.",Open one,Negotiation,Ravi Rep,2027-01-31,1000000.00,75,750000.00');
    expect(csv).toContain("Asha's");
    expect(csv).not.toContain("Closed one");

    const ravisCsv = await exportPipelineCsv(ravi);
    expect(ravisCsv).not.toContain("Asha's");
  });

  it("escapes quotes and neutralises spreadsheet formulas", () => {
    expect(csvCell('Say "hi"')).toBe('"Say ""hi"""');
    expect(csvCell("=HYPERLINK(\"http://evil\")")).toBe("\"'=HYPERLINK(\"\"http://evil\"\")\"");
    expect(csvCell("-5")).toBe("'-5");
    expect(csvCell("plain")).toBe("plain");
  });
});
