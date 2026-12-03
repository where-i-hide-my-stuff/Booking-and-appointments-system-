import path from "node:path";
import { config } from "dotenv";
import { defineConfig } from "vitest/config";

// Tests always run against the dedicated test database.
config({ path: ".env.test", override: true, quiet: true });

export default defineConfig({
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts", "tests/**/*.test.ts"],
    globalSetup: ["tests/global-setup.ts"],
    // Integration tests share one database; run files serially to keep them deterministic.
    fileParallelism: false,
    coverage: {
      provider: "v8",
      include: ["src/features/**", "src/lib/**"],
      exclude: ["**/*.test.ts", "**/*.tsx"],
    },
  },
});
