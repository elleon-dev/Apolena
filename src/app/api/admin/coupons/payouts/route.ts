import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { isAdminRole } from "@/lib/auth";
import { getAuthoritativeSessionUser } from "@/lib/db-service";
import {
  getAllCouponPayouts,
  getAllCoupons,
  saveAllCouponPayouts,
} from "@/lib/coupons";
import type {
  CouponPayoutMethod,
  CouponPayoutRecord,
} from "@/lib/coupon-commissions";
import { externalizeBase64Image } from "@/lib/image-storage";

export const dynamic = "force-dynamic";

const ALLOWED_METHODS: CouponPayoutMethod[] = [
  "yape",
  "plin",
  "bank_transfer",
  "other",
];

export async function GET(request: NextRequest) {
  try {
    const admin = await getAuthoritativeSessionUser(request);
    if (!admin || !isAdminRole(admin.role)) {
      return NextResponse.json({ error: "No autorizado." }, { status: 403 });
    }
    const payouts = await getAllCouponPayouts();
    return NextResponse.json({ payouts });
  } catch (err) {
    console.error("[GET /api/admin/coupons/payouts] Error:", err);
    return NextResponse.json(
      { error: "No se pudo cargar el historial de pagos." },
      { status: 500 },
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const admin = await getAuthoritativeSessionUser(request);
    if (!admin || !isAdminRole(admin.role)) {
      return NextResponse.json({ error: "No autorizado." }, { status: 403 });
    }

    const body = await request.json().catch(() => ({}));
    const couponId = String(body.couponId || "").trim();
    const orderIds: string[] = Array.isArray(body.orderIds)
      ? Array.from(
          new Set(
            body.orderIds
              .map((id: unknown) => String(id || "").trim())
              .filter(Boolean),
          ),
        )
      : [];
    const amountPaid = Number(body.amountPaid);

    if (!couponId) {
      return NextResponse.json(
        { error: "ID de cupón requerido." },
        { status: 400 },
      );
    }
    if (orderIds.length === 0) {
      return NextResponse.json(
        { error: "Selecciona al menos una orden convertida para liquidar." },
        { status: 400 },
      );
    }
    if (!Number.isFinite(amountPaid) || amountPaid <= 0) {
      return NextResponse.json(
        { error: "El monto pagado debe ser mayor a S/ 0.00." },
        { status: 400 },
      );
    }

    const [coupons, existingPayouts] = await Promise.all([
      getAllCoupons(),
      getAllCouponPayouts(),
    ]);
    const coupon = coupons.find((c) => c.id === couponId);
    if (!coupon) {
      return NextResponse.json(
        { error: "Cupón no encontrado." },
        { status: 404 },
      );
    }

    // Proteger contra doble pago sobre la misma orden
    const alreadyPaidOrderIds = new Set<string>();
    for (const p of existingPayouts) {
      if (p.couponId === coupon.id || p.couponCode === coupon.code) {
        for (const oid of p.orderIds || []) {
          alreadyPaidOrderIds.add(oid);
        }
      }
    }
    const duplicated = orderIds.filter((oid) => alreadyPaidOrderIds.has(oid));
    if (duplicated.length > 0) {
      return NextResponse.json(
        {
          error:
            "Una o más órdenes seleccionadas ya fueron liquidadas anteriormente.",
        },
        { status: 409 },
      );
    }

    const paymentMethod: CouponPayoutMethod = ALLOWED_METHODS.includes(
      body.paymentMethod,
    )
      ? body.paymentMethod
      : "yape";

    const proofImageUrl =
      typeof body.proofImageUrl === "string" && body.proofImageUrl.trim()
        ? await externalizeBase64Image(body.proofImageUrl.trim(), "coupons", {
            maxDimension: 1200,
            quality: 86,
          })
        : null;

    const newPayout: CouponPayoutRecord = {
      id: crypto.randomUUID(),
      couponId: coupon.id,
      couponCode: coupon.code,
      partnerName:
        String(body.partnerName || coupon.partnerName || coupon.code)
          .trim()
          .slice(0, 100),
      orderIds,
      amountPaid: Math.round(amountPaid * 100) / 100,
      paymentMethod,
      operationNumber:
        String(body.operationNumber || "").trim().slice(0, 60) || null,
      proofImageUrl,
      notes: String(body.notes || "").trim().slice(0, 200) || null,
      paidAt: new Date().toISOString(),
      paidBy: admin.email || admin.name || "Admin",
    };

    const nextPayouts = [newPayout, ...existingPayouts];
    await saveAllCouponPayouts(nextPayouts);

    return NextResponse.json(
      { success: true, payout: newPayout, payouts: nextPayouts },
      { status: 201 },
    );
  } catch (err) {
    console.error("[POST /api/admin/coupons/payouts] Error:", err);
    return NextResponse.json(
      { error: "No se pudo registrar el pago al socio." },
      { status: 500 },
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const admin = await getAuthoritativeSessionUser(request);
    if (!admin || !isAdminRole(admin.role)) {
      return NextResponse.json({ error: "No autorizado." }, { status: 403 });
    }

    const body = await request.json().catch(() => ({}));
    const id = String(body.id || "").trim();
    if (!id) {
      return NextResponse.json(
        { error: "ID de liquidación requerido." },
        { status: 400 },
      );
    }

    const existing = await getAllCouponPayouts();
    const nextPayouts = existing.filter((p) => p.id !== id);
    await saveAllCouponPayouts(nextPayouts);

    return NextResponse.json({ success: true, payouts: nextPayouts });
  } catch (err) {
    console.error("[DELETE /api/admin/coupons/payouts] Error:", err);
    return NextResponse.json(
      { error: "No se pudo anular el registro de pago." },
      { status: 500 },
    );
  }
}
