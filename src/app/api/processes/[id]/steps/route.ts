import { and, desc, eq, max } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { processSteps, processVersions, processes } from "@/db/schema";
import { departmentScope, requireApiUser } from "@/server/authz";
import { hasRole, planningRoles } from "@/server/roles";
import { writeAudit } from "@/server/audit";

type Context = { params: Promise<{ id: string }> };
const error = (message: string, status: number) => NextResponse.json({ error: { message } }, { status });
const stepSchema = z.object({ position: z.coerce.number().int().positive(), what: z.string().max(5000), owner: z.string().max(200), whenText: z.string().max(200), tool: z.string().max(1000) });

async function getProcess(id: number) {
  const db = getDb();
  const [process] = await db.select().from(processes).where(eq(processes.id, id)).limit(1);
  return process;
}
async function allowed(id: number, scope: number[] | null) {
  const process = await getProcess(id);
  return process && (!process.departmentId || !scope || scope.includes(process.departmentId)) ? process : null;
}
async function recordVersion(tx: Parameters<Parameters<ReturnType<typeof getDb>["transaction"]>[0]>[0], processId: number, userId: number, reason: string) {
  const processRows = await tx.select().from(processes).where(eq(processes.id, processId)).limit(1);
  const steps = await tx.select().from(processSteps).where(eq(processSteps.processId, processId)).orderBy(processSteps.position);
  const [highest] = await tx.select({ value: max(processVersions.version) }).from(processVersions).where(eq(processVersions.processId, processId));
  const version = Number(highest?.value ?? 0) + 1;
  await tx.insert(processVersions).values({ processId, version, snapshot: { process: processRows[0], steps }, authorId: userId, reason });
}

export async function GET(_request: Request, { params }: Context) {
  try {
    const user = await requireApiUser(); const id = Number((await params).id);
    if (!Number.isSafeInteger(id) || id < 1) return error("Processo não encontrado.", 404);
    const process = await allowed(id, await departmentScope(user)); if (!process) return error("Processo não encontrado neste escopo.", 404);
    const db = getDb();
    const [steps, versions] = await Promise.all([
      db.select().from(processSteps).where(eq(processSteps.processId, id)).orderBy(processSteps.position),
      db.select({ id: processVersions.id, version: processVersions.version, reason: processVersions.reason, createdAt: processVersions.createdAt }).from(processVersions).where(eq(processVersions.processId, id)).orderBy(desc(processVersions.version)),
    ]);
    return NextResponse.json({ data: { process, steps, versions } });
  } catch (cause) {
    if (cause instanceof Error && cause.message === "UNAUTHORIZED") return error("Autenticação necessária.", 401);
    console.error("process steps GET failed", cause); return error("Não foi possível abrir o processo.", 500);
  }
}

export async function POST(request: Request, { params }: Context) {
  try {
    const user = await requireApiUser();
    if (!hasRole(user.role, planningRoles)) return error("Seu perfil não pode alterar processos.", 403);
    const origin = request.headers.get("origin"); if (origin && origin !== new URL(request.url).origin) return error("Origem da solicitação inválida.", 403);
    const id = Number((await params).id); const process = await allowed(id, await departmentScope(user));
    if (!process) return error("Processo não encontrado neste escopo.", 404);
    const db = getDb();
    const [row] = await db.select({ position: max(processSteps.position) }).from(processSteps).where(eq(processSteps.processId, id));
    const position = Number(row?.position ?? 0) + 1;
    await db.transaction(async (tx) => {
      await tx.insert(processSteps).values({ processId: id, position });
      await recordVersion(tx, id, user.id, "Inclusão de etapa");
    });
    await writeAudit(user.id, "add-step", "process", id, `position=${position}`);
    return NextResponse.json({ data: { position } }, { status: 201 });
  } catch (cause) {
    if (cause instanceof Error && cause.message === "UNAUTHORIZED") return error("Autenticação necessária.", 401);
    console.error("process steps POST failed", cause); return error("Não foi possível adicionar a etapa.", 500);
  }
}

export async function PUT(request: Request, { params }: Context) {
  try {
    const user = await requireApiUser();
    if (!hasRole(user.role, planningRoles)) return error("Seu perfil não pode alterar processos.", 403);
    const origin = request.headers.get("origin"); if (origin && origin !== new URL(request.url).origin) return error("Origem da solicitação inválida.", 403);
    const id = Number((await params).id); const process = await allowed(id, await departmentScope(user));
    if (!process) return error("Processo não encontrado neste escopo.", 404);
    const schema = z.object({ steps: z.array(stepSchema).min(1).max(100), status: z.enum(["draft", "review", "approved", "published", "archived"]), reason: z.string().max(500).default("Revisão do processo") });
    const parsed = schema.safeParse(await request.json()); if (!parsed.success) return error("Etapas ou situação inválidas.", 422);
    const { steps, status, reason } = parsed.data; const db = getDb();
    await db.transaction(async (tx) => {
      await tx.update(processes).set({ status, updatedAt: new Date() }).where(eq(processes.id, id));
      for (const step of steps) await tx.update(processSteps).set({ position: step.position, what: step.what, owner: step.owner, whenText: step.whenText, tool: step.tool }).where(and(eq(processSteps.processId, id), eq(processSteps.position, step.position)));
      await recordVersion(tx, id, user.id, reason);
    });
    await writeAudit(user.id, "save-version", "process", id, reason);
    return NextResponse.json({ data: { saved: true } });
  } catch (cause) {
    if (cause instanceof Error && cause.message === "UNAUTHORIZED") return error("Autenticação necessária.", 401);
    console.error("process steps PUT failed", cause); return error("Não foi possível salvar a versão.", 500);
  }
}

export async function DELETE(request: Request, { params }: Context) {
  try {
    const user = await requireApiUser();
    if (!hasRole(user.role, planningRoles)) return error("Seu perfil não pode alterar processos.", 403);
    const origin = request.headers.get("origin"); if (origin && origin !== new URL(request.url).origin) return error("Origem da solicitação inválida.", 403);
    const id = Number((await params).id); const process = await allowed(id, await departmentScope(user));
    if (!process) return error("Processo não encontrado neste escopo.", 404);
    const url = new URL(request.url); const position = Number(url.searchParams.get("position"));
    if (!Number.isSafeInteger(position) || position < 1) return error("Etapa inválida.", 422);
    const db = getDb();
    await db.transaction(async (tx) => {
      await tx.delete(processSteps).where(and(eq(processSteps.processId, id), eq(processSteps.position, position)));
      const remaining = await tx.select().from(processSteps).where(eq(processSteps.processId, id)).orderBy(processSteps.position);
      await tx.delete(processSteps).where(eq(processSteps.processId, id));
      if (remaining.length) await tx.insert(processSteps).values(remaining.map((step, index) => ({ processId: id, position: index + 1, what: step.what, owner: step.owner, whenText: step.whenText, tool: step.tool })));
      await recordVersion(tx, id, user.id, "Remoção de etapa");
    });
    await writeAudit(user.id, "remove-step", "process", id, `position=${position}`);
    return NextResponse.json({ data: { deleted: true } });
  } catch (cause) {
    if (cause instanceof Error && cause.message === "UNAUTHORIZED") return error("Autenticação necessária.", 401);
    console.error("process steps DELETE failed", cause); return error("Não foi possível remover a etapa.", 500);
  }
}
