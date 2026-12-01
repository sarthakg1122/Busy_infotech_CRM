import { describe, expect, it } from "vitest";
import { prisma } from "@/server/db";
import { createCompany, getCompany, listCompanies, setCompanyArchived, updateCompany } from "@/server/services/companies";
import { getDealDetail, listDeals, updateDeal } from "@/server/services/deals";
import { authenticate } from "@/server/services/auth";
import { hashPassword } from "@/server/auth/password";
import { signSession, verifySession } from "@/server/auth/session-token";
import { addCollaborator } from "@/server/services/collaborators";
import { makeCompany, makeDeal, makeTeam, makeUser } from "./helpers";

describe("authentication", () => {
  it("accepts the right password (email case-insensitive) and rejects everything else the same way", async () => {
    const u = await prisma.user.create({ data: { name: "A", email: "a@test.in", passwordHash: await hashPassword("s3cret!"), role: "REP" } });
    await expect(authenticate({ email: "A@Test.in", password: "s3cret!" })).resolves.toEqual({ id: u.id });
    await expect(authenticate({ email: "a@test.in", password: "wrong" })).rejects.toMatchObject({ status: 401, message: "Invalid email or password." });
    await expect(authenticate({ email: "nobody@test.in", password: "s3cret!" })).rejects.toMatchObject({ status: 401, message: "Invalid email or password." });
    await prisma.user.update({ where: { id: u.id }, data: { isActive: false } });
    await expect(authenticate({ email: "a@test.in", password: "s3cret!" })).rejects.toMatchObject({ status: 401 });
  });

  it("session tokens round-trip and tampered tokens are rejected", async () => {
    const token = await signSession("user-123");
    expect(await verifySession(token)).toBe("user-123");
    expect(await verifySession(token.slice(0, -2) + "xx")).toBeNull();
    expect(await verifySession(undefined)).toBeNull();
  });
});

describe("deal visibility (goal 1)", () => {
  it("manager sees every deal; a rep sees only owned + collaborating deals", async () => {
    const { manager, ravi, asha, kiran } = await makeTeam();
    const r1 = await makeDeal(ravi, { title: "Ravi owns" });
    const a1 = await makeDeal(asha, { title: "Asha owns" });
    const a2 = await makeDeal(asha, { title: "Asha owns, Ravi collaborates" });
    await addCollaborator(asha, a2.id, { userId: ravi.id });

    const titles = async (actor: typeof ravi) => (await listDeals(actor, {})).items.map((d) => d.title).sort();
    expect(await titles(manager)).toHaveLength(3);
    expect(await titles(ravi)).toEqual(["Asha owns, Ravi collaborates", "Ravi owns"]);
    expect(await titles(kiran)).toEqual([]);

    // Direct access by id (as if the URL were edited) is a 404, not a 403, so ids can't be probed.
    await expect(getDealDetail(ravi, a1.id)).rejects.toMatchObject({ status: 404 });
    await expect(updateDeal(kiran, r1.id, { title: "hijack" })).rejects.toMatchObject({ status: 404 });
    await expect(getDealDetail(ravi, a2.id)).resolves.toMatchObject({ title: "Asha owns, Ravi collaborates" });
    await expect(getDealDetail(manager, a1.id)).resolves.toMatchObject({ title: "Asha owns" });
  });

  it("a rep sees a company through a deal, but not the other deals in it", async () => {
    const { ravi, asha } = await makeTeam();
    const company = await makeCompany(asha, "Shared Co");
    await makeDeal(asha, { companyId: company.id, title: "Asha's private deal" });
    const shared = await makeDeal(asha, { companyId: company.id, title: "Shared deal" });
    await addCollaborator(asha, shared.id, { userId: ravi.id });

    const viewed = await getCompany(ravi, company.id);
    expect(viewed.deals.map((d) => d.title)).toEqual(["Shared deal"]);
    expect(viewed.permissions.canEdit).toBe(false); // seeing is not owning
    await expect(updateCompany(ravi, company.id, { name: "Renamed" })).rejects.toMatchObject({ status: 403 });
  });

  it("a rep cannot see a company they have no link to", async () => {
    const { ravi, asha } = await makeTeam();
    const c = await makeCompany(asha);
    await expect(getCompany(ravi, c.id)).rejects.toMatchObject({ status: 404 });
    expect((await listCompanies(ravi, {})).total).toBe(0);
  });
});

describe("companies (goal 2)", () => {
  it("rep creates a company they own; manager must choose an owning rep", async () => {
    const { manager, ravi } = await makeTeam();
    const c = await createCompany(ravi, { name: "Acme", industry: "Retail", website: "acme.in" });
    const saved = await prisma.company.findUniqueOrThrow({ where: { id: c.id } });
    expect(saved).toMatchObject({ ownerId: ravi.id, website: "https://acme.in" });

    await expect(createCompany(manager, { name: "X", industry: "Y", website: "x.in" })).rejects.toMatchObject({ status: 403 });
    await expect(createCompany(manager, { name: "X", industry: "Y", website: "x.in", ownerId: manager.id })).rejects.toMatchObject({ status: 422 });
    await expect(createCompany(manager, { name: "X", industry: "Y", website: "x.in", ownerId: ravi.id })).resolves.toBeDefined();
  });

  it("rejects bad input, including non-http websites", async () => {
    const { ravi } = await makeTeam();
    await expect(createCompany(ravi, { name: "", industry: "Y", website: "x.in" })).rejects.toMatchObject({ status: 422 });
    // Website is required (the brief lists it among a company's fields).
    await expect(createCompany(ravi, { name: "X", industry: "Y" })).rejects.toMatchObject({ status: 422 });
    await expect(createCompany(ravi, { name: "X", industry: "Y", website: "" })).rejects.toMatchObject({ status: 422 });
    await expect(updateCompany(ravi, (await makeCompany(ravi)).id, { website: "" })).rejects.toMatchObject({ status: 422 });
    await expect(createCompany(ravi, { name: "X", industry: "Y", website: "javascript:alert(1)" })).rejects.toMatchObject({ status: 422 });
  });

  it("only a manager may change the owner; owner may edit other fields", async () => {
    const { manager, ravi, asha } = await makeTeam();
    const c = await makeCompany(ravi);
    await updateCompany(ravi, c.id, { name: "New name", industry: "Fintech" });
    await expect(updateCompany(ravi, c.id, { ownerId: asha.id })).rejects.toMatchObject({ status: 403 });
    await updateCompany(manager, c.id, { ownerId: asha.id });
    expect((await prisma.company.findUniqueOrThrow({ where: { id: c.id } })).ownerId).toBe(asha.id);
  });

  it("archive hides the company but keeps its deals; restore brings it back; reps cannot archive", async () => {
    const { manager, ravi } = await makeTeam();
    const c = await makeCompany(ravi, "Archive Me");
    const d = await makeDeal(ravi, { companyId: c.id });

    await expect(setCompanyArchived(ravi, c.id, true)).rejects.toMatchObject({ status: 403 });
    await setCompanyArchived(manager, c.id, true);

    expect((await listCompanies(manager, {})).items.map((x) => x.name)).not.toContain("Archive Me");
    expect((await listCompanies(manager, { archived: "true" })).items.map((x) => x.name)).toContain("Archive Me");
    await expect(listCompanies(ravi, { archived: "true" })).rejects.toMatchObject({ status: 403 });
    // "archived=false" must not be read as true (z.coerce.boolean pitfall).
    expect((await listCompanies(manager, { archived: "false" })).items.map((x) => x.name)).not.toContain("Archive Me");

    // The deal survives and is still reachable.
    const deal = await prisma.deal.findUniqueOrThrow({ where: { id: d.id } });
    expect(deal.deletedAt).toBeNull();
    expect((await getDealDetail(ravi, d.id)).company.archived).toBe(true);

    await setCompanyArchived(manager, c.id, false);
    expect((await listCompanies(manager, {})).items.map((x) => x.name)).toContain("Archive Me");
  });

  it("cannot add a deal to an archived company", async () => {
    const { manager, ravi } = await makeTeam();
    const c = await makeCompany(ravi);
    await setCompanyArchived(manager, c.id, true);
    await expect(makeDeal(ravi, { companyId: c.id })).rejects.toMatchObject({ code: "COMPANY_ARCHIVED" });
  });

  it("inactive users cannot own companies", async () => {
    const { manager } = await makeTeam();
    const gone = await makeUser("REP", "Left Company", { isActive: false });
    await expect(createCompany(manager, { name: "X", industry: "Y", website: "x.in", ownerId: gone.id })).rejects.toMatchObject({ status: 422 });
  });
});
