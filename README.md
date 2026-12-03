# Clinic Booking System

Appointment booking for a medical clinic: patients pick a service, a doctor and a time slot; staff manage the schedule.

> **Status: work in progress.** The data layer and scheduling logic are done and tested. Authentication, booking actions, the UI, end-to-end tests, CI and Docker are still to come (see Roadmap).

## Stack

Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS 4 · PostgreSQL 16 · Drizzle ORM · Zod · Vitest · Playwright

## What exists so far

- **Schema** (`src/db/schema.ts`): users with roles (patient / doctor / admin), services, doctors, working hours, time off, appointments.
- **Double-booking prevention in the database.** A PostgreSQL `EXCLUDE` constraint (`drizzle/0001_no_double_booking.sql`) rejects overlapping booked appointments for the same doctor, so two simultaneous requests cannot both win a slot.
- **Slot availability** (`src/features/appointments/availability.ts`): a pure, timezone-aware function that turns working hours, existing bookings and a minimum-notice rule into bookable slots. It is DST-safe and independent of the host machine's timezone.
- **Seed data** for a demo clinic (`npm run db:seed`).

## Getting started

Requires Node 22+ and PostgreSQL 16.

```bash
cp .env.example .env        # then edit SESSION_SECRET
npm install
npm run db:migrate
npm run db:seed
npm run dev
```

Create the databases once if needed:

```sql
CREATE USER clinic WITH PASSWORD 'clinic' CREATEDB;
CREATE DATABASE clinic OWNER clinic;
CREATE DATABASE clinic_test OWNER clinic;
```

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start the dev server |
| `npm test` | Run unit and integration tests against `clinic_test` |
| `npm run typecheck` | TypeScript check |
| `npm run lint` | ESLint |
| `npm run db:generate` | Generate a migration from schema changes |
| `npm run db:migrate` | Apply migrations |
| `npm run db:seed` | Reset and load demo data |

## Roadmap

- [x] Database schema and migrations
- [x] Slot availability logic with tests
- [ ] Booking service (book, cancel, reschedule) with integration tests
- [ ] Authentication and role-based access
- [ ] Patient booking flow and appointment list
- [ ] Admin and doctor dashboards
- [ ] Email confirmations
- [ ] Playwright end-to-end tests
- [ ] GitHub Actions CI
- [ ] Docker and docker-compose
