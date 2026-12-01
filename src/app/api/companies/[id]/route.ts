import { apiRoute } from "@/server/http";
import { getCompany, updateCompany } from "@/server/services/companies";

export const GET = apiRoute<{ id: string }>(({ user, params }) => getCompany(user, params.id));
export const PATCH = apiRoute<{ id: string }>(({ user, params, body }) => updateCompany(user, params.id, body));
