import { apiRoute } from "@/server/http";
import { getDashboard } from "@/server/services/dashboard";

export const GET = apiRoute(({ user }) => getDashboard(user));
