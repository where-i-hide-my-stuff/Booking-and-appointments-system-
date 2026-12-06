"use client";

import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { CalendarCheck, Check, Clock, Loader2 } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { Button, buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { formatDateTime, formatTime } from "@/lib/datetime";
import { cn, formatPrice } from "@/lib/utils";
import { bookAction } from "./actions";

export interface WizardService {
  id: string;
  name: string;
  description: string;
  durationMinutes: number;
  priceCents: number;
}
export interface WizardDoctor {
  id: string;
  name: string;
  specialty: string;
  bio: string;
  serviceIds: string[];
}
interface Props {
  services: WizardService[];
  doctors: WizardDoctor[];
  timeZone: string;
  /** Clinic-local today and the last bookable day, as YYYY-MM-DD. */
  today: string;
  maxDate: string;
}

export function BookingWizard(props: Props) {
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { staleTime: 0, retry: 1 } } }));
  return (
    <QueryClientProvider client={client}>
      <Wizard {...props} />
    </QueryClientProvider>
  );
}

function StepHeading({ id, n, title, done }: { id: string; n: number; title: string; done: boolean }) {
  return (
    <h2 id={id} className="mb-3 flex items-center gap-3 text-lg font-semibold">
      <span
        className={cn(
          "grid size-7 place-items-center rounded-full text-sm",
          done ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground",
        )}
      >
        {done ? <Check className="size-4" aria-hidden /> : n}
      </span>
      {title}
    </h2>
  );
}

function Wizard({ services, doctors, timeZone, today, maxDate }: Props) {
  const [serviceId, setServiceId] = useState<string>();
  const [doctorId, setDoctorId] = useState<string>();
  const [date, setDate] = useState(today);
  const [slot, setSlot] = useState<string>();
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string>();
  const [booked, setBooked] = useState<string>();
  const [pending, startTransition] = useTransition();

  const service = services.find((s) => s.id === serviceId);
  const doctor = doctors.find((d) => d.id === doctorId);
  const availableDoctors = doctors.filter((d) => serviceId && d.serviceIds.includes(serviceId));

  const slotsQuery = useQuery({
    queryKey: ["slots", doctorId, serviceId, date],
    enabled: Boolean(doctorId && serviceId && date),
    queryFn: async ({ signal }) => {
      const res = await fetch(`/api/slots?doctorId=${doctorId}&serviceId=${serviceId}&date=${date}`, { signal });
      if (!res.ok) throw new Error("Could not load times");
      return ((await res.json()) as { slots: string[] }).slots;
    },
  });

  function confirm() {
    if (!doctorId || !serviceId || !slot) return;
    setError(undefined);
    startTransition(async () => {
      const result = await bookAction({ doctorId, serviceId, startsAt: slot, notes: notes || undefined });
      if (result.ok) {
        setBooked(slot);
      } else {
        setError(result.error);
        setSlot(undefined);
        slotsQuery.refetch(); // the slot may have just been taken, so show fresh availability
      }
    });
  }

  if (booked && service && doctor) {
    return (
      <Card className="mx-auto max-w-lg space-y-4 p-8 text-center">
        <span className="mx-auto grid size-14 place-items-center rounded-full bg-success-soft text-success">
          <CalendarCheck className="size-7" aria-hidden />
        </span>
        <h1 className="text-2xl font-semibold">You&apos;re booked in</h1>
        <p className="text-muted-foreground">
          {service.name} with {doctor.name}
          <br />
          <strong className="text-foreground">{formatDateTime(booked, timeZone)}</strong>
        </p>
        <p className="text-sm text-muted-foreground">A confirmation has been emailed to you.</p>
        <Link href="/appointments" className={buttonClasses("primary", "md", "w-full")}>
          View my appointments
        </Link>
      </Card>
    );
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_320px]">
      <div className="space-y-10">
        <section aria-labelledby="step-service">
          <StepHeading id="step-service" n={1} title="Choose a service" done={!!service} />
          <div role="radiogroup" aria-label="Service" className="grid gap-3 sm:grid-cols-2">
            {services.map((s) => (
              <button
                key={s.id}
                type="button"
                role="radio"
                aria-checked={s.id === serviceId}
                onClick={() => {
                  setServiceId(s.id);
                  setSlot(undefined);
                  if (doctorId && !doctors.find((d) => d.id === doctorId)?.serviceIds.includes(s.id)) setDoctorId(undefined);
                }}
                className={cn(
                  "rounded-xl border p-4 text-left transition-colors",
                  s.id === serviceId ? "border-primary bg-accent" : "border-border bg-card hover:bg-muted",
                )}
              >
                <span className="block font-medium">{s.name}</span>
                <span className="mt-1 flex items-center gap-3 text-sm text-muted-foreground">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="size-3.5" aria-hidden /> {s.durationMinutes} min
                  </span>
                  <span>{formatPrice(s.priceCents)}</span>
                </span>
              </button>
            ))}
          </div>
        </section>

        {service && (
          <section aria-labelledby="step-doctor">
            <StepHeading id="step-doctor" n={2} title="Choose a doctor" done={!!doctor} />
            <div role="radiogroup" aria-label="Doctor" className="grid gap-3 sm:grid-cols-2">
              {availableDoctors.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  role="radio"
                  aria-checked={d.id === doctorId}
                  onClick={() => {
                    setDoctorId(d.id);
                    setSlot(undefined);
                  }}
                  className={cn(
                    "rounded-xl border p-4 text-left transition-colors",
                    d.id === doctorId ? "border-primary bg-accent" : "border-border bg-card hover:bg-muted",
                  )}
                >
                  <span className="block font-medium">{d.name}</span>
                  <span className="text-sm text-primary">{d.specialty}</span>
                </button>
              ))}
            </div>
          </section>
        )}

        {doctor && (
          <section aria-labelledby="step-time">
            <StepHeading id="step-time" n={3} title="Pick a date and time" done={!!slot} />
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-3">
                <label htmlFor="date" className="text-sm font-medium">
                  Date
                </label>
                <input
                  id="date"
                  type="date"
                  value={date}
                  min={today}
                  max={maxDate}
                  onChange={(e) => {
                    setDate(e.target.value);
                    setSlot(undefined);
                  }}
                  className="h-10 rounded-lg border border-border bg-card px-3 text-sm"
                />
                <span className="text-xs text-muted-foreground">Times shown in clinic time ({timeZone})</span>
              </div>

              {slotsQuery.isPending && (
                <p className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
                  <Loader2 className="size-4 animate-spin" aria-hidden /> Loading available times…
                </p>
              )}
              {slotsQuery.isError && (
                <p role="alert" className="text-sm text-danger">
                  Couldn&apos;t load times. Please try again.
                </p>
              )}
              {slotsQuery.data?.length === 0 && (
                <p className="rounded-lg bg-muted px-4 py-3 text-sm text-muted-foreground">
                  No times available on this day. Try another date.
                </p>
              )}
              {!!slotsQuery.data?.length && (
                <div role="radiogroup" aria-label="Available times" className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5">
                  {slotsQuery.data.map((iso) => (
                    <button
                      key={iso}
                      type="button"
                      role="radio"
                      aria-checked={iso === slot}
                      onClick={() => setSlot(iso)}
                      className={cn(
                        "h-10 rounded-lg border text-sm font-medium transition-colors",
                        iso === slot
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-card hover:bg-muted",
                      )}
                    >
                      {formatTime(iso, timeZone)}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </section>
        )}
      </div>

      <aside className="lg:sticky lg:top-24 lg:self-start">
        <Card className="space-y-4 p-5">
          <h2 className="font-semibold">Your appointment</h2>
          <dl className="space-y-2 text-sm">
            <Row label="Service" value={service?.name} />
            <Row label="Doctor" value={doctor?.name} />
            <Row label="When" value={slot ? formatDateTime(slot, timeZone) : undefined} />
            <Row label="Price" value={service ? formatPrice(service.priceCents) : undefined} />
          </dl>
          <div>
            <label htmlFor="notes" className="text-sm font-medium">
              Reason for visit <span className="font-normal text-muted-foreground">(optional)</span>
            </label>
            <textarea
              id="notes"
              value={notes}
              maxLength={500}
              onChange={(e) => setNotes(e.target.value)}
              rows={3}
              className="mt-1.5 w-full rounded-lg border border-border bg-card px-3 py-2 text-sm"
            />
          </div>
          {error && (
            <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
              {error}
            </p>
          )}
          <Button className="w-full" size="lg" disabled={!slot || pending} onClick={confirm}>
            {pending ? "Booking…" : "Confirm booking"}
          </Button>
        </Card>
      </aside>
    </div>
  );
}

function Row({ label, value }: { label: string; value?: string }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={cn("text-right font-medium", !value && "text-muted-foreground/60")}>{value ?? "—"}</dd>
    </div>
  );
}
