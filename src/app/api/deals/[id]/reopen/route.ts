import { apiRoute } from "@/server/http";
import { reopenDeal } from "@/server/services/lifecycle";

export const POST = apiRoute<{ id: string }>(({ user, params, body }) => reopenDeal(user, params.id, body));
