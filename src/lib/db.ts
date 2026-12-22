import { PrismaClient } from "@prisma/client";
import { ensureLocationsBackfilled, seedDatabase } from "./seed-data";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
  seedPromise: Promise<void> | undefined;
};

function normalizeMongoUrl(raw?: string): string | undefined {
  if (!raw) return undefined;
  try {
    const u = new URL(raw);
    if (!u.pathname || u.pathname === "/") {
      u.pathname = "/smartsunmor";
    }
    return u.toString();
  } catch {
    return raw;
  }
}

function resolveMongoUrl(): string {
  const raw = process.env.DATABASE_URL || process.env.MONGODB_URI;
  if (raw) {
    return normalizeMongoUrl(raw) ?? raw;
  }
  return "mongodb://127.0.0.1:27017/smartsunmor";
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
      } else {
        await ensureLocationsBackfilled(prisma);
      }
    } catch (err) {
      globalForPrisma.seedPromise = undefined;
      console.error("Auto-seed check failed:", err);
    }
  })();

  return globalForPrisma.seedPromise;
}
