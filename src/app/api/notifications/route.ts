import { desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { notifications } from "@/db/schema";
import { requireApiUser } from "@/server/authz";

export async function GET() {
  try {
    const user = await requireApiUser();
    const data = await getDb().select().from(notifications).where(eq(notifications.userId, user.id)).orderBy(desc(notifications.createdAt)).limit(100);
    return NextResponse.json({ data });
  } catch (cause) {
    if (cause instanceof Error && cause.message === "UNAUTHORIZED") return NextResponse.json({ error: { message: "Autenticação necessária." } }, { status: 401 });
    console.error("notifications GET failed", cause); return NextResponse.json({ error: { message: "Não foi possível consultar as notificações." } }, { status: 500 });
  }
}
