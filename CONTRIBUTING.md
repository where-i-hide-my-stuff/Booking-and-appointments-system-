# Contributing

## Workflow

1. Branch from `main`: `feat/<topic>`, `fix/<topic>` or `docs/<topic>`.
2. Make small, focused commits using [Conventional Commits](https://www.conventionalcommits.org): `feat(appointments): ...`, `fix(auth): ...`, `docs: ...`, `chore: ...`.
3. Open a pull request. CI must be green: lint, typecheck, unit/integration tests, end-to-end tests and the Docker build.

## Before you push

```bash
npm run lint && npm run typecheck && npm test
npm run test:e2e        # for anything that changes UI flows
```

## Conventions

- **Business rules go in services**, not in pages or components. Pages stay thin.
- **Validate input at the boundary** with Zod, and never trust times, ids or roles sent by the client.
- **Database changes need a migration:** edit `src/db/schema.ts`, run `npm run db:generate`, and commit the generated SQL. Constraints Drizzle can't express go in a hand-written migration (`drizzle-kit generate --custom`).
- **Test behaviour, not implementation.** Prefer real Postgres integration tests over mocking the database. Pure logic (like slot computation) gets plain unit tests.
- **Accessibility:** interactive elements need labels and keyboard support; errors use `role="alert"`.
- Record significant decisions in `docs/adr/`.
