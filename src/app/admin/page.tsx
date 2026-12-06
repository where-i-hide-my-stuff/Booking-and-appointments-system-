import type { Metadata } from "next";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import type { AppointmentStatus } from "@/db/schema";
import { AppointmentActions } from "@/features/appointments/appointment-actions";
import { dayBounds, localDateOf } from "@/features/appointments/availability";
import { listAll } from "@/features/appointments/service";
import { requireUser } from "@/features/auth/dal";
import { formatDate, formatTime } from "@/lib/datetime";
import { env } from "@/lib/env";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Admin dashboard" };

const FILTERS: { key: AppointmentStatus | "all"; label: string }[] = [
  { key: "all", label: "All" },
  { key: "booked", label: "Upcoming" },
  { key: "completed", label: "Completed" },
  { key: "cancelled", label: "Cancelled" },
  { key: "no_show", label: "No-show" },
];

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  await requireUser(["admin"], "/admin");
  const { status } = await searchParams;
  const active = FILTERS.find((f) => f.key === status)?.key ?? "all";
  const timeZone = env().CLINIC_TIMEZONE;
  const now = new Date();
  const today = dayBounds(localDateOf(now, timeZone), timeZone);

  const everything = await listAll({ limit: 500 });
  const rows = active === "all" ? everything : everything.filter((a) => a.status === active);
  const stats = [
    { label: "Today", value: everything.filter((a) => a.status !== "cancelled" && a.startsAt >= today.start && a.startsAt < today.end).length },
    { label: "Upcoming", value: everything.filter((a) => a.status === "booked" && a.startsAt >= now).length },
    { label: "Completed", value: everything.filter((a) => a.status === "completed").length },
    { label: "Cancelled", value: everything.filter((a) => a.status === "cancelled").length },
  ];

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6">
      <h1 className="text-3xl font-semibold tracking-tight">Dashboard</h1>
      <p className="mb-8 text-muted-foreground">Appointments across all doctors.</p>

      <dl className="mb-8 grid grid-cols-2 gap-4 md:grid-cols-4">
        {stats.map((s) => (
          <Card key={s.label} className="p-5">
            <dt className="text-sm text-muted-foreground">{s.label}</dt>
            <dd className="mt-1 text-3xl font-semibold tracking-tight">{s.value}</dd>
          </Card>
        ))}
      </dl>

      <nav aria-label="Filter by status" className="mb-4 flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <Link
            key={f.key}
            href={f.key === "all" ? "/admin" : `/admin?status=${f.key}`}
            aria-current={f.key === active ? "page" : undefined}
            className={cn(
              "rounded-full border px-3.5 py-1.5 text-sm",
              f.key === active ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card hover:bg-muted",
            )}
          >
            {f.label}
          </Link>
        ))}
      </nav>

      <Card className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="border-b border-border text-muted-foreground">
            <tr>
              {["When", "Patient", "Service", "Doctor", "Status", ""].map((h) => (
                <th key={h} scope="col" className="px-4 py-3 font-medium">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-muted-foreground">
                  No appointments match this filter.
                </td>
              </tr>
            )}
            {rows.map((a) => (
              <tr key={a.id}>
                <td className="whitespace-nowrap px-4 py-3">
                  {formatDate(a.startsAt, timeZone)}
                  <span className="ml-2 font-medium">{formatTime(a.startsAt, timeZone)}</span>
                </td>
                <td className="px-4 py-3">
                  {a.patientName}
                  <span className="block text-xs text-muted-foreground">{a.patientEmail}</span>
                </td>
                <td className="px-4 py-3">{a.serviceName}</td>
                <td className="px-4 py-3">{a.doctorName}</td>
                <td className="px-4 py-3">
                  <StatusBadge status={a.status} />
                </td>
                <td className="px-4 py-3">
                  {a.status === "booked" && <AppointmentActions id={a.id} canCancel canClose={a.startsAt <= now} />}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </main>
  );
}
