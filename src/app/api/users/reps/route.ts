import { apiRoute } from "@/server/http";
import { listActiveReps } from "@/server/services/users";

export const GET = apiRoute(({ user }) => listActiveReps(user));
