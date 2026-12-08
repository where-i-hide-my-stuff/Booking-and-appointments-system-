import { describe, expect, it } from "vitest";
import { clientIpFrom } from "./client-ip";

const headers = (init: Record<string, string>) => new Headers(init);

describe("clientIpFrom", () => {
  it("uses the address our own proxy appended, not what the client claimed", () => {
    expect(clientIpFrom(headers({ "x-forwarded-for": "1.1.1.1, 2.2.2.2, 203.0.113.9" }))).toBe("203.0.113.9");
  });

  it("handles a single address", () => {
    expect(clientIpFrom(headers({ "x-forwarded-for": "203.0.113.9" }))).toBe("203.0.113.9");
  });

  it("falls back to x-real-ip, then to a shared bucket", () => {
    expect(clientIpFrom(headers({ "x-real-ip": "198.51.100.4" }))).toBe("198.51.100.4");
    expect(clientIpFrom(headers({}))).toBe("unknown");
  });
});
