import { NextResponse } from "next/server";
import { and, eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { memberships, users } from "@/db/schema";
import { requireApiUser } from "@/server/authz";
import { hashPassword } from "@/server/password";
import { roles } from "@/server/roles";
import { writeAudit } from "@/server/audit";
import { z } from "zod";

type Context = { params: Promise<{ id: string }> };
const error = (message: string, status: number) => NextResponse.json({ error: { message } }, { status });

export async function PATCH(request: Request, { params }: Context) {
  try {
    const actor = await requireApiUser();
    if (actor.role !== "admin") return error("Acesso restrito à administração.", 403);
    const origin = request.headers.get("origin"); if (origin && origin !== new URL(request.url).origin) return error("Origem da solicitação inválida.", 403);
    const id = Number((await params).id); if (!Number.isSafeInteger(id) || id < 1) return error("Usuário não encontrado.", 404);
    const patchSchema = z.object({ name: z.string().trim().min(2).max(160).optional(), role: z.enum(roles).optional(), active: z.boolean().optional(), password: z.string().min(12).max(200).optional(), departmentIds: z.array(z.number().int().positive()).max(30).optional() }).strict();
    const parsed = patchSchema.safeParse(await request.json());
    if (!parsed.success || !Object.keys(parsed.data ?? {}).length) return error("Atualização inválida.", 422);
    const { password, departmentIds, ...data } = parsed.data;
    if (password) Object.assign(data, { passwordHash: hashPassword(password), sessionVersion: sql`${users.sessionVersion} + 1` });
    const db = getDb();
    const updated = await db.transaction(async (tx) => {
      const [row] = await tx.update(users).set(data).where(eq(users.id, id)).returning({ id: users.id, name: users.name, email: users.email, role: users.role, active: users.active });
      if (!row) return undefined;
      if (departmentIds) {
        await tx.delete(memberships).where(eq(memberships.userId, id));
        if (departmentIds.length) await tx.insert(memberships).values(departmentIds.map((departmentId) => ({ userId: id, departmentId })));
      }
      return row;
    });
    if (!updated) return error("Usuário não encontrado.", 404);
    await writeAudit(actor.id, "update", "user", id, password ? "password reset by administrator" : "");
    return NextResponse.json({ data: updated });
  } catch (cause) {
    if (cause instanceof Error && cause.message === "UNAUTHORIZED") return error("Autenticação necessária.", 401);
    console.error("users PATCH failed", cause); return error("Não foi possível atualizar o usuário.", 500);
  }
}

export async function DELETE(request: Request, { params }: Context) {
  try {
    const actor = await requireApiUser();
    if (actor.role !== "admin") return error("Acesso restrito à administração.", 403);
    const id = Number((await params).id); if (!Number.isSafeInteger(id) || id < 1) return error("Usuário não encontrado.", 404);
    if (id === actor.id) return error("Não remova o próprio usuário administrador.", 409);
    const [updated] = await getDb().update(users).set({ active: false }).where(and(eq(users.id, id), eq(users.active, true))).returning({ id: users.id });
    if (!updated) return error("Usuário não encontrado.", 404);
    await writeAudit(actor.id, "deactivate", "user", id);
    return NextResponse.json({ data: updated });
  } catch (cause) {
    if (cause instanceof Error && cause.message === "UNAUTHORIZED") return error("Autenticação necessária.", 401);
    console.error("users DELETE failed", cause); return error("Não foi possível desativar o usuário.", 500);
  }
}
