import { apiRoute } from "@/server/http";
import { bulkReassign } from "@/server/services/bulk";

/** POST { dealIds: string[], ownerId } → per-deal results */
export const POST = apiRoute(({ user, body }) => bulkReassign(user, body));
