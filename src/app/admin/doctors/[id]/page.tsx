import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Card } from "@/components/ui/card";
import { z } from "zod";
import { instantToLocalDateTime } from "@/features/appointments/availability";
import { ActiveToggle, DeleteTimeOffButton, DoctorForm, DoctorServicesForm, TimeOffForm, WorkingHoursEditor } from "@/features/admin/forms";
import { minutesToTime } from "@/features/admin/schemas";
import { getDoctorDetail, listAllServices } from "@/features/admin/service";
import { env } from "@/lib/env";

export const metadata: Metadata = { title: "Manage doctor" };

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold">{title}</h2>
        {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

export default async function DoctorAdminPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const [detail, allServices] = await Promise.all([getDoctorDetail(id), listAllServices()]);
  if (!detail) notFound();

  const tz = env().CLINIC_TIMEZONE;
  const { doctor } = detail;

  return (
    <main className="mx-auto w-full max-w-3xl space-y-10 px-4 py-10 sm:px-6">
      <div>
        <Link href="/admin/doctors" className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" aria-hidden /> All doctors
        </Link>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-3xl font-semibold tracking-tight">{doctor.name}</h1>
            <p className="text-primary">{doctor.specialty}</p>
            <p className="mt-1 text-sm text-muted-foreground">
              {detail.accountEmail ? `Login: ${detail.accountEmail}` : "No login account"}
            </p>
          </div>
          <ActiveToggle kind="doctor" id={doctor.id} active={doctor.active} />
        </div>
      </div>

      <Section title="Profile">
        <Card className="p-5">
          <DoctorForm doctor={doctor} idPrefix="profile" />
        </Card>
      </Section>

      <Section title="Services offered" hint="Patients can only book services ticked here.">
        <DoctorServicesForm doctorId={doctor.id} services={allServices} selected={detail.serviceIds} />
      </Section>

      <Section title="Weekly working hours" hint="Add more than one block in a day for a lunch break or split shift.">
        <WorkingHoursEditor
          doctorId={doctor.id}
          initial={detail.hours.map((h) => ({ weekday: h.weekday, start: minutesToTime(h.startMinute), end: minutesToTime(h.endMinute) }))}
        />
      </Section>

      <Section title="Time off" hint="Blocks booking for holidays or conferences. It can't overlap appointments that are already booked.">
        {detail.timeOff.length > 0 && (
          <ul className="divide-y divide-border rounded-xl border border-border bg-card">
            {detail.timeOff.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
                <span>
                  <span className="font-medium">
                    {instantToLocalDateTime(t.startsAt, tz).replace("T", " ")} → {instantToLocalDateTime(t.endsAt, tz).replace("T", " ")}
                  </span>
                  {t.reason && <span className="ml-2 text-muted-foreground">{t.reason}</span>}
                </span>
                <DeleteTimeOffButton id={t.id} doctorId={doctor.id} />
              </li>
            ))}
          </ul>
        )}
        <Card className="p-5">
          <TimeOffForm doctorId={doctor.id} />
        </Card>
      </Section>
    </main>
  );
}
