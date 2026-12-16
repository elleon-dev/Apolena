import { NextRequest, NextResponse } from "next/server";
import { prisma, isDatabaseConfigured } from "@/lib/prisma";
import { getPaymentProvider } from "@/lib/payments/registry";

export const dynamic = "force-dynamic";

export async function POST(
  request: NextRequest,
  context: { params: { provider: string } },
) {
  const providerId = (context.params?.provider || "").trim().toLowerCase();
  const adapter = getPaymentProvider(providerId);
  if (!adapter || !adapter.verifyWebhook) {
    return NextResponse.json(
      { error: "Proveedor de webhook no soportado." },
      { status: 404 },
    );
  }

  try {
    const rawBody = await request.text();
    const verification = await adapter.verifyWebhook(request, rawBody);
    if (!verification.valid) {
      return NextResponse.json(
        { error: verification.reason || "Firma de webhook inválida." },
        { status: 401 },
      );
    }

    if (
      isDatabaseConfigured() &&
      verification.providerChargeId &&
      verification.eventType
    ) {
      const tx = await prisma.paymentTransaction.findFirst({
        where: {
          operation_number: verification.providerChargeId,
          payment_method: adapter.id,
        },
        select: { id: true, raw_metadata: true },
      });

      if (tx) {
        const prevMeta =
          tx.raw_metadata && typeof tx.raw_metadata === "object"
            ? (tx.raw_metadata as Record<string, unknown>)
            : {};
        await prisma.paymentTransaction.update({
          where: { id: tx.id },
          data: {
            raw_metadata: {
              ...prevMeta,
              lastWebhookEvent: verification.eventType,
              lastWebhookAt: new Date().toISOString(),
              lastWebhookStatus: verification.status || null,
            } as any,
          },
        });
      }
    }

    return NextResponse.json({
      received: true,
      provider: adapter.id,
      eventType: verification.eventType || null,
    });
  } catch (err: any) {
    console.error(`[api/payments/webhooks/${providerId}] Error:`, err);
    return NextResponse.json(
      { error: "Error al procesar webhook." },
      { status: 500 },
    );
  }
}
