import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { requireApiUser } from "@/server/authz";
import { hashPassword, verifyPassword } from "@/server/password";
import { writeAudit } from "@/server/audit";

export async function PATCH(request: Request) {
  try {
    const user = await requireApiUser(); const origin = request.headers.get("origin");
    if (origin && origin !== new URL(request.url).origin) return NextResponse.json({ error: { message: "Origem inválida." } }, { status: 403 });
    const parsed = z.object({ currentPassword: z.string().min(1), newPassword: z.string().min(12).max(200) }).safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: { message: "A nova senha deve ter no mínimo 12 caracteres." } }, { status: 422 });
    const db = getDb(); const [row] = await db.select({ passwordHash: users.passwordHash }).from(users).where(eq(users.id, user.id)).limit(1);
    if (!row || !verifyPassword(parsed.data.currentPassword, row.passwordHash)) return NextResponse.json({ error: { message: "A senha atual não confere." } }, { status: 403 });
    await db.update(users).set({ passwordHash: hashPassword(parsed.data.newPassword), sessionVersion: user.sessionVersion + 1 }).where(eq(users.id, user.id));
    await writeAudit(user.id, "change-password", "user", user.id);
    return NextResponse.json({ data: { changed: true, signInAgain: true } });
  } catch (cause) {
    if (cause instanceof Error && cause.message === "UNAUTHORIZED") return NextResponse.json({ error: { message: "Autenticação necessária." } }, { status: 401 });
    console.error("account password update failed", cause); return NextResponse.json({ error: { message: "Não foi possível alterar a senha." } }, { status: 500 });
  }
}
