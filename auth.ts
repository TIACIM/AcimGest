import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { and, count, eq, gt, lt } from "drizzle-orm";
import { createHash } from "node:crypto";
import { getDb } from "@/db";
import { loginAttempts, users } from "@/db/schema";
import { verifyPassword } from "@/server/password";
import { userCredentialsSchema } from "@/server/validators-auth";

export const { handlers, auth, signIn, signOut } = NextAuth({
  pages: { signIn: "/login" },
  session: { strategy: "jwt", maxAge: 60 * 60 * 10 },
  providers: [
    Credentials({
      credentials: { email: { label: "E-mail", type: "email" }, password: { label: "Senha", type: "password" } },
      async authorize(raw, request) {
        const parsed = userCredentialsSchema.safeParse(raw);
        if (!parsed.success) return null;
        const { email, password } = parsed.data;
        const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
        const salt = process.env.AUTH_SECRET ?? "missing-auth-secret";
        const keyHash = createHash("sha256").update(`${salt}:${ip}`).digest("hex");
        const db = getDb();
        const cutoff = new Date(Date.now() - 15 * 60 * 1000);
        await db.delete(loginAttempts).where(lt(loginAttempts.attemptedAt, new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)));
        const attempts = await db.select({ total: count() }).from(loginAttempts).where(and(eq(loginAttempts.keyHash, keyHash), gt(loginAttempts.attemptedAt, cutoff), eq(loginAttempts.succeeded, false)));
        if ((attempts[0]?.total ?? 0) >= 8) return null;
        const [user] = await db.select().from(users).where(eq(users.email, email.toLowerCase())).limit(1);
        const ok = Boolean(user?.active && verifyPassword(password, user.passwordHash));
        await db.insert(loginAttempts).values({ keyHash, succeeded: ok });
        if (!ok || !user) return null;
        return { id: String(user.id), name: user.name, email: user.email, role: user.role, sessionVersion: user.sessionVersion };
      },
    }),
  ],
  callbacks: {
    jwt({ token, user }) {
      if (user) {
        token.role = user.role;
        token.sessionVersion = user.sessionVersion;
      }
      return token;
    },
    session({ session, token }) {
      if (session.user) {
        session.user.id = token.sub ?? "";
        session.user.role = String(token.role ?? "staff");
        session.user.sessionVersion = Number(token.sessionVersion ?? 0);
      }
      return session;
    },
  },
});
