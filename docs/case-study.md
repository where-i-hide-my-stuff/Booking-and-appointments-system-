# Case study: Clinic Booking System

A full-stack appointment system for a medical clinic. Patients book online, doctors see their day, and admins run the clinic. This write-up covers the problem, the key decisions and what was learned, for use in a portfolio or interview.

## The problem

Small clinics often book by phone. That means missed calls, double bookings and staff time spent on scheduling. A booking system looks simple, but a few things are hard to get right:

1. **Two people clicking the same slot at the same moment** must never both succeed.
2. **"Available" depends on a lot:** each doctor's weekly hours, lunch breaks, time off, how long each service takes, existing bookings, and a minimum notice period.
3. **Time zones and daylight saving** quietly break calendars. A 09:00 slot must stay 09:00 on both sides of a clock change.
4. **Different people need different powers:** patients manage their own bookings, doctors see their own schedule, admins see everything.

## What was built

- **Patients:** register, book through a four-step flow, reschedule, cancel (up to 2 hours before), and get email confirmations.
- **Doctors:** a daily schedule, with the ability to record completed visits and no-shows.
- **Admins:** a dashboard of all appointments, plus screens to manage services, doctors, which services each doctor offers, weekly working hours (including split shifts) and time off.
- **Security:** hashed passwords, signed `httpOnly` session cookies, role checks on the server, and database-backed rate limiting on login and sign-up.

**Stack:** Next.js 16 and React 19 with TypeScript, PostgreSQL with Drizzle ORM, Tailwind CSS, Zod for validation, Vitest and Playwright for tests, GitHub Actions and Docker for delivery.

## Key decisions

### 1. The database is the last line of defence against double booking
Checking availability and then inserting is a race: two requests can both pass the check. Instead of hoping the application code wins, a PostgreSQL `EXCLUDE` constraint on `(doctor, time range)` rejects any overlap, whatever the code does. The service still checks first so users get a friendly message, and it translates the database error into "someone just booked that slot".

**How it's tested:** one test fires six simultaneous bookings at the same slot and asserts exactly one succeeds. Another does the same for six simultaneous reschedules.

### 2. The client never decides what is bookable
The booking page shows slots from an API, but the server recomputes the slot list again when a booking arrives and accepts only a time that is in it. Working hours, notice rules, time off and the slot grid are all enforced in one place.

### 3. Availability is a pure function
Slot calculation takes the clock, the timezone and the data as arguments and returns times. It touches no database and no global clock, so it's tested with plain unit tests, including a daylight-saving boundary, and the results don't depend on the machine running them.

### 4. Business rules live in services, pages stay thin
Pages render. Server actions authenticate, validate with Zod and translate errors. Services hold the rules and are tested against a real PostgreSQL database, not mocks, so tests exercise the actual constraints and queries.

### 5. Security choices that are easy to skip
- A missing appointment and someone else's appointment return the same error, so ids can't be probed.
- Login errors are identical for unknown emails and wrong passwords, and the limiter counts both the same way.
- Rate limits are stored in the database, because in-memory counters don't work across serverless instances.
- Time off is refused when it would strand patients who are already booked.

## Problems found and fixed along the way

The automated tests earned their keep. Real bugs they caught:

- **A login/redirect race:** after a doctor signed in, a hardcoded redirect could send them to the wrong page. Fixed with one shared role-to-home map.
- **A sign-out race:** signing out from the admin page could briefly land on a login page. Fixed by making sign-out a plain POST route.
- **A mislabelled form section:** an accessibility bug where a section was named by the wrong element, found because a test queried by label.
- **Two CI-only failures** that never appeared locally: a Docker build that couldn't see test files, and an end-to-end run that started before the database tables existed.

## Quality bar

| | |
|---|---|
| Unit and integration tests | 97, running against real PostgreSQL |
| End-to-end browser tests | 13 (booking, rescheduling, races, access control, admin, lockout) |
| CI | Lint, typecheck, tests, browser tests and a Docker build on every pull request |
| Docs | README, architecture notes with diagrams, three decision records |

## What would come next

- A reminder email the day before each appointment, using a scheduled job
- Email verification for new accounts
- Multi-location support
- A patient-facing medical history area, with proper privacy review

---

## Draft LinkedIn post

> Just finished a clinic booking system, built end to end: Next.js, TypeScript and PostgreSQL.
>
> The part I enjoyed most: stopping double bookings properly. Instead of trusting code to win a race, a database constraint makes overlapping appointments impossible, and a test fires six simultaneous requests at one slot to prove it.
>
> It also handles doctors' working hours and time off, rescheduling, role-based access (patient, doctor, admin), rate-limited login, daylight-saving-safe time zones, and email notifications.
>
> 97 unit/integration tests, 13 browser tests, and CI on every pull request.
>
> Built with Claude as an AI pair-programmer. [Add what you decided, reviewed and learned.]
>
> Code and screenshots: https://github.com/where-i-hide-my-stuff/Booking-and-appointments-system-
>
> #nextjs #typescript #postgresql #webdevelopment
