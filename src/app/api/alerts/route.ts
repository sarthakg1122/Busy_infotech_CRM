import { apiRoute } from "@/server/http";
import { listActiveAlerts } from "@/server/services/alerts";

export const GET = apiRoute(({ user }) => listActiveAlerts(user));
