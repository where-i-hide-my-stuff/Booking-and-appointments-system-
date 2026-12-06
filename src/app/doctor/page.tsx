import type { Metadata } from "next";
import { Card } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { AppointmentActions } from "@/features/appointments/appointment-actions";
import { dayBounds, localDateOf } from "@/features/appointments/availability";
import { listForDoctorUser } from "@/features/appointments/service";
import { requireUser } from "@/features/auth/dal";
import { formatDate, formatTime } from "@/lib/datetime";
import { env } from "@/lib/env";

export const metadata: Metadata = { title: "My schedule" };

export default async function DoctorPage() {
  const user = await requireUser(["doctor"], "/doctor");
  const timeZone = env().CLINIC_TIMEZONE;
  const now = new Date();
  const todayStart = dayBounds(localDateOf(now, timeZone), timeZone).start;
  const schedule = await listForDoctorUser(user.id, todayStart);

  // Group by clinic-local day.
  const byDay = new Map<string, typeof schedule>();
  for (const a of schedule) {
    const key = localDateOf(a.startsAt, timeZone);
    byDay.set(key, [...(byDay.get(key) ?? []), a]);
  }

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6">
      <h1 className="text-3xl font-semibold tracking-tight">My schedule</h1>
      <p className="mb-8 text-muted-foreground">{user.name}: today and upcoming appointments.</p>

      {schedule.length === 0 && <Card className="p-8 text-center text-muted-foreground">No appointments scheduled.</Card>}

      <div className="space-y-8">
        {[...byDay.entries()].map(([day, items]) => (
          <section key={day}>
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
              {formatDate(items[0].startsAt, timeZone)}
              {day === localDateOf(now, timeZone) && <span className="ml-2 text-primary">· Today</span>}
            </h2>
            <ul className="space-y-3">
              {items.map((a) => (
                <li key={a.id}>
                  <Card className="flex flex-wrap items-center justify-between gap-4 p-4">
                    <div className="flex items-center gap-4">
                      <p className="w-14 text-lg font-semibold text-primary">{formatTime(a.startsAt, timeZone)}</p>
                      <div>
                        <p className="font-medium">{a.patientName}</p>
                        <p className="text-sm text-muted-foreground">{a.serviceName}</p>
                        {a.notes && <p className="mt-1 text-sm italic text-muted-foreground">“{a.notes}”</p>}
                      </div>
                    </div>
                    {a.status === "booked" ? (
                      <AppointmentActions id={a.id} canCancel canClose={a.startsAt <= now} />
                    ) : (
                      <StatusBadge status={a.status} />
                    )}
                  </Card>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </main>
  );
}
