import { Prisma } from "@prisma/client";
import { prisma, isDatabaseConfigured } from "@/lib/prisma";
import {
  enqueueEmail,
  findOrderById,
  materializeOrderInTransaction,
  runPostOrderSideEffects,
  type OrderRecord,
  type PreparedOrderSnapshot,
  type PreverifiedGatewayPaymentInput,
} from "@/lib/db-service";
import { broadcastAdminOrderEvent } from "@/lib/realtime-broadcast";
import {
  releaseCouponUsageTx,
  reserveCouponUsageTx,
  type CouponValidationResult,
} from "@/lib/coupons";
import { resolveBestDiscountOrder } from "@/lib/pricing-discounts";
import type { AuthoritativeQuoteResult } from "@/lib/payments/authoritative-quote";
import type {
  ChargePaymentResult,
  PaymentProviderAdapter,
  PaymentProviderId,
} from "@/lib/payments/types";

const LOCK_LEASE_MS = 90 * 1000;
const INTENT_TTL_MS = 30 * 60 * 1000;
const STALE_AUTHORIZED_AGE_MS = 15 * 1000;
const STALE_PROCESSING_GRACE_MS = 10 * 60 * 1000;
const TX_OPTIONS = { maxWait: 5000, timeout: 15000 } as const;

interface RawIntentLockRow {
  id: string;
  buyer_id: string | null;
  status: string;
  order_id: string | null;
  coupon_code: string | null;
  coupon_reserved: boolean;
  provider_charge_id: string | null;
  locked_until: Date | null;
  expires_at: Date;
  order_snapshot: unknown;
}

export type AcquireIntentResult =
  | { state: "acquired"; intentId: string }
  | { state: "already_succeeded"; intentId: string; orderId: string }
  | { state: "needs_finalization"; intentId: string }
  | { state: "needs_reconciliation"; intentId: string; chargeId: string | null }
  | { state: "in_progress"; intentId: string };

export type FinalizeGatewayOutcome =
  | { outcome: "succeeded"; order: OrderRecord; idempotentReplay?: boolean }
  | { outcome: "auto_refunded"; refundId: string | null; error: string }
  | { outcome: "needs_reconciliation"; chargeId: string; error: string };

export interface ReconciliationSummary {
  finalizedCount: number;
  expiredCount: number;
  releasedCouponsCount: number;
  needsReconciliationCount: number;
  errors: string[];
}

function computeValidationSubtotalForSnapshot(
  snapshot: PreparedOrderSnapshot,
): number {
  const discountItems = snapshot.items.map((it) => ({
    unitPriceWithPromo: Number(it.unit_price || 0),
    quantity: it.quantity,
    catalogDiscountUnitPen: Number(it.customizations?.catalog_discount_pen || 0),
    allowCouponStacking: it.customizations?.allow_coupon_stacking !== false,
  }));
  return resolveBestDiscountOrder(discountItems, null)
    .validationSubtotalForCoupon;
}

async function resolveExistingIntentStateAfterConflict(
  buyerId: string | null,
  idempotencyKey: string,
): Promise<AcquireIntentResult | null> {
  const row = await prisma.paymentIntent.findUnique({
    where: { idempotency_key: idempotencyKey },
    select: {
      id: true,
      buyer_id: true,
      status: true,
      order_id: true,
      provider_charge_id: true,
    },
  });
  if (!row) return null;
  if (row.buyer_id !== buyerId) {
    throw new Error("Esta referencia de pago pertenece a otro usuario.");
  }
  if (row.status === "succeeded" && row.order_id) {
    return { state: "already_succeeded", intentId: row.id, orderId: row.order_id };
  }
  if (row.status === "authorized_pending_order") {
    return { state: "needs_finalization", intentId: row.id };
  }
  if (row.status === "needs_reconciliation") {
    return {
      state: "needs_reconciliation",
      intentId: row.id,
      chargeId: row.provider_charge_id,
    };
  }
  if (row.status === "refunded") {
    throw new Error(
      "Este intento de pago ya fue revertido automáticamente. Inicia un nuevo intento de pago.",
    );
  }
  return { state: "in_progress", intentId: row.id };
}

/**
 * Adquiere un lock distribuido en PostgreSQL (payment_intents + FOR UPDATE) y reserva
 * atómicamente el cupón antes de llamar a cualquier pasarela de pago externa.
 */
export async function acquireOrResumePaymentIntent(params: {
  buyerId: string | null;
  provider: PaymentProviderId;
  idempotencyKey: string;
  quote: AuthoritativeQuoteResult;
  preparedSnapshot: PreparedOrderSnapshot;
}): Promise<AcquireIntentResult> {
  const { buyerId, provider, idempotencyKey, quote, preparedSnapshot } = params;
  const cleanKey = idempotencyKey.trim();
  const validationSubtotal = computeValidationSubtotalForSnapshot(preparedSnapshot);

  try {
    return await prisma.$transaction(async (tx) => {
      const existingRows = await tx.$queryRaw<RawIntentLockRow[]>`
        SELECT id, buyer_id, status, order_id, coupon_code, coupon_reserved,
               provider_charge_id, locked_until, expires_at, order_snapshot
        FROM payment_intents
        WHERE idempotency_key = ${cleanKey}
        FOR UPDATE
      `;
      const existing = existingRows[0];
      const now = new Date();
      const lockedUntil = new Date(now.getTime() + LOCK_LEASE_MS);
      const expiresAt = new Date(now.getTime() + INTENT_TTL_MS);

      if (existing) {
        if (existing.buyer_id !== buyerId) {
          throw new Error("Esta referencia de pago pertenece a otro usuario.");
        }
        if (existing.status === "succeeded" && existing.order_id) {
          return {
            state: "already_succeeded" as const,
            intentId: existing.id,
            orderId: existing.order_id,
          };
        }
        if (existing.status === "authorized_pending_order") {
          return {
            state: "needs_finalization" as const,
            intentId: existing.id,
          };
        }
        if (existing.status === "needs_reconciliation") {
          return {
            state: "needs_reconciliation" as const,
            intentId: existing.id,
            chargeId: existing.provider_charge_id,
          };
        }
        if (existing.status === "refunded") {
          throw new Error(
            "Este intento de pago ya fue revertido automáticamente. Inicia un nuevo intento de pago.",
          );
        }
        if (
          existing.status === "processing" &&
          existing.locked_until &&
          new Date(existing.locked_until).getTime() > now.getTime()
        ) {
          return { state: "in_progress" as const, intentId: existing.id };
        }

        // Reintento permitido (requires_action / failed / created / expired / processing expirado)
        let reservedCoupon: NonNullable<CouponValidationResult["coupon"]> | null = null;
        let nextCouponReserved = false;

        if (quote.appliedCouponCode) {
          const prevSnap = existing.order_snapshot as Partial<PreparedOrderSnapshot> | null;
          if (
            existing.coupon_reserved &&
            existing.coupon_code === quote.appliedCouponCode &&
            prevSnap?.prevalidated_coupon?.code === quote.appliedCouponCode
          ) {
            reservedCoupon = prevSnap.prevalidated_coupon;
            nextCouponReserved = true;
          } else {
            if (existing.coupon_reserved && existing.coupon_code) {
              await releaseCouponUsageTx(tx, existing.coupon_code);
            }
            const res = await reserveCouponUsageTx(
              tx,
              quote.appliedCouponCode,
              validationSubtotal,
            );
            if (!res.ok) {
              throw new Error(res.error);
            }
            reservedCoupon = res.coupon;
            nextCouponReserved = true;
          }
        } else if (existing.coupon_reserved && existing.coupon_code) {
          await releaseCouponUsageTx(tx, existing.coupon_code);
        }

        const updatedSnapshot: PreparedOrderSnapshot = {
          ...preparedSnapshot,
          prevalidated_coupon: reservedCoupon,
        };

        await tx.paymentIntent.update({
          where: { id: existing.id },
          data: {
            provider: String(provider),
            status: "processing",
            currency: quote.currency,
            amount_major: quote.totalInCurrency,
            amount_minor: quote.amountMinor,
            total_pen: quote.totalPen,
            shipping_cost_pen: quote.shippingCostPen,
            discount_amount_pen: quote.discountAmountPen,
            coupon_code: quote.appliedCouponCode,
            coupon_reserved: nextCouponReserved,
            order_snapshot: updatedSnapshot as any,
            locked_until: lockedUntil,
            expires_at: expiresAt,
            attempts: { increment: 1 },
            last_error: null,
          },
        });

        return { state: "acquired" as const, intentId: existing.id };
      }

      // Nuevo PaymentIntent
      let reservedCoupon: NonNullable<CouponValidationResult["coupon"]> | null = null;
      if (quote.appliedCouponCode) {
        const res = await reserveCouponUsageTx(
          tx,
          quote.appliedCouponCode,
          validationSubtotal,
        );
        if (!res.ok) {
          throw new Error(res.error);
        }
        reservedCoupon = res.coupon;
      }

      const snapshotWithCoupon: PreparedOrderSnapshot = {
        ...preparedSnapshot,
        prevalidated_coupon: reservedCoupon,
      };

      const created = await tx.paymentIntent.create({
        data: {
          idempotency_key: cleanKey,
          buyer_id: buyerId,
          provider: String(provider),
          status: "processing",
          currency: quote.currency,
          amount_major: quote.totalInCurrency,
          amount_minor: quote.amountMinor,
          total_pen: quote.totalPen,
          shipping_cost_pen: quote.shippingCostPen,
          discount_amount_pen: quote.discountAmountPen,
          coupon_code: quote.appliedCouponCode,
          coupon_reserved: Boolean(reservedCoupon),
          order_snapshot: snapshotWithCoupon as any,
          locked_until: lockedUntil,
          expires_at: expiresAt,
          attempts: 1,
        },
      });

      return { state: "acquired" as const, intentId: created.id };
    }, TX_OPTIONS);
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2002"
    ) {
      const resolved = await resolveExistingIntentStateAfterConflict(
        buyerId,
        cleanKey,
      );
      if (resolved) return resolved;
    }
    throw err;
  }
}

export async function markIntentRequiresAction(
  intentId: string,
  opts: {
    providerOrderId?: string | null;
    gatewayResponse?: Record<string, unknown>;
  } = {},
): Promise<void> {
  await prisma.paymentIntent.update({
    where: { id: intentId },
    data: {
      status: "requires_action",
      locked_until: null,
      ...(opts.providerOrderId ? { provider_order_id: opts.providerOrderId } : {}),
      ...(opts.gatewayResponse
        ? { gateway_response: opts.gatewayResponse as any }
        : {}),
    },
  });
}

export async function markIntentFailedAndReleaseCoupon(
  intentId: string,
  opts: {
    error: string;
    gatewayResponse?: Record<string, unknown>;
  },
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<
      Array<{
        id: string;
        status: string;
        coupon_code: string | null;
        coupon_reserved: boolean;
      }>
    >`
      SELECT id, status, coupon_code, coupon_reserved
      FROM payment_intents
      WHERE id = ${intentId}::uuid
      FOR UPDATE
    `;
    const intent = rows[0];
    if (!intent) return;
    if (
      intent.status === "succeeded" ||
      intent.status === "authorized_pending_order" ||
      intent.status === "refunded"
    ) {
      return;
    }

    if (intent.coupon_reserved && intent.coupon_code) {
      await releaseCouponUsageTx(tx, intent.coupon_code);
    }

    await tx.paymentIntent.update({
      where: { id: intent.id },
      data: {
        status: "failed",
        coupon_reserved: false,
        locked_until: null,
        last_error: opts.error.slice(0, 500),
        ...(opts.gatewayResponse
          ? { gateway_response: opts.gatewayResponse as any }
          : {}),
      },
    });
  }, TX_OPTIONS);
}

/**
 * Materializa la orden en una única transacción SQL desde un PaymentIntent autorizado,
 * ejecutando los efectos secundarios (Outbox emails, ocultar jobs) después del commit.
 */
export async function finalizePaymentIntentOrder(
  intentId: string,
): Promise<{ order: OrderRecord; alreadyFinalized: boolean }> {
  const txOutcome = await prisma.$transaction(async (tx) => {
    const lockRows = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT id FROM payment_intents WHERE id = ${intentId}::uuid FOR UPDATE
    `;
    if (!lockRows[0]) {
      throw new Error("PaymentIntent no encontrado.");
    }

    const intent = await tx.paymentIntent.findUnique({
      where: { id: intentId },
    });
    if (!intent) {
      throw new Error("PaymentIntent no encontrado.");
    }
    if (intent.order_id) {
      if (intent.status !== "succeeded") {
        await tx.paymentIntent.update({
          where: { id: intent.id },
          data: { status: "succeeded", locked_until: null, last_error: null },
        });
      }
      return { alreadyFinalized: true as const, orderId: intent.order_id };
    }
    if (intent.status === "refunded" || intent.status === "expired") {
      throw new Error(`El intento de pago ya está en estado ${intent.status}.`);
    }

    const snapshot = intent.order_snapshot as unknown as PreparedOrderSnapshot;
    const gw = (intent.gateway_response || {}) as Record<string, any>;
    const chargeId =
      intent.provider_charge_id ||
      (typeof gw.providerChargeId === "string" ? gw.providerChargeId : "");

    if (!chargeId) {
      throw new Error("El PaymentIntent aún no registra un cargo confirmado.");
    }

    const preverifiedPayment: PreverifiedGatewayPaymentInput = {
      provider: intent.provider,
      currency: String(gw.currency || intent.currency || "PEN"),
      amount:
        typeof gw.amountMajor === "number"
          ? gw.amountMajor
          : Number(intent.amount_major),
      charge_id: chargeId,
      authorization_code:
        typeof gw.authorizationCode === "string" ? gw.authorizationCode : null,
      card_brand: typeof gw.cardBrand === "string" ? gw.cardBrand : null,
      card_last4: typeof gw.cardLast4 === "string" ? gw.cardLast4 : null,
      payment_subtype:
        typeof gw.paymentSubtype === "string" ? gw.paymentSubtype : null,
      raw_metadata: {
        ...(gw.rawMetadata && typeof gw.rawMetadata === "object"
          ? (gw.rawMetadata as Record<string, unknown>)
          : {}),
        idempotencyKey: intent.idempotency_key,
        paymentIntentId: intent.id,
      },
    };

    const materialized = await materializeOrderInTransaction(tx, {
      snapshot,
      preverified_payment: preverifiedPayment,
      prevalidated_coupon: snapshot.prevalidated_coupon || null,
    });

    await tx.paymentIntent.update({
      where: { id: intent.id },
      data: {
        status: "succeeded",
        order_id: materialized.order.id,
        locked_until: null,
        last_error: null,
      },
    });

    return { alreadyFinalized: false as const, materialized };
  }, TX_OPTIONS);

  if (txOutcome.alreadyFinalized) {
    const existingOrder = await findOrderById(txOutcome.orderId);
    if (!existingOrder) {
      throw new Error("La orden confirmada ya existe pero no pudo cargarse.");
    }
    return { order: existingOrder, alreadyFinalized: true };
  }

  await runPostOrderSideEffects(txOutcome.materialized);
  return { order: txOutcome.materialized.order, alreadyFinalized: false };
}

/**
 * Registra primero la aprobación externa en `payment_intents`, luego crea la orden
 * atómicamente y ejecuta compensación (reembolso automático o alerta) si la BD fallara.
 */
export async function recordGatewayApprovalAndFinalize(
  intentId: string,
  adapter: PaymentProviderAdapter,
  chargeResult: ChargePaymentResult,
): Promise<FinalizeGatewayOutcome> {
  const chargeId = chargeResult.providerChargeId || "";

  await prisma.paymentIntent.updateMany({
    where: {
      id: intentId,
      order_id: null,
      status: { notIn: ["succeeded", "refunded", "expired"] },
    },
    data: {
      status: "authorized_pending_order",
      provider_charge_id: chargeId,
      gateway_response: chargeResult as any,
      locked_until: new Date(Date.now() + LOCK_LEASE_MS),
    },
  });

  try {
    const { order, alreadyFinalized } = await finalizePaymentIntentOrder(intentId);
    return {
      outcome: "succeeded",
      order,
      idempotentReplay: alreadyFinalized,
    };
  } catch (orderErr: any) {
    const errMsg = orderErr?.message || "Order creation failed after charge";
    console.error(
      "[CRITICAL PAYMENT SAGA] Gateway charge approved but order finalization failed:",
      {
        intentId,
        provider: adapter.id,
        chargeId,
        error: errMsg,
      },
    );

    if (adapter.refund && chargeId) {
      const refundResult = await adapter.refund({
        providerChargeId: chargeId,
        amountMinor: chargeResult.amountMinor,
        currency: chargeResult.currency,
        reason: "order_creation_failed",
        metadata: {
          payment_intent_id: intentId,
        },
      });

      if (refundResult.success) {
        await prisma.$transaction(async (tx) => {
          const rows = await tx.$queryRaw<
            Array<{
              id: string;
              coupon_code: string | null;
              coupon_reserved: boolean;
            }>
          >`
            SELECT id, coupon_code, coupon_reserved
            FROM payment_intents
            WHERE id = ${intentId}::uuid
            FOR UPDATE
          `;
          const intent = rows[0];
          if (!intent) return;
          if (intent.coupon_reserved && intent.coupon_code) {
            await releaseCouponUsageTx(tx, intent.coupon_code);
          }
          await tx.paymentIntent.update({
            where: { id: intent.id },
            data: {
              status: "refunded",
              coupon_reserved: false,
              locked_until: null,
              last_error: errMsg.slice(0, 500),
              gateway_response: {
                ...(chargeResult as any),
                refund: refundResult,
              },
            },
          });
        }, TX_OPTIONS);

        return {
          outcome: "auto_refunded",
          refundId: refundResult.providerRefundId || null,
          error: errMsg,
        };
      }
    }

    const updated = await prisma.paymentIntent.update({
      where: { id: intentId },
      data: {
        status: "needs_reconciliation",
        locked_until: null,
        last_error: errMsg.slice(0, 500),
      },
      select: {
        order_snapshot: true,
        amount_major: true,
        currency: true,
      },
    });

    const snap = updated.order_snapshot as Partial<PreparedOrderSnapshot> | null;
    const adminEmails =
      Array.isArray(snap?.admin_emails) && snap.admin_emails.length > 0
        ? snap.admin_emails
        : ["apolenaperu@gmail.com"];

    await enqueueEmail({
      to_email: adminEmails[0],
      cc: adminEmails.slice(1),
      subject: `[URGENTE · RECONCILIACION DE PAGO] ${adapter.id.toUpperCase()} Cargo ${chargeId}`,
      template: "order_created_admin",
      data: {
        order_code: `RECONCILIAR-${chargeId}`,
        tracking_id: intentId,
        buyer_name: snap?.shipping?.name || "Comprador",
        buyer_phone: snap?.shipping?.phone || "-",
        buyer_email: snap?.shipping?.email || "-",
        shipping_address: `Cargo aprobado (${updated.currency} ${Number(updated.amount_major).toFixed(2)}) sin orden registrada. Error: ${errMsg}`,
        payment_method: adapter.id,
        operation_number: chargeId,
        advance_amount: Number(updated.amount_major),
        remaining_amount: 0,
        app_url: snap?.app_url || "https://apolena.shop",
        admin_url: `${snap?.app_url || "https://apolena.shop"}/dashboard`,
      },
    }).catch(() => null);

    return {
      outcome: "needs_reconciliation",
      chargeId,
      error: errMsg,
    };
  }
}

/**
 * Transiciona atómicamente (FOR UPDATE) un PaymentIntent desde webhook verificado
 * hacia `authorized_pending_order` (sin sobrescribir `succeeded`/`refunded`/`expired`)
 * y finaliza la orden inmediatamente si aún no existía.
 */
export async function authorizeIntentFromWebhookAndFinalize(
  intentId: string,
  chargeData: {
    providerChargeId: string;
    authorizationCode?: string | null;
    cardBrand?: string | null;
    cardLast4?: string | null;
    paymentSubtype?: string | null;
    amountMajor?: number | null;
    currency?: string | null;
    eventType?: string | null;
    rawMetadata?: Record<string, unknown>;
  },
): Promise<{ orderId: string | null }> {
  const txGate = await prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<
      Array<{
        id: string;
        status: string;
        order_id: string | null;
        currency: string;
        amount_major: unknown;
        gateway_response: unknown;
      }>
    >`
      SELECT id, status, order_id, currency, amount_major, gateway_response
      FROM payment_intents
      WHERE id = ${intentId}::uuid
      FOR UPDATE
    `;
    const intent = locked[0];
    if (!intent) {
      return { shouldFinalize: false as const, orderId: null };
    }
    if (
      intent.order_id ||
      intent.status === "succeeded" ||
      intent.status === "refunded" ||
      intent.status === "expired"
    ) {
      return { shouldFinalize: false as const, orderId: intent.order_id };
    }

    const prevGw =
      intent.gateway_response && typeof intent.gateway_response === "object"
        ? (intent.gateway_response as Record<string, unknown>)
        : {};

    await tx.paymentIntent.update({
      where: { id: intent.id },
      data: {
        status: "authorized_pending_order",
        provider_charge_id: chargeData.providerChargeId,
        gateway_response: {
          ...prevGw,
          providerChargeId: chargeData.providerChargeId,
          authorizationCode:
            chargeData.authorizationCode ?? prevGw.authorizationCode ?? null,
          cardBrand: chargeData.cardBrand ?? prevGw.cardBrand ?? null,
          cardLast4: chargeData.cardLast4 ?? prevGw.cardLast4 ?? null,
          paymentSubtype:
            chargeData.paymentSubtype ?? prevGw.paymentSubtype ?? null,
          amountMajor:
            chargeData.amountMajor ??
            prevGw.amountMajor ??
            Number(intent.amount_major),
          currency:
            chargeData.currency || (prevGw.currency as string) || intent.currency,
          recoveredViaWebhook: chargeData.eventType || true,
          ...(chargeData.rawMetadata
            ? { webhookVerifiedMeta: chargeData.rawMetadata }
            : {}),
        } as any,
      },
    });

    return { shouldFinalize: true as const, orderId: null };
  }, TX_OPTIONS);

  if (!txGate.shouldFinalize) {
    return { orderId: txGate.orderId };
  }

  const finalized = await finalizePaymentIntentOrder(intentId);
  return { orderId: finalized.order.id };
}

/**
 * Marca atómicamente (FOR UPDATE) un PaymentIntent como `refunded` desde webhook,
 * liberando el cupón una sola vez aunque lleguen múltiples webhooks concurrentes,
 * sincronizando la orden (y sus paquetes/ítems a `cancelled` si aún no fue entregada)
 * y notificando en tiempo real al dashboard administrativo.
 */
export async function markIntentRefundedFromWebhook(
  intentId: string,
  eventType: string,
): Promise<boolean> {
  const result = await prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<
      Array<{
        id: string;
        status: string;
        order_id: string | null;
        coupon_code: string | null;
        coupon_reserved: boolean;
      }>
    >`
      SELECT id, status, order_id, coupon_code, coupon_reserved
      FROM payment_intents
      WHERE id = ${intentId}::uuid
      FOR UPDATE
    `;
    const row = locked[0];
    if (!row || row.status === "refunded") {
      return { refunded: false as const, orderId: null, orderCode: null };
    }

    if (row.coupon_reserved && row.coupon_code) {
      await releaseCouponUsageTx(tx, row.coupon_code);
    }

    await tx.paymentIntent.update({
      where: { id: row.id },
      data: {
        status: "refunded",
        coupon_reserved: false,
        locked_until: null,
        last_error: `Refund webhook: ${eventType || "refunded"}`.slice(0, 500),
      },
    });

    let orderCode: string | null = null;

    if (row.order_id) {
      await tx.paymentTransaction.updateMany({
        where: { order_id: row.order_id },
        data: { status: "refunded" },
      });

      const existingOrder = await tx.order.findUnique({
        where: { id: row.order_id },
        select: { id: true, order_code: true, status: true },
      });
      orderCode = existingOrder?.order_code || null;

      const shouldCancelLifecycle = existingOrder
        ? existingOrder.status !== "delivered" &&
          existingOrder.status !== "completed" &&
          existingOrder.status !== "cancelled"
        : true;

      await tx.order.update({
        where: { id: row.order_id },
        data: {
          payment_status: "refunded",
          ...(shouldCancelLifecycle ? { status: "cancelled" } : {}),
        },
      });

      if (shouldCancelLifecycle) {
        await tx.orderPackage.updateMany({
          where: { order_id: row.order_id },
          data: { status: "cancelled" },
        });
        await tx.orderItem.updateMany({
          where: { package: { order_id: row.order_id } },
          data: { status: "cancelled" },
        });
      }
    }

    return {
      refunded: true as const,
      orderId: row.order_id,
      orderCode,
    };
  }, TX_OPTIONS);

  if (result.refunded && result.orderId) {
    await broadcastAdminOrderEvent({
      action: "updated",
      orderId: result.orderId,
      orderCode: result.orderCode || undefined,
    });
  }

  return result.refunded;
}

/**
 * Reconcilia intentos pendientes tras cortes de red/serverless y expira intentos abandonados
 * liberando los cupos de cupones reservados.
 */
export async function reconcilePaymentIntents(): Promise<ReconciliationSummary> {
  if (!isDatabaseConfigured()) {
    return {
      finalizedCount: 0,
      expiredCount: 0,
      releasedCouponsCount: 0,
      needsReconciliationCount: 0,
      errors: [],
    };
  }

  const now = new Date();
  const staleAuthorizedCutoff = new Date(now.getTime() - STALE_AUTHORIZED_AGE_MS);
  const staleProcessingCutoff = new Date(now.getTime() - STALE_PROCESSING_GRACE_MS);

  let finalizedCount = 0;
  let expiredCount = 0;
  let releasedCouponsCount = 0;
  const errors: string[] = [];

  // 1. Auto-recuperar pagos aprobados cuya orden no alcanzó a cerrarse
  const pendingFinalization = await prisma.paymentIntent.findMany({
    where: {
      status: "authorized_pending_order",
      updated_at: { lt: staleAuthorizedCutoff },
    },
    orderBy: { updated_at: "asc" },
    take: 25,
    select: { id: true },
  });

  for (const row of pendingFinalization) {
    try {
      const res = await finalizePaymentIntentOrder(row.id);
      if (!res.alreadyFinalized) {
        finalizedCount += 1;
      }
    } catch (err: any) {
      errors.push(`finalize(${row.id}): ${err?.message || "unknown error"}`);
    }
  }

  // 2. Expirar intentos abandonados y liberar sus cupones reservados
  const staleCandidates = await prisma.paymentIntent.findMany({
    where: {
      OR: [
        {
          status: { in: ["created", "requires_action"] },
          expires_at: { lt: now },
        },
        {
          status: "processing",
          locked_until: { lt: staleProcessingCutoff },
        },
      ],
    },
    orderBy: { created_at: "asc" },
    take: 50,
    select: { id: true },
  });

  for (const candidate of staleCandidates) {
    try {
      const outcome = await prisma.$transaction(async (tx) => {
        const locked = await tx.$queryRaw<
          Array<{
            id: string;
            status: string;
            coupon_code: string | null;
            coupon_reserved: boolean;
            locked_until: Date | null;
            expires_at: Date;
          }>
        >`
          SELECT id, status, coupon_code, coupon_reserved, locked_until, expires_at
          FROM payment_intents
          WHERE id = ${candidate.id}::uuid
          FOR UPDATE
        `;
        const intent = locked[0];
        if (!intent) return { expired: false, released: false };
        if (
          intent.status === "succeeded" ||
          intent.status === "authorized_pending_order" ||
          intent.status === "refunded" ||
          intent.status === "needs_reconciliation" ||
          intent.status === "expired"
        ) {
          return { expired: false, released: false };
        }

        let released = false;
        if (intent.coupon_reserved && intent.coupon_code) {
          released = await releaseCouponUsageTx(tx, intent.coupon_code);
        }

        await tx.paymentIntent.update({
          where: { id: intent.id },
          data: {
            status: "expired",
            coupon_reserved: false,
            locked_until: null,
            last_error:
              intent.status === "processing"
                ? "Expirado por tiempo máximo de procesamiento excedido"
                : "Expirado por falta de confirmación dentro de la ventana límite",
          },
        });

        return { expired: true, released };
      }, TX_OPTIONS);

      if (outcome.expired) expiredCount += 1;
      if (outcome.released) releasedCouponsCount += 1;
    } catch (err: any) {
      errors.push(`expire(${candidate.id}): ${err?.message || "unknown error"}`);
    }
  }

  const needsReconciliationCount = await prisma.paymentIntent.count({
    where: { status: "needs_reconciliation" },
  });

  return {
    finalizedCount,
    expiredCount,
    releasedCouponsCount,
    needsReconciliationCount,
    errors,
  };
}
