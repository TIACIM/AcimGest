import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { notifications } from "@/db/schema";
import { requireApiUser } from "@/server/authz";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireApiUser(); const id = Number((await params).id);
    if (!Number.isSafeInteger(id) || id < 1) return NextResponse.json({ error: { message: "Notificação não encontrada." } }, { status: 404 });
    const origin = request.headers.get("origin"); if (origin && origin !== new URL(request.url).origin) return NextResponse.json({ error: { message: "Origem inválida." } }, { status: 403 });
    const [updated] = await getDb().update(notifications).set({ readAt: new Date() }).where(and(eq(notifications.id, id), eq(notifications.userId, user.id))).returning({ id: notifications.id });
    if (!updated) return NextResponse.json({ error: { message: "Notificação não encontrada." } }, { status: 404 });
    return NextResponse.json({ data: updated });
  } catch (cause) {
    if (cause instanceof Error && cause.message === "UNAUTHORIZED") return NextResponse.json({ error: { message: "Autenticação necessária." } }, { status: 401 });
    console.error("notification PATCH failed", cause); return NextResponse.json({ error: { message: "Não foi possível atualizar a notificação." } }, { status: 500 });
  }
}
