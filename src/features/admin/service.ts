import bcrypt from "bcryptjs";
import { and, asc, count, eq, gt, inArray, lt } from "drizzle-orm";
import { db, type Db } from "@/db/client";
import { appointments, doctorServices, doctors, services, timeOff, users, workingHours } from "@/db/schema";
import { WEEKDAYS, type DoctorInput, type ServiceInput } from "./schemas";

export class AdminError extends Error {
  constructor(
    public code: "NOT_FOUND" | "INVALID_HOURS" | "INVALID_RANGE" | "CONFLICT" | "EMAIL_TAKEN",
    message: string,
  ) {
    super(message);
    this.name = "AdminError";
  }
}

function isUniqueViolation(err: unknown): boolean {
  const e = err as { code?: string; cause?: { code?: string } };
  return e?.code === "23505" || e?.cause?.code === "23505";
}

// ---- services ----

export function listAllServices(d: Db = db) {
  return d.select().from(services).orderBy(asc(services.name));
}

export async function createService(input: ServiceInput, d: Db = db) {
  const [row] = await d
    .insert(services)
    .values({
      name: input.name,
      description: input.description,
      durationMinutes: input.durationMinutes,
      priceCents: Math.round(input.price * 100),
    })
    .returning();
  return row;
}

export async function updateService(id: string, input: ServiceInput, d: Db = db) {
  const [row] = await d
    .update(services)
    .set({
      name: input.name,
      description: input.description,
      durationMinutes: input.durationMinutes,
      priceCents: Math.round(input.price * 100),
    })
    .where(eq(services.id, id))
    .returning();
  if (!row) throw new AdminError("NOT_FOUND", "Service not found");
  return row;
}

/** Deactivating hides a service from new bookings. Existing appointments are untouched. */
export async function setServiceActive(id: string, active: boolean, d: Db = db) {
  const [row] = await d.update(services).set({ active }).where(eq(services.id, id)).returning();
  if (!row) throw new AdminError("NOT_FOUND", "Service not found");
  return row;
}

// ---- doctors ----

export async function listAllDoctors(d: Db = db) {
  const [docs, links, upcoming] = await Promise.all([
    d.select().from(doctors).orderBy(asc(doctors.name)),
    d.select().from(doctorServices),
    d
      .select({ doctorId: appointments.doctorId, n: count() })
      .from(appointments)
      .where(and(eq(appointments.status, "booked"), gt(appointments.startsAt, new Date())))
      .groupBy(appointments.doctorId),
  ]);
  return docs.map((doc) => ({
    ...doc,
    serviceCount: links.filter((l) => l.doctorId === doc.id).length,
    upcomingCount: upcoming.find((u) => u.doctorId === doc.id)?.n ?? 0,
  }));
}

export async function getDoctorDetail(id: string, d: Db = db) {
  const [doctor] = await d.select().from(doctors).where(eq(doctors.id, id)).limit(1);
  if (!doctor) return null;
  const [hours, away, links, account] = await Promise.all([
    d.select().from(workingHours).where(eq(workingHours.doctorId, id)).orderBy(asc(workingHours.weekday), asc(workingHours.startMinute)),
    d.select().from(timeOff).where(eq(timeOff.doctorId, id)).orderBy(asc(timeOff.startsAt)),
    d.select({ serviceId: doctorServices.serviceId }).from(doctorServices).where(eq(doctorServices.doctorId, id)),
    doctor.userId ? d.select({ email: users.email }).from(users).where(eq(users.id, doctor.userId)).limit(1) : Promise.resolve([]),
  ]);
  return { doctor, hours, timeOff: away, serviceIds: links.map((l) => l.serviceId), accountEmail: account[0]?.email ?? null };
}

/** Creates the doctor and, optionally, a login account so they can see their own schedule. */
export async function createDoctor(input: DoctorInput, d: Db = db) {
  try {
    return await d.transaction(async (tx) => {
      let userId: string | null = null;
      if (input.accountEmail && input.accountPassword) {
        const passwordHash = await bcrypt.hash(input.accountPassword, 10);
        const [user] = await tx
          .insert(users)
          .values({ name: input.name, email: input.accountEmail, passwordHash, role: "doctor" })
          .returning();
        userId = user.id;
      }
      const [doctor] = await tx
        .insert(doctors)
        .values({ name: input.name, specialty: input.specialty, bio: input.bio, userId })
        .returning();
      return doctor;
    });
  } catch (err) {
    if (isUniqueViolation(err)) throw new AdminError("EMAIL_TAKEN", "An account with that email already exists");
    throw err;
  }
}

export async function updateDoctor(id: string, input: Pick<DoctorInput, "name" | "specialty" | "bio">, d: Db = db) {
  const [row] = await d
    .update(doctors)
    .set({ name: input.name, specialty: input.specialty, bio: input.bio })
    .where(eq(doctors.id, id))
    .returning();
  if (!row) throw new AdminError("NOT_FOUND", "Doctor not found");
  return row;
}

export async function setDoctorActive(id: string, active: boolean, d: Db = db) {
  const [row] = await d.update(doctors).set({ active }).where(eq(doctors.id, id)).returning();
  if (!row) throw new AdminError("NOT_FOUND", "Doctor not found");
  return row;
}

/** Replaces the set of services a doctor offers. Unknown service ids are ignored. */
export async function setDoctorServices(doctorId: string, serviceIds: string[], d: Db = db) {
  await d.transaction(async (tx) => {
    const [doctor] = await tx.select({ id: doctors.id }).from(doctors).where(eq(doctors.id, doctorId)).limit(1);
    if (!doctor) throw new AdminError("NOT_FOUND", "Doctor not found");
    const valid = serviceIds.length ? await tx.select({ id: services.id }).from(services).where(inArray(services.id, serviceIds)) : [];
    await tx.delete(doctorServices).where(eq(doctorServices.doctorId, doctorId));
    if (valid.length) await tx.insert(doctorServices).values(valid.map((s) => ({ doctorId, serviceId: s.id })));
  });
}

// ---- working hours ----

export interface HoursWindow {
  weekday: number;
  startMinute: number;
  endMinute: number;
}

/** Throws `AdminError` if any window is empty, out of range, or overlaps another on the same day. */
export function validateWindows(windows: HoursWindow[]) {
  for (const w of windows) {
    if (w.endMinute <= w.startMinute) {
      throw new AdminError("INVALID_HOURS", `${WEEKDAYS[w.weekday]}: the end time must be after the start time`);
    }
  }
  for (let day = 0; day < 7; day++) {
    const sorted = windows.filter((w) => w.weekday === day).sort((a, b) => a.startMinute - b.startMinute);
    for (let i = 1; i < sorted.length; i++) {
      if (sorted[i].startMinute < sorted[i - 1].endMinute) {
        throw new AdminError("INVALID_HOURS", `${WEEKDAYS[day]}: working hours overlap`);
      }
    }
  }
}

/** Replaces a doctor's whole weekly schedule. Existing appointments are not affected. */
export async function setWorkingHours(doctorId: string, windows: HoursWindow[], d: Db = db) {
  validateWindows(windows);
  await d.transaction(async (tx) => {
    const [doctor] = await tx.select({ id: doctors.id }).from(doctors).where(eq(doctors.id, doctorId)).limit(1);
    if (!doctor) throw new AdminError("NOT_FOUND", "Doctor not found");
    await tx.delete(workingHours).where(eq(workingHours.doctorId, doctorId));
    if (windows.length) await tx.insert(workingHours).values(windows.map((w) => ({ doctorId, ...w })));
  });
}

// ---- time off ----

export async function addTimeOff(
  params: { doctorId: string; startsAt: Date; endsAt: Date; reason: string },
  d: Db = db,
) {
  if (params.endsAt <= params.startsAt) throw new AdminError("INVALID_RANGE", "The end must be after the start");

  // Don't silently strand patients: make the admin deal with existing bookings first.
  const [{ n }] = await d
    .select({ n: count() })
    .from(appointments)
    .where(
      and(
        eq(appointments.doctorId, params.doctorId),
        eq(appointments.status, "booked"),
        lt(appointments.startsAt, params.endsAt),
        gt(appointments.endsAt, params.startsAt),
      ),
    );
  if (n > 0) {
    throw new AdminError(
      "CONFLICT",
      `${n} booked appointment${n === 1 ? "" : "s"} fall in this period. Cancel or reschedule ${n === 1 ? "it" : "them"} first.`,
    );
  }
  const [row] = await d.insert(timeOff).values(params).returning();
  return row;
}

export async function deleteTimeOff(id: string, d: Db = db) {
  const deleted = await d.delete(timeOff).where(eq(timeOff.id, id)).returning();
  if (!deleted.length) throw new AdminError("NOT_FOUND", "Time off not found");
}
