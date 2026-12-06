"use client";

import { Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ActionForm } from "@/components/action-form";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import type { ActionResult } from "@/lib/action-result";
import {
  addTimeOffAction,
  deleteTimeOffAction,
  saveDoctorAction,
  saveDoctorServicesAction,
  saveServiceAction,
  saveWorkingHoursAction,
  toggleDoctorAction,
  toggleServiceAction,
} from "./actions";
import { WEEKDAYS } from "./schemas";

const textarea = "w-full rounded-lg border border-border bg-card px-3 py-2 text-sm";

// ---- services ----

export function ServiceForm({
  service,
  idPrefix,
}: {
  service?: { id: string; name: string; description: string; durationMinutes: number; priceCents: number };
  idPrefix: string;
}) {
  const router = useRouter();
  return (
    <ActionForm
      action={saveServiceAction}
      submitLabel={service ? "Save changes" : "Add service"}
      resetOnSuccess={!service}
      successMessage={service ? "Saved" : "Service added"}
      onSuccess={() => router.refresh()}
    >
      {(fe) => (
        <>
          {service && <input type="hidden" name="id" value={service.id} />}
          <Field label="Name" htmlFor={`${idPrefix}-name`} error={fe.name?.[0]}>
            <Input id={`${idPrefix}-name`} name="name" defaultValue={service?.name} invalid={!!fe.name} />
          </Field>
          <Field label="Description" htmlFor={`${idPrefix}-description`} error={fe.description?.[0]}>
            <textarea id={`${idPrefix}-description`} name="description" rows={2} defaultValue={service?.description} className={textarea} />
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Duration (minutes)" htmlFor={`${idPrefix}-duration`} error={fe.durationMinutes?.[0]}>
              <Input id={`${idPrefix}-duration`} name="durationMinutes" inputMode="numeric" defaultValue={service?.durationMinutes ?? 30} invalid={!!fe.durationMinutes} />
            </Field>
            <Field label="Price (USD)" htmlFor={`${idPrefix}-price`} error={fe.price?.[0]}>
              <Input id={`${idPrefix}-price`} name="price" inputMode="decimal" defaultValue={service ? (service.priceCents / 100).toFixed(2) : "50.00"} invalid={!!fe.price} />
            </Field>
          </div>
        </>
      )}
    </ActionForm>
  );
}

/** Shared by services and doctors: shows or hides an item from patients without deleting history. */
export function ActiveToggle({ kind, id, active }: { kind: "service" | "doctor"; id: string; active: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string>();
  return (
    <span className="inline-flex flex-col items-end gap-1">
      <Button
        size="sm"
        variant="secondary"
        disabled={pending}
        aria-pressed={active}
        onClick={() =>
          startTransition(async () => {
            const result = await (kind === "service" ? toggleServiceAction : toggleDoctorAction)(id, !active);
            if (result.ok) router.refresh();
            else setError(result.error);
          })
        }
      >
        {active ? "Active · click to hide" : "Hidden · click to show"}
      </Button>
      {error && (
        <span role="alert" className="text-xs text-danger">
          {error}
        </span>
      )}
    </span>
  );
}

// ---- doctors ----

export function DoctorForm({
  doctor,
  idPrefix,
}: {
  doctor?: { id: string; name: string; specialty: string; bio: string };
  idPrefix: string;
}) {
  const router = useRouter();
  return (
    <ActionForm
      action={saveDoctorAction}
      submitLabel={doctor ? "Save profile" : "Create doctor"}
      resetOnSuccess={!doctor}
      onSuccess={(r) => (doctor ? router.refresh() : router.push(`/admin/doctors/${r.doctorId}`))}
    >
      {(fe) => (
        <>
          {doctor && <input type="hidden" name="id" value={doctor.id} />}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Full name" htmlFor={`${idPrefix}-name`} error={fe.name?.[0]}>
              <Input id={`${idPrefix}-name`} name="name" defaultValue={doctor?.name} placeholder="Dr. Jane Doe" invalid={!!fe.name} />
            </Field>
            <Field label="Specialty" htmlFor={`${idPrefix}-specialty`} error={fe.specialty?.[0]}>
              <Input id={`${idPrefix}-specialty`} name="specialty" defaultValue={doctor?.specialty} invalid={!!fe.specialty} />
            </Field>
          </div>
          <Field label="Bio" htmlFor={`${idPrefix}-bio`} error={fe.bio?.[0]}>
            <textarea id={`${idPrefix}-bio`} name="bio" rows={3} defaultValue={doctor?.bio} className={textarea} />
          </Field>
          {!doctor && (
            <fieldset className="space-y-4 rounded-xl border border-border p-4">
              <legend className="px-1 text-sm font-medium">Login for this doctor (optional)</legend>
              <p className="text-xs text-muted-foreground">Lets the doctor sign in to see their own schedule.</p>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Login email" htmlFor={`${idPrefix}-email`} error={fe.accountEmail?.[0]}>
                  <Input id={`${idPrefix}-email`} name="accountEmail" type="email" autoComplete="off" invalid={!!fe.accountEmail} />
                </Field>
                <Field label="Temporary password" htmlFor={`${idPrefix}-password`} error={fe.accountPassword?.[0]}>
                  <Input id={`${idPrefix}-password`} name="accountPassword" type="password" autoComplete="new-password" invalid={!!fe.accountPassword} />
                </Field>
              </div>
            </fieldset>
          )}
        </>
      )}
    </ActionForm>
  );
}

export function DoctorServicesForm({
  doctorId,
  services,
  selected,
}: {
  doctorId: string;
  services: { id: string; name: string; active: boolean }[];
  selected: string[];
}) {
  const router = useRouter();
  return (
    <ActionForm
      action={async (fd) => saveDoctorServicesAction(doctorId, fd.getAll("serviceIds").map(String)) as Promise<ActionResult<object>>}
      submitLabel="Save services"
      onSuccess={() => router.refresh()}
    >
      {() => (
        <fieldset className="grid gap-2 sm:grid-cols-2">
          <legend className="sr-only">Services this doctor offers</legend>
          {services.map((s) => (
            <label key={s.id} className="flex items-center gap-3 rounded-lg border border-border bg-card px-3 py-2.5 text-sm">
              <input type="checkbox" name="serviceIds" value={s.id} defaultChecked={selected.includes(s.id)} className="size-4 accent-[var(--primary)]" />
              <span>
                {s.name}
                {!s.active && <span className="ml-2 text-xs text-muted-foreground">(hidden)</span>}
              </span>
            </label>
          ))}
        </fieldset>
      )}
    </ActionForm>
  );
}

// ---- working hours ----

interface Row {
  key: number;
  weekday: number;
  start: string;
  end: string;
}

export function WorkingHoursEditor({
  doctorId,
  initial,
}: {
  doctorId: string;
  initial: { weekday: number; start: string; end: string }[];
}) {
  const router = useRouter();
  const [rows, setRows] = useState<Row[]>(() => initial.map((w, i) => ({ key: i, ...w })));
  const [nextKey, setNextKey] = useState(initial.length);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string>();
  const [saved, setSaved] = useState(false);

  const update = (key: number, patch: Partial<Row>) => {
    setSaved(false);
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  };
  const add = (weekday: number) => {
    setSaved(false);
    setRows((rs) => [...rs, { key: nextKey, weekday, start: "09:00", end: "17:00" }]);
    setNextKey((k) => k + 1);
  };

  function save() {
    setError(undefined);
    setSaved(false);
    startTransition(async () => {
      const result = await saveWorkingHoursAction(doctorId, rows.map(({ weekday, start, end }) => ({ weekday, start, end })));
      if (result.ok) {
        setSaved(true);
        router.refresh();
      } else {
        setError(result.error);
      }
    });
  }

  // Monday-first display, Sunday last.
  const order = [1, 2, 3, 4, 5, 6, 0];
  return (
    <div className="space-y-4">
      <ul className="divide-y divide-border rounded-xl border border-border bg-card">
        {order.map((day) => {
          const dayRows = rows.filter((r) => r.weekday === day).sort((a, b) => a.start.localeCompare(b.start));
          return (
            <li key={day} className="flex flex-wrap items-start gap-x-6 gap-y-2 px-4 py-3">
              <p className="w-28 pt-2 text-sm font-medium">{WEEKDAYS[day]}</p>
              <div className="flex-1 space-y-2">
                {dayRows.length === 0 && <p className="pt-2 text-sm text-muted-foreground">Off</p>}
                {dayRows.map((r) => (
                  <div key={r.key} className="flex items-center gap-2">
                    <input
                      type="time"
                      aria-label={`${WEEKDAYS[day]} start`}
                      value={r.start}
                      onChange={(e) => update(r.key, { start: e.target.value })}
                      className="h-9 rounded-lg border border-border bg-card px-2 text-sm"
                    />
                    <span className="text-muted-foreground">to</span>
                    <input
                      type="time"
                      aria-label={`${WEEKDAYS[day]} end`}
                      value={r.end}
                      onChange={(e) => update(r.key, { end: e.target.value })}
                      className="h-9 rounded-lg border border-border bg-card px-2 text-sm"
                    />
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={`Remove ${WEEKDAYS[day]} ${r.start} to ${r.end}`}
                      onClick={() => {
                        setSaved(false);
                        setRows((rs) => rs.filter((x) => x.key !== r.key));
                      }}
                    >
                      <Trash2 className="size-4" aria-hidden />
                    </Button>
                  </div>
                ))}
              </div>
              <Button variant="secondary" size="sm" aria-label={`Add hours on ${WEEKDAYS[day]}`} onClick={() => add(day)}>
                <Plus className="size-4" aria-hidden /> Add hours
              </Button>
            </li>
          );
        })}
      </ul>
      {error && (
        <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {error}
        </p>
      )}
      <div className="flex items-center gap-3">
        <Button onClick={save} disabled={pending}>
          {pending ? "Saving…" : "Save working hours"}
        </Button>
        {saved && !pending && (
          <span role="status" className="text-sm text-success">
            Saved
          </span>
        )}
        <p className="text-xs text-muted-foreground">Times are in clinic time. Existing appointments are not changed.</p>
      </div>
    </div>
  );
}

// ---- time off ----

export function TimeOffForm({ doctorId }: { doctorId: string }) {
  const router = useRouter();
  return (
    <ActionForm
      action={addTimeOffAction}
      submitLabel="Add time off"
      resetOnSuccess
      successMessage="Time off added"
      onSuccess={() => router.refresh()}
    >
      {(fe) => (
        <>
          <input type="hidden" name="doctorId" value={doctorId} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="From" htmlFor="off-start" error={fe.startsAt?.[0]}>
              <Input id="off-start" name="startsAt" type="datetime-local" invalid={!!fe.startsAt} />
            </Field>
            <Field label="Until" htmlFor="off-end" error={fe.endsAt?.[0]}>
              <Input id="off-end" name="endsAt" type="datetime-local" invalid={!!fe.endsAt} />
            </Field>
          </div>
          <Field label="Reason (optional)" htmlFor="off-reason" error={fe.reason?.[0]}>
            <Input id="off-reason" name="reason" placeholder="Conference, holiday…" />
          </Field>
        </>
      )}
    </ActionForm>
  );
}

export function DeleteTimeOffButton({ id, doctorId }: { id: string; doctorId: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <Button
      variant="danger"
      size="sm"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          const result = await deleteTimeOffAction(id, doctorId);
          if (result.ok) router.refresh();
        })
      }
    >
      Remove
    </Button>
  );
}
