import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db/client";
import { users } from "@/db/schema";
import { localMinuteToInstant, localDateTimeToInstant, instantToLocalDateTime } from "@/features/appointments/availability";
import { bookAppointment, getSlots } from "@/features/appointments/service";
import { makeClinic, makeUser, MONDAY, NOW, resetDb } from "../../../tests/helpers";
import { doctorSchema, minutesToTime, serviceSchema, timeToMinutes, workingWindowsSchema } from "./schemas";
import {
  addTimeOff,
  AdminError,
  createDoctor,
  createService,
  deleteTimeOff,
  getDoctorDetail,
  listAllDoctors,
  setDoctorActive,
  setDoctorServices,
  setServiceActive,
  setWorkingHours,
  updateService,
  validateWindows,
} from "./service";

const TZ = "Asia/Beirut";
const at = (h: number, m = 0) => localMinuteToInstant(MONDAY, h * 60 + m, TZ);

describe("schemas", () => {
  it("coerces form strings and requires 5-minute durations", () => {
    expect(serviceSchema.parse({ name: "X-ray", durationMinutes: "20", price: "35.50" })).toMatchObject({
      durationMinutes: 20,
      price: 35.5,
    });
    expect(serviceSchema.safeParse({ name: "X-ray", durationMinutes: "22", price: "10" }).success).toBe(false);
    expect(serviceSchema.safeParse({ name: "X-ray", durationMinutes: "20", price: "-1" }).success).toBe(false);
    expect(serviceSchema.safeParse({ name: "X-ray", durationMinutes: "", price: "10" }).success).toBe(false);
  });

  it("requires a doctor's login email and password together", () => {
    const base = { name: "Dr. Who", specialty: "Time" };
    expect(doctorSchema.safeParse(base).success).toBe(true);
    expect(doctorSchema.safeParse({ ...base, accountEmail: "who@clinic.test" }).success).toBe(false);
    expect(doctorSchema.safeParse({ ...base, accountPassword: "longenough1" }).success).toBe(false);
    expect(doctorSchema.safeParse({ ...base, accountEmail: "nope", accountPassword: "longenough1" }).success).toBe(false);
    expect(doctorSchema.safeParse({ ...base, accountEmail: "who@clinic.test", accountPassword: "short" }).success).toBe(false);
    expect(doctorSchema.safeParse({ ...base, accountEmail: "Who@Clinic.test", accountPassword: "longenough1" }).success).toBe(true);
  });

  it("parses and formats times", () => {
    expect(timeToMinutes("09:30")).toBe(570);
    expect(minutesToTime(570)).toBe("09:30");
    expect(workingWindowsSchema.safeParse([{ weekday: 1, start: "25:00", end: "26:00" }]).success).toBe(false);
  });

  it("converts clinic-local date-times both ways", () => {
    const instant = localDateTimeToInstant("2030-01-07T09:30", TZ);
    expect(instant.toISOString()).toBe("2030-01-07T07:30:00.000Z"); // Beirut is UTC+2 in winter
    expect(instantToLocalDateTime(instant, TZ)).toBe("2030-01-07T09:30");
    expect(() => localDateTimeToInstant("2030-01-07 09:30", TZ)).toThrow();
    expect(() => localDateTimeToInstant("2030-01-07T25:00", TZ)).toThrow();
  });
});

describe("validateWindows", () => {
  it("accepts split shifts and adjacent windows", () => {
    expect(() =>
      validateWindows([
        { weekday: 1, startMinute: 540, endMinute: 780 },
        { weekday: 1, startMinute: 780, endMinute: 1020 },
      ]),
    ).not.toThrow();
  });
  it("rejects empty, reversed and overlapping windows", () => {
    expect(() => validateWindows([{ weekday: 1, startMinute: 600, endMinute: 600 }])).toThrow(AdminError);
    expect(() => validateWindows([{ weekday: 1, startMinute: 700, endMinute: 600 }])).toThrow(/after the start/);
    expect(() =>
      validateWindows([
        { weekday: 2, startMinute: 540, endMinute: 700 },
        { weekday: 2, startMinute: 600, endMinute: 800 },
      ]),
    ).toThrow(/Tuesday: working hours overlap/);
  });
});

describe("services", () => {
  beforeEach(resetDb);

  it("stores the price in cents and can edit and deactivate", async () => {
    const s = await createService({ name: "Physio", description: "", durationMinutes: 45, price: 49.99 });
    expect(s.priceCents).toBe(4999);
    expect((await updateService(s.id, { name: "Physio+", description: "x", durationMinutes: 60, price: 60 })).durationMinutes).toBe(60);
    expect((await setServiceActive(s.id, false)).active).toBe(false);
    await expect(updateService("00000000-0000-4000-8000-000000000000", { name: "Nope", description: "", durationMinutes: 5, price: 0 })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });

  it("hides an inactive service from slot lookups", async () => {
    const { doctor, service } = await makeClinic();
    await setServiceActive(service.id, false);
    await expect(getSlots({ doctorId: doctor.id, serviceId: service.id, date: MONDAY, now: NOW })).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("doctors", () => {
  beforeEach(resetDb);

  it("creates a doctor with a login account, and rejects a duplicate email", async () => {
    const doc = await createDoctor({ name: "Dr. New", specialty: "ENT", bio: "", accountEmail: "new@clinic.test", accountPassword: "longenough1" });
    const detail = await getDoctorDetail(doc.id);
    expect(detail?.accountEmail).toBe("new@clinic.test");
    const [account] = await db.select().from(users);
    expect(account.role).toBe("doctor");
    expect(account.passwordHash).not.toContain("longenough1");

    await expect(
      createDoctor({ name: "Dr. Other", specialty: "ENT", bio: "", accountEmail: "new@clinic.test", accountPassword: "longenough1" }),
    ).rejects.toMatchObject({ code: "EMAIL_TAKEN" });
    expect(await listAllDoctors()).toHaveLength(1); // the failed create left nothing behind
  });

  it("creates a doctor without a login", async () => {
    const doc = await createDoctor({ name: "Dr. NoLogin", specialty: "GP", bio: "" });
    expect(doc.userId).toBeNull();
  });

  it("replaces the set of services, ignoring unknown ids", async () => {
    const { doctor, service } = await makeClinic();
    const other = await createService({ name: "Other", description: "", durationMinutes: 15, price: 10 });
    await setDoctorServices(doctor.id, [other.id, "00000000-0000-4000-8000-000000000000"]);
    expect((await getDoctorDetail(doctor.id))?.serviceIds).toEqual([other.id]);
    await setDoctorServices(doctor.id, [service.id, other.id]);
    expect((await getDoctorDetail(doctor.id))?.serviceIds.sort()).toEqual([service.id, other.id].sort());
    await setDoctorServices(doctor.id, []);
    expect((await getDoctorDetail(doctor.id))?.serviceIds).toEqual([]);
  });

  it("deactivating a doctor makes them unbookable", async () => {
    const { doctor, service } = await makeClinic();
    await setDoctorActive(doctor.id, false);
    await expect(getSlots({ doctorId: doctor.id, serviceId: service.id, date: MONDAY, now: NOW })).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("working hours", () => {
  beforeEach(resetDb);

  it("replaces the schedule and changes bookable slots", async () => {
    const { doctor, service } = await makeClinic();
    await setWorkingHours(doctor.id, [{ weekday: 1, startMinute: 8 * 60, endMinute: 9 * 60 }]);
    const slots = await getSlots({ doctorId: doctor.id, serviceId: service.id, date: MONDAY, now: NOW });
    expect(slots).toEqual([at(8), at(8, 15), at(8, 30)]);
  });

  it("leaves the old schedule intact when the new one is invalid", async () => {
    const { doctor } = await makeClinic();
    const before = (await getDoctorDetail(doctor.id))!.hours.length;
    await expect(setWorkingHours(doctor.id, [{ weekday: 1, startMinute: 600, endMinute: 500 }])).rejects.toBeInstanceOf(AdminError);
    expect((await getDoctorDetail(doctor.id))!.hours).toHaveLength(before);
  });

  it("can clear the schedule entirely", async () => {
    const { doctor, service } = await makeClinic();
    await setWorkingHours(doctor.id, []);
    expect(await getSlots({ doctorId: doctor.id, serviceId: service.id, date: MONDAY, now: NOW })).toEqual([]);
  });
});

describe("time off", () => {
  beforeEach(resetDb);

  it("blocks slots while it lasts and frees them when deleted", async () => {
    const { doctor, service } = await makeClinic();
    const off = await addTimeOff({ doctorId: doctor.id, startsAt: at(9), endsAt: at(12), reason: "Conference" });
    const query = { doctorId: doctor.id, serviceId: service.id, date: MONDAY, now: NOW };
    expect((await getSlots(query))[0]).toEqual(at(12));
    await deleteTimeOff(off.id);
    expect((await getSlots(query))[0]).toEqual(at(9));
  });

  it("refuses time off that overlaps a booked appointment", async () => {
    const { doctor, service } = await makeClinic();
    const patient = await makeUser();
    await bookAppointment({ patientId: patient.id, doctorId: doctor.id, serviceId: service.id, startsAt: at(10), now: NOW });
    await expect(addTimeOff({ doctorId: doctor.id, startsAt: at(9), endsAt: at(11), reason: "" })).rejects.toMatchObject({
      code: "CONFLICT",
      message: expect.stringContaining("1 booked appointment"),
    });
    // Adjacent time off is fine.
    await expect(addTimeOff({ doctorId: doctor.id, startsAt: at(10, 30), endsAt: at(12), reason: "" })).resolves.toBeDefined();
  });

  it("rejects a reversed range", async () => {
    const { doctor } = await makeClinic();
    await expect(addTimeOff({ doctorId: doctor.id, startsAt: at(12), endsAt: at(9), reason: "" })).rejects.toMatchObject({ code: "INVALID_RANGE" });
  });
});
