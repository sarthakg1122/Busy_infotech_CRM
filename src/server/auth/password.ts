import bcrypt from "bcryptjs";

const COST = 10;

export function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, COST);
}

export function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

/**
 * Compared against when the email is unknown, so "no such user" and "wrong
 * password" take the same time and the login form can't be used to discover
 * which emails have accounts.
 */
export const DUMMY_HASH = bcrypt.hashSync("timing-equaliser-not-a-real-password", COST);
