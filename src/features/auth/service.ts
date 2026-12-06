import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { db, type Db } from "@/db/client";
import { users, type User } from "@/db/schema";
import type { LoginInput, RegisterInput } from "./schemas";

export class AuthError extends Error {
  constructor(
    public code: "EMAIL_TAKEN" | "INVALID_CREDENTIALS",
    message: string,
  ) {
    super(message);
    this.name = "AuthError";
  }
}

const BCRYPT_COST = 10;
// Compared against when the email is unknown, so response time doesn't reveal which emails exist.
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", BCRYPT_COST);

export type PublicUser = Pick<User, "id" | "name" | "email" | "role">;
const toPublic = (u: User): PublicUser => ({ id: u.id, name: u.name, email: u.email, role: u.role });

function isUniqueViolation(err: unknown): boolean {
  const e = err as { code?: string; cause?: { code?: string } };
  return e?.code === "23505" || e?.cause?.code === "23505";
}

/** Self-service sign-up always creates a patient. Staff accounts are created by an admin. */
export async function registerPatient(input: RegisterInput, d: Db = db): Promise<PublicUser> {
  const passwordHash = await bcrypt.hash(input.password, BCRYPT_COST);
  try {
    const [user] = await d
      .insert(users)
      .values({ name: input.name, email: input.email, phone: input.phone, passwordHash, role: "patient" })
      .returning();
    return toPublic(user);
  } catch (err) {
    if (isUniqueViolation(err)) throw new AuthError("EMAIL_TAKEN", "An account with this email already exists");
    throw err;
  }
}

export async function authenticate(input: LoginInput, d: Db = db): Promise<PublicUser> {
  const [user] = await d.select().from(users).where(eq(users.email, input.email)).limit(1);
  const ok = await bcrypt.compare(input.password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !ok) throw new AuthError("INVALID_CREDENTIALS", "Invalid email or password");
  return toPublic(user);
}

export async function getUserById(id: string, d: Db = db): Promise<PublicUser | null> {
  const [user] = await d.select().from(users).where(eq(users.id, id)).limit(1);
  return user ? toPublic(user) : null;
}
