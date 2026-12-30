import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { departments, memberships, users } from "@/db/schema";
import { requireApiUser } from "@/server/authz";
import { userCreateSchema } from "@/server/validators";
import { hashPassword } from "@/server/password";
import { writeAudit } from "@/server/audit";

const error = (message: string, status: number) => NextResponse.json({ error: { message } }, { status });

export async function GET() {
  try {
    const actor = await requireApiUser();
    if (actor.role !== "admin") return error("Acesso restrito à administração.", 403);
    const rows = await getDb().select({ id: users.id, name: users.name, email: users.email, role: users.role, active: users.active, departmentId: memberships.departmentId, departmentName: departments.name }).from(users).leftJoin(memberships, eq(users.id, memberships.userId)).leftJoin(departments, eq(memberships.departmentId, departments.id)).orderBy(users.name);
    return NextResponse.json({ data: rows });
  } catch (cause) {
    if (cause instanceof Error && cause.message === "UNAUTHORIZED") return error("Autenticação necessária.", 401);
    console.error("users GET failed", cause); return error("Não foi possível consultar usuários.", 500);
  }
}

export async function POST(request: Request) {
  try {
    const actor = await requireApiUser();
    if (actor.role !== "admin") return error("Acesso restrito à administração.", 403);
    const origin = request.headers.get("origin");
    if (origin && origin !== new URL(request.url).origin) return error("Origem da solicitação inválida.", 403);
    const parsed = userCreateSchema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: { message: "Confira os campos do usuário.", issues: parsed.error.issues } }, { status: 422 });
    const { name, email, password, role, departmentIds } = parsed.data;
    const db = getDb();
    const created = await db.transaction(async (tx) => {
      const [row] = await tx.insert(users).values({ name, email: email.toLowerCase(), passwordHash: hashPassword(password), role }).returning({ id: users.id, name: users.name, email: users.email, role: users.role });
      if (departmentIds.length) await tx.insert(memberships).values(departmentIds.map((departmentId) => ({ userId: row.id, departmentId })));
      return row;
    });
    await writeAudit(actor.id, "create", "user", created.id, `role=${role}`);
    return NextResponse.json({ data: created }, { status: 201 });
  } catch (cause) {
    if (cause instanceof Error && cause.message === "UNAUTHORIZED") return error("Autenticação necessária.", 401);
    console.error("users POST failed", cause); return error("Não foi possível criar o usuário.", 500);
  }
}
