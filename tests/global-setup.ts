import { execSync } from "node:child_process";

/**
 * Bring the test database up to the latest migration once per run.
 * `migrate deploy` only applies pending migrations; it never drops anything.
 * Data isolation between tests comes from the TRUNCATE in tests/setup.ts.
 */
export default function setup() {
  const url = process.env.TEST_DATABASE_URL;
  if (!url || !/test/i.test(url)) throw new Error(`Refusing to use a database whose URL does not mention "test": ${url}`);
  try {
    execSync("npx prisma migrate deploy", {
      stdio: "pipe",
      env: { ...process.env, DATABASE_URL: url, DIRECT_URL: url, PRISMA_HIDE_UPDATE_MESSAGE: "1" },
    });
  } catch (e) {
    const err = e as { stderr?: Buffer; stdout?: Buffer };
    throw new Error(`prisma migrate deploy failed:\n${err.stderr?.toString() ?? ""}${err.stdout?.toString() ?? ""}`);
  }
}
