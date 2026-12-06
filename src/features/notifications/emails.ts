import { formatDateTime } from "@/lib/datetime";

interface Details {
  patientName: string;
  doctorName: string;
  serviceName: string;
  startsAt: Date;
  timeZone: string;
  clinicName: string;
}

export function bookingConfirmationEmail(d: Details) {
  return {
    subject: `Appointment confirmed: ${formatDateTime(d.startsAt, d.timeZone)}`,
    text: [
      `Hi ${d.patientName},`,
      ``,
      `Your appointment at ${d.clinicName} is confirmed.`,
      ``,
      `  Service: ${d.serviceName}`,
      `  Doctor:  ${d.doctorName}`,
      `  When:    ${formatDateTime(d.startsAt, d.timeZone)} (${d.timeZone})`,
      ``,
      `You can cancel up to 2 hours beforehand from "My appointments".`,
    ].join("\n"),
  };
}

export function cancellationEmail(d: Details) {
  return {
    subject: `Appointment cancelled: ${formatDateTime(d.startsAt, d.timeZone)}`,
    text: [
      `Hi ${d.patientName},`,
      ``,
      `Your ${d.serviceName} appointment with ${d.doctorName} on ${formatDateTime(d.startsAt, d.timeZone)} has been cancelled.`,
      ``,
      `You're welcome to book another time whenever suits you.`,
      `${d.clinicName}`,
    ].join("\n"),
  };
}

export function rescheduleEmail(d: Details & { previousStartsAt: Date }) {
  return {
    subject: `Appointment moved to ${formatDateTime(d.startsAt, d.timeZone)}`,
    text: [
      `Hi ${d.patientName},`,
      ``,
      `Your appointment at ${d.clinicName} has been rescheduled.`,
      ``,
      `  Was:     ${formatDateTime(d.previousStartsAt, d.timeZone)}`,
      `  Now:     ${formatDateTime(d.startsAt, d.timeZone)} (${d.timeZone})`,
      `  Service: ${d.serviceName}`,
      `  Doctor:  ${d.doctorName}`,
    ].join("\n"),
  };
}
