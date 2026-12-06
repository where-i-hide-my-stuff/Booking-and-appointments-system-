import { describe, expect, it, vi } from "vitest";
import { sendViaResend } from "./mailer";

const mail = { to: "lina@example.com", subject: "Hello", text: "Body" };
const config = { apiKey: "re_test_key", from: "Clinic <bookings@example.com>" };

describe("sendViaResend", () => {
  it("posts the message to Resend with the API key", async () => {
    const fetchFn = vi.fn().mockResolvedValue(new Response("{}", { status: 200 }));
    await sendViaResend(mail, config, fetchFn as unknown as typeof fetch);

    const [url, init] = fetchFn.mock.calls[0];
    expect(url).toBe("https://api.resend.com/emails");
    expect(init.method).toBe("POST");
    expect(init.headers.Authorization).toBe("Bearer re_test_key");
    expect(JSON.parse(init.body)).toEqual({
      from: "Clinic <bookings@example.com>",
      to: ["lina@example.com"],
      subject: "Hello",
      text: "Body",
    });
  });

  it("throws with the provider's reason when sending fails, without leaking the key", async () => {
    const fetchFn = vi.fn().mockResolvedValue(new Response('{"message":"domain not verified"}', { status: 403 }));
    const error = await sendViaResend(mail, config, fetchFn as unknown as typeof fetch).catch((e: Error) => e);
    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toContain("403");
    expect((error as Error).message).toContain("domain not verified");
    expect((error as Error).message).not.toContain("re_test_key");
  });
});
