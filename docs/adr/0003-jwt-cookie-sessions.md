# 3. Stateless JWT sessions in httpOnly cookies

**Status:** accepted

## Context
The app needs login for three roles without adding a session store.

## Decision
Sign a short JWT (user id and role) with `SESSION_SECRET` and store it in an `httpOnly`, `SameSite=Lax` cookie for 7 days. The user record is re-read from the database on each request, so the role in the token is only a hint for the proxy gate.

## Consequences
- No session table, and works on serverless hosting.
- Tokens can't be revoked individually before expiry. Deleting or demoting a user takes effect immediately because of the database re-read; a revocation list would be needed for finer control.
