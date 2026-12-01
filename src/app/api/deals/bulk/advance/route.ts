import { apiRoute } from "@/server/http";
import { bulkAdvance } from "@/server/services/bulk";

/** POST { dealIds: string[], negotiationOutcome?: "WON" | "LOST" } → per-deal results */
export const POST = apiRoute(({ user, body }) => bulkAdvance(user, body));
