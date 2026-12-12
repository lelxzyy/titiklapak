import { PrismaClient } from "@prisma/client";
import fs from "fs";
import path from "path";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

function resolveDatabaseUrl(): string | undefined {
  if (process.env.DATABASE_URL) {
    return process.env.DATABASE_URL;
  }

  // On Vercel (or any read-only deployment without DATABASE_URL),
  // copy the bundled seeded SQLite template to writable /tmp/sunmor.db.
  const localDevDb = path.join(process.cwd(), "prisma", "dev.db");
  if (process.env.VERCEL === "1" || !fs.existsSync(localDevDb)) {
    const tmpDb = "/tmp/sunmor.db";
    if (!fs.existsSync(tmpDb)) {
      const seedDb = path.join(process.cwd(), "prisma", "seed.db");
      if (fs.existsSync(seedDb)) {
        fs.copyFileSync(seedDb, tmpDb);
      }
    }
    return `file:${tmpDb}`;
  }

  return undefined;
}

function createPrismaClient() {
  const url = resolveDatabaseUrl();
  return new PrismaClient({
    ...(url ? { datasources: { db: { url } } } : {}),
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });
}

export const prisma = globalForPrisma.prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
