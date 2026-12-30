import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { auth } from "@/auth";
import { getDb } from "@/db";
import { memberships, users } from "@/db/schema";
import type { Role } from "@/server/roles";

export type CurrentUser = { id: number; name: string; email: string; role: Role; active: boolean; sessionVersion: number };

export async function getCurrentUser(): Promise<CurrentUser | null> {
  const session = await auth();
  const userId = Number(session?.user?.id);
  if (!Number.isSafeInteger(userId) || userId < 1) return null;
  const [user] = await getDb().select({ id: users.id, name: users.name, email: users.email, role: users.role, active: users.active, sessionVersion: users.sessionVersion }).from(users).where(eq(users.id, userId)).limit(1);
  if (!user?.active || user.sessionVersion !== session?.user?.sessionVersion) return null;
  return user as CurrentUser;
}

export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

export async function requireApiUser() {
  const user = await getCurrentUser();
  if (!user) throw new Error("UNAUTHORIZED");
  return user;
}

export async function departmentScope(user: CurrentUser) {
  if (["admin", "people", "superintendent", "president"].includes(user.role)) return null;
  const rows = await getDb().select({ departmentId: memberships.departmentId }).from(memberships).where(eq(memberships.userId, user.id));
  return rows.map((row) => row.departmentId);
}

export function roleAllowed(role: string, allowed: readonly string[]) {
  return allowed.includes(role);
}
