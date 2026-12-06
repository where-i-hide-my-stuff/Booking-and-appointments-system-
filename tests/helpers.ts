import { sql } from "drizzle-orm";
import { db } from "@/db/client";
import { doctorServices, doctors, services, users, workingHours } from "@/db/schema";

export async function resetDb() {
  await db.execute(
    sql`TRUNCATE rate_limits, appointments, time_off, working_hours, doctor_services, doctors, services, users RESTART IDENTITY CASCADE`,
  );
}

let counter = 0;
export async function makeUser(role: "patient" | "doctor" | "admin" = "patient") {
  counter += 1;
  const [u] = await db
    .insert(users)
    .values({ name: `Test ${role} ${counter}`, email: `${role}${counter}@test.dev`, passwordHash: "x", role })
    .returning();
  return u;
}

/** A doctor who offers one 30-minute service and works Mondays 09:00–13:00 and 14:00–17:00. */
export async function makeClinic(opts: { durationMinutes?: number } = {}) {
  const doctorUser = await makeUser("doctor");
  const [service] = await db
    .insert(services)
    .values({ name: "Consultation", durationMinutes: opts.durationMinutes ?? 30, priceCents: 5000 })
    .returning();
  const [doctor] = await db
    .insert(doctors)
    .values({ name: "Dr. Test", specialty: "General", userId: doctorUser.id })
    .returning();
  await db.insert(doctorServices).values({ doctorId: doctor.id, serviceId: service.id });
  await db.insert(workingHours).values([
    { doctorId: doctor.id, weekday: 1, startMinute: 9 * 60, endMinute: 13 * 60 },
    { doctorId: doctor.id, weekday: 1, startMinute: 14 * 60, endMinute: 17 * 60 },
  ]);
  return { doctor, doctorUser, service };
}

/** A fixed "now" well before the test dates, so results never depend on the real clock. */
export const NOW = new Date("2030-01-01T00:00:00Z");
/** A Monday inside the booking horizon. */
export const MONDAY = "2030-01-07";
