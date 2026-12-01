import { afterAll, beforeEach } from "vitest";
import { prisma } from "@/server/db";
import { resetClock } from "@/server/clock";

beforeEach(async () => {
  resetClock();
  // TRUNCATE is deliberately not blocked by the deal_events trigger (only UPDATE/DELETE are);
  // see docs/schema.md.
  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE "deal_events", "deal_collaborators", "deals", "companies", "users" RESTART IDENTITY CASCADE',
  );
});

afterAll(async () => {
  await prisma.$disconnect();
});
