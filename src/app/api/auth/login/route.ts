import { NextResponse, type NextRequest } from "next/server";
import { authenticate } from "@/server/services/auth";
import { signSession, SESSION_COOKIE, SESSION_TTL_SECONDS } from "@/server/auth/session-token";
import { assertSameOrigin, errorResponse } from "@/server/http";

export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    const { id } = await authenticate(await req.json().catch(() => ({})));
    const res = NextResponse.json({ ok: true });
    res.cookies.set(SESSION_COOKIE, await signSession(id), {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: SESSION_TTL_SECONDS,
    });
    return res;
  } catch (e) {
    return errorResponse(e);
  }
}
