import type { Metadata } from "next";
import Link from "next/link";
import { buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { AppointmentActions } from "@/features/appointments/appointment-actions";
import { listForPatient } from "@/features/appointments/service";
import { requireUser } from "@/features/auth/dal";
import { env } from "@/lib/env";
import { formatDate, formatTime } from "@/lib/datetime";

export const metadata: Metadata = { title: "My appointments" };

export default async function AppointmentsPage() {
  const user = await requireUser(["patient"], "/appointments");
  const timeZone = env().CLINIC_TIMEZONE;
  const all = await listForPatient(user.id);
  const now = new Date();
  const upcoming = all.filter((a) => a.status === "booked" && a.endsAt > now).reverse();
  const past = all.filter((a) => !upcoming.includes(a));

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6">
      <div className="mb-8 flex items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">My appointments</h1>
          <p className="text-muted-foreground">Hello, {user.name.split(" ")[0]}.</p>
        </div>
        <Link href="/book" className={buttonClasses("primary")}>
          Book a visit
        </Link>
      </div>

      <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted-foreground">Upcoming</h2>
      {upcoming.length === 0 ? (
        <Card className="p-8 text-center text-muted-foreground">
          Nothing booked yet.{" "}
          <Link href="/book" className="font-medium text-primary hover:underline">
            Find a time
          </Link>
        </Card>
      ) : (
        <ul className="space-y-3">
          {upcoming.map((a) => (
            <li key={a.id}>
              <Card className="flex flex-wrap items-center justify-between gap-4 p-5">
                <div>
                  <p className="font-medium">{formatDate(a.startsAt, timeZone)}</p>
                  <p className="text-2xl font-semibold tracking-tight text-primary">
                    {formatTime(a.startsAt, timeZone)}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {a.serviceName} · {a.doctorName}
                  </p>
                </div>
                <div className="flex flex-col items-end gap-2">
                  <Link href={`/appointments/${a.id}/reschedule`} className={buttonClasses("secondary", "sm")}>
                    Reschedule
                  </Link>
                  <AppointmentActions id={a.id} canCancel canClose={false} />
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}

      {past.length > 0 && (
        <>
          <h2 className="mb-3 mt-10 text-sm font-semibold uppercase tracking-wide text-muted-foreground">History</h2>
          <ul className="divide-y divide-border rounded-2xl border border-border bg-card">
            {past.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                <div>
                  <p className="text-sm font-medium">
                    {formatDate(a.startsAt, timeZone)}, {formatTime(a.startsAt, timeZone)}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {a.serviceName} · {a.doctorName}
                  </p>
                </div>
                <StatusBadge status={a.status} />
              </li>
            ))}
          </ul>
        </>
      )}
    </main>
  );
}
