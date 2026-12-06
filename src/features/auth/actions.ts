"use server";

import { validationFailure, type ActionResult } from "@/lib/action-result";
import { HOME_BY_ROLE } from "./home";
import { headers } from "next/headers";
import { setSessionCookie } from "./dal";
import { loginSchema, registerSchema, safeRedirectPath } from "./schemas";
import { checkLimit, clearLimit, describeWait, recordHit } from "./rate-limit";
import { AuthError, authenticate, registerPatient } from "./service";

// Failed sign-ins: 5 per email and 30 per IP in 15 minutes. Sign-ups: 10 per IP per hour.
const LOGIN_WINDOW = 15 * 60;
const LOGIN_PER_EMAIL = 5;
const LOGIN_PER_IP = 30;
const REGISTER_WINDOW = 60 * 60;
const REGISTER_PER_IP = 10;

async function clientIp() {
  const forwarded = (await headers()).get("x-forwarded-for");
  return forwarded?.split(",")[0].trim() || "unknown";
}

const tooMany = (seconds: number): ActionResult<never> => ({
  ok: false,
  error: `Too many attempts. Please try again in ${describeWait(seconds)}.`,
});


export async function registerAction(values: unknown, next?: string): Promise<ActionResult<{ redirectTo: string }>> {
  const parsed = registerSchema.safeParse(values);
  if (!parsed.success) return validationFailure(parsed.error);
  const ipKey = `register:ip:${await clientIp()}`;
  const blocked = await checkLimit(ipKey, REGISTER_PER_IP);
  if (!blocked.allowed) return tooMany(blocked.retryAfterSeconds);
  await recordHit(ipKey, REGISTER_WINDOW);
  try {
    const user = await registerPatient(parsed.data);
    await setSessionCookie(user);
    return { ok: true, redirectTo: safeRedirectPath(next, HOME_BY_ROLE[user.role]) };
  } catch (err) {
    if (err instanceof AuthError) return { ok: false, error: err.message, fieldErrors: { email: [err.message] } };
    console.error("register failed", err);
    return { ok: false, error: "Something went wrong. Please try again." };
  }
}

export async function loginAction(values: unknown, next?: string): Promise<ActionResult<{ redirectTo: string }>> {
  const parsed = loginSchema.safeParse(values);
  if (!parsed.success) return validationFailure(parsed.error);
  const emailKey = `login:email:${parsed.data.email}`;
  const ipKey = `login:ip:${await clientIp()}`;
  const [byEmail, byIp] = await Promise.all([checkLimit(emailKey, LOGIN_PER_EMAIL), checkLimit(ipKey, LOGIN_PER_IP)]);
  if (!byEmail.allowed || !byIp.allowed) return tooMany(Math.max(byEmail.retryAfterSeconds, byIp.retryAfterSeconds));
  try {
    const user = await authenticate(parsed.data);
    await clearLimit(emailKey);
    await setSessionCookie(user);
    return { ok: true, redirectTo: safeRedirectPath(next, HOME_BY_ROLE[user.role]) };
  } catch (err) {
    if (err instanceof AuthError) {
      // Count by email even when it doesn't exist, so the limiter reveals nothing about which emails are registered.
      await Promise.all([recordHit(emailKey, LOGIN_WINDOW), recordHit(ipKey, LOGIN_WINDOW)]);
      return { ok: false, error: err.message };
    }
    console.error("login failed", err);
    return { ok: false, error: "Something went wrong. Please try again." };
  }
}
