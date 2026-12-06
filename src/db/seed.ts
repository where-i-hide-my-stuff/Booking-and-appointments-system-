import "dotenv/config";
import bcrypt from "bcryptjs";
import { sql } from "drizzle-orm";
import { db, pool } from "./client";
import { doctorServices, doctors, services, users, workingHours } from "./schema";

const DEMO_PASSWORD = "Password123!";

async function main() {
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);

  // Reset in dependency order so the seed is repeatable.
  await db.execute(
    sql`TRUNCATE rate_limits, appointments, time_off, working_hours, doctor_services, doctors, services, users RESTART IDENTITY CASCADE`,
  );

  const [admin, patient, drAmal, drKarim] = await db
    .insert(users)
    .values([
      { email: "admin@clinic.test", name: "Clinic Admin", passwordHash, role: "admin" },
      { email: "patient@clinic.test", name: "Lina Haddad", passwordHash, role: "patient", phone: "+961 70 123 456" },
      { email: "dr.amal@clinic.test", name: "Dr. Amal Khoury", passwordHash, role: "doctor" },
      { email: "dr.karim@clinic.test", name: "Dr. Karim Saleh", passwordHash, role: "doctor" },
    ])
    .returning();

  const svc = await db
    .insert(services)
    .values([
      { name: "General Consultation", description: "Routine check-up and diagnosis for common conditions.", durationMinutes: 30, priceCents: 6000 },
      { name: "Follow-up Visit", description: "Short review of an ongoing treatment or test results.", durationMinutes: 15, priceCents: 3500 },
      { name: "Pediatric Check-up", description: "Growth, vaccinations and child health assessment.", durationMinutes: 30, priceCents: 5500 },
      { name: "Dermatology Consultation", description: "Skin, hair and nail concerns, with minor procedures.", durationMinutes: 45, priceCents: 9000 },
      { name: "Annual Health Screening", description: "Comprehensive exam with lab work review.", durationMinutes: 60, priceCents: 12000 },
    ])
    .returning();

  const docs = await db
    .insert(doctors)
    .values([
      { userId: drAmal.id, name: "Dr. Amal Khoury", specialty: "Family Medicine", bio: "15 years of experience in preventive care and chronic condition management." },
      { userId: drKarim.id, name: "Dr. Karim Saleh", specialty: "Pediatrics", bio: "Focused on child development, vaccination schedules and adolescent health." },
      { name: "Dr. Nadia Fares", specialty: "Dermatology", bio: "Board-certified dermatologist treating medical and cosmetic skin conditions." },
    ])
    .returning();

  const byName = (n: string) => svc.find((s) => s.name === n)!.id;
  await db.insert(doctorServices).values([
    ...["General Consultation", "Follow-up Visit", "Annual Health Screening"].map((n) => ({ doctorId: docs[0].id, serviceId: byName(n) })),
    ...["Pediatric Check-up", "Follow-up Visit", "General Consultation"].map((n) => ({ doctorId: docs[1].id, serviceId: byName(n) })),
    ...["Dermatology Consultation", "Follow-up Visit"].map((n) => ({ doctorId: docs[2].id, serviceId: byName(n) })),
  ]);

  // Mon–Fri, with a lunch break. Dr. Fares works Tue/Thu/Sat. 0 = Sunday.
  const day = (doctorId: string, weekday: number, from: number, to: number) => ({
    doctorId, weekday, startMinute: from * 60, endMinute: to * 60,
  });
  const weekdays = [1, 2, 3, 4, 5];
  await db.insert(workingHours).values([
    ...weekdays.flatMap((d) => [day(docs[0].id, d, 9, 13), day(docs[0].id, d, 14, 17)]),
    ...weekdays.flatMap((d) => [day(docs[1].id, d, 10, 13), day(docs[1].id, d, 14, 18)]),
    ...[2, 4, 6].map((d) => day(docs[2].id, d, 9, 15)),
  ]);

  console.log("Seeded demo data.");
  console.log(`  admin:   ${admin.email} / ${DEMO_PASSWORD}`);
  console.log(`  patient: ${patient.email} / ${DEMO_PASSWORD}`);
  console.log(`  doctor:  dr.amal@clinic.test / ${DEMO_PASSWORD}`);
  await pool.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
