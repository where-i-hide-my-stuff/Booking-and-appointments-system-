import type { UserRole } from "@/db/schema";

/** Where each kind of user lands after signing in. */
export const HOME_BY_ROLE: Record<UserRole, string> = {
  patient: "/appointments",
  doctor: "/doctor",
  admin: "/admin",
};
