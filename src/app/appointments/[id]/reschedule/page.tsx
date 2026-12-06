import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { localDateOf } from "@/features/appointments/availability";
import { RescheduleForm } from "@/features/appointments/reschedule-form";
import { BOOKING_HORIZON_DAYS, getAppointmentDetail } from "@/features/appointments/service";
import { requireUser } from "@/features/auth/dal";
import { env } from "@/lib/env";

export const metadata: Metadata = { title: "Reschedule appointment" };

export default async function ReschedulePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser(["patient"], `/appointments/${id}/reschedule`);
  if (!z.uuid().safeParse(id).success) notFound();

  const appt = await getAppointmentDetail(id);
  // Another patient's appointment looks exactly like one that doesn't exist.
  if (!appt || appt.patientId !== user.id || appt.status !== "booked" || appt.startsAt <= new Date()) notFound();

  const timeZone = env().CLINIC_TIMEZONE;
  const now = new Date();
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6">
      <h1 className="mb-8 text-3xl font-semibold tracking-tight">Reschedule appointment</h1>
      <RescheduleForm
        appointmentId={appt.id}
        doctorId={appt.doctorId}
        serviceId={appt.serviceId}
        doctorName={appt.doctorName}
        serviceName={appt.serviceName}
        currentStartsAt={appt.startsAt.toISOString()}
        initialDate={localDateOf(appt.startsAt, timeZone)}
        timeZone={timeZone}
        today={localDateOf(now, timeZone)}
        maxDate={localDateOf(new Date(now.getTime() + BOOKING_HORIZON_DAYS * 86_400_000), timeZone)}
      />
    </main>
  );
}
