import { PrismaClient } from "@prisma/client";

const PRISMA_SCHEMA_REV = "2026-12-design-learning";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
  prismaSchemaRev: string | undefined;
};

const cachedPrisma = globalForPrisma.prisma as
  | (PrismaClient & {
      apiIntegration?: unknown;
    })
  | undefined;

function createPrismaClient(): PrismaClient {
  if (cachedPrisma) {
    void cachedPrisma.$disconnect().catch(() => {});
  }
  return new PrismaClient({
    log:
      process.env.NODE_ENV === "development"
        ? ["error", "warn"]
        : ["error"],
  });
}

export const prisma =
  cachedPrisma &&
  typeof cachedPrisma.apiIntegration !== "undefined" &&
  globalForPrisma.prismaSchemaRev === PRISMA_SCHEMA_REV
    ? cachedPrisma
    : createPrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
  globalForPrisma.prismaSchemaRev = PRISMA_SCHEMA_REV;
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
