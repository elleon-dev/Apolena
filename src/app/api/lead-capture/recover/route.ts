import { NextResponse } from "next/server";
import { isDatabaseConfigured, prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const id = (url.searchParams.get("id") || "").trim();
    if (!id || !UUID_REGEX.test(id)) {
      return NextResponse.json(
        { error: "Enlace de recuperación inválido." },
        { status: 400 },
      );
    }

    if (!isDatabaseConfigured()) {
      return NextResponse.json(
        { error: "Base de datos no disponible." },
        { status: 503 },
      );
    }

    let row: {
      id: string;
      email: string;
      name: string | null;
      items: unknown;
      last_product_type: string;
      last_job_id: string | null;
    } | null = null;

    try {
      row = await prisma.leadRecoveryCart.findUnique({
        where: { id },
        select: {
          id: true,
          email: true,
          name: true,
          items: true,
          last_product_type: true,
          last_job_id: true,
        },
      });
    } catch {
      const rows = await prisma.$queryRaw<
        Array<{
          id: string;
          email: string;
          name: string | null;
          items: unknown;
          last_product_type: string;
          last_job_id: string | null;
        }>
      >`
        SELECT id::text, email, name, items, last_product_type, last_job_id
        FROM lead_recovery_carts
        WHERE id = ${id}::uuid
        LIMIT 1
      `;
      row = rows[0] || null;
    }

    if (!row) {
      return NextResponse.json(
        { error: "No encontramos una sesión guardada con ese enlace." },
        { status: 404 },
      );
    }

    return NextResponse.json({
      id: row.id,
      email: row.email,
      name: row.name,
      items: Array.isArray(row.items) ? row.items : [],
      lastProductType: row.last_product_type,
      lastJobId: row.last_job_id,
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || "No se pudo recuperar el carrito." },
      { status: 500 },
    );
  }
}
