import { and, asc, desc, eq, gt, gte, inArray, lt, ne } from "drizzle-orm";
import { db, type Db } from "@/db/client";
import {
  appointments,
  doctors,
  doctorServices,
  services,
  timeOff,
  users,
  workingHours,
  type AppointmentStatus,
  type UserRole,
} from "@/db/schema";
import { env } from "@/lib/env";
import { computeSlots, dayBounds, localDateOf, overlaps, weekdayOf } from "./availability";
import { BookingError } from "./errors";

/** How far ahead patients may book. */
export const BOOKING_HORIZON_DAYS = 60;
/** Patients must cancel at least this long before the appointment. Staff are exempt. */
export const CANCEL_NOTICE_HOURS = 2;

export interface Actor {
  id: string;
  role: UserRole;
}

type Clock = { now?: Date };

function isExclusionViolation(err: unknown): boolean {
  const e = err as { code?: string; cause?: { code?: string } };
  return e?.code === "23P01" || e?.cause?.code === "23P01";
}

async function loadBookable(doctorId: string, serviceId: string, d: Db) {
  const [row] = await d
    .select({ doctor: doctors, service: services })
    .from(doctorServices)
    .innerJoin(doctors, eq(doctors.id, doctorServices.doctorId))
    .innerJoin(services, eq(services.id, doctorServices.serviceId))
    .where(
      and(
        eq(doctorServices.doctorId, doctorId),
        eq(doctorServices.serviceId, serviceId),
        eq(doctors.active, true),
        eq(services.active, true),
      ),
    )
    .limit(1);
  if (!row) throw new BookingError("NOT_FOUND", "This doctor does not offer that service");
  return row;
}

/** Bookable start times for one doctor, one service, one clinic-local day. */
export async function getSlots(
  params: { doctorId: string; serviceId: string; date: string; ignoreAppointmentId?: string } & Clock,
  d: Db = db,
): Promise<Date[]> {
  const now = params.now ?? new Date();
  const timeZone = env().CLINIC_TIMEZONE;
  const { service } = await loadBookable(params.doctorId, params.serviceId, d);

  const horizon = new Date(now.getTime() + BOOKING_HORIZON_DAYS * 86_400_000);
  const bounds = dayBounds(params.date, timeZone);
  if (bounds.start > horizon || bounds.end <= now) return [];

  const [hours, booked, away] = await Promise.all([
    d
      .select()
      .from(workingHours)
      .where(and(eq(workingHours.doctorId, params.doctorId), eq(workingHours.weekday, weekdayOf(params.date)))),
    d
      .select({ start: appointments.startsAt, end: appointments.endsAt })
      .from(appointments)
      .where(
        and(
          eq(appointments.doctorId, params.doctorId),
          eq(appointments.status, "booked"),
          lt(appointments.startsAt, bounds.end),
          gt(appointments.endsAt, bounds.start),
          params.ignoreAppointmentId ? ne(appointments.id, params.ignoreAppointmentId) : undefined,
        ),
      ),
    d
      .select({ start: timeOff.startsAt, end: timeOff.endsAt })
      .from(timeOff)
      .where(
        and(eq(timeOff.doctorId, params.doctorId), lt(timeOff.startsAt, bounds.end), gt(timeOff.endsAt, bounds.start)),
      ),
  ]);

  return computeSlots({
    date: params.date,
    timeZone,
    windows: hours,
    durationMinutes: service.durationMinutes,
    busy: [...booked, ...away],
    now,
  });
}

export interface BookInput {
  patientId: string;
  doctorId: string;
  serviceId: string;
  startsAt: Date;
  notes?: string;
}

export async function bookAppointment(input: BookInput & Clock, d: Db = db) {
  const now = input.now ?? new Date();
  const timeZone = env().CLINIC_TIMEZONE;
  const { service } = await loadBookable(input.doctorId, input.serviceId, d);

  // Re-derive the slot list server-side. Never trust a time sent by the client.
  const slots = await getSlots(
    { doctorId: input.doctorId, serviceId: input.serviceId, date: localDateOf(input.startsAt, timeZone), now },
    d,
  );
  if (!slots.some((s) => s.getTime() === input.startsAt.getTime())) {
    throw new BookingError("INVALID_SLOT", "That time is no longer available. Please choose another slot.");
  }

  const endsAt = new Date(input.startsAt.getTime() + service.durationMinutes * 60_000);

  // A patient cannot be in two places at once.
  const clashes = await d
    .select({ start: appointments.startsAt, end: appointments.endsAt })
    .from(appointments)
    .where(
      and(
        eq(appointments.patientId, input.patientId),
        eq(appointments.status, "booked"),
        lt(appointments.startsAt, endsAt),
        gt(appointments.endsAt, input.startsAt),
      ),
    );
  if (clashes.some((c) => overlaps(c, { start: input.startsAt, end: endsAt }))) {
    throw new BookingError("PATIENT_CONFLICT", "You already have an appointment at that time.");
  }

  try {
    const [created] = await d
      .insert(appointments)
      .values({
        patientId: input.patientId,
        doctorId: input.doctorId,
        serviceId: input.serviceId,
        startsAt: input.startsAt,
        endsAt,
        notes: input.notes?.trim() ?? "",
      })
      .returning();
    return created;
  } catch (err) {
    // Two people raced for the same slot and the database constraint picked the winner.
    if (isExclusionViolation(err)) throw new BookingError("SLOT_TAKEN", "Sorry, someone just booked that slot.");
    throw err;
  }
}

async function loadForActor(appointmentId: string, actor: Actor, d: Db) {
  const [row] = await d
    .select({ appointment: appointments, doctorUserId: doctors.userId })
    .from(appointments)
    .innerJoin(doctors, eq(doctors.id, appointments.doctorId))
    .where(eq(appointments.id, appointmentId))
    .limit(1);
  // Same error whether it doesn't exist or isn't yours, so ids can't be probed.
  if (!row) throw new BookingError("NOT_FOUND", "Appointment not found");

  const isOwner = row.appointment.patientId === actor.id;
  const isTreatingDoctor = actor.role === "doctor" && row.doctorUserId === actor.id;
  const isAdmin = actor.role === "admin";
  if (!isOwner && !isTreatingDoctor && !isAdmin) throw new BookingError("NOT_FOUND", "Appointment not found");
  return { appointment: row.appointment, isStaff: isAdmin || isTreatingDoctor };
}

export async function cancelAppointment(
  params: { appointmentId: string; actor: Actor } & Clock,
  d: Db = db,
) {
  const now = params.now ?? new Date();
  const { appointment, isStaff } = await loadForActor(params.appointmentId, params.actor, d);

  if (appointment.status !== "booked") {
    throw new BookingError("INVALID_STATE", "Only upcoming appointments can be cancelled.");
  }
  const cutoff = new Date(appointment.startsAt.getTime() - CANCEL_NOTICE_HOURS * 3_600_000);
  if (!isStaff && now > cutoff) {
    throw new BookingError(
      "INVALID_STATE",
      `Appointments can be cancelled up to ${CANCEL_NOTICE_HOURS} hours before they start. Please call the clinic.`,
    );
  }

  const [updated] = await d
    .update(appointments)
    .set({ status: "cancelled" })
    .where(and(eq(appointments.id, appointment.id), eq(appointments.status, "booked")))
    .returning();
  if (!updated) throw new BookingError("INVALID_STATE", "Only upcoming appointments can be cancelled.");
  return updated;
}

/**
 * Move a booked appointment to another slot with the same doctor and service.
 * Patients follow the same notice rule as cancelling; staff can move any appointment.
 * The update is a single statement guarded by the same no-overlap constraint as booking.
 */
export async function rescheduleAppointment(
  params: { appointmentId: string; newStartsAt: Date; actor: Actor } & Clock,
  d: Db = db,
) {
  const now = params.now ?? new Date();
  const timeZone = env().CLINIC_TIMEZONE;
  const { appointment, isStaff } = await loadForActor(params.appointmentId, params.actor, d);

  if (appointment.status !== "booked") {
    throw new BookingError("INVALID_STATE", "Only upcoming appointments can be rescheduled.");
  }
  const cutoff = new Date(appointment.startsAt.getTime() - CANCEL_NOTICE_HOURS * 3_600_000);
  if (!isStaff && now > cutoff) {
    throw new BookingError(
      "INVALID_STATE",
      `Appointments can be changed up to ${CANCEL_NOTICE_HOURS} hours before they start. Please call the clinic.`,
    );
  }
  if (params.newStartsAt.getTime() === appointment.startsAt.getTime()) {
    throw new BookingError("INVALID_STATE", "That is already your appointment time.");
  }

  const { service } = await loadBookable(appointment.doctorId, appointment.serviceId, d);
  // Offer slots as if this appointment weren't there, so it can move by less than its own length.
  const slots = await getSlots(
    {
      doctorId: appointment.doctorId,
      serviceId: appointment.serviceId,
      date: localDateOf(params.newStartsAt, timeZone),
      ignoreAppointmentId: appointment.id,
      now,
    },
    d,
  );
  if (!slots.some((s) => s.getTime() === params.newStartsAt.getTime())) {
    throw new BookingError("INVALID_SLOT", "That time is no longer available. Please choose another slot.");
  }

  const endsAt = new Date(params.newStartsAt.getTime() + service.durationMinutes * 60_000);
  const clashes = await d
    .select({ start: appointments.startsAt, end: appointments.endsAt })
    .from(appointments)
    .where(
      and(
        eq(appointments.patientId, appointment.patientId),
        eq(appointments.status, "booked"),
        ne(appointments.id, appointment.id),
        lt(appointments.startsAt, endsAt),
        gt(appointments.endsAt, params.newStartsAt),
      ),
    );
  if (clashes.length > 0) {
    throw new BookingError("PATIENT_CONFLICT", "You already have another appointment at that time.");
  }

  try {
    const [updated] = await d
      .update(appointments)
      .set({ startsAt: params.newStartsAt, endsAt })
      .where(and(eq(appointments.id, appointment.id), eq(appointments.status, "booked")))
      .returning();
    if (!updated) throw new BookingError("INVALID_STATE", "Only upcoming appointments can be rescheduled.");
    return { appointment: updated, previousStartsAt: appointment.startsAt };
  } catch (err) {
    if (isExclusionViolation(err)) throw new BookingError("SLOT_TAKEN", "Sorry, someone just booked that slot.");
    throw err;
  }
}

/** Staff-only: record the outcome of a visit once it has started. */
export async function markOutcome(
  params: { appointmentId: string; status: Extract<AppointmentStatus, "completed" | "no_show">; actor: Actor } & Clock,
  d: Db = db,
) {
  const now = params.now ?? new Date();
  const { appointment, isStaff } = await loadForActor(params.appointmentId, params.actor, d);
  if (!isStaff) throw new BookingError("FORBIDDEN", "Only clinic staff can do that.");
  if (appointment.status !== "booked") throw new BookingError("INVALID_STATE", "This appointment is already closed.");
  if (appointment.startsAt > now) throw new BookingError("INVALID_STATE", "This appointment hasn't started yet.");

  const [updated] = await d
    .update(appointments)
    .set({ status: params.status })
    .where(and(eq(appointments.id, appointment.id), eq(appointments.status, "booked")))
    .returning();
  return updated;
}

const detailColumns = {
  id: appointments.id,
  patientId: appointments.patientId,
  doctorId: appointments.doctorId,
  serviceId: appointments.serviceId,
  startsAt: appointments.startsAt,
  endsAt: appointments.endsAt,
  status: appointments.status,
  notes: appointments.notes,
  doctorName: doctors.name,
  specialty: doctors.specialty,
  serviceName: services.name,
  patientName: users.name,
  patientEmail: users.email,
};
export type AppointmentDetail = Awaited<ReturnType<typeof listForPatient>>[number];

function detailQuery(d: Db) {
  return d
    .select(detailColumns)
    .from(appointments)
    .innerJoin(doctors, eq(doctors.id, appointments.doctorId))
    .innerJoin(services, eq(services.id, appointments.serviceId))
    .innerJoin(users, eq(users.id, appointments.patientId));
}

export function listForPatient(patientId: string, d: Db = db) {
  return detailQuery(d).where(eq(appointments.patientId, patientId)).orderBy(desc(appointments.startsAt));
}

/** A doctor's own schedule from `from` onwards. */
export async function listForDoctorUser(userId: string, from: Date, d: Db = db) {
  return detailQuery(d)
    .where(and(eq(doctors.userId, userId), gte(appointments.startsAt, from), ne(appointments.status, "cancelled")))
    .orderBy(asc(appointments.startsAt));
}

export function listAll(filter: { statuses?: AppointmentStatus[]; limit?: number } = {}, d: Db = db) {
  const q = detailQuery(d);
  const filtered = filter.statuses?.length ? q.where(inArray(appointments.status, filter.statuses)) : q;
  return filtered.orderBy(desc(appointments.startsAt)).limit(filter.limit ?? 200);
}

export async function getAppointmentDetail(id: string, d: Db = db) {
  const [row] = await detailQuery(d).where(eq(appointments.id, id)).limit(1);
  return row ?? null;
}
