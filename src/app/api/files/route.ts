import { and, eq, inArray } from "drizzle-orm";
import { del, put } from "@vercel/blob";
import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { fileAssets } from "@/db/schema";
import { departmentScope, requireApiUser } from "@/server/authz";
import { hasRole, planningRoles } from "@/server/roles";
import { writeAudit } from "@/server/audit";

const MAX_SIZE = 25 * 1024 * 1024;
const allowedTypes = new Set(["application/pdf", "image/jpeg", "image/png", "image/webp", "text/plain", "text/csv", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"]);
const error = (message: string, status: number) => NextResponse.json({ error: { message } }, { status });

export async function GET(request: Request) {
  try {
    const user = await requireApiUser(); const scope = await departmentScope(user); const db = getDb(); const url = new URL(request.url);
    const departmentId = Number(url.searchParams.get("departmentId"));
    const filters = [];
    if (scope) filters.push(inArray(fileAssets.departmentId, scope));
    else if (Number.isSafeInteger(departmentId) && departmentId > 0) filters.push(eq(fileAssets.departmentId, departmentId));
    const entity = url.searchParams.get("entity"); const entityId = Number(url.searchParams.get("entityId"));
    if (entity) filters.push(eq(fileAssets.entity, entity));
    if (Number.isSafeInteger(entityId) && entityId > 0) filters.push(eq(fileAssets.entityId, entityId));
    const where = filters.length ? and(...filters) : undefined;
    const data = await db.select({ id: fileAssets.id, departmentId: fileAssets.departmentId, entity: fileAssets.entity, entityId: fileAssets.entityId, filename: fileAssets.filename, contentType: fileAssets.contentType, size: fileAssets.size, createdAt: fileAssets.createdAt, ownerId: fileAssets.ownerId }).from(fileAssets).where(where).orderBy(fileAssets.createdAt).limit(100);
    return NextResponse.json({ data });
  } catch (cause) {
    if (cause instanceof Error && cause.message === "UNAUTHORIZED") return error("Autenticação necessária.", 401);
    console.error("files GET failed", cause); return error("Não foi possível consultar os anexos.", 500);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireApiUser(); const origin = request.headers.get("origin");
    if (origin && origin !== new URL(request.url).origin) return error("Origem da solicitação inválida.", 403);
    if (!process.env.BLOB_READ_WRITE_TOKEN) return error("O armazenamento Blob privado ainda não está conectado à Vercel.", 503);
    const form = await request.formData(); const file = form.get("file");
    const departmentId = Number(form.get("departmentId")); const entity = String(form.get("entity") ?? ""); const entityId = Number(form.get("entityId"));
    if (!(file instanceof File) || !Number.isSafeInteger(departmentId) || departmentId < 1 || !Number.isSafeInteger(entityId) || entityId < 1) return error("Arquivo ou vínculo inválido.", 422);
    if (file.size < 1 || file.size > MAX_SIZE || !allowedTypes.has(file.type)) return error("Formato não permitido ou arquivo acima de 25 MB.", 422);
    if (!hasRole(user.role, [...planningRoles, "staff"]) && user.role !== "admin") return error("Seu perfil não pode anexar arquivos.", 403);
    const scope = await departmentScope(user); if (scope && !scope.includes(departmentId)) return error("Departamento não autorizado.", 403);
    const filename = file.name.replace(/[^\p{L}\p{N}._-]+/gu, "_").slice(0, 160) || "arquivo";
    const pathname = `acim/${departmentId}/${entity}/${entityId}/${randomUUID()}-${filename}`;
    const blob = await put(pathname, file, { access: "private", addRandomSuffix: false, contentType: file.type });
    try {
      const [asset] = await getDb().insert(fileAssets).values({ departmentId, ownerId: user.id, entity, entityId, pathname: blob.pathname, filename, contentType: file.type, size: file.size }).returning({ id: fileAssets.id, filename: fileAssets.filename, createdAt: fileAssets.createdAt });
      await writeAudit(user.id, "upload", "file", asset.id, `${entity}:${entityId}`);
      return NextResponse.json({ data: asset }, { status: 201 });
    } catch (cause) { await del(blob.pathname); throw cause; }
  } catch (cause) {
    if (cause instanceof Error && cause.message === "UNAUTHORIZED") return error("Autenticação necessária.", 401);
    console.error("files POST failed", cause); return error("Não foi possível armazenar o arquivo.", 500);
  }
}
