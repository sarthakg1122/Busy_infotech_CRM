import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { AppError, forbidden } from "./errors";
import { requireUser } from "./auth/current-user";
import type { Actor } from "./access";

type Params = Record<string, string>;
type Handler<P extends Params> = (ctx: { req: NextRequest; user: Actor; params: P; body: unknown }) => Promise<unknown>;

const MUTATING = new Set(["POST", "PATCH", "PUT", "DELETE"]);

/**
 * Wraps every authenticated API route:
 *  1. rejects cross-site mutations (Origin must match Host), on top of SameSite=Lax cookies;
 *  2. resolves the signed-in user (401 if none);
 *  3. parses the JSON body;
 *  4. turns AppErrors into { error: { code, message } } with the right status,
 *     and anything unexpected into a generic 500 (details are logged, never sent).
 */
export function apiRoute<P extends Params = Params>(handler: Handler<P>) {
  return async (req: NextRequest, context: { params: Promise<P> }) => {
    try {
      if (MUTATING.has(req.method)) assertSameOrigin(req);
      const user = await requireUser();
      const params = (await context?.params) ?? ({} as P);
      const body = MUTATING.has(req.method) ? await readJson(req) : undefined;
      const result = await handler({ req, user, params, body });
      if (result instanceof Response) return result;
      return NextResponse.json(result ?? { ok: true });
    } catch (e) {
      return errorResponse(e);
    }
  };
}

export function errorResponse(e: unknown): NextResponse {
  if (e instanceof AppError) {
    return NextResponse.json({ error: { code: e.code, message: e.message, details: e.details } }, { status: e.status });
  }
  console.error("Unhandled API error", e);
  return NextResponse.json(
    { error: { code: "INTERNAL", message: "Something went wrong on our side. Please try again." } },
    { status: 500 },
  );
}

export function assertSameOrigin(req: NextRequest): void {
  const origin = req.headers.get("origin");
  if (!origin) return; // non-browser clients (curl, tests) send no Origin; cookies still required
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (!host || new URL(origin).host !== host) throw forbidden("Cross-site request rejected.");
}

async function readJson(req: NextRequest): Promise<unknown> {
  const text = await req.text();
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    throw new AppError(400, "BAD_JSON", "Request body must be valid JSON.");
  }
}
