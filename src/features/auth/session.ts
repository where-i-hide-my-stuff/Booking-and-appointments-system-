import { jwtVerify, SignJWT } from "jose";
import { z } from "zod";
import { env } from "@/lib/env";

export const SESSION_COOKIE = "session";
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7;

const payloadSchema = z.object({
  sub: z.uuid(),
  role: z.enum(["patient", "doctor", "admin"]),
});

export type SessionPayload = { userId: string; role: z.infer<typeof payloadSchema>["role"] };

const key = () => new TextEncoder().encode(env().SESSION_SECRET);

export async function signSession(payload: SessionPayload, expiresInSeconds = SESSION_MAX_AGE_SECONDS) {
  return new SignJWT({ role: payload.role })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(payload.userId)
    .setIssuedAt()
    .setExpirationTime(`${expiresInSeconds}s`)
    .sign(key());
}

/** Returns the payload for a valid, unexpired token, otherwise `null`. Never throws. */
export async function verifySession(token: string | undefined): Promise<SessionPayload | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key(), { algorithms: ["HS256"] });
    const parsed = payloadSchema.safeParse(payload);
    return parsed.success ? { userId: parsed.data.sub, role: parsed.data.role } : null;
  } catch {
    return null;
  }
}
