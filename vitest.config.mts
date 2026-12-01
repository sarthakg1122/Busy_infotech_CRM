import path from "node:path";
import { defineConfig } from "vitest/config";

import fs from "node:fs";

// TEST_DATABASE_URL comes from the environment or a git-ignored .env.test file.
if (!process.env.TEST_DATABASE_URL && fs.existsSync(".env.test")) process.loadEnvFile(".env.test");
const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
if (!TEST_DATABASE_URL) throw new Error("Set TEST_DATABASE_URL (or create .env.test) to a disposable Postgres database.");

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "src"),
      // `server-only` throws outside Next's server bundle; tests are server code.
      "server-only": path.resolve(import.meta.dirname, "tests/stubs/server-only.ts"),
    },
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    // Tests share one database and reset it between tests, so run files serially.
    fileParallelism: false,
    globalSetup: ["tests/global-setup.ts"],
    setupFiles: ["tests/setup.ts"],
    testTimeout: 20_000,
    env: {
      DATABASE_URL: TEST_DATABASE_URL,
      DIRECT_URL: TEST_DATABASE_URL,
      SESSION_SECRET: "test-only-secret-that-is-at-least-32-characters-long",
      TEST_DATABASE_URL,
      NODE_ENV: "test",
    },
  },
});
