import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySession } from "@/features/auth/session";

/**
 * Optimistic gate: bounces anonymous visitors before a page renders.
 * Real authorization still happens server-side in `requireUser` and the service layer.
 */
export async function proxy(request: NextRequest) {
  const session = await verifySession(request.cookies.get(SESSION_COOKIE)?.value);
  const { pathname, search } = request.nextUrl;

  if (!session) {
    const login = new URL("/login", request.url);
    login.searchParams.set("next", pathname + search);
    return NextResponse.redirect(login);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/book/:path*", "/appointments/:path*", "/doctor/:path*", "/admin/:path*"],
};
