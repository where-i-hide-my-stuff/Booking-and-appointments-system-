"use client";

import { CalendarCheck } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { QueryProvider } from "@/components/query-provider";
import { Button, buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { formatDateTime } from "@/lib/datetime";
import { rescheduleAction } from "./actions";
import { SlotPicker } from "./slot-picker";

interface Props {
  appointmentId: string;
  doctorId: string;
  serviceId: string;
  doctorName: string;
  serviceName: string;
  currentStartsAt: string;
  initialDate: string;
  timeZone: string;
  today: string;
  maxDate: string;
}

export function RescheduleForm(props: Props) {
  return (
    <QueryProvider>
      <Form {...props} />
    </QueryProvider>
  );
}

function Form({ appointmentId, doctorId, serviceId, doctorName, serviceName, currentStartsAt, initialDate, timeZone, today, maxDate }: Props) {
  const [date, setDate] = useState(initialDate);
  const [slot, setSlot] = useState<string>();
  const [error, setError] = useState<string>();
  const [movedTo, setMovedTo] = useState<string>();
  const [pending, startTransition] = useTransition();
  const queryClient = useQueryClient();

  function confirm() {
    if (!slot) return;
    setError(undefined);
    startTransition(async () => {
      const result = await rescheduleAction(appointmentId, slot);
      if (result.ok) {
        setMovedTo(slot);
      } else {
        setError(result.error);
        setSlot(undefined);
        queryClient.invalidateQueries({ queryKey: ["slots"] });
      }
    });
  }

  if (movedTo) {
    return (
      <Card className="mx-auto max-w-lg space-y-4 p-8 text-center">
        <span className="mx-auto grid size-14 place-items-center rounded-full bg-success-soft text-success">
          <CalendarCheck className="size-7" aria-hidden />
        </span>
        <h1 className="text-2xl font-semibold">Appointment moved</h1>
        <p className="text-muted-foreground">
          {serviceName} with {doctorName}
          <br />
          <strong className="text-foreground">{formatDateTime(movedTo, timeZone)}</strong>
        </p>
        <p className="text-sm text-muted-foreground">We&apos;ve emailed you the new time.</p>
        <Link href="/appointments" className={buttonClasses("primary", "md", "w-full")}>
          Back to my appointments
        </Link>
      </Card>
    );
  }

  return (
    <div className="space-y-8">
      <Card className="p-5">
        <p className="text-sm text-muted-foreground">Currently booked</p>
        <p className="font-medium">{formatDateTime(currentStartsAt, timeZone)}</p>
        <p className="text-sm text-muted-foreground">
          {serviceName} · {doctorName}
        </p>
      </Card>

      <section aria-labelledby="pick-new">
        <h2 id="pick-new" className="mb-3 text-lg font-semibold">
          Choose a new time
        </h2>
        <SlotPicker
          doctorId={doctorId}
          serviceId={serviceId}
          date={date}
          onDateChange={(d) => {
            setDate(d);
            setSlot(undefined);
          }}
          slot={slot}
          onSlotChange={setSlot}
          timeZone={timeZone}
          today={today}
          maxDate={maxDate}
          ignoreAppointmentId={appointmentId}
        />
      </section>

      {error && (
        <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <Button size="lg" disabled={!slot || pending} onClick={confirm}>
          {pending ? "Moving…" : slot ? `Move to ${formatDateTime(slot, timeZone)}` : "Choose a time"}
        </Button>
        <Link href="/appointments" className={buttonClasses("ghost", "lg")}>
          Keep current time
        </Link>
      </div>
    </div>
  );
}
