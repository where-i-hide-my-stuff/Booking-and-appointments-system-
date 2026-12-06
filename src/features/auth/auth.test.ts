import { SignJWT } from "jose";
import { beforeEach, describe, expect, it } from "vitest";
import { resetDb } from "../../../tests/helpers";
import { loginSchema, registerSchema, safeRedirectPath } from "./schemas";
import { AuthError, authenticate, registerPatient } from "./service";
import { signSession, verifySession } from "./session";

const USER_ID = "4f9c2b0e-8a52-4a43-9d1e-3b6f0c2a7d11";

describe("registerSchema", () => {
  const valid = { name: "Lina Haddad", email: "  Lina@Example.COM ", password: "abcdefg1" };

  it("normalizes the email and accepts a valid payload", () => {
    expect(registerSchema.parse(valid).email).toBe("lina@example.com");
  });

  it.each([
    ["too short", "abc1"],
    ["no number", "abcdefghij"],
    ["no letter", "12345678"],
    ["too long for bcrypt", "a1".repeat(40)],
  ])("rejects a password that is %s", (_label, password) => {
    expect(registerSchema.safeParse({ ...valid, password }).success).toBe(false);
  });

  it("treats an empty phone as absent and rejects junk phones", () => {
    expect(registerSchema.parse({ ...valid, phone: "" }).phone).toBeUndefined();
    expect(registerSchema.safeParse({ ...valid, phone: "call me" }).success).toBe(false);
    expect(registerSchema.parse({ ...valid, phone: "+961 70 123 456" }).phone).toBe("+961 70 123 456");
  });

  it("rejects an invalid email", () => {
    expect(loginSchema.safeParse({ email: "nope", password: "x" }).success).toBe(false);
  });
});

describe("safeRedirectPath", () => {
  it("allows same-site paths", () => {
    expect(safeRedirectPath("/appointments?x=1")).toBe("/appointments?x=1");
  });
  it.each(["https://evil.test", "//evil.test", "/\\evil.test", "javascript:alert(1)", "", null, undefined])(
    "falls back for %s",
    (value) => {
      expect(safeRedirectPath(value as string, "/home")).toBe("/home");
    },
  );
});

describe("session tokens", () => {
  it("round-trips a signed session", async () => {
    const token = await signSession({ userId: USER_ID, role: "doctor" });
    expect(await verifySession(token)).toEqual({ userId: USER_ID, role: "doctor" });
  });

  it("rejects a missing, garbage or tampered token", async () => {
    expect(await verifySession(undefined)).toBeNull();
    expect(await verifySession("not.a.jwt")).toBeNull();
    const token = await signSession({ userId: USER_ID, role: "patient" });
    const [h, , s] = token.split(".");
    const forgedPayload = Buffer.from(JSON.stringify({ sub: USER_ID, role: "admin" })).toString("base64url");
    expect(await verifySession(`${h}.${forgedPayload}.${s}`)).toBeNull();
  });

  it("rejects an expired token", async () => {
    const token = await signSession({ userId: USER_ID, role: "patient" }, -10);
    expect(await verifySession(token)).toBeNull();
  });

  it("rejects a token signed with a different secret", async () => {
    const other = await new SignJWT({ role: "admin" })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject(USER_ID)
      .setExpirationTime("1h")
      .sign(new TextEncoder().encode("a-completely-different-secret-value-0000"));
    expect(await verifySession(other)).toBeNull();
  });

  it("rejects a validly signed token with an unknown role", async () => {
    const token = await new SignJWT({ role: "superuser" })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject(USER_ID)
      .setExpirationTime("1h")
      .sign(new TextEncoder().encode(process.env.SESSION_SECRET!));
    expect(await verifySession(token)).toBeNull();
  });
});

describe("registerPatient / authenticate", () => {
  beforeEach(resetDb);
  const input = { name: "Lina Haddad", email: "lina@example.com", password: "Passw0rdOK" };

  it("creates a patient, never storing the plain password", async () => {
    const user = await registerPatient(input);
    expect(user).toMatchObject({ email: "lina@example.com", role: "patient" });
    expect(user).not.toHaveProperty("passwordHash");
  });

  it("rejects a duplicate email", async () => {
    await registerPatient(input);
    await expect(registerPatient(input)).rejects.toMatchObject({ code: "EMAIL_TAKEN" });
  });

  it("logs in with the right password", async () => {
    const created = await registerPatient(input);
    const user = await authenticate({ email: input.email, password: input.password });
    expect(user.id).toBe(created.id);
  });

  it("gives the same error for a wrong password and an unknown email", async () => {
    await registerPatient(input);
    const wrongPassword = authenticate({ email: input.email, password: "wrong-password1" });
    const unknownEmail = authenticate({ email: "ghost@example.com", password: "whatever1" });
    await expect(wrongPassword).rejects.toBeInstanceOf(AuthError);
    await expect(unknownEmail).rejects.toBeInstanceOf(AuthError);
    await expect(wrongPassword).rejects.toThrow("Invalid email or password");
    await expect(unknownEmail).rejects.toThrow("Invalid email or password");
  });
});
