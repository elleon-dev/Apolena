import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

const cachedPrisma = globalForPrisma.prisma as
  | (PrismaClient & { apiIntegration?: unknown })
  | undefined;

export const prisma =
  cachedPrisma && typeof cachedPrisma.apiIntegration !== "undefined"
    ? cachedPrisma
    : new PrismaClient({
        log:
          process.env.NODE_ENV === "development"
            ? ["error", "warn"]
            : ["error"],
      });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}

export function isDatabaseConfigured(): boolean {
  const url = process.env.DATABASE_URL?.trim();
  return Boolean(
    url &&
    (url.startsWith("postgresql://") || url.startsWith("postgres://")) &&
    !url.includes("YOUR_PASSWORD") &&
    !url.includes("placeholder"),
  );
}
