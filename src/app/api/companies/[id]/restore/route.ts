import { apiRoute } from "@/server/http";
import { setCompanyArchived } from "@/server/services/companies";

export const POST = apiRoute<{ id: string }>(({ user, params }) => setCompanyArchived(user, params.id, false));
