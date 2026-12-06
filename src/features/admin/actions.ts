"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { validationFailure, type ActionResult } from "@/lib/action-result";
import { env } from "@/lib/env";
import { requireUser } from "@/features/auth/dal";
import { localDateTimeToInstant } from "@/features/appointments/availability";
import { doctorSchema, serviceSchema, timeOffSchema, timeToMinutes, workingWindowsSchema } from "./schemas";
import {
  addTimeOff,
  AdminError,
  createDoctor,
  createService,
  deleteTimeOff,
  setDoctorActive,
  setDoctorServices,
  setServiceActive,
  setWorkingHours,
  updateDoctor,
  updateService,
} from "./service";

const idSchema = z.uuid();

function failure(err: unknown, what: string): ActionResult<never> {
  if (err instanceof AdminError) return { ok: false, error: err.message };
  console.error(`${what} failed`, err);
  return { ok: false, error: "Something went wrong. Please try again." };
}

/** Everything the public site shows (landing, booking wizard) depends on this data. */
function refresh(...extra: string[]) {
  for (const p of ["/", "/book", "/admin/services", "/admin/doctors", ...extra]) revalidatePath(p);
}

const field = (fd: FormData, key: string) => {
  const v = fd.get(key);
  return typeof v === "string" ? v : undefined;
};

// ---- services ----

export async function saveServiceAction(fd: FormData): Promise<ActionResult> {
  await requireUser(["admin"]);
  const parsed = serviceSchema.safeParse({
    name: field(fd, "name"),
    description: field(fd, "description") ?? "",
    durationMinutes: field(fd, "durationMinutes"),
    price: field(fd, "price"),
  });
  if (!parsed.success) return validationFailure(parsed.error);
  const id = field(fd, "id");

  try {
    if (id) {
      if (!idSchema.safeParse(id).success) return { ok: false, error: "Service not found" };
      await updateService(id, parsed.data);
    } else {
      await createService(parsed.data);
    }
    refresh();
    return { ok: true };
  } catch (err) {
    return failure(err, "saveService");
  }
}

export async function toggleServiceAction(id: string, active: boolean): Promise<ActionResult> {
  await requireUser(["admin"]);
  if (!idSchema.safeParse(id).success) return { ok: false, error: "Service not found" };
  try {
    await setServiceActive(id, active);
    refresh();
    return { ok: true };
  } catch (err) {
    return failure(err, "toggleService");
  }
}

// ---- doctors ----

export async function saveDoctorAction(fd: FormData): Promise<ActionResult<{ doctorId: string }>> {
  await requireUser(["admin"]);
  const id = field(fd, "id");
  const parsed = doctorSchema.safeParse({
    name: field(fd, "name"),
    specialty: field(fd, "specialty"),
    bio: field(fd, "bio") ?? "",
    // The login can only be created together with the doctor, not edited here.
    accountEmail: id ? undefined : field(fd, "accountEmail") || undefined,
    accountPassword: id ? undefined : field(fd, "accountPassword") || undefined,
  });
  if (!parsed.success) return validationFailure(parsed.error);

  try {
    if (id) {
      if (!idSchema.safeParse(id).success) return { ok: false, error: "Doctor not found" };
      await updateDoctor(id, parsed.data);
      refresh(`/admin/doctors/${id}`);
      return { ok: true, doctorId: id };
    }
    const doctor = await createDoctor(parsed.data);
    refresh();
    return { ok: true, doctorId: doctor.id };
  } catch (err) {
    const result = failure(err, "saveDoctor");
    if (!result.ok && err instanceof AdminError && err.code === "EMAIL_TAKEN") {
      return { ...result, fieldErrors: { accountEmail: [err.message] } };
    }
    return result;
  }
}

export async function toggleDoctorAction(id: string, active: boolean): Promise<ActionResult> {
  await requireUser(["admin"]);
  if (!idSchema.safeParse(id).success) return { ok: false, error: "Doctor not found" };
  try {
    await setDoctorActive(id, active);
    refresh(`/admin/doctors/${id}`);
    return { ok: true };
  } catch (err) {
    return failure(err, "toggleDoctor");
  }
}

export async function saveDoctorServicesAction(doctorId: string, serviceIds: string[]): Promise<ActionResult> {
  await requireUser(["admin"]);
  const ids = z.array(z.uuid()).max(200).safeParse(serviceIds);
  if (!idSchema.safeParse(doctorId).success || !ids.success) return { ok: false, error: "Invalid request" };
  try {
    await setDoctorServices(doctorId, ids.data);
    refresh(`/admin/doctors/${doctorId}`);
    return { ok: true };
  } catch (err) {
    return failure(err, "saveDoctorServices");
  }
}

// ---- working hours and time off ----

export async function saveWorkingHoursAction(
  doctorId: string,
  windows: { weekday: number; start: string; end: string }[],
): Promise<ActionResult> {
  await requireUser(["admin"]);
  const parsed = workingWindowsSchema.safeParse(windows);
  if (!idSchema.safeParse(doctorId).success) return { ok: false, error: "Doctor not found" };
  if (!parsed.success) return { ok: false, error: "Use the HH:mm format for every start and end time." };
  try {
    await setWorkingHours(
      doctorId,
      parsed.data.map((w) => ({ weekday: w.weekday, startMinute: timeToMinutes(w.start), endMinute: timeToMinutes(w.end) })),
    );
    refresh(`/admin/doctors/${doctorId}`);
    return { ok: true };
  } catch (err) {
    return failure(err, "saveWorkingHours");
  }
}

export async function addTimeOffAction(fd: FormData): Promise<ActionResult> {
  await requireUser(["admin"]);
  const doctorId = field(fd, "doctorId") ?? "";
  const parsed = timeOffSchema.safeParse({
    startsAt: field(fd, "startsAt"),
    endsAt: field(fd, "endsAt"),
    reason: field(fd, "reason") ?? "",
  });
  if (!idSchema.safeParse(doctorId).success) return { ok: false, error: "Doctor not found" };
  if (!parsed.success) return validationFailure(parsed.error);

  try {
    const tz = env().CLINIC_TIMEZONE;
    await addTimeOff({
      doctorId,
      startsAt: localDateTimeToInstant(parsed.data.startsAt, tz),
      endsAt: localDateTimeToInstant(parsed.data.endsAt, tz),
      reason: parsed.data.reason,
    });
    refresh(`/admin/doctors/${doctorId}`);
    return { ok: true };
  } catch (err) {
    return failure(err, "addTimeOff");
  }
}

export async function deleteTimeOffAction(id: string, doctorId: string): Promise<ActionResult> {
  await requireUser(["admin"]);
  if (!idSchema.safeParse(id).success) return { ok: false, error: "Time off not found" };
  try {
    await deleteTimeOff(id);
    refresh(`/admin/doctors/${doctorId}`);
    return { ok: true };
  } catch (err) {
    return failure(err, "deleteTimeOff");
  }
}
