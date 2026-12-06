# Clinic Booking System

Online appointment booking for a medical clinic. Patients choose a service, a doctor and a time slot; doctors see their day; admins oversee every appointment.

> Portfolio project. The clinic, doctors and patients in the demo data are fictional.

| Booking flow | My appointments |
|---|---|
| ![Booking wizard showing real availability](docs/screenshots/03-booking.png) | ![Patient appointment list](docs/screenshots/04-my-appointments.png) |
| **Admin dashboard** | **Doctor schedule** |
| ![Admin dashboard with status filters](docs/screenshots/05-admin.png) | ![Doctor's daily schedule](docs/screenshots/06-doctor.png) |
| **Manage services** | **Manage a doctor** |
| ![Admin services screen](docs/screenshots/08-admin-services.png) | ![Admin doctor screen with hours and time off](docs/screenshots/09-admin-doctor.png) |

## Features

- **Real availability.** Slots come from each doctor's weekly working hours, minus existing bookings and time off, with a minimum-notice rule. Times display in the clinic's timezone no matter where the visitor is.
- **No double bookings, even under load.** A PostgreSQL `EXCLUDE` constraint rejects overlapping bookings for the same doctor, so correctness doesn't depend on application code winning a race. A test fires six simultaneous requests at one slot and asserts exactly one succeeds.
- **Three roles.** Patients book and cancel; doctors see their own schedule and record outcomes; admins see everything. Permissions are enforced on the server, not just hidden in the UI.
- **Clinic management for admins.** Add and edit services, add doctors (with an optional login), choose which services each doctor offers, set weekly working hours with split shifts, and block out time off. Time off can't overlap appointments that are already booked, and hiding a service or doctor never deletes history.
- **Cancellation rules.** Patients can cancel up to 2 hours before; staff can always cancel.
- **Email confirmations** on booking and cancellation (logged to the console by default; see [Email](#email)).
- **Accessible, responsive UI** with light and dark themes, keyboard-friendly radio groups and labelled form errors.

## Tech stack

Next.js 16 (App Router, Server Actions) · React 19 · TypeScript · Tailwind CSS 4 · PostgreSQL 16 · Drizzle ORM · Zod · React Hook Form · TanStack Query · jose (JWT sessions) · bcryptjs · Vitest · Playwright · GitHub Actions · Docker

## Getting started

Requires Node 22+ and PostgreSQL 16 (or Docker).

```bash
cp .env.example .env          # set SESSION_SECRET: openssl rand -base64 32
npm install
npm run db:migrate            # creates tables and the no-overlap constraint
npm run db:seed               # demo clinic, doctors, services and accounts
npm run dev                   # http://localhost:3000
```

Create the databases once if you don't have them:

```sql
CREATE USER clinic WITH PASSWORD 'clinic' CREATEDB;
CREATE DATABASE clinic OWNER clinic;
CREATE DATABASE clinic_test OWNER clinic;
```

**Demo accounts** (password `Password123!`): `patient@clinic.test` · `dr.amal@clinic.test` · `admin@clinic.test`

### With Docker

```bash
docker compose up --build
docker compose run --rm migrate npm run db:seed   # optional demo data
```

## Testing

| Command | What it runs |
|---|---|
| `npm test` | Unit and integration tests (Vitest) against the `clinic_test` database |
| `npm run test:coverage` | Same, with coverage |
| `npm run test:e2e` | Browser tests (Playwright): register, book, cancel, race for a slot, access control, admin management |
| `npm run typecheck` · `npm run lint` | Static checks |

CI runs all of these on every push and pull request (`.github/workflows/ci.yml`).

## Project structure

```
src/
  app/                  Routes and pages (thin; they call into features)
  features/
    appointments/       Availability logic, booking service, actions, booking UI
    admin/              Management of services, doctors, hours and time off
    auth/               Sessions, registration/login, route protection
    catalog/            Services and doctors queries
    notifications/      Email templates
  db/                   Drizzle schema, client, migrate and seed scripts
  components/ui/        Small shared UI primitives
  lib/                  Env validation, formatting, helpers
drizzle/                SQL migrations (including the hand-written constraints)
tests/                  Integration helpers and Playwright end-to-end tests
docs/                   Architecture notes and decision records
```

More detail in [docs/architecture.md](docs/architecture.md) and the [decision records](docs/adr).

## Deploying

GitHub Pages can't host this app, because it needs a server and a database. A good free setup is **Vercel** (app) plus **Neon** or **Supabase** (Postgres):

1. Create a Postgres database and copy its connection string.
2. From your machine, run `DATABASE_URL="<connection string>" npm run db:migrate` (and `db:seed` for demo data).
3. Import this repo in Vercel and set `DATABASE_URL`, `SESSION_SECRET`, `CLINIC_TIMEZONE` and `NEXT_PUBLIC_CLINIC_NAME`.
4. Deploy. Pushes to `main` redeploy automatically.

The migration enables the `btree_gist` extension, which Neon, Supabase and the official Postgres image all allow.

## Email

`src/lib/mailer.ts` logs messages to the server console so the project runs without external accounts. To send real email, implement `sendMail` with a provider such as Resend, Postmark or SES. Nothing else needs to change.

## Possible next steps

- Rescheduling an appointment in one step
- Rate limiting on login, and email verification
- Reminder emails via a scheduled job
