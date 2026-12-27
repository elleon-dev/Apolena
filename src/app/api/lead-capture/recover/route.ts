import { NextResponse } from "next/server";
import { isDatabaseConfigured, prisma } from "@/lib/prisma";
import { getAuthoritativeSessionUser } from "@/lib/db-service";

export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const PLACEHOLDER_EMAIL_SUFFIX = "@pendiente.apolena.shop";

type RecoveredCartRow = {
  id: string;
  email: string;
  name: string | null;
  phone: string | null;
  items: unknown;
  shipping_draft: unknown;
  coupon_code: string | null;
  last_product_type: string;
  last_job_id: string | null;
  converted_at: Date | null;
  converted_order_code: string | null;
};

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const id = (url.searchParams.get("id") || "").trim();
    const mine = url.searchParams.get("mine") === "1";

    if (!isDatabaseConfigured()) {
      return NextResponse.json(
        { error: "Base de datos no disponible." },
        { status: 503 },
      );
    }

    let row: RecoveredCartRow | null = null;

    if (mine) {
      const sessionUser = await getAuthoritativeSessionUser(request).catch(
        () => null,
      );
      const userEmail = sessionUser?.email?.trim().toLowerCase() || "";
      if (!userEmail) {
        return NextResponse.json({ found: false, items: [] });
      }
      row = await prisma.leadRecoveryCart
        .findFirst({
          where: {
            email: userEmail,
            converted_at: null,
          },
          select: {
            id: true,
            email: true,
            name: true,
            phone: true,
            items: true,
            shipping_draft: true,
            coupon_code: true,
            last_product_type: true,
            last_job_id: true,
            converted_at: true,
            converted_order_code: true,
          },
        })
        .catch(() => null);

      if (!row) {
        return NextResponse.json({ found: false, items: [] });
      }
    } else {
      if (!id || !UUID_REGEX.test(id)) {
        return NextResponse.json(
          { error: "Enlace de recuperación inválido." },
          { status: 400 },
        );
      }

      try {
        row = await prisma.leadRecoveryCart.findUnique({
          where: { id },
          select: {
            id: true,
            email: true,
            name: true,
            phone: true,
            items: true,
            shipping_draft: true,
            coupon_code: true,
            last_product_type: true,
            last_job_id: true,
            converted_at: true,
            converted_order_code: true,
          },
        });
      } catch {
        const rows = await prisma.$queryRaw<RecoveredCartRow[]>`
          SELECT id::text, email, name, phone, items, shipping_draft, coupon_code, last_product_type, last_job_id, converted_at, converted_order_code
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
    }

    const publicEmail = row.email.toLowerCase().endsWith(PLACEHOLDER_EMAIL_SUFFIX)
      ? null
      : row.email;

    return NextResponse.json({
      found: true,
      id: row.id,
      email: publicEmail,
      name: row.name,
      phone: row.phone ?? null,
      items: Array.isArray(row.items) ? row.items : [],
      shippingDraft:
        row.shipping_draft && typeof row.shipping_draft === "object"
          ? row.shipping_draft
          : null,
      couponCode: row.coupon_code ?? null,
      lastProductType: row.last_product_type,
      lastJobId: row.last_job_id,
      convertedAt: row.converted_at ? row.converted_at.toISOString() : null,
      convertedOrderCode: row.converted_order_code ?? null,
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || "No se pudo recuperar el carrito." },
      { status: 500 },
    );
  }
}
