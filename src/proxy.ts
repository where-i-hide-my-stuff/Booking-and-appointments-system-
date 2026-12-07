import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySession } from "@/features/auth/session";

const PROTECTED_PREFIXES = ["/book", "/appointments", "/doctor", "/admin"];

/**
 * Every page shows who is signed in (the header), so no page may be reused from the browser's
 * back/forward cache. `no-store` makes Back re-ask the server, which then redirects a signed-out
 * visitor to /login instead of replaying a stale private page.
 */
function noStore(response: NextResponse) {
  response.headers.set("Cache-Control", "no-store, max-age=0");
  return response;
}

/**
 * Optimistic gate: bounces anonymous visitors before a protected page renders.
 * Real authorization still happens server-side in `requireUser` and the service layer.
 */
export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const isProtected = PROTECTED_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));

  if (isProtected) {
    const session = await verifySession(request.cookies.get(SESSION_COOKIE)?.value);
    if (!session) {
      const login = new URL("/login", request.url);
      login.searchParams.set("next", pathname + search);
      return noStore(NextResponse.redirect(login));
    }
  }
  return noStore(NextResponse.next());
}

export const config = {
  // All pages, but not static assets or the JSON API.
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico).*)"],
};
