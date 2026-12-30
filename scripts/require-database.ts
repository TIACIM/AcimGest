if (!process.env.DATABASE_URL_UNPOOLED && !process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL_UNPOOLED ou DATABASE_URL precisa estar configurada antes das migrações.");
}
