# 2. Recompute slots on the server when booking

**Status:** accepted

## Context
The booking page shows time slots fetched from an API. A client could send any timestamp.

## Decision
`bookAppointment` recomputes the slot list for that doctor, service and day and accepts only a start time present in it. This also enforces working hours, minimum notice, the booking horizon, time off and the slot grid.

## Consequences
- The UI is a convenience, not a trust boundary.
- A small extra query per booking, which is negligible at clinic scale.
