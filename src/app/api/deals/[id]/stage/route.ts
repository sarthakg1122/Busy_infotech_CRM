import { apiRoute } from "@/server/http";
import { changeStage } from "@/server/services/lifecycle";

/** POST { toStage, reason? } */
export const POST = apiRoute<{ id: string }>(({ user, params, body }) => changeStage(user, params.id, body));
