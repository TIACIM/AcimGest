import { and, desc, eq, inArray, or, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import * as tables from "@/db/schema";
import { departmentScope, requireApiUser } from "@/server/authz";
import { writeAudit } from "@/server/audit";
import { resourceConfig } from "@/server/resource-config";
import { isResourceName, resourceSchemas } from "@/server/validators";
import { hasRole } from "@/server/roles";

type Context = { params: Promise<{ resource: string }> };
const error = (message: string, status: number) => NextResponse.json({ error: { message } }, { status });
const getDepartmentColumn = (table: Record<string, unknown>, field?: string) => field ? table[field] : undefined;

export async function GET(request: Request, { params }: Context) {
  try {
    const user = await requireApiUser();
    const { resource } = await params;
    if (!isResourceName(resource)) return error("Módulo não encontrado.", 404);
    const config = resourceConfig[resource];
    if (resource === "feedback" && !hasRole(user.role, ["admin", "people", "manager"])) return error("Acesso restrito.", 403);
    const db = getDb();
    const url = new URL(request.url);
    const page = Math.max(1, Number(url.searchParams.get("page") ?? 1));
    const limit = Math.min(100, Math.max(1, Number(url.searchParams.get("limit") ?? 50)));
    const table = config.table as Record<string, unknown>;
    const clauses = [];
    const scope = await departmentScope(user);
    const deptColumn = getDepartmentColumn(table, config.departmentField);
    if (scope && deptColumn) clauses.push(inArray(deptColumn as never, scope));
    if (scope && resource === "dependencies") {
      clauses.pop();
      clauses.push(or(inArray(tables.dependencies.requesterDepartmentId, scope), inArray(tables.dependencies.ownerDepartmentId, scope)));
    }
    if (resource === "dailyPriorities") clauses.push(eq(tables.dailyPriorities.userId, user.id));
    if (resource === "understandings" && user.role === "staff") clauses.push(eq(tables.understandings.userId, user.id));
    if (resource === "indicatorValues") {
      const requestedDepartment = url.searchParams.has("departmentId") ? Number(url.searchParams.get("departmentId")) : undefined;
      if (requestedDepartment !== undefined && scope && !scope.includes(requestedDepartment)) return error("Departamento não autorizado.", 403);
      const indicatorScope = scope && requestedDepartment ? [requestedDepartment] : scope;
      if (indicatorScope) {
        const indicatorRows = await db.select({ id: tables.indicators.id }).from(tables.indicators).where(inArray(tables.indicators.departmentId, indicatorScope));
        const indicatorIds = indicatorRows.map((row) => row.id);
        clauses.push(indicatorIds.length ? inArray(tables.indicatorValues.indicatorId, indicatorIds) : sql`false`);
      } else if (requestedDepartment) {
        const indicatorRows = await db.select({ id: tables.indicators.id }).from(tables.indicators).where(eq(tables.indicators.departmentId, requestedDepartment));
        const indicatorIds = indicatorRows.map((row) => row.id);
        clauses.push(indicatorIds.length ? inArray(tables.indicatorValues.indicatorId, indicatorIds) : sql`false`);
      }
    }
    if (url.searchParams.has("departmentId") && deptColumn) {
      const requestedDepartment = Number(url.searchParams.get("departmentId"));
      if (scope && !scope.includes(requestedDepartment)) return error("Departamento não autorizado.", 403);
      clauses.push(eq(deptColumn as never, requestedDepartment));
    }
    const where = clauses.length ? and(...clauses) : undefined;
    const data = await db.select().from(config.table as never).where(where).orderBy(desc((table.id ?? tables.users.id) as never)).limit(limit).offset((page - 1) * limit);
    return NextResponse.json({ data, page, limit });
  } catch (cause) {
    if (cause instanceof Error && cause.message === "UNAUTHORIZED") return error("Autenticação necessária.", 401);
    console.error("resource GET failed", cause);
    return error("Não foi possível consultar os registros.", 500);
  }
}

export async function POST(request: Request, { params }: Context) {
  try {
    const user = await requireApiUser();
    const origin = request.headers.get("origin");
    if (origin && origin !== new URL(request.url).origin) return error("Origem da solicitação inválida.", 403);
    const { resource } = await params;
    if (!isResourceName(resource)) return error("Módulo não encontrado.", 404);
    const config = resourceConfig[resource];
    if (!hasRole(user.role, config.createRoles)) return error("Seu perfil não pode criar este registro.", 403);
    const body: unknown = await request.json();
    const parsed = resourceSchemas[resource].safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: { message: "Confira os campos enviados.", issues: parsed.error.issues } }, { status: 422 });
    const data = { ...parsed.data } as Record<string, unknown>;
    for (const key of ["ownerId", "parentId", "goalId", "objectiveId", "recipientId", "substituteId", "requesterId", "activityId", "departmentId"]) {
      if (data[key] === "") data[key] = null;
    }
    const db = getDb();
    const scope = await departmentScope(user);
    const departmentId = typeof data.departmentId === "number" ? data.departmentId : undefined;
    if (scope && departmentId && !scope.includes(departmentId)) return error("Departamento não autorizado.", 403);
    if ((resource === "feedback" || resource === "recognitions") && data.recipientId) {
      const [membership] = await db.select({ id: tables.memberships.id }).from(tables.memberships).where(and(eq(tables.memberships.userId, Number(data.recipientId)), eq(tables.memberships.departmentId, Number(data.departmentId)))).limit(1);
      if (!membership) return error("A pessoa precisa estar vinculada ao departamento selecionado.", 422);
    }
    if (resource === "dependencies" && scope) {
      const requester = Number(data.requesterDepartmentId); const owner = Number(data.ownerDepartmentId);
      if (!scope.includes(requester) && !scope.includes(owner)) return error("Esta dependência não pertence aos seus departamentos.", 403);
      if (data.status === "confirmed") return error("A outra área precisa confirmar a dependência depois de recebê-la.", 422);
    }
    if (resource === "indicatorValues") {
      const [indicator] = await db.select({ departmentId: tables.indicators.departmentId }).from(tables.indicators).where(eq(tables.indicators.id, Number(data.indicatorId))).limit(1);
      if (!indicator || (scope && !scope.includes(indicator.departmentId))) return error("Indicador não encontrado neste departamento.", 404);
    }
    if (resource === "objectives") {
      const [existing] = await db.select({ total: sql<number>`count(*)::int` }).from(tables.objectives).where(and(eq(tables.objectives.departmentId, Number(data.departmentId)), eq(tables.objectives.cycleId, Number(data.cycleId)), inArray(tables.objectives.status, ["approved", "active"])));
      if (data.status === "approved" || data.status === "active") {
        if ((existing?.total ?? 0) >= 3) return error("O limite orientativo de três objetivos ativos já foi atingido para este departamento e ciclo.", 409);
      }
    }
    if (resource === "goals") {
      const [objective] = await db.select({ departmentId: tables.objectives.departmentId }).from(tables.objectives).where(eq(tables.objectives.id, Number(data.objectiveId))).limit(1);
      if (!objective || objective.departmentId !== Number(data.departmentId)) return error("A meta precisa pertencer ao departamento do objetivo relacionado.", 422);
    }
    if (resource === "activities") {
      const [goal] = await db.select({ departmentId: tables.goals.departmentId }).from(tables.goals).where(eq(tables.goals.id, Number(data.goalId))).limit(1);
      if (!goal || goal.departmentId !== Number(data.departmentId)) return error("A atividade precisa pertencer ao departamento da meta relacionada.", 422);
    }
    if (resource === "understandings") {
      const [objective] = await db.select({ departmentId: tables.objectives.departmentId }).from(tables.objectives).where(eq(tables.objectives.id, Number(data.objectiveId))).limit(1);
      if (!objective || (scope && !scope.includes(objective.departmentId))) return error("Objetivo não encontrado neste departamento.", 404);
      data.departmentId = objective.departmentId;
      data.userId = user.id;
    }
    if (resource === "feedback") data.authorId = user.id;
    if (resource === "recognitions") data.createdBy = user.id;
    if (resource === "indicatorValues") data.createdBy = user.id;
    if (resource === "weeklyReviews") data.authorId = user.id;
    if (resource === "processes") data.createdBy = user.id;
    if (resource === "dailyPriorities") data.userId = user.id;
    if (resource === "dependencies" && data.status === "confirmed") return error("Confirmações são feitas pela área responsável numa ação própria.", 422);
    // Resource table names are selected only from the server-side allowlist.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const dynamicDb = db as any;
    let created: Record<string, unknown> | undefined;
    if (resource === "processes") {
      created = await db.transaction(async (tx) => {
        const [process] = await tx.insert(tables.processes).values(data as typeof tables.processes.$inferInsert).returning();
        const steps = Array.from({ length: 8 }, (_, index) => ({ processId: process.id, position: index + 1 }));
        await tx.insert(tables.processSteps).values(steps);
        await tx.insert(tables.processVersions).values({ processId: process.id, version: 1, snapshot: { process, steps }, authorId: user.id, reason: "Criação do processo" });
        return process;
      });
    } else {
      [created] = await dynamicDb.insert(config.table).values(data).returning();
    }
    const id = (created as { id?: number } | undefined)?.id;
    if (resource === "activities" && data.ownerId && Number(data.ownerId) !== user.id) {
      await db.insert(tables.notifications).values({ userId: Number(data.ownerId), kind: "activity_assigned", title: "Nova atividade atribuída", message: String(data.title), href: "/atividades" });
    }
    if (resource === "dependencies" && data.ownerId) {
      await db.insert(tables.notifications).values({ userId: Number(data.ownerId), kind: "dependency_pending", title: "Dependência para confirmar", message: String(data.description), href: "/dependencias" });
    }
    await writeAudit(user.id, "create", resource, id);
    return NextResponse.json({ data: created }, { status: 201 });
  } catch (cause) {
    if (cause instanceof Error && cause.message === "UNAUTHORIZED") return error("Autenticação necessária.", 401);
    console.error("resource POST failed", cause);
    return error("Não foi possível salvar o registro.", 500);
  }
}
