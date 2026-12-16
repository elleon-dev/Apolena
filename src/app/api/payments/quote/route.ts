import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuthoritativeSessionUser } from "@/lib/db-service";
import { computeAuthoritativeCheckoutQuote } from "@/lib/payments/authoritative-quote";
import { DEFAULT_CURRENCY } from "@/lib/payments/currencies";

export const dynamic = "force-dynamic";

const quoteSchema = z.object({
  currency: z.string().trim().max(8).optional(),
  coupon_code: z.string().trim().max(40).nullable().optional(),
  shipping: z.object({
    department: z.string().trim().min(2).max(80),
  }),
  items: z
    .array(
      z.object({
        product_id: z.string().trim().optional().nullable(),
        quantity: z.number().int().min(1).max(20).optional(),
        customizations: z.record(z.string(), z.unknown()).optional(),
      }),
    )
    .min(1, "Agrega al menos un producto al carrito."),
});

export async function POST(request: Request) {
  try {
    const sessionUser = await getAuthoritativeSessionUser(request);
    if (!sessionUser) {
      return NextResponse.json(
        {
          error: "Debes iniciar sesión antes de iniciar el pago.",
          requires_auth: true,
        },
        { status: 401 },
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = quoteSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ||
            "Datos de cotización inválidos.",
        },
        { status: 400 },
      );
    }

    const quote = await computeAuthoritativeCheckoutQuote({
      items: parsed.data.items,
      department: parsed.data.shipping.department,
      couponCode: parsed.data.coupon_code || null,
      currency: parsed.data.currency || DEFAULT_CURRENCY,
    });

    return NextResponse.json({
      currency: quote.currency,
      subtotalPen: quote.subtotalPen,
      discountAmountPen: quote.discountAmountPen,
      shippingCostPen: quote.shippingCostPen,
      totalPen: quote.totalPen,
      totalInCurrency: quote.totalInCurrency,
      amountMinor: quote.amountMinor,
      isCourtesyOrder: quote.isCourtesyOrder,
      appliedCouponCode: quote.appliedCouponCode,
      quoteToken: quote.quoteToken,
      itemsSummary: quote.itemsSummary,
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "No se pudo calcular la cotización del pedido." },
      { status: 400 },
    );
  }
}
