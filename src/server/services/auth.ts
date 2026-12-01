import { z } from "zod";
import { prisma } from "../db";
import { AppError } from "../errors";
import { DUMMY_HASH, verifyPassword } from "../auth/password";
import { parse } from "../validation";

const loginInput = z.object({
  email: z.string().trim().toLowerCase().min(3).max(254),
  password: z.string().min(1).max(200),
});

/** Verifies credentials. Same error for unknown email, wrong password and inactive user. */
export async function authenticate(input: unknown): Promise<{ id: string }> {
  const { email, password } = parse(loginInput, input);
  const user = await prisma.user.findUnique({ where: { email } });
  const ok = await verifyPassword(password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !ok || !user.isActive) {
    throw new AppError(401, "INVALID_CREDENTIALS", "Invalid email or password.");
  }
  return { id: user.id };
}
