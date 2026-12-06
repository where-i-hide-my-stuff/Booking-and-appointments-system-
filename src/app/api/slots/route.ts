import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { BookingError } from "@/features/appointments/errors";
import { getSlots } from "@/features/appointments/service";

const querySchema = z.object({
  doctorId: z.uuid(),
  serviceId: z.uuid(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  /** Used when rescheduling: the appointment being moved doesn't block its own neighbours. */
  ignore: z.uuid().optional(),
});

/** Public read-only endpoint: availability isn't sensitive and the booking page needs it. */
export async function GET(request: NextRequest) {
  const parsed = querySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!parsed.success) return NextResponse.json({ error: "Invalid query" }, { status: 400 });

  try {
    const { ignore, ...rest } = parsed.data;
    const slots = await getSlots({ ...rest, ignoreAppointmentId: ignore });
    return NextResponse.json({ slots: slots.map((s) => s.toISOString()) }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    if (err instanceof BookingError) return NextResponse.json({ error: err.message }, { status: 404 });
    // e.g. an impossible date like 2030-02-31
    if (err instanceof Error && err.message.startsWith("Invalid")) return NextResponse.json({ error: err.message }, { status: 400 });
    console.error("slots failed", err);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
