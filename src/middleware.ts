import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySession } from "@/server/auth/session-token";

/**
 * Convenience only: sends signed-out visitors to /login instead of rendering a
 * page that would fail anyway. It is NOT the security boundary; every page and
 * API route re-checks the user (and their role) against the database.
 */
export async function middleware(req: NextRequest) {
  const signedIn = (await verifySession(req.cookies.get(SESSION_COOKIE)?.value)) !== null;
  const isLogin = req.nextUrl.pathname === "/login";
  if (!signedIn && !isLogin) return NextResponse.redirect(new URL("/login", req.url));
  if (signedIn && isLogin) return NextResponse.redirect(new URL("/", req.url));
  return NextResponse.next();
}

export const config = {
  // Pages only; API routes answer 401 themselves.
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico).*)"],
};
