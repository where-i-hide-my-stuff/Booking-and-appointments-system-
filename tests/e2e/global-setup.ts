import { execSync } from "node:child_process";

/** Reset the e2e database to the demo seed before the suite runs. */
export default function globalSetup() {
  const env = {
    ...process.env,
    DATABASE_URL: process.env.DATABASE_URL_E2E ?? "postgresql://clinic:clinic@localhost:5432/clinic_test",
    SESSION_SECRET: "e2e-secret-e2e-secret-e2e-secret-e2e-0123",
  };
  execSync("npm run db:migrate && npm run db:seed", { stdio: "inherit", env });
}
