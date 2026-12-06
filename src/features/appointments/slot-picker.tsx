"use client";

import { useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { formatTime } from "@/lib/datetime";
import { cn } from "@/lib/utils";

interface Props {
  doctorId: string;
  serviceId: string;
  date: string;
  onDateChange: (date: string) => void;
  slot?: string;
  onSlotChange: (iso: string) => void;
  timeZone: string;
  /** Clinic-local today and the last bookable day, as YYYY-MM-DD. */
  today: string;
  maxDate: string;
  /** When rescheduling, the appointment being moved doesn't block its own neighbours. */
  ignoreAppointmentId?: string;
}

/** Date input plus the list of free times for one doctor and service. Needs a QueryProvider above it. */
export function SlotPicker({ doctorId, serviceId, date, onDateChange, slot, onSlotChange, timeZone, today, maxDate, ignoreAppointmentId }: Props) {
  const query = useQuery({
    queryKey: ["slots", doctorId, serviceId, date, ignoreAppointmentId],
    enabled: Boolean(doctorId && serviceId && date),
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams({ doctorId, serviceId, date });
      if (ignoreAppointmentId) params.set("ignore", ignoreAppointmentId);
      const res = await fetch(`/api/slots?${params}`, { signal });
      if (!res.ok) throw new Error("Could not load times");
      return ((await res.json()) as { slots: string[] }).slots;
    },
  });

  return (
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
          onChange={(e) => onDateChange(e.target.value)}
          className="h-10 rounded-lg border border-border bg-card px-3 text-sm"
        />
        <span className="text-xs text-muted-foreground">Times shown in clinic time ({timeZone})</span>
      </div>

      {query.isPending && (
        <p className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
          <Loader2 className="size-4 animate-spin" aria-hidden /> Loading available times…
        </p>
      )}
      {query.isError && (
        <p role="alert" className="text-sm text-danger">
          Couldn&apos;t load times. Please try again.
        </p>
      )}
      {query.data?.length === 0 && (
        <p className="rounded-lg bg-muted px-4 py-3 text-sm text-muted-foreground">No times available on this day. Try another date.</p>
      )}
      {!!query.data?.length && (
        <div role="radiogroup" aria-label="Available times" className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5">
          {query.data.map((iso) => (
            <button
              key={iso}
              type="button"
              role="radio"
              aria-checked={iso === slot}
              onClick={() => onSlotChange(iso)}
              className={cn(
                "h-10 rounded-lg border text-sm font-medium transition-colors",
                iso === slot ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card hover:bg-muted",
              )}
            >
              {formatTime(iso, timeZone)}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
