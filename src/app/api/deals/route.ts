import { apiRoute } from "@/server/http";
import { createDeal, listDeals } from "@/server/services/deals";

/** GET /api/deals?q=&companyId=&ownerId=&stage=&sort=value|expectedCloseDate|updatedAt&dir=asc|desc&page=&pageSize= */
export const GET = apiRoute(({ req, user }) => listDeals(user, Object.fromEntries(req.nextUrl.searchParams)));
export const POST = apiRoute(({ user, body }) => createDeal(user, body));
