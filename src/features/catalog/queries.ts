import { and, asc, eq } from "drizzle-orm";
import { db, type Db } from "@/db/client";
import { doctorServices, doctors, services } from "@/db/schema";

export function listActiveServices(d: Db = db) {
  return d.select().from(services).where(eq(services.active, true)).orderBy(asc(services.name));
}

/** Active doctors with the ids of the active services they offer. */
export async function listActiveDoctors(d: Db = db) {
  const [docs, links] = await Promise.all([
    d.select().from(doctors).where(eq(doctors.active, true)).orderBy(asc(doctors.name)),
    d
      .select({ doctorId: doctorServices.doctorId, serviceId: doctorServices.serviceId })
      .from(doctorServices)
      .innerJoin(services, and(eq(services.id, doctorServices.serviceId), eq(services.active, true))),
  ]);
  return docs.map((doc) => ({
    ...doc,
    serviceIds: links.filter((l) => l.doctorId === doc.id).map((l) => l.serviceId),
  }));
}
