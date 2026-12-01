/**
 * Errors a service may throw on purpose. The HTTP layer maps each to a status
 * code and a JSON body; anything else becomes a generic 500 so database errors
 * and stack traces never reach the client.
 */
export class AppError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = "AppError";
  }
}

export const unauthenticated = () => new AppError(401, "UNAUTHENTICATED", "Please sign in to continue.");

export const forbidden = (message = "You do not have permission to do that.") =>
  new AppError(403, "FORBIDDEN", message);

/**
 * Deliberately the same response for "does not exist" and "exists but you may not
 * see it", so a rep cannot probe for other reps' deal IDs.
 */
export const notFound = (what: string) => new AppError(404, "NOT_FOUND", `${what} not found.`);

export const invalid = (message: string, details?: unknown) =>
  new AppError(422, "VALIDATION_FAILED", message, details);

export const ruleViolation = (code: string, message: string) => new AppError(422, code, message);

export const conflict = (message: string) => new AppError(409, "CONFLICT", message);
