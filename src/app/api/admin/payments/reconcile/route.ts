import { NextResponse } from "next/server";
import { isAdminRole } from "@/lib/auth";
import { prisma, isDatabaseConfigured } from "@/lib/prisma";
import { getAuthoritativeSessionUser } from "@/lib/db-service";
import { reconcilePaymentIntents } from "@/lib/payments/payment-orchestrator";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const user = await getAuthoritativeSessionUser(request);
  if (!user || !isAdminRole(user.role)) {
    return NextResponse.json(
      { error: "Acceso restringido a administradores." },
      { status: 403 },
    );
  }

  if (!isDatabaseConfigured()) {
    return NextResponse.json({ pending: [] });
  }

  const pending = await prisma.paymentIntent.findMany({
    where: {
      status: {
        in: ["authorized_pending_order", "needs_reconciliation"],
      },
    },
    orderBy: { updated_at: "desc" },
    take: 50,
    select: {
      id: true,
      idempotency_key: true,
      buyer_id: true,
      provider: true,
      status: true,
      currency: true,
      amount_major: true,
      provider_charge_id: true,
      order_id: true,
      last_error: true,
      attempts: true,
      created_at: true,
      updated_at: true,
    },
  });

  return NextResponse.json({
    pending: pending.map((p) => ({
      ...p,
      amount_major: Number(p.amount_major),
    })),
  });
}

export async function POST(request: Request) {
  const user = await getAuthoritativeSessionUser(request);
  if (!user || !isAdminRole(user.role)) {
    return NextResponse.json(
      { error: "Acceso restringido a administradores." },
      { status: 403 },
    );
  }

  try {
    const summary = await reconcilePaymentIntents();
    const unresolved = isDatabaseConfigured()
      ? await prisma.paymentIntent.findMany({
          where: { status: "needs_reconciliation" },
          orderBy: { updated_at: "desc" },
          take: 25,
          select: {
            id: true,
            provider: true,
            currency: true,
            amount_major: true,
            provider_charge_id: true,
            last_error: true,
            updated_at: true,
          },
        })
      : [];

    return NextResponse.json({
      success: true,
      summary,
      unresolved: unresolved.map((u) => ({
        ...u,
        amount_major: Number(u.amount_major),
      })),
    });
  } catch (err: any) {
    console.error("[api/admin/payments/reconcile] Error:", err);
    return NextResponse.json(
      { error: err?.message || "No se pudo ejecutar la reconciliación." },
      { status: 500 },
    );
  }
}
