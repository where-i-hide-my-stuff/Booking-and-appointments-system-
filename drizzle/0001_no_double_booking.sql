-- Integrity rules that Drizzle's schema DSL cannot express.

CREATE EXTENSION IF NOT EXISTS btree_gist;--> statement-breakpoint

ALTER TABLE "appointments"
  ADD CONSTRAINT "appointments_time_order" CHECK ("ends_at" > "starts_at");--> statement-breakpoint

ALTER TABLE "time_off"
  ADD CONSTRAINT "time_off_time_order" CHECK ("ends_at" > "starts_at");--> statement-breakpoint

ALTER TABLE "working_hours"
  ADD CONSTRAINT "working_hours_valid" CHECK (
    "weekday" BETWEEN 0 AND 6
    AND "start_minute" >= 0 AND "end_minute" <= 1440
    AND "end_minute" > "start_minute"
  );--> statement-breakpoint

-- A doctor can never have two overlapping *booked* appointments.
-- Cancelled / completed rows are ignored so a slot frees up after cancellation.
ALTER TABLE "appointments"
  ADD CONSTRAINT "appointments_no_overlap" EXCLUDE USING gist (
    "doctor_id" WITH =,
    tstzrange("starts_at", "ends_at", '[)') WITH &&
  ) WHERE ("status" = 'booked');
