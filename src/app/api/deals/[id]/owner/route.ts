import { apiRoute } from "@/server/http";
import { reassignDeal } from "@/server/services/ownership";

/** POST { ownerId } — manager only */
export const POST = apiRoute<{ id: string }>(({ user, params, body }) => reassignDeal(user, params.id, body));
