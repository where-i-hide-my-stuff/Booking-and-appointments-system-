import { z } from "zod";

export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;

export const serviceSchema = z.object({
  name: z.string().trim().min(2, "Enter a name").max(80),
  description: z.string().trim().max(300, "Keep it under 300 characters").default(""),
  durationMinutes: z.coerce
    .number({ error: "Enter the duration in minutes" })
    .int()
    .min(5, "At least 5 minutes")
    .max(240, "At most 4 hours")
    .refine((n) => n % 5 === 0, "Use multiples of 5 minutes"),
  /** Entered in dollars, stored in cents. */
  price: z.coerce.number({ error: "Enter a price" }).min(0, "Price can't be negative").max(10_000),
});

export const doctorSchema = z
  .object({
    name: z.string().trim().min(2, "Enter a name").max(80),
    specialty: z.string().trim().min(2, "Enter a specialty").max(80),
    bio: z.string().trim().max(400, "Keep it under 400 characters").default(""),
    accountEmail: z.string().trim().toLowerCase().optional(),
    accountPassword: z.string().optional(),
  })
  .superRefine((v, ctx) => {
    const hasEmail = !!v.accountEmail;
    const hasPassword = !!v.accountPassword;
    if (hasEmail !== hasPassword) {
      ctx.addIssue({
        code: "custom",
        path: [hasEmail ? "accountPassword" : "accountEmail"],
        message: "Provide both an email and a password to create a login, or leave both empty",
      });
    }
    if (hasEmail && !z.email().safeParse(v.accountEmail).success) {
      ctx.addIssue({ code: "custom", path: ["accountEmail"], message: "Enter a valid email address" });
    }
    if (hasPassword && (v.accountPassword!.length < 8 || v.accountPassword!.length > 72)) {
      ctx.addIssue({ code: "custom", path: ["accountPassword"], message: "Use 8 to 72 characters" });
    }
  });

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:mm");

export const workingWindowsSchema = z
  .array(z.object({ weekday: z.number().int().min(0).max(6), start: time, end: time }))
  .max(60);

export function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

export function minutesToTime(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

export const timeOffSchema = z.object({
  startsAt: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Choose a start"),
  endsAt: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Choose an end"),
  reason: z.string().trim().max(120).default(""),
});

export type ServiceInput = z.infer<typeof serviceSchema>;
export type DoctorInput = z.infer<typeof doctorSchema>;
