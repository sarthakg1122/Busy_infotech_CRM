import { apiRoute } from "@/server/http";
import { removeCollaborator } from "@/server/services/collaborators";

export const DELETE = apiRoute<{ id: string; userId: string }>(({ user, params }) =>
  removeCollaborator(user, params.id, params.userId),
);
