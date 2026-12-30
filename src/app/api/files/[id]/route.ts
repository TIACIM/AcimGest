import { and, eq, inArray } from "drizzle-orm";
import { del, get } from "@vercel/blob";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { fileAssets } from "@/db/schema";
import { departmentScope, requireApiUser } from "@/server/authz";
import { writeAudit } from "@/server/audit";

type Context = { params: Promise<{ id: string }> };
const error = (message: string, status: number) => NextResponse.json({ error: { message } }, { status });

export async function GET(_request: Request, { params }: Context) {
  try {
    const user = await requireApiUser(); const id = Number((await params).id); const scope = await departmentScope(user);
    if (!Number.isSafeInteger(id) || id < 1) return error("Arquivo não encontrado.", 404);
    const where = and(eq(fileAssets.id, id), scope ? inArray(fileAssets.departmentId, scope) : undefined);
    const [asset] = await getDb().select().from(fileAssets).where(where).limit(1);
    if (!asset) return error("Arquivo não encontrado.", 404);
    if (!process.env.BLOB_READ_WRITE_TOKEN) return error("Armazenamento indisponível.", 503);
    const result = await get(asset.pathname, { access: "private" });
    if (!result || result.statusCode !== 200) return error("Arquivo não encontrado no armazenamento.", 404);
    return new Response(result.stream, { headers: { "Content-Type": asset.contentType, "Content-Length": String(asset.size), "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(asset.filename)}`, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
  } catch (cause) {
    if (cause instanceof Error && cause.message === "UNAUTHORIZED") return error("Autenticação necessária.", 401);
    console.error("files GET by id failed", cause); return error("Não foi possível baixar o arquivo.", 500);
  }
}

export async function DELETE(request: Request, { params }: Context) {
  try {
    const user = await requireApiUser(); const origin = request.headers.get("origin");
    if (origin && origin !== new URL(request.url).origin) return error("Origem inválida.", 403);
    const id = Number((await params).id); const scope = await departmentScope(user);
    if (!Number.isSafeInteger(id) || id < 1) return error("Arquivo não encontrado.", 404);
    const where = and(eq(fileAssets.id, id), scope ? inArray(fileAssets.departmentId, scope) : undefined);
    const [asset] = await getDb().select().from(fileAssets).where(where).limit(1);
    if (!asset) return error("Arquivo não encontrado.", 404);
    if (user.role !== "admin" && user.role !== "people" && user.role !== "manager" && asset.ownerId !== user.id) return error("Seu perfil não pode remover este anexo.", 403);
    if (!process.env.BLOB_READ_WRITE_TOKEN) return error("Armazenamento indisponível.", 503);
    await del(asset.pathname);
    await getDb().delete(fileAssets).where(eq(fileAssets.id, id));
    await writeAudit(user.id, "delete", "file", id);
    return NextResponse.json({ data: { deleted: true } });
  } catch (cause) {
    if (cause instanceof Error && cause.message === "UNAUTHORIZED") return error("Autenticação necessária.", 401);
    console.error("files DELETE failed", cause); return error("Não foi possível remover o arquivo.", 500);
  }
}
