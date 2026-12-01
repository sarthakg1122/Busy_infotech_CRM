import { apiRoute } from "@/server/http";
import { getTimeline } from "@/server/services/timeline";

export const GET = apiRoute<{ id: string }>(({ user, params }) => getTimeline(user, params.id));
