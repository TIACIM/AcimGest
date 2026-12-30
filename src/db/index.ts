import { Pool } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import { schema } from "@/db/schema";

function createDb() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL não configurada. Conecte o PostgreSQL da integração Vercel Marketplace.");
  const pool = new Pool({ connectionString: url, max: 5, idleTimeoutMillis: 10_000, connectionTimeoutMillis: 8_000 });
  return drizzle(pool, { schema });
}

let db: ReturnType<typeof createDb> | undefined;
export function getDb() {
  db ??= createDb();
  return db;
}
