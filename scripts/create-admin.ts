import { count } from "drizzle-orm";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { hashPassword } from "@/server/password";

const name = process.env.ADMIN_NAME?.trim();
const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
const password = process.env.ADMIN_PASSWORD;
if (!name || !email || !password || password.length < 12) {
  throw new Error("Defina ADMIN_NAME, ADMIN_EMAIL e ADMIN_PASSWORD (12+ caracteres) no ambiente do terminal. Não reutilize credenciais em logs.");
}
const db = getDb();
const [{ total }] = await db.select({ total: count() }).from(users);
if (total > 0) throw new Error("Já existe usuário. Use a tela Administração para criar ou redefinir acessos.");
await db.insert(users).values({ name, email, passwordHash: hashPassword(password), role: "admin" });
console.log("Administrador inicial criado.");
