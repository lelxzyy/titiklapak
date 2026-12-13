import { PrismaClient } from "@prisma/client";
import { seedDatabase } from "./seed-data";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
  seedPromise: Promise<void> | undefined;
};

function resolveMongoUrl(): string | undefined {
  return process.env.DATABASE_URL || process.env.MONGODB_URI;
}

function createPrismaClient() {
  const url = resolveMongoUrl();
  return new PrismaClient({
    ...(url ? { datasources: { db: { url } } } : {}),
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });
}

export const prisma = globalForPrisma.prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}

export async function ensureSeeded() {
  if (globalForPrisma.seedPromise) {
    return globalForPrisma.seedPromise;
  }

  globalForPrisma.seedPromise = (async () => {
    try {
      const userCount = await prisma.user.count();
      if (userCount === 0) {
        await seedDatabase(prisma, { reset: false });
      }
    } catch (err) {
      globalForPrisma.seedPromise = undefined;
      console.error("Auto-seed check failed:", err);
    }
  })();

  return globalForPrisma.seedPromise;
}
