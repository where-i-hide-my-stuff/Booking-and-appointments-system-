import { describe, expect, it } from "vitest";
import { bookingConfirmationEmail, cancellationEmail, rescheduleEmail } from "./emails";

const details = {
  patientName: "Lina",
  doctorName: "Dr. Amal Khoury",
  serviceName: "General Consultation",
  startsAt: new Date("2030-01-07T07:00:00Z"), // 09:00 in Beirut (UTC+2)
  timeZone: "Asia/Beirut",
  clinicName: "Cedar Family Clinic",
};

describe("emails", () => {
  it("shows times in the clinic timezone", () => {
    const mail = bookingConfirmationEmail(details);
    expect(mail.subject).toContain("09:00");
    expect(mail.text).toContain("Dr. Amal Khoury");
    expect(mail.text).toContain("Asia/Beirut");
  });

  it("describes the cancelled appointment", () => {
    const mail = cancellationEmail(details);
    expect(mail.subject).toMatch(/cancelled/i);
    expect(mail.text).toContain("General Consultation");
  });

  it("shows both the old and the new time when rescheduled", () => {
    const mail = rescheduleEmail({ ...details, previousStartsAt: new Date("2030-01-08T08:00:00Z") });
    expect(mail.subject).toContain("09:00");
    expect(mail.text).toContain("Was:");
    expect(mail.text).toContain("10:00");
  });
});
