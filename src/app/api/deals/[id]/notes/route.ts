import { apiRoute } from "@/server/http";
import { addNote } from "@/server/services/notes";

/** POST { note }. Notes cannot be edited or deleted, so there is no PATCH/DELETE. */
export const POST = apiRoute<{ id: string }>(({ user, params, body }) => addNote(user, params.id, body));
