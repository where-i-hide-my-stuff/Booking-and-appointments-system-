import type { Metadata } from "next";
import { Card } from "@/components/ui/card";
import { ActiveToggle, ServiceForm } from "@/features/admin/forms";
import { listAllServices } from "@/features/admin/service";
import { cn, formatPrice } from "@/lib/utils";

export const metadata: Metadata = { title: "Manage services" };

export default async function ServicesAdminPage() {
  const services = await listAllServices();
  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-10 sm:px-6">
      <h1 className="text-3xl font-semibold tracking-tight">Services</h1>
      <p className="mb-8 text-muted-foreground">What patients can book. Hidden services stay in history but can&apos;t be booked.</p>

      <details className="mb-8 rounded-2xl border border-border bg-card p-5 [&[open]>summary]:mb-4">
        <summary className="cursor-pointer font-medium">Add a service</summary>
        <ServiceForm idPrefix="new-service" />
      </details>

      <ul className="space-y-3">
        {services.map((s) => (
          <li key={s.id}>
            <Card className={cn("p-5", !s.active && "opacity-70")}>
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <h2 className="font-medium">{s.name}</h2>
                  <p className="text-sm text-muted-foreground">
                    {s.durationMinutes} min · {formatPrice(s.priceCents)}
                  </p>
                  {s.description && <p className="mt-1 text-sm text-muted-foreground">{s.description}</p>}
                </div>
                <ActiveToggle kind="service" id={s.id} active={s.active} />
              </div>
              <details className="mt-4 border-t border-border pt-4 [&[open]>summary]:mb-4">
                <summary className="cursor-pointer text-sm font-medium text-primary">Edit {s.name}</summary>
                <ServiceForm service={s} idPrefix={`edit-${s.id}`} />
              </details>
            </Card>
          </li>
        ))}
      </ul>
    </main>
  );
}
