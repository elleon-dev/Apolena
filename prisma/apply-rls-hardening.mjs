/**
 * Hardening idempotente de Row Level Security (RLS) en Supabase / PostgreSQL
 * para todas las tablas del catálogo v2, promociones, carritos de recuperación e intents de pago.
 *
 * Uso:
 *   node --env-file=.env.local prisma/apply-rls-hardening.mjs
 */

import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const PRIVATE_SERVICE_ONLY_TABLES = [
  "lead_recovery_carts",
  "payment_intents",
  "design_learning_profiles",
];

const PUBLIC_READ_CATALOG_TABLES = [
  "catalog_sizes",
  "catalog_frames",
  "catalog_finishes",
  "portrait_categories",
  "portrait_collections",
  "promotional_campaigns",
  "product_option_groups",
  "product_option_values",
  "product_option_assignments",
];

async function applyRls() {
  for (const table of PRIVATE_SERVICE_ONLY_TABLES) {
    await prisma.$executeRawUnsafe(
      `ALTER TABLE public."${table}" ENABLE ROW LEVEL SECURITY;`,
    );
    await prisma.$executeRawUnsafe(
      `DROP POLICY IF EXISTS "service_role_full_access" ON public."${table}";`,
    );
    await prisma.$executeRawUnsafe(
      `CREATE POLICY "service_role_full_access" ON public."${table}" FOR ALL TO service_role USING (true) WITH CHECK (true);`,
    );
    console.log(`[RLS PRIVATE] ${table}: ENABLED (service_role only)`);
  }

  for (const table of PUBLIC_READ_CATALOG_TABLES) {
    await prisma.$executeRawUnsafe(
      `ALTER TABLE public."${table}" ENABLE ROW LEVEL SECURITY;`,
    );
    await prisma.$executeRawUnsafe(
      `DROP POLICY IF EXISTS "service_role_full_access" ON public."${table}";`,
    );
    await prisma.$executeRawUnsafe(
      `CREATE POLICY "service_role_full_access" ON public."${table}" FOR ALL TO service_role USING (true) WITH CHECK (true);`,
    );
    await prisma.$executeRawUnsafe(
      `DROP POLICY IF EXISTS "public_read_${table}" ON public."${table}";`,
    );
    await prisma.$executeRawUnsafe(
      `CREATE POLICY "public_read_${table}" ON public."${table}" FOR SELECT TO public USING (true);`,
    );
    console.log(`[RLS CATALOG] ${table}: ENABLED (public SELECT, service_role ALL)`);
  }

  const audit = await prisma.$queryRaw`
    SELECT tablename, rowsecurity
    FROM pg_tables
    WHERE schemaname = 'public'
    ORDER BY rowsecurity ASC, tablename ASC
  `;
  const unprotected = audit.filter((r) => !r.rowsecurity);
  console.log(`\nTotal tablas public: ${audit.length} | Sin RLS: ${unprotected.length}`);
  if (unprotected.length > 0) {
    console.error("Tablas aún sin RLS:", unprotected);
    process.exitCode = 1;
  }
}

applyRls()
  .catch((err) => {
    console.error("Error aplicando RLS:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
