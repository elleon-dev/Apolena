import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma, isDatabaseConfigured } from "@/lib/prisma";
import { getAuthoritativeSessionUser } from "@/lib/db-service";
import { markIntentFailedAndReleaseCoupon } from "@/lib/payments/payment-orchestrator";

export const dynamic = "force-dynamic";

const cancelSchema = z.object({
  idempotencyKey: z
    .string()
    .trim()
    .uuid("Identificador de transacción inválido."),
  reason: z.string().trim().max(200).optional(),
});

/**
 * Libera inmediatamente el cupón reservado y marca como fallido un intento
 * pendiente de verificación (ej. 3D Secure cancelado o cerrado por el usuario).
 */
export async function POST(request: Request) {
  try {
    const sessionUser = await getAuthoritativeSessionUser(request);
    if (!sessionUser) {
      return NextResponse.json(
        { error: "No autenticado." },
        { status: 401 },
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = cancelSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Solicitud inválida." },
        { status: 400 },
      );
    }

    if (!isDatabaseConfigured()) {
      return NextResponse.json({ released: false });
    }

    const intent = await prisma.paymentIntent.findUnique({
      where: { idempotency_key: parsed.data.idempotencyKey },
      select: { id: true, buyer_id: true, status: true },
    });

    if (!intent) {
      return NextResponse.json({ released: false });
    }

    if (intent.buyer_id !== sessionUser.id) {
      return NextResponse.json(
        { error: "No autorizado para cancelar este intento de pago." },
        { status: 403 },
      );
    }

    if (intent.status === "requires_action" || intent.status === "created") {
      await markIntentFailedAndReleaseCoupon(intent.id, {
        error: parsed.data.reason || "3ds_cancelled_by_user",
      });
      return NextResponse.json({ released: true });
    }

    return NextResponse.json({ released: false, status: intent.status });
  } catch (err: any) {
    console.warn("[api/payments/cancel POST] warning:", err);
    return NextResponse.json({ released: false });
  }
}
