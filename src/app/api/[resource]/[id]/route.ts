import { and, eq, inArray, or } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import * as tables from "@/db/schema";
import { departmentScope, requireApiUser } from "@/server/authz";
import { writeAudit } from "@/server/audit";
import { resourceConfig } from "@/server/resource-config";
import { isResourceName, resourceSchemas } from "@/server/validators";
import { hasRole } from "@/server/roles";

type Context = { params: Promise<{ resource: string; id: string }> };
const error = (message: string, status: number) => NextResponse.json({ error: { message } }, { status });

function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  return !origin || origin === new URL(request.url).origin;
}

async function accessFilter(resource: string, id: number, config: (typeof resourceConfig)[keyof typeof resourceConfig], scope: number[] | null, userId: number, role: string) {
  const table = config.table as Record<string, unknown>;
  const idCol = table.id as never;
  const filters = [eq(idCol, id)];
  if (scope && config.departmentField) filters.push(inArray(table[config.departmentField] as never, scope) as never);
  if (scope && resource === "dependencies") {
    filters.pop();
    filters.push(or(inArray(tables.dependencies.requesterDepartmentId, scope), inArray(tables.dependencies.ownerDepartmentId, scope)) as never);
  }
  if (resource === "dailyPriorities") filters.push(eq(tables.dailyPriorities.userId, userId) as never);
  if (resource === "understandings" && role === "staff") filters.push(eq(tables.understandings.userId, userId) as never);
  return and(...filters);
}

export async function PATCH(request: Request, { params }: Context) {
  try {
    const user = await requireApiUser();
    if (!sameOrigin(request)) return error("Origem da solicitação inválida.", 403);
    const { resource, id: rawId } = await params;
    const id = Number(rawId);
    if (!isResourceName(resource) || !Number.isSafeInteger(id) || id < 1) return error("Registro não encontrado.", 404);
    const config = resourceConfig[resource];
    if (!hasRole(user.role, config.updateRoles)) return error("Seu perfil não pode atualizar este registro.", 403);
    if (resource === "feedback" && !hasRole(user.role, ["admin", "people", "manager"])) return error("Acesso restrito.", 403);
    const body: unknown = await request.json();
    const parsed = resourceSchemas[resource].partial().safeParse(body);
    if (!parsed.success || !Object.keys(parsed.data ?? {}).length) return error("Dados de atualização inválidos.", 422);
    const db = getDb();
    const scope = await departmentScope(user);
    const filter = await accessFilter(resource, id, config, scope, user.id, user.role);
    const [existing] = await db.select().from(config.table as never).where(filter).limit(1);
    if (!existing) return error("Registro não encontrado neste escopo.", 404);
    const data = { ...parsed.data } as Record<string, unknown>;
    if (scope && config.departmentField && data[config.departmentField] && !scope.includes(Number(data[config.departmentField]))) return error("Departamento não autorizado.", 403);
    if (resource === "activities" && user.role === "staff" && (existing as { ownerId?: number }).ownerId !== user.id) return error("Você só pode atualizar as próprias atividades.", 403);
    if (resource === "indicatorValues") {
      const indicatorId = Number(data.indicatorId ?? (existing as { indicatorId: number }).indicatorId);
      const [indicator] = await db.select({ departmentId: tables.indicators.departmentId }).from(tables.indicators).where(eq(tables.indicators.id, indicatorId)).limit(1);
      if (!indicator || (scope && !scope.includes(indicator.departmentId))) return error("Indicador não encontrado neste departamento.", 404);
    }
    if (resource === "goals") {
      const current = existing as { objectiveId: number; departmentId: number };
      const objectiveId = Number(data.objectiveId ?? current.objectiveId);
      const departmentId = Number(data.departmentId ?? current.departmentId);
      const [objective] = await db.select({ departmentId: tables.objectives.departmentId }).from(tables.objectives).where(eq(tables.objectives.id, objectiveId)).limit(1);
      if (!objective || objective.departmentId !== departmentId) return error("A meta precisa continuar vinculada a um objetivo do mesmo departamento.", 422);
    }
    if (resource === "activities") {
      const current = existing as { goalId: number; departmentId: number };
      const goalId = Number(data.goalId ?? current.goalId);
      const departmentId = Number(data.departmentId ?? current.departmentId);
      const [goal] = await db.select({ departmentId: tables.goals.departmentId }).from(tables.goals).where(eq(tables.goals.id, goalId)).limit(1);
      if (!goal || goal.departmentId !== departmentId) return error("A atividade precisa continuar vinculada a uma meta do mesmo departamento.", 422);
    }
    if (resource === "dependencies" && data.status === "confirmed") {
      const dependency = existing as { ownerDepartmentId: number };
      if (scope && !scope.includes(dependency.ownerDepartmentId)) return error("A confirmação deve ser feita pelo departamento responsável.", 403);
      data.confirmedAt = new Date().toISOString();
    }
    if (resource === "dependencies" && data.status) {
      const dependency = existing as { ownerDepartmentId: number };
      if (scope && !scope.includes(dependency.ownerDepartmentId)) return error("Somente o departamento responsável pode atualizar a situação da dependência.", 403);
    }
    if (resource === "objectives" && ["approved", "active"].includes(String(data.status))) {
      const objective = existing as { departmentId: number; cycleId: number };
      const [row] = await db.select({ count: tables.objectives.id }).from(tables.objectives).where(and(eq(tables.objectives.departmentId, objective.departmentId), eq(tables.objectives.cycleId, objective.cycleId), inArray(tables.objectives.status, ["approved", "active"]))).limit(4);
      if (row && row.count !== id) {
        const matches = await db.select({ id: tables.objectives.id }).from(tables.objectives).where(and(eq(tables.objectives.departmentId, objective.departmentId), eq(tables.objectives.cycleId, objective.cycleId), inArray(tables.objectives.status, ["approved", "active"])));
        if (matches.filter((item) => item.id !== id).length >= 3) return error("O limite orientativo de três objetivos ativos foi atingido.", 409);
      }
    }
    if (resource === "activities") data.updatedAt = new Date();
    // Resource table names are selected only from the server-side allowlist.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const dynamicDb = db as any;
    const [updated] = await dynamicDb.update(config.table).set(data).where(filter).returning();
    await writeAudit(user.id, "update", resource, id);
    return NextResponse.json({ data: updated });
  } catch (cause) {
    if (cause instanceof Error && cause.message === "UNAUTHORIZED") return error("Autenticação necessária.", 401);
    console.error("resource PATCH failed", cause);
    return error("Não foi possível atualizar o registro.", 500);
  }
}

export async function DELETE(request: Request, { params }: Context) {
  try {
    const user = await requireApiUser();
    if (!sameOrigin(request)) return error("Origem da solicitação inválida.", 403);
    const { resource, id: rawId } = await params;
    const id = Number(rawId);
    if (!isResourceName(resource) || !Number.isSafeInteger(id) || id < 1) return error("Registro não encontrado.", 404);
    const config = resourceConfig[resource];
    if (!hasRole(user.role, config.deleteRoles)) return error("Seu perfil não pode remover este registro.", 403);
    const db = getDb(); const scope = await departmentScope(user);
    const filter = await accessFilter(resource, id, config, scope, user.id, user.role);
    // Resource table names are selected only from the server-side allowlist.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const dynamicDb = db as any;
    const [deleted] = await dynamicDb.delete(config.table).where(filter).returning({ id: (config.table as { id: never }).id });
    if (!deleted) return error("Registro não encontrado neste escopo.", 404);
    await writeAudit(user.id, "delete", resource, id);
    return NextResponse.json({ data: deleted });
  } catch (cause) {
    if (cause instanceof Error && cause.message === "UNAUTHORIZED") return error("Autenticação necessária.", 401);
    console.error("resource DELETE failed", cause);
    return error("Não foi possível remover o registro.", 500);
  }
}
