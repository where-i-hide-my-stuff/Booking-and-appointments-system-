# Architecture

## Layers

```
Page / Route Handler  →  Server Action  →  Service  →  Database
(React, thin)            (auth + validate)  (rules)      (Postgres constraints)
```

- **Pages** render UI and read data through feature functions. They contain no business rules.
- **Server actions** (`features/*/actions.ts`) authenticate the caller, validate input with Zod, call a service, translate known errors into user messages and trigger side effects such as email.
- **Services** (`features/*/service.ts`) hold the rules (who may cancel, what counts as a free slot) and take the database as a parameter, so they are tested against a real Postgres.
- **The database** is the last line of defence. Rules that must never be violated are constraints, not just code.

## Data model

```mermaid
erDiagram
  users ||--o{ appointments : "books"
  users |o--o| doctors : "logs in as"
  doctors ||--o{ appointments : "treats"
  services ||--o{ appointments : "is for"
  doctors ||--o{ working_hours : "works"
  doctors ||--o{ time_off : "away"
  doctors }o--o{ services : "offers (doctor_services)"
```

`working_hours` are weekly, in clinic-local minutes from midnight. `appointments` store absolute instants (`timestamptz`).

## How a booking is made

```mermaid
sequenceDiagram
  participant B as Browser
  participant A as bookAction
  participant S as bookAppointment
  participant D as Postgres
  B->>A: doctor, service, startsAt
  A->>A: require patient session, validate with Zod
  A->>S: book
  S->>D: load hours, bookings, time off
  S->>S: is startsAt one of the computed slots?
  S->>D: INSERT appointment
  alt overlaps a concurrent booking
    D-->>S: exclusion_violation (23P01)
    S-->>A: SLOT_TAKEN
  else success
    D-->>S: row
    S-->>A: appointment
    A->>A: send confirmation email
  end
  A-->>B: result
```

The client never decides what is bookable. The server recomputes the slot list and only accepts a time that is in it.

## Time zones

Everything is stored as UTC instants. Working hours and the booking calendar are interpreted in `CLINIC_TIMEZONE` using `@date-fns/tz`, which handles daylight-saving changes. The pure `computeSlots` function takes the clock and timezone as arguments, so its tests don't depend on the machine they run on.

## Authentication and authorization

- Passwords are hashed with bcrypt. Sessions are signed JWTs (HS256) in `httpOnly`, `SameSite=Lax` cookies.
- `src/proxy.ts` is an optimistic gate that redirects anonymous visitors. Real authorization happens in `requireUser` (pages and actions) and in the service layer (ownership checks), because a gate alone is not security.
- The current user is re-read from the database on each request, so role changes and deletions apply immediately.
- A missing appointment and one belonging to someone else produce the same error, so ids can't be probed.
- Login errors are identical for unknown emails and wrong passwords, with comparable timing.
- Failed logins are throttled per email (5 per 15 minutes) and per IP (30 per 15 minutes), and sign-ups per IP. Counters are rows in Postgres updated with one atomic upsert, so the limits hold across serverless instances. The IP comes from `x-forwarded-for`, which is trustworthy behind a platform proxy such as Vercel's but spoofable if the app is exposed directly.

## Rescheduling

Rescheduling reuses the booking rules. The server recomputes the slot list for the new day while ignoring the appointment being moved (so it can shift by less than its own length), checks the patient has no other appointment then, and applies a single `UPDATE` guarded by the same exclusion constraint. If two people race for the same slot, the database picks one winner.
