"use server";

import { validationFailure, type ActionResult } from "@/lib/action-result";
import { HOME_BY_ROLE } from "./home";
import { setSessionCookie } from "./dal";
import { loginSchema, registerSchema, safeRedirectPath } from "./schemas";
import { AuthError, authenticate, registerPatient } from "./service";


export async function registerAction(values: unknown, next?: string): Promise<ActionResult<{ redirectTo: string }>> {
  const parsed = registerSchema.safeParse(values);
  if (!parsed.success) return validationFailure(parsed.error);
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
  try {
    const user = await authenticate(parsed.data);
    await setSessionCookie(user);
    return { ok: true, redirectTo: safeRedirectPath(next, HOME_BY_ROLE[user.role]) };
  } catch (err) {
    if (err instanceof AuthError) return { ok: false, error: err.message };
    console.error("login failed", err);
    return { ok: false, error: "Something went wrong. Please try again." };
  }
}
