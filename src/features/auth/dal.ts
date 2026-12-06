import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { UserRole } from "@/db/schema";
import { getUserById, type PublicUser } from "./service";
import { SESSION_COOKIE, SESSION_MAX_AGE_SECONDS, signSession, verifySession } from "./session";

export async function setSessionCookie(user: PublicUser) {
  const token = await signSession({ userId: user.id, role: user.role });
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
}

export async function clearSessionCookie() {
  (await cookies()).delete(SESSION_COOKIE);
}

/** The signed-in user, re-read from the database so role changes and deletions take effect immediately. */
export const getCurrentUser = cache(async (): Promise<PublicUser | null> => {
  const session = await verifySession((await cookies()).get(SESSION_COOKIE)?.value);
  return session ? getUserById(session.userId) : null;
});

/** Use in server components and actions. Redirects to login, or home if the role isn't allowed. */
export async function requireUser(roles?: UserRole[], returnTo?: string): Promise<PublicUser> {
  const user = await getCurrentUser();
  if (!user) redirect(returnTo ? `/login?next=${encodeURIComponent(returnTo)}` : "/login");
  if (roles && !roles.includes(user.role)) redirect("/");
  return user;
}
