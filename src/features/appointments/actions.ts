"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { validationFailure, type ActionResult } from "@/lib/action-result";
import { sendMail } from "@/lib/mailer";
import { env } from "@/lib/env";
import { requireUser } from "@/features/auth/dal";
import { bookingConfirmationEmail, cancellationEmail, rescheduleEmail } from "@/features/notifications/emails";
import { BookingError } from "./errors";
import { bookAppointment, cancelAppointment, getAppointmentDetail, markOutcome, rescheduleAppointment } from "./service";

const bookSchema = z.object({
  doctorId: z.uuid(),
  serviceId: z.uuid(),
  startsAt: z.iso.datetime(),
  notes: z.string().trim().max(500).optional(),
});

const clinicName = () => process.env.NEXT_PUBLIC_CLINIC_NAME ?? "Cedar Family Clinic";

function failure(err: unknown, what: string): ActionResult<never> {
  if (err instanceof BookingError) return { ok: false, error: err.message };
  console.error(`${what} failed`, err);
  return { ok: false, error: "Something went wrong. Please try again." };
}

function refreshViews() {
  for (const path of ["/appointments", "/doctor", "/admin", "/book"]) revalidatePath(path);
}

export async function bookAction(values: unknown): Promise<ActionResult<{ appointmentId: string }>> {
  const user = await requireUser(["patient"], "/book");
  const parsed = bookSchema.safeParse(values);
  if (!parsed.success) return validationFailure(parsed.error);

  try {
    const appt = await bookAppointment({
      patientId: user.id,
      doctorId: parsed.data.doctorId,
      serviceId: parsed.data.serviceId,
      startsAt: new Date(parsed.data.startsAt),
      notes: parsed.data.notes,
    });
    const detail = await getAppointmentDetail(appt.id);
    if (detail) {
      // Email failure must never undo a successful booking.
      sendMail({
        to: user.email,
        ...bookingConfirmationEmail({
          patientName: user.name,
          doctorName: detail.doctorName,
          serviceName: detail.serviceName,
          startsAt: detail.startsAt,
          timeZone: env().CLINIC_TIMEZONE,
          clinicName: clinicName(),
        }),
      }).catch((e) => console.error("confirmation email failed", e));
    }
    refreshViews();
    return { ok: true, appointmentId: appt.id };
  } catch (err) {
    return failure(err, "book");
  }
}

export async function cancelAction(appointmentId: string): Promise<ActionResult> {
  const user = await requireUser();
  if (!z.uuid().safeParse(appointmentId).success) return { ok: false, error: "Appointment not found" };

  try {
    const before = await getAppointmentDetail(appointmentId);
    await cancelAppointment({ appointmentId, actor: user });
    if (before) {
      sendMail({
        to: before.patientEmail,
        ...cancellationEmail({
          patientName: before.patientName,
          doctorName: before.doctorName,
          serviceName: before.serviceName,
          startsAt: before.startsAt,
          timeZone: env().CLINIC_TIMEZONE,
          clinicName: clinicName(),
        }),
      }).catch((e) => console.error("cancellation email failed", e));
    }
    refreshViews();
    return { ok: true };
  } catch (err) {
    return failure(err, "cancel");
  }
}

export async function rescheduleAction(appointmentId: string, startsAt: string): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = z.object({ id: z.uuid(), startsAt: z.iso.datetime() }).safeParse({ id: appointmentId, startsAt });
  if (!parsed.success) return { ok: false, error: "Invalid request" };

  try {
    const { previousStartsAt } = await rescheduleAppointment({
      appointmentId: parsed.data.id,
      newStartsAt: new Date(parsed.data.startsAt),
      actor: user,
    });
    const detail = await getAppointmentDetail(parsed.data.id);
    if (detail) {
      sendMail({
        to: detail.patientEmail,
        ...rescheduleEmail({
          patientName: detail.patientName,
          doctorName: detail.doctorName,
          serviceName: detail.serviceName,
          startsAt: detail.startsAt,
          previousStartsAt,
          timeZone: env().CLINIC_TIMEZONE,
          clinicName: clinicName(),
        }),
      }).catch((e) => console.error("reschedule email failed", e));
    }
    refreshViews();
    return { ok: true };
  } catch (err) {
    return failure(err, "reschedule");
  }
}

export async function markOutcomeAction(appointmentId: string, status: "completed" | "no_show"): Promise<ActionResult> {
  const user = await requireUser(["doctor", "admin"]);
  if (!z.uuid().safeParse(appointmentId).success || !["completed", "no_show"].includes(status)) {
    return { ok: false, error: "Invalid request" };
  }
  try {
    await markOutcome({ appointmentId, status, actor: user });
    refreshViews();
    return { ok: true };
  } catch (err) {
    return failure(err, "markOutcome");
  }
}
