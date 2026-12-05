import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  getAllCouponPayouts,
  getAllCoupons,
  normalizeCouponCode,
  resolveCouponPartnerToken,
} from "@/lib/coupons";
import { getAllOrdersForAdmin } from "@/lib/db-service";
import { buildCouponConversionReport } from "@/lib/coupon-commissions";

export const dynamic = "force-dynamic";

function safeTokenMatch(expected: string, provided: string): boolean {
  const a = Buffer.from(expected);
  const b = Buffer.from(provided);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Portal de solo lectura para Influencers / Empresas.
 * Requiere `?key=<partnerToken>` y NUNCA expone datos personales (PII) de los compradores.
 */
export async function GET(
  request: NextRequest,
  context: { params: Promise<{ code: string }> },
) {
  try {
    const { code: rawCode } = await context.params;
    const cleanCode = normalizeCouponCode(rawCode);
    const { searchParams } = new URL(request.url);
    const key = String(searchParams.get("key") || "").trim();
    const from = searchParams.get("from") || undefined;
    const to = searchParams.get("to") || undefined;

    if (!cleanCode || !key) {
      return NextResponse.json(
        { error: "Enlace de acceso incompleto o no autorizado." },
        { status: 403 },
      );
    }

    const coupons = await getAllCoupons();
    const coupon = coupons.find((c) => c.code === cleanCode);
    if (!coupon) {
      return NextResponse.json(
        { error: "Campaña o cupón no encontrado." },
        { status: 404 },
      );
    }

    const expectedToken = resolveCouponPartnerToken(coupon);
    if (!safeTokenMatch(expectedToken, key)) {
      return NextResponse.json(
        { error: "Clave de acceso inválida para este portal." },
        { status: 403 },
      );
    }

    const [orders, payouts] = await Promise.all([
      getAllOrdersForAdmin(),
      getAllCouponPayouts(),
    ]);

    const report = buildCouponConversionReport(coupon, orders, payouts, {
      from,
      to,
    });

    // Sanitizar filas: cero PII de compradores (sin nombre, email, teléfono ni dirección)
    const anonymizedRows = report.rows.map((r) => ({
      orderCode: r.orderCode,
      createdAt: r.createdAt,
      productType: r.productType,
      netSalePen: r.netSalePen,
      commissionPen: r.commissionPen,
      payoutStatus: r.payoutStatus,
      paidAt: r.paidAt,
    }));

    const safePayouts = report.payouts.map((p) => ({
      id: p.id,
      amountPaid: p.amountPaid,
      paymentMethod: p.paymentMethod,
      operationNumber: p.operationNumber || null,
      proofImageUrl: p.proofImageUrl || null,
      notes: p.notes || null,
      orderCount: p.orderIds.length,
      paidAt: p.paidAt,
    }));

    return NextResponse.json({
      coupon: {
        code: coupon.code,
        type: coupon.type,
        value: coupon.value,
        description: coupon.description || null,
        imageUrl: coupon.imageUrl || null,
        partnerName: coupon.partnerName || coupon.code,
        commissionType: coupon.commissionType || "none",
        commissionValue: Number(coupon.commissionValue || 0),
        isActive: coupon.isActive,
        expiresAt: coupon.expiresAt || null,
      },
      summary: {
        validConversions: report.validConversions,
        pendingVerificationCount: report.pendingVerificationCount,
        excludedCount: report.excludedCount,
        netSalesPen: report.netSalesPen,
        totalCommissionEarnedPen: report.totalCommissionEarnedPen,
        totalPaidToPartnerPen: report.totalPaidToPartnerPen,
        balanceDuePen: report.balanceDuePen,
      },
      conversions: anonymizedRows,
      payouts: safePayouts,
    });
  } catch (err) {
    console.error("[GET /api/partner/[code]] Error:", err);
    return NextResponse.json(
      { error: "No se pudo cargar el portal de socio." },
      { status: 500 },
    );
  }
}
