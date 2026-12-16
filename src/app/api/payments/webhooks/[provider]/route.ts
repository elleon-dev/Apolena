import { NextRequest, NextResponse } from "next/server";
import { prisma, isDatabaseConfigured } from "@/lib/prisma";
import {
  authorizeIntentFromWebhookAndFinalize,
  markIntentFailedAndReleaseCoupon,
  markIntentRefundedFromWebhook,
} from "@/lib/payments/payment-orchestrator";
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

    let autoFinalizedOrderId: string | null = null;

    if (isDatabaseConfigured()) {
      // 1. Buscar PaymentIntent por cualquiera de los identificadores confiables del evento
      const orFilters: Array<Record<string, unknown>> = [];
      if (verification.paymentIntentId) {
        orFilters.push({ id: verification.paymentIntentId });
      }
      if (verification.idempotencyKey) {
        orFilters.push({ idempotency_key: verification.idempotencyKey });
      }
      if (verification.providerChargeId) {
        orFilters.push({
          provider: adapter.id,
          provider_charge_id: verification.providerChargeId,
        });
      }
      if (verification.providerOrderId) {
        orFilters.push({
          provider: adapter.id,
          provider_order_id: verification.providerOrderId,
        });
      }

      const matchingIntent =
        orFilters.length > 0
          ? await prisma.paymentIntent
              .findFirst({
                where: { OR: orFilters as any },
                select: {
                  id: true,
                  status: true,
                  order_id: true,
                  provider_charge_id: true,
                  currency: true,
                  amount_minor: true,
                  amount_major: true,
                },
              })
              .catch(() => null)
          : null;

      if (matchingIntent) {
        if (
          verification.status === "verified" &&
          !matchingIntent.order_id &&
          matchingIntent.status !== "succeeded" &&
          matchingIntent.status !== "refunded" &&
          matchingIntent.status !== "expired"
        ) {
          const resolvedChargeId =
            verification.providerChargeId || matchingIntent.provider_charge_id;

          if (resolvedChargeId) {
            // Verificación directa en vivo contra el API de la pasarela antes de emitir una orden
            const liveCheck = adapter.verifyCharge
              ? await adapter.verifyCharge(resolvedChargeId)
              : null;

            if (liveCheck && !liveCheck.verified) {
              console.warn(
                `[api/payments/webhooks/${providerId}] Ignoring unverified charge ${resolvedChargeId}:`,
                liveCheck.error,
              );
              return NextResponse.json({
                received: true,
                provider: adapter.id,
                ignored: "charge_not_verified_at_provider",
              });
            }

            if (liveCheck) {
              const amountMismatch =
                typeof liveCheck.amountMinor === "number" &&
                liveCheck.amountMinor !== matchingIntent.amount_minor;
              const currencyMismatch =
                Boolean(liveCheck.currency) &&
                liveCheck.currency !== matchingIntent.currency;

              if (amountMismatch || currencyMismatch) {
                console.error(
                  `[SECURITY WEBHOOK MISMATCH] ${providerId} charge ${resolvedChargeId}:`,
                  {
                    expectedAmountMinor: matchingIntent.amount_minor,
                    liveAmountMinor: liveCheck.amountMinor,
                    expectedCurrency: matchingIntent.currency,
                    liveCurrency: liveCheck.currency,
                  },
                );
                return NextResponse.json({
                  received: true,
                  provider: adapter.id,
                  ignored: "amount_or_currency_mismatch",
                });
              }
            }

            const finalized = await authorizeIntentFromWebhookAndFinalize(
              matchingIntent.id,
              {
                providerChargeId: resolvedChargeId,
                authorizationCode:
                  liveCheck?.authorizationCode ??
                  verification.authorizationCode ??
                  null,
                cardBrand: liveCheck?.cardBrand ?? verification.cardBrand ?? null,
                cardLast4: liveCheck?.cardLast4 ?? verification.cardLast4 ?? null,
                paymentSubtype:
                  liveCheck?.paymentSubtype ?? verification.paymentSubtype ?? null,
                amountMajor:
                  typeof liveCheck?.amountMinor === "number"
                    ? Number((liveCheck.amountMinor / 100).toFixed(2))
                    : verification.amountMajor ?? Number(matchingIntent.amount_major),
                currency:
                  liveCheck?.currency ||
                  verification.currency ||
                  matchingIntent.currency,
                eventType: verification.eventType || null,
                rawMetadata: liveCheck?.rawMetadata,
              },
            ).catch((err) => {
              console.error(
                `[api/payments/webhooks/${providerId}] Self-heal finalization error:`,
                err,
              );
              return null;
            });

            if (finalized?.orderId) {
              autoFinalizedOrderId = finalized.orderId;
            }
          }
        } else if (verification.status === "refunded") {
          await markIntentRefundedFromWebhook(
            matchingIntent.id,
            verification.eventType || "refunded",
          );
        } else if (verification.status === "failed") {
          await markIntentFailedAndReleaseCoupon(matchingIntent.id, {
            error: verification.eventType || "webhook_failed",
          });
        }
      }

      // 2. Auditar evento en payment_transactions si ya existe transacción
      if (verification.providerChargeId && verification.eventType) {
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
    }

    return NextResponse.json({
      received: true,
      provider: adapter.id,
      eventType: verification.eventType || null,
      autoFinalizedOrderId,
    });
  } catch (err: any) {
    console.error(`[api/payments/webhooks/${providerId}] Error:`, err);
    return NextResponse.json(
      { error: "Error al procesar webhook." },
      { status: 500 },
    );
  }
}
