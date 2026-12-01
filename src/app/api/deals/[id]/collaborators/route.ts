import { apiRoute } from "@/server/http";
import { addCollaborator } from "@/server/services/collaborators";

/** POST { userId } */
export const POST = apiRoute<{ id: string }>(({ user, params, body }) => addCollaborator(user, params.id, body));
