import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db/client";
import { appointments, timeOff } from "@/db/schema";
import { makeClinic, makeUser, MONDAY, NOW, resetDb } from "../../../tests/helpers";
import { localMinuteToInstant } from "./availability";
import { BookingError } from "./errors";
import {
  bookAppointment,
  cancelAppointment,
  getSlots,
  listForDoctorUser,
  listForPatient,
  markOutcome,
  rescheduleAppointment,
} from "./service";

const TZ = "Asia/Beirut";
const at = (date: string, h: number, m = 0) => localMinuteToInstant(date, h * 60 + m, TZ);

async function expectBookingError(p: Promise<unknown>, code: BookingError["code"]) {
  await expect(p).rejects.toMatchObject({ name: "BookingError", code });
}

beforeEach(resetDb);

describe("getSlots", () => {
  it("returns slots from the doctor's working hours", async () => {
    const { doctor, service } = await makeClinic();
    const slots = await getSlots({ doctorId: doctor.id, serviceId: service.id, date: MONDAY, now: NOW });
    expect(slots[0]).toEqual(at(MONDAY, 9));
    expect(slots.at(-1)).toEqual(at(MONDAY, 16, 30));
    expect(slots).not.toContainEqual(at(MONDAY, 13)); // lunch break
  });

  it("returns nothing on a day the doctor doesn't work", async () => {
    const { doctor, service } = await makeClinic();
    expect(await getSlots({ doctorId: doctor.id, serviceId: service.id, date: "2030-01-08", now: NOW })).toEqual([]);
  });

  it("removes booked slots and frees them again after cancellation", async () => {
    const { doctor, service } = await makeClinic();
    const patient = await makeUser();
    const startsAt = at(MONDAY, 10);
    const appt = await bookAppointment(
      { patientId: patient.id, doctorId: doctor.id, serviceId: service.id, startsAt, now: NOW },
    );
    const query = { doctorId: doctor.id, serviceId: service.id, date: MONDAY, now: NOW };

    expect(await getSlots(query)).not.toContainEqual(startsAt);
    await cancelAppointment({ appointmentId: appt.id, actor: patient, now: NOW });
    expect(await getSlots(query)).toContainEqual(startsAt);
  });

  it("removes slots covered by time off", async () => {
    const { doctor, service } = await makeClinic();
    await db.insert(timeOff).values({ doctorId: doctor.id, startsAt: at(MONDAY, 9), endsAt: at(MONDAY, 11) });
    const slots = await getSlots({ doctorId: doctor.id, serviceId: service.id, date: MONDAY, now: NOW });
    expect(slots[0]).toEqual(at(MONDAY, 11));
  });

  it("does not offer dates beyond the booking horizon", async () => {
    const { doctor, service } = await makeClinic();
    expect(await getSlots({ doctorId: doctor.id, serviceId: service.id, date: "2030-06-03", now: NOW })).toEqual([]);
  });

  it("rejects a service the doctor doesn't offer", async () => {
    const { doctor } = await makeClinic();
    const other = await makeClinic();
    await expectBookingError(
      getSlots({ doctorId: doctor.id, serviceId: other.service.id, date: MONDAY, now: NOW }),
      "NOT_FOUND",
    );
  });
});

describe("bookAppointment", () => {
  it("creates an appointment sized to the service duration", async () => {
    const { doctor, service } = await makeClinic({ durationMinutes: 45 });
    const patient = await makeUser();
    const appt = await bookAppointment(
      { patientId: patient.id, doctorId: doctor.id, serviceId: service.id, startsAt: at(MONDAY, 9), now: NOW },
    );
    expect(appt.status).toBe("booked");
    expect(appt.endsAt).toEqual(at(MONDAY, 9, 45));
  });

  it("rejects a time outside working hours", async () => {
    const { doctor, service } = await makeClinic();
    const patient = await makeUser();
    await expectBookingError(
      bookAppointment({ patientId: patient.id, doctorId: doctor.id, serviceId: service.id, startsAt: at(MONDAY, 20), now: NOW }),
      "INVALID_SLOT",
    );
  });

  it("rejects a time that isn't on the slot grid", async () => {
    const { doctor, service } = await makeClinic();
    const patient = await makeUser();
    await expectBookingError(
      bookAppointment({ patientId: patient.id, doctorId: doctor.id, serviceId: service.id, startsAt: at(MONDAY, 9, 7), now: NOW }),
      "INVALID_SLOT",
    );
  });

  it("rejects a slot inside the minimum-notice window", async () => {
    const { doctor, service } = await makeClinic();
    const patient = await makeUser();
    const now = at(MONDAY, 8, 30); // 30 minutes before the first slot
    await expectBookingError(
      bookAppointment({ patientId: patient.id, doctorId: doctor.id, serviceId: service.id, startsAt: at(MONDAY, 9), now }),
      "INVALID_SLOT",
    );
  });

  it("rejects a second booking for a taken slot", async () => {
    const { doctor, service } = await makeClinic();
    const [a, b] = [await makeUser(), await makeUser()];
    const base = { doctorId: doctor.id, serviceId: service.id, startsAt: at(MONDAY, 10), now: NOW };
    await bookAppointment({ ...base, patientId: a.id });
    await expectBookingError(bookAppointment({ ...base, patientId: b.id }), "INVALID_SLOT");
  });

  it("stops a patient booking two overlapping appointments with different doctors", async () => {
    const one = await makeClinic();
    const two = await makeClinic();
    const patient = await makeUser();
    const startsAt = at(MONDAY, 10);
    await bookAppointment({ patientId: patient.id, doctorId: one.doctor.id, serviceId: one.service.id, startsAt, now: NOW });
    await expectBookingError(
      bookAppointment({ patientId: patient.id, doctorId: two.doctor.id, serviceId: two.service.id, startsAt, now: NOW }),
      "PATIENT_CONFLICT",
    );
  });

  it("lets exactly one of many simultaneous requests win the same slot", async () => {
    const { doctor, service } = await makeClinic();
    const patients = await Promise.all(Array.from({ length: 6 }, () => makeUser()));
    const startsAt = at(MONDAY, 11);

    const results = await Promise.allSettled(
      patients.map((p) =>
        bookAppointment({ patientId: p.id, doctorId: doctor.id, serviceId: service.id, startsAt, now: NOW }),
      ),
    );

    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    for (const r of results.filter((r) => r.status === "rejected")) {
      expect((r as PromiseRejectedResult).reason).toBeInstanceOf(BookingError);
      expect(["SLOT_TAKEN", "INVALID_SLOT"]).toContain((r as PromiseRejectedResult).reason.code);
    }
    const rows = await db.select().from(appointments);
    expect(rows).toHaveLength(1);
  });
});

describe("database constraints", () => {
  it("rejects overlapping booked rows even when the application check is bypassed", async () => {
    const { doctor, service } = await makeClinic();
    const patient = await makeUser();
    const row = { patientId: patient.id, doctorId: doctor.id, serviceId: service.id, startsAt: at(MONDAY, 9), endsAt: at(MONDAY, 9, 30) };
    await db.insert(appointments).values(row);
    await expect(db.insert(appointments).values({ ...row, startsAt: at(MONDAY, 9, 15), endsAt: at(MONDAY, 9, 45) })).rejects.toThrow();
  });

  it("allows a new booking over a cancelled one", async () => {
    const { doctor, service } = await makeClinic();
    const patient = await makeUser();
    const row = { patientId: patient.id, doctorId: doctor.id, serviceId: service.id, startsAt: at(MONDAY, 9), endsAt: at(MONDAY, 9, 30) };
    await db.insert(appointments).values({ ...row, status: "cancelled" });
    await expect(db.insert(appointments).values(row)).resolves.toBeDefined();
  });
});

describe("cancelAppointment", () => {
  async function booked() {
    const { doctor, doctorUser, service } = await makeClinic();
    const patient = await makeUser();
    const appt = await bookAppointment(
      { patientId: patient.id, doctorId: doctor.id, serviceId: service.id, startsAt: at(MONDAY, 10), now: NOW },
    );
    return { appt, patient, doctorUser };
  }

  it("lets the patient cancel their own appointment", async () => {
    const { appt, patient } = await booked();
    const updated = await cancelAppointment({ appointmentId: appt.id, actor: patient, now: NOW });
    expect(updated.status).toBe("cancelled");
  });

  it("hides another patient's appointment", async () => {
    const { appt } = await booked();
    const stranger = await makeUser();
    await expectBookingError(cancelAppointment({ appointmentId: appt.id, actor: stranger, now: NOW }), "NOT_FOUND");
  });

  it("enforces the cancellation notice period for patients but not staff", async () => {
    const { appt, patient, doctorUser } = await booked();
    const tooLate = at(MONDAY, 9, 0); // 1h before the 10:00 appointment
    await expectBookingError(cancelAppointment({ appointmentId: appt.id, actor: patient, now: tooLate }), "INVALID_STATE");
    const updated = await cancelAppointment({ appointmentId: appt.id, actor: doctorUser, now: tooLate });
    expect(updated.status).toBe("cancelled");
  });

  it("lets an admin cancel, but not twice", async () => {
    const { appt } = await booked();
    const admin = await makeUser("admin");
    await cancelAppointment({ appointmentId: appt.id, actor: admin, now: NOW });
    await expectBookingError(cancelAppointment({ appointmentId: appt.id, actor: admin, now: NOW }), "INVALID_STATE");
  });

  it("doesn't let an unrelated doctor touch it", async () => {
    const { appt } = await booked();
    const otherDoctor = await makeUser("doctor");
    await expectBookingError(cancelAppointment({ appointmentId: appt.id, actor: otherDoctor, now: NOW }), "NOT_FOUND");
  });
});

describe("markOutcome", () => {
  it("lets the treating doctor close a visit only after it has started", async () => {
    const { doctor, doctorUser, service } = await makeClinic();
    const patient = await makeUser();
    const appt = await bookAppointment(
      { patientId: patient.id, doctorId: doctor.id, serviceId: service.id, startsAt: at(MONDAY, 10), now: NOW },
    );
    await expectBookingError(
      markOutcome({ appointmentId: appt.id, status: "completed", actor: doctorUser, now: NOW }),
      "INVALID_STATE",
    );
    const done = await markOutcome({ appointmentId: appt.id, status: "completed", actor: doctorUser, now: at(MONDAY, 10, 40) });
    expect(done.status).toBe("completed");
  });

  it("is staff-only", async () => {
    const { doctor, service } = await makeClinic();
    const patient = await makeUser();
    const appt = await bookAppointment(
      { patientId: patient.id, doctorId: doctor.id, serviceId: service.id, startsAt: at(MONDAY, 10), now: NOW },
    );
    await expectBookingError(
      markOutcome({ appointmentId: appt.id, status: "no_show", actor: patient, now: at(MONDAY, 11) }),
      "FORBIDDEN",
    );
  });
});

describe("listings", () => {
  it("returns a patient's appointments newest first, and a doctor's upcoming schedule", async () => {
    const { doctor, doctorUser, service } = await makeClinic();
    const patient = await makeUser();
    const base = { patientId: patient.id, doctorId: doctor.id, serviceId: service.id, now: NOW };
    await bookAppointment({ ...base, startsAt: at(MONDAY, 9) });
    await bookAppointment({ ...base, startsAt: at(MONDAY, 15) });

    const mine = await listForPatient(patient.id);
    expect(mine.map((a) => a.startsAt)).toEqual([at(MONDAY, 15), at(MONDAY, 9)]);
    expect(mine[0]).toMatchObject({ doctorName: "Dr. Test", serviceName: "Consultation" });

    const schedule = await listForDoctorUser(doctorUser.id, NOW);
    expect(schedule.map((a) => a.startsAt)).toEqual([at(MONDAY, 9), at(MONDAY, 15)]);
  });
});

describe("rescheduleAppointment", () => {
  async function booked(hour = 10) {
    const { doctor, doctorUser, service } = await makeClinic();
    const patient = await makeUser();
    const appt = await bookAppointment(
      { patientId: patient.id, doctorId: doctor.id, serviceId: service.id, startsAt: at(MONDAY, hour), now: NOW },
    );
    return { appt, patient, doctor, doctorUser, service };
  }

  it("moves the appointment and frees the old slot", async () => {
    const { appt, patient, doctor, service } = await booked(10);
    const { appointment, previousStartsAt } = await rescheduleAppointment(
      { appointmentId: appt.id, newStartsAt: at(MONDAY, 15), actor: patient, now: NOW },
    );
    expect(appointment.startsAt).toEqual(at(MONDAY, 15));
    expect(appointment.endsAt).toEqual(at(MONDAY, 15, 30));
    expect(previousStartsAt).toEqual(at(MONDAY, 10));
    const slots = await getSlots({ doctorId: doctor.id, serviceId: service.id, date: MONDAY, now: NOW });
    expect(slots).toContainEqual(at(MONDAY, 10));
    expect(slots).not.toContainEqual(at(MONDAY, 15));
  });

  it("lets an appointment shift by less than its own length", async () => {
    const { appt, patient } = await booked(10); // 10:00-10:30
    const moved = await rescheduleAppointment({ appointmentId: appt.id, newStartsAt: at(MONDAY, 10, 15), actor: patient, now: NOW });
    expect(moved.appointment.startsAt).toEqual(at(MONDAY, 10, 15));
  });

  it("rejects a taken slot, the same time, and a non-slot", async () => {
    const { appt, patient, doctor, service } = await booked(10);
    const other = await makeUser();
    await bookAppointment({ patientId: other.id, doctorId: doctor.id, serviceId: service.id, startsAt: at(MONDAY, 11), now: NOW });
    const move = (t: Date) => rescheduleAppointment({ appointmentId: appt.id, newStartsAt: t, actor: patient, now: NOW });
    await expectBookingError(move(at(MONDAY, 11)), "INVALID_SLOT");
    await expectBookingError(move(at(MONDAY, 10)), "INVALID_STATE");
    await expectBookingError(move(at(MONDAY, 20)), "INVALID_SLOT");
  });

  it("blocks moving onto another of the patient's own appointments", async () => {
    const { appt, patient } = await booked(10);
    const second = await makeClinic();
    await bookAppointment({ patientId: patient.id, doctorId: second.doctor.id, serviceId: second.service.id, startsAt: at(MONDAY, 15), now: NOW });
    await expectBookingError(
      rescheduleAppointment({ appointmentId: appt.id, newStartsAt: at(MONDAY, 15), actor: patient, now: NOW }),
      "PATIENT_CONFLICT",
    );
  });

  it("applies the notice rule to patients but not to staff", async () => {
    const { appt, patient, doctorUser } = await booked(10);
    const tooLate = at(MONDAY, 9);
    await expectBookingError(
      rescheduleAppointment({ appointmentId: appt.id, newStartsAt: at(MONDAY, 15), actor: patient, now: tooLate }),
      "INVALID_STATE",
    );
    const ok = await rescheduleAppointment({ appointmentId: appt.id, newStartsAt: at(MONDAY, 15), actor: doctorUser, now: tooLate });
    expect(ok.appointment.startsAt).toEqual(at(MONDAY, 15));
  });

  it("hides other people's appointments and refuses closed ones", async () => {
    const { appt, patient } = await booked(10);
    const stranger = await makeUser();
    await expectBookingError(
      rescheduleAppointment({ appointmentId: appt.id, newStartsAt: at(MONDAY, 15), actor: stranger, now: NOW }),
      "NOT_FOUND",
    );
    await cancelAppointment({ appointmentId: appt.id, actor: patient, now: NOW });
    await expectBookingError(
      rescheduleAppointment({ appointmentId: appt.id, newStartsAt: at(MONDAY, 15), actor: patient, now: NOW }),
      "INVALID_STATE",
    );
  });

  it("lets only one of several simultaneous moves win the same slot", async () => {
    const { doctor, service } = await makeClinic();
    const patients = await Promise.all([makeUser(), makeUser(), makeUser()]);
    const appts = await Promise.all(
      patients.map((p, i) =>
        bookAppointment({ patientId: p.id, doctorId: doctor.id, serviceId: service.id, startsAt: at(MONDAY, 9 + i), now: NOW }),
      ),
    );
    const results = await Promise.allSettled(
      appts.map((a, i) =>
        rescheduleAppointment({ appointmentId: a.id, newStartsAt: at(MONDAY, 15), actor: patients[i], now: NOW }),
      ),
    );
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const rows = await db.select().from(appointments);
    expect(rows.filter((r) => r.startsAt.getTime() === at(MONDAY, 15).getTime())).toHaveLength(1);
  });
});
