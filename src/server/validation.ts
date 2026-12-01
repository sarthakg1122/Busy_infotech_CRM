import type { z } from "zod";
import { invalid } from "./errors";

/** Validate untrusted input; on failure throw a 422 listing each bad field. */
export function parse<T extends z.ZodType>(schema: T, input: unknown): z.infer<T> {
  const result = schema.safeParse(input);
  if (!result.success) {
    const fields = result.error.issues.map((i) => ({ field: i.path.join("."), message: i.message }));
    const first = fields[0];
    throw invalid(first ? `${first.field ? first.field + ": " : ""}${first.message}` : "Invalid input.", { fields });
  }
  return result.data;
}

import { z as zod } from "zod";

/**
 * Query-string boolean. `z.coerce.boolean()` would turn the string "false" into
 * true, so accept only explicit values.
 */
export const boolParam = zod
  .union([zod.boolean(), zod.enum(["true", "false", "1", "0"])])
  .optional()
  .transform((v) => v === true || v === "true" || v === "1");
