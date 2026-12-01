import type { Tx } from "../db";
import { prisma } from "../db";
import type { Actor } from "../access";
import { invalid } from "../errors";

export type UserOption = { id: string; name: string };

/** Active reps, for owner / collaborator pickers. Names only, no emails. */
export async function listActiveReps(_actor: Actor): Promise<UserOption[]> {
  return prisma.user.findMany({
    where: { role: "REP", isActive: true },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });
}

/** Owners and collaborators must be active sales reps (brief: "owning sales rep"). */
export async function assertActiveRep(db: Tx | typeof prisma, userId: string, purpose: string) {
  const user = await db.user.findUnique({ where: { id: userId }, select: { id: true, name: true, role: true, isActive: true } });
  if (!user || !user.isActive || user.role !== "REP") {
    throw invalid(`The ${purpose} must be an active sales rep.`);
  }
  return user;
}
