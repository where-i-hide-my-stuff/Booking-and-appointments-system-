# 1. Enforce no-double-booking in the database

**Status:** accepted

## Context
Two patients can request the same slot at the same moment. Checking availability and then inserting is a race: both checks can pass.

## Decision
Add a PostgreSQL `EXCLUDE USING gist` constraint on `(doctor_id, tstzrange(starts_at, ends_at))`, limited to rows with `status = 'booked'`. The service still checks first, for friendly errors, and maps the constraint violation (`23P01`) to a "slot taken" message.

## Consequences
- Correct under any concurrency, including bugs elsewhere in the code.
- Cancelled and completed rows don't block new bookings.
- Needs the `btree_gist` extension, and Drizzle can't express the constraint, so it lives in a hand-written migration.
