import { apiRoute } from "@/server/http";
import { deleteDeal, getDealDetail, updateDeal } from "@/server/services/deals";

export const GET = apiRoute<{ id: string }>(({ user, params }) => getDealDetail(user, params.id));
export const PATCH = apiRoute<{ id: string }>(({ user, params, body }) => updateDeal(user, params.id, body));
export const DELETE = apiRoute<{ id: string }>(({ user, params }) => deleteDeal(user, params.id));
