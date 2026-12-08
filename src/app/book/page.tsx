import type { Metadata } from "next";
import { requireUser } from "@/features/auth/dal";
import { localDateOf } from "@/features/appointments/availability";
import { BookingWizard } from "@/features/appointments/booking-wizard";
import { BOOKING_HORIZON_DAYS } from "@/features/appointments/service";
import { listActiveDoctors, listActiveServices } from "@/features/catalog/queries";
import { env } from "@/lib/env";

export const metadata: Metadata = {
  title: "Book an appointment",
  description: "Choose a service, a doctor and a time, and get instant confirmation.",
};

export default async function BookPage() {
  await requireUser(["patient"], "/book");
  const timeZone = env().CLINIC_TIMEZONE;
  const now = new Date();
  const [services, doctors] = await Promise.all([listActiveServices(), listActiveDoctors()]);

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6">
      <h1 className="mb-8 text-3xl font-semibold tracking-tight">Book an appointment</h1>
      <BookingWizard
        services={services}
        doctors={doctors}
        timeZone={timeZone}
        today={localDateOf(now, timeZone)}
        maxDate={localDateOf(new Date(now.getTime() + BOOKING_HORIZON_DAYS * 86_400_000), timeZone)}
      />
    </main>
  );
}
