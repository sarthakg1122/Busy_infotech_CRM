import { apiRoute } from "@/server/http";
import { dismissAlert } from "@/server/services/alerts";

export const POST = apiRoute<{ id: string }>(({ user, params }) => dismissAlert(user, params.id));
