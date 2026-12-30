import { and, eq, inArray } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { activities, cycles, departments, goals, indicators, memberships, objectives, users } from "@/db/schema";
import { departmentScope, requireApiUser } from "@/server/authz";
import { hasRole } from "@/server/roles";

export async function GET() {
  try {
    const user = await requireApiUser(); const db = getDb(); const scope = await departmentScope(user);
    const deptFilter = scope ? inArray(departments.id, scope) : undefined;
    const [deptRows, cycleRows, objectiveRows, goalRows, activityRows, indicatorRows] = await Promise.all([
      db.select({ id: departments.id, label: departments.name }).from(departments).where(and(eq(departments.active, true), deptFilter)).orderBy(departments.name),
      db.select({ id: cycles.id, label: cycles.year }).from(cycles).orderBy(cycles.year),
      db.select({ id: objectives.id, label: objectives.title, departmentId: objectives.departmentId }).from(objectives).where(scope ? inArray(objectives.departmentId, scope) : undefined).orderBy(objectives.title),
      db.select({ id: goals.id, label: goals.title, departmentId: goals.departmentId }).from(goals).where(scope ? inArray(goals.departmentId, scope) : undefined).orderBy(goals.title),
      db.select({ id: activities.id, label: activities.title, departmentId: activities.departmentId }).from(activities).where(scope ? inArray(activities.departmentId, scope) : undefined).orderBy(activities.title),
      db.select({ id: indicators.id, label: indicators.name, departmentId: indicators.departmentId }).from(indicators).where(scope ? inArray(indicators.departmentId, scope) : undefined).orderBy(indicators.name),
    ]);
    let userRows: { id: number; label: string; departmentId: number | null }[] = [];
    if (hasRole(user.role, ["admin", "people", "manager"])) {
      const records = await db.select({ id: users.id, label: users.name, departmentId: memberships.departmentId }).from(users).leftJoin(memberships, eq(users.id, memberships.userId)).where(and(eq(users.active, true), scope ? inArray(memberships.departmentId, scope) : undefined)).orderBy(users.name);
      userRows = records.map((r) => ({ id: r.id, label: r.label, departmentId: r.departmentId }));
    }
    return NextResponse.json({ data: { departments: deptRows, cycles: cycleRows, objectives: objectiveRows, goals: goalRows, activities: activityRows, indicators: indicatorRows, users: userRows } });
  } catch (cause) {
    if (cause instanceof Error && cause.message === "UNAUTHORIZED") return NextResponse.json({ error: { message: "Autenticação necessária." } }, { status: 401 });
    console.error("options GET failed", cause);
    return NextResponse.json({ error: { message: "Não foi possível carregar as opções." } }, { status: 500 });
  }
}
