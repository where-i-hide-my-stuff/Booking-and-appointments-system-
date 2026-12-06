import { beforeEach, describe, expect, it } from "vitest";
import { resetDb } from "../../../tests/helpers";
import { checkLimit, clearLimit, describeWait, recordHit } from "./rate-limit";

const T0 = new Date("2030-01-01T12:00:00Z");
const after = (seconds: number) => new Date(T0.getTime() + seconds * 1000);

beforeEach(resetDb);

describe("rate limiting", () => {
  it("allows requests until the limit is reached, then blocks with a retry time", async () => {
    for (let i = 0; i < 3; i++) {
      expect((await checkLimit("k", 3, T0)).allowed).toBe(true);
      await recordHit("k", 900, T0);
    }
    const status = await checkLimit("k", 3, after(60));
    expect(status).toEqual({ allowed: false, retryAfterSeconds: 840 });
  });

  it("lifts the block once the window has passed and restarts the count", async () => {
    for (let i = 0; i < 3; i++) await recordHit("k", 900, T0);
    expect((await checkLimit("k", 3, after(901))).allowed).toBe(true);
    await recordHit("k", 900, after(901)); // new window, count back to 1
    expect((await checkLimit("k", 3, after(902))).allowed).toBe(true);
  });

  it("keeps separate counters per key", async () => {
    for (let i = 0; i < 3; i++) await recordHit("a", 900, T0);
    expect((await checkLimit("a", 3, T0)).allowed).toBe(false);
    expect((await checkLimit("b", 3, T0)).allowed).toBe(true);
  });

  it("clearing a key resets it", async () => {
    for (let i = 0; i < 3; i++) await recordHit("k", 900, T0);
    await clearLimit("k");
    expect((await checkLimit("k", 3, T0)).allowed).toBe(true);
  });

  it("doesn't lose counts when hits arrive concurrently", async () => {
    await Promise.all(Array.from({ length: 8 }, () => recordHit("k", 900, T0)));
    expect((await checkLimit("k", 8, T0)).allowed).toBe(false);
    expect((await checkLimit("k", 9, T0)).allowed).toBe(true);
  });

  it("describes waits in friendly units", () => {
    expect(describeWait(20)).toBe("a minute");
    expect(describeWait(840)).toBe("14 minutes");
  });
});
