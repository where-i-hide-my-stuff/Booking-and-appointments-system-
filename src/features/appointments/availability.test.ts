import { describe, expect, it } from "vitest";
import {
  computeSlots,
  dayBounds,
  localMinuteToInstant,
  parseLocalDate,
  weekdayOf,
  type Interval,
} from "./availability";

const TZ = "Asia/Beirut"; // UTC+2 in winter, UTC+3 in summer (DST)
const FAR_PAST = new Date("2020-01-01T00:00:00Z");
const hm = (h: number, m = 0) => h * 60 + m;

/** Format a slot as HH:mm in the clinic timezone for readable assertions. */
const local = (d: Date) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false }).format(d);

describe("computeSlots", () => {
  const base = {
    date: "2030-03-04",
    timeZone: TZ,
    windows: [{ startMinute: hm(9), endMinute: hm(11) }],
    durationMinutes: 30,
    busy: [] as Interval[],
    now: FAR_PAST,
  };

  it("offers every step inside the working window", () => {
    const slots = computeSlots({ ...base, stepMinutes: 30 });
    expect(slots.map(local)).toEqual(["09:00", "09:30", "10:00", "10:30"]);
  });

  it("never offers a slot that would run past the end of the window", () => {
    const slots = computeSlots({ ...base, durationMinutes: 45, stepMinutes: 15 });
    expect(local(slots.at(-1)!)).toBe("10:15");
  });

  it("skips slots that overlap an existing appointment", () => {
    const busy = [
      { start: localMinuteToInstant(base.date, hm(9, 30), TZ), end: localMinuteToInstant(base.date, hm(10), TZ) },
    ];
    const slots = computeSlots({ ...base, busy, stepMinutes: 30 });
    expect(slots.map(local)).toEqual(["09:00", "10:00", "10:30"]);
  });

  it("treats back-to-back appointments as non-overlapping", () => {
    const busy = [
      { start: localMinuteToInstant(base.date, hm(9), TZ), end: localMinuteToInstant(base.date, hm(9, 30), TZ) },
    ];
    expect(computeSlots({ ...base, busy, stepMinutes: 30 }).map(local)).toContain("09:30");
  });

  it("only offers a longer service where it fits before a later booking", () => {
    const busy = [
      { start: localMinuteToInstant(base.date, hm(10), TZ), end: localMinuteToInstant(base.date, hm(10, 30), TZ) },
    ];
    const slots = computeSlots({ ...base, durationMinutes: 60, busy, stepMinutes: 30 });
    // 9:00–10:00 ends exactly when the booking starts; later starts collide or overflow the window.
    expect(slots.map(local)).toEqual(["09:00"]);
  });

  it("hides slots inside the minimum-notice period", () => {
    const now = localMinuteToInstant(base.date, hm(9), TZ);
    const slots = computeSlots({ ...base, now, minNoticeMinutes: 60, stepMinutes: 30 });
    expect(slots.map(local)).toEqual(["10:00", "10:30"]);
  });

  it("returns nothing for a day with no working windows", () => {
    expect(computeSlots({ ...base, windows: [] })).toEqual([]);
  });

  it("handles split shifts with a lunch break", () => {
    const slots = computeSlots({
      ...base,
      windows: [
        { startMinute: hm(9), endMinute: hm(10) },
        { startMinute: hm(14), endMinute: hm(15) },
      ],
      stepMinutes: 30,
    });
    expect(slots.map(local)).toEqual(["09:00", "09:30", "14:00", "14:30"]);
  });

  it("does not duplicate slots when windows overlap", () => {
    const slots = computeSlots({
      ...base,
      windows: [
        { startMinute: hm(9), endMinute: hm(10) },
        { startMinute: hm(9, 30), endMinute: hm(10, 30) },
      ],
      stepMinutes: 30,
    });
    expect(slots.map(local)).toEqual(["09:00", "09:30", "10:00"]);
  });

  it("keeps clinic-local wall-clock times across a DST change", () => {
    // Lebanon moves clocks forward on the last Sunday of March.
    const before = computeSlots({ ...base, date: "2030-03-30", stepMinutes: 60 });
    const after = computeSlots({ ...base, date: "2030-04-01", stepMinutes: 60 });
    expect(before.map(local)).toEqual(["09:00", "10:00"]);
    expect(after.map(local)).toEqual(["09:00", "10:00"]);
    // ...but the UTC offset differs by an hour.
    expect(before[0].getUTCHours()).toBe(7);
    expect(after[0].getUTCHours()).toBe(6);
  });
});

describe("date helpers", () => {
  it("computes the weekday of a calendar date independent of host timezone", () => {
    expect(weekdayOf("2030-03-03")).toBe(0); // Sunday
    expect(weekdayOf("2030-03-04")).toBe(1); // Monday
  });

  it("rejects malformed and impossible dates", () => {
    expect(() => parseLocalDate("03/04/2030")).toThrow();
    expect(() => parseLocalDate("2030-02-31")).toThrow();
  });

  it("returns day bounds that are 24h apart on a normal day", () => {
    const { start, end } = dayBounds("2030-03-04", TZ);
    expect(end.getTime() - start.getTime()).toBe(24 * 3600_000);
  });

  it("returns a 23h day when clocks spring forward", () => {
    // Lebanon springs forward on Sunday 31 March 2030.
    const { start, end } = dayBounds("2030-03-31", TZ);
    expect(end.getTime() - start.getTime()).toBe(23 * 3600_000);
  });
});
