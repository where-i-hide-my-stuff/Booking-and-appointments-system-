import type { Metadata } from "next";
import Link from "next/link";
import { buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DoctorForm } from "@/features/admin/forms";
import { listAllDoctors } from "@/features/admin/service";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Manage doctors" };

export default async function DoctorsAdminPage() {
  const doctors = await listAllDoctors();
  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-10 sm:px-6">
      <h1 className="text-3xl font-semibold tracking-tight">Doctors</h1>
      <p className="mb-8 text-muted-foreground">Profiles, the services each doctor offers, weekly hours and time off.</p>

      <details className="mb-8 rounded-2xl border border-border bg-card p-5 [&[open]>summary]:mb-4">
        <summary className="cursor-pointer font-medium">Add a doctor</summary>
        <DoctorForm idPrefix="new-doctor" />
      </details>

      <ul className="space-y-3">
        {doctors.map((d) => (
          <li key={d.id}>
            <Card className={cn("flex flex-wrap items-center justify-between gap-4 p-5", !d.active && "opacity-70")}>
              <div>
                <h2 className="font-medium">
                  {d.name}
                  {!d.active && <span className="ml-2 rounded-full bg-muted px-2 py-0.5 text-xs font-normal text-muted-foreground">Hidden</span>}
                </h2>
                <p className="text-sm text-primary">{d.specialty}</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {d.serviceCount} service{d.serviceCount === 1 ? "" : "s"} · {d.upcomingCount} upcoming appointment{d.upcomingCount === 1 ? "" : "s"}
                </p>
              </div>
              <Link href={`/admin/doctors/${d.id}`} className={buttonClasses("secondary", "md")} aria-label={`Manage ${d.name}`}>
                Manage
              </Link>
            </Card>
          </li>
        ))}
      </ul>
    </main>
  );
}
