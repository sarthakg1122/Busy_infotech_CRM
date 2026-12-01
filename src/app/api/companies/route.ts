import { apiRoute } from "@/server/http";
import { createCompany, listCompanies } from "@/server/services/companies";

export const GET = apiRoute(({ req, user }) => listCompanies(user, Object.fromEntries(req.nextUrl.searchParams)));
export const POST = apiRoute(({ user, body }) => createCompany(user, body));
