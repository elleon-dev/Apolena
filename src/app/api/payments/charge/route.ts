import { NextResponse } from "next/server";
import { z } from "zod";
import { getRequestOrigin } from "@/lib/app-url";
import { prisma, isDatabaseConfigured } from "@/lib/prisma";
import {
  createOrderWithSplitPayment,
  findOrderById,
  getAuthoritativeSessionUser,
  OrderValidationError,
  prepareOrderAssetsBeforePayment,
  type CreateOrderItemInput,
  type PreparedOrderSnapshot,
} from "@/lib/db-service";
import {
  enrichOrderItemsWithMasterArt,
  sanitizeOrderArtworkForBuyer,
  sendOrderPurchaseMetaCapi,
} from "@/lib/order-creation-helpers";
import {
  computeAuthoritativeCheckoutQuote,
  type AuthoritativeQuoteResult,
} from "@/lib/payments/authoritative-quote";
import { DEFAULT_CURRENCY, normalizeCurrency } from "@/lib/payments/currencies";
import {
  acquireChargeLock,
  findExistingOrderByIdempotencyKey,
  releaseChargeLock,
} from "@/lib/payments/idempotency";
import {
  acquireOrResumePaymentIntent,
  finalizePaymentIntentOrder,
  markIntentFailedAndReleaseCoupon,
  markIntentRequiresAction,
  recordGatewayApprovalAndFinalize,
} from "@/lib/payments/payment-orchestrator";
import { getPaymentProvider } from "@/lib/payments/registry";

export const dynamic = "force-dynamic";

const chargeSchema = z.object({
  provider: z.string().trim().min(2).max(40),
  currency: z.string().trim().max(8).optional(),
  idempotencyKey: z
    .string()
    .trim()
    .uuid("Identificador de transacción inválido."),
  tokenId: z.string().trim().min(4).max(200).optional(),
  deviceFingerprintId: z.string().trim().max(120).nullable().optional(),
  installments: z.number().int().min(0).max(48).optional(),
  authentication3DS: z
    .object({
      eci: z.string().trim().min(1),
      xid: z.string().trim().default(""),
      cavv: z.string().trim().min(1),
      protocolVersion: z.string().trim().default("2.1.0"),
      directoryServerTransactionId: z.string().trim().optional(),
    })
    .nullable()
    .optional(),
  coupon_code: z.string().trim().max(40).nullable().optional(),
  notes: z.string().trim().max(500).nullable().optional(),
  items: z
    .array(
      z.object({
        product_id: z.string().trim().optional().nullable(),
        generation_job_id: z.string().trim().nullable().optional(),
        selected_variant_id: z.string().trim().nullable().optional(),
        pet_photo_url: z.string().nullable().optional(),
        generated_art_url: z.string().nullable().optional(),
        quantity: z.number().int().min(1).max(20).optional(),
        unit_price: z.number().optional(),
        customizations: z.record(z.string(), z.unknown()).optional(),
      }),
    )
    .min(1, "Tu carrito está vacío."),
  shipping: z.object({
    name: z.string().trim().min(2, "Nombre completo requerido."),
    phone: z.string().trim().min(6, "Teléfono válido requerido."),
    email: z.string().trim().email("Correo electrónico inválido."),
    address: z.string().trim().min(4, "Dirección de entrega requerida."),
    department: z.string().trim().min(2, "Departamento requerido."),
    province: z.string().trim().optional(),
    district: z.string().trim().min(2, "Distrito requerido."),
    reference: z.string().trim().nullable().optional(),
    document_type: z.string().trim().optional(),
    document_number: z.string().trim().nullable().optional(),
    latitude: z.number().nullable().optional(),
    longitude: z.number().nullable().optional(),
    map_url: z.string().nullable().optional(),
  }),
  invoice: z
    .object({
      type: z.enum(["boleta", "factura"]).optional(),
      doc_type: z.string().trim().optional(),
      number: z.string().trim().nullable().optional(),
      legal_name: z.string().trim().nullable().optional(),
      tax_address: z.string().trim().nullable().optional(),
    })
    .optional(),
});

function splitFullName(fullName: string): { firstName: string; lastName: string } {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstName: "Cliente", lastName: "Apolena" };
  if (parts.length === 1) return { firstName: parts[0], lastName: "Apolena" };
  return {
    firstName: parts[0],
    lastName: parts.slice(1).join(" "),
  };
}

export async function POST(request: Request) {
  let memoryLockBuyerId: string | null = null;
  let memoryLockAcquired = false;
  let memoryLockIdempotencyKey: string | null = null;
  let activeIntentId: string | null = null;
  let gatewayApproved = false;

  try {
    const sessionUser = await getAuthoritativeSessionUser(request);
    const buyerId: string | null = sessionUser ? sessionUser.id : null;
    const isGuestOrder = !sessionUser;

    const body = await request.json().catch(() => null);
    const parsed = chargeSchema.safeParse(body);
    if (!parsed.success) {
      const firstMsg =
        parsed.error.issues[0]?.message ||
        "Verifica los datos de envío y pago antes de continuar.";
      return NextResponse.json(
        {
          status: "failed",
          error: firstMsg,
          userMessage: firstMsg,
          declineCode: "validation_error",
          retryable: true,
        },
        { status: 400 },
      );
    }

    const payload = parsed.data;
    const isAdmin =
      sessionUser?.role === "admin" || sessionUser?.role === "super_admin";
    const useDbSaga = isDatabaseConfigured();

    // 1. Verificación rápida de idempotencia en BD
    const alreadyCreated = await findExistingOrderByIdempotencyKey(
      buyerId,
      payload.idempotencyKey,
    );
    if (alreadyCreated) {
      return NextResponse.json({
        status: "succeeded",
        order: sanitizeOrderArtworkForBuyer(alreadyCreated, isAdmin),
        isGuestOrder,
        trackingId: alreadyCreated.tracking_id,
        metaEventId: null,
        idempotentReplay: true,
      });
    }

    // 2. Resolver adaptador de pasarela
    const adapter = getPaymentProvider(payload.provider);
    if (!adapter) {
      return NextResponse.json(
        {
          status: "failed",
          provider: payload.provider,
          userMessage: "El proveedor de pago seleccionado no existe o no está soportado.",
          declineCode: "unknown_provider",
          retryable: false,
        },
        { status: 400 },
      );
    }

    // 3. Reanudar snapshot congelado en reintentos 3DS (`requires_action`) SIN re-validar maxUses del cupón ya reservado,
    //    o calcular cotización autoritativa fresca desde PostgreSQL en el 1er intento.
    let quote: AuthoritativeQuoteResult;
    let enrichedItems: CreateOrderItemInput[];
    let preparedSnapshot: PreparedOrderSnapshot;

    const pending3DS =
      useDbSaga && payload.authentication3DS
        ? await prisma.paymentIntent
            .findUnique({
              where: { idempotency_key: payload.idempotencyKey },
              select: {
                buyer_id: true,
                status: true,
                currency: true,
                amount_major: true,
                amount_minor: true,
                total_pen: true,
                shipping_cost_pen: true,
                discount_amount_pen: true,
                coupon_code: true,
                order_snapshot: true,
              },
            })
            .catch(() => null)
        : null;

    if (
      pending3DS &&
      pending3DS.buyer_id === buyerId &&
      pending3DS.status === "requires_action" &&
      pending3DS.order_snapshot &&
      typeof pending3DS.order_snapshot === "object" &&
      Array.isArray((pending3DS.order_snapshot as any).items) &&
      (pending3DS.order_snapshot as any).items.length > 0
    ) {
      preparedSnapshot =
        pending3DS.order_snapshot as unknown as PreparedOrderSnapshot;
      enrichedItems = preparedSnapshot.items.map((it) => ({
        product_id: it.product_id,
        generation_job_id: it.generation_job_id,
        pet_photo_url: it.pet_photo_url,
        generated_art_url: it.generated_art_url,
        quantity: it.quantity,
        unit_price: it.unit_price,
        customizations: it.customizations,
      }));
      const frozenTotalPen = Number(pending3DS.total_pen);
      const frozenShippingPen = Number(pending3DS.shipping_cost_pen);
      const frozenDiscountPen = Number(pending3DS.discount_amount_pen);
      const frozenSubtotalPen = Number(
        preparedSnapshot.items
          .reduce((sum, it) => sum + Number(it.subtotal || 0), 0)
          .toFixed(2),
      );
      quote = {
        currency: normalizeCurrency(pending3DS.currency, DEFAULT_CURRENCY),
        subtotalPen: frozenSubtotalPen,
        discountAmountPen: frozenDiscountPen,
        shippingCostPen: frozenShippingPen,
        totalPen: frozenTotalPen,
        totalInCurrency: Number(pending3DS.amount_major),
        amountMinor: pending3DS.amount_minor,
        isCourtesyOrder: frozenTotalPen <= 0 && frozenDiscountPen > 0,
        appliedCouponCode: pending3DS.coupon_code || null,
        itemsSummary: preparedSnapshot.items.map((it, index) => {
          const cust = (it.customizations || {}) as Record<string, any>;
          return {
            index,
            productId: it.product_id,
            productType: it.product_type,
            quantity: it.quantity,
            unitPricePen: it.unit_price,
            originalSizePricePen: Number(
              cust.original_size_price_pen ?? it.unit_price,
            ),
            catalogDiscountPen: Number(cust.catalog_discount_pen ?? 0),
            catalogDiscountLabel:
              typeof cust.catalog_discount_label === "string"
                ? cust.catalog_discount_label
                : null,
            allowCouponStacking: cust.allow_coupon_stacking !== false,
            framePricePen: Number(cust.frame_price_pen ?? 0),
            finishPricePen: Number(cust.finish_price_pen ?? 0),
            subtotalPen: it.subtotal,
          };
        }),
        quoteToken: "",
      };
    } else {
      quote = await computeAuthoritativeCheckoutQuote({
        items: payload.items,
        department: payload.shipping.department,
        couponCode: payload.coupon_code || null,
        currency: payload.currency || DEFAULT_CURRENCY,
      });

      if (quote.isCourtesyOrder || quote.totalPen <= 0) {
        return NextResponse.json(
          {
            status: "failed",
            provider: adapter.id,
            userMessage:
              "Tu cupón cubre el 100% del pedido (S/ 0.00). Confirma como orden de cortesía sin usar la pasarela.",
            declineCode: "courtesy_order",
            retryable: false,
          },
          { status: 400 },
        );
      }

      // 4. Preparar activos en Supabase Storage ANTES de adquirir lock/cobrar
      const itemsWithServerPrices = payload.items.map((rawItem, idx) => {
        const qItem = quote.itemsSummary[idx];
        return {
          ...rawItem,
          unit_price: qItem?.unitPricePen ?? rawItem.unit_price,
          customizations: qItem
            ? {
                ...(rawItem.customizations || {}),
                original_size_price_pen: qItem.originalSizePricePen,
                catalog_discount_pen: qItem.catalogDiscountPen,
                catalog_discount_label: qItem.catalogDiscountLabel,
                allow_coupon_stacking: qItem.allowCouponStacking,
                frame_price_pen: qItem.framePricePen,
                finish_price_pen: qItem.finishPricePen,
              }
            : rawItem.customizations,
        };
      });

      enrichedItems = await enrichOrderItemsWithMasterArt(itemsWithServerPrices);
      const firstNew = enrichedItems[0];
      preparedSnapshot = await prepareOrderAssetsBeforePayment({
        buyer_id: buyerId,
        product_id: firstNew.product_id,
        app_url: getRequestOrigin(request),
        generation_job_id: firstNew.generation_job_id,
        pet_photo_url: firstNew.pet_photo_url,
        generated_art_url: firstNew.generated_art_url,
        quantity: firstNew.quantity,
        unit_price: firstNew.unit_price,
        items: enrichedItems,
        shipping_cost: quote.shippingCostPen,
        payment_method: adapter.id,
        operation_number: null,
        proof_image_url: null,
        coupon_code: quote.appliedCouponCode,
        notes: payload.notes || null,
        customizations: firstNew.customizations,
        shipping: {
          name: payload.shipping.name,
          phone: payload.shipping.phone,
          email: payload.shipping.email,
          address: payload.shipping.address,
          department: payload.shipping.department || "Lima",
          province: payload.shipping.province || "Lima",
          district: payload.shipping.district,
          reference: payload.shipping.reference || "",
          document_type: payload.shipping.document_type || "DNI",
          document_number: payload.shipping.document_number || "",
          latitude:
            typeof payload.shipping.latitude === "number"
              ? payload.shipping.latitude
              : null,
          longitude:
            typeof payload.shipping.longitude === "number"
              ? payload.shipping.longitude
              : null,
          map_url: payload.shipping.map_url || null,
        },
        invoice: {
          type: payload.invoice?.type === "factura" ? "factura" : "boleta",
          doc_type: payload.invoice?.type === "factura" ? "RUC" : "DNI",
          number:
            payload.invoice?.number || payload.shipping.document_number || "",
          legal_name: payload.invoice?.legal_name || payload.shipping.name,
          tax_address: payload.invoice?.tax_address || payload.shipping.address,
        },
      });
    }
    const firstEnriched = enrichedItems[0];

    // 5. Adquirir lock distribuido (payment_intents) y reservar cupón atómicamente en PostgreSQL
    if (useDbSaga) {
      let acquired;
      try {
        acquired = await acquireOrResumePaymentIntent({
          buyerId,
          provider: adapter.id,
          idempotencyKey: payload.idempotencyKey,
          quote,
          preparedSnapshot,
        });
      } catch (intentErr: any) {
        return NextResponse.json(
          {
            status: "failed",
            provider: adapter.id,
            code: "coupon_or_intent_error",
            userMessage:
              intentErr?.message ||
              "No pudimos validar tu cupón o iniciar el intento de pago.",
            retryable: true,
          },
          { status: 400 },
        );
      }

      if (acquired.state === "already_succeeded") {
        const existingOrder = await findOrderById(acquired.orderId);
        if (existingOrder) {
          return NextResponse.json({
            status: "succeeded",
            order: sanitizeOrderArtworkForBuyer(existingOrder, isAdmin),
            isGuestOrder,
            trackingId: existingOrder.tracking_id,
            metaEventId: null,
            idempotentReplay: true,
          });
        }
      }

      if (acquired.state === "in_progress") {
        return NextResponse.json(
          {
            status: "failed",
            error: "Ya hay un cobro en proceso para esta orden. Espera unos segundos.",
            userMessage:
              "Estamos terminando de procesar tu pago anterior. No cierres esta ventana.",
            declineCode: "charge_in_progress",
            retryable: false,
          },
          { status: 409 },
        );
      }

      if (acquired.state === "needs_reconciliation") {
        return NextResponse.json(
          {
            status: "failed",
            provider: adapter.id,
            code: "post_payment_order_error",
            chargeId: acquired.chargeId,
            userMessage: `Tu pago anterior ya fue procesado (Referencia: ${acquired.chargeId || acquired.intentId}). Escríbenos por WhatsApp para finalizar tu pedido sin cobrarte dos veces.`,
            retryable: false,
          },
          { status: 409 },
        );
      }

      if (acquired.state === "needs_finalization") {
        const recovered = await finalizePaymentIntentOrder(acquired.intentId);
        const metaEventId = recovered.alreadyFinalized
          ? null
          : await sendOrderPurchaseMetaCapi({
              request,
              createdOrder: recovered.order,
              enrichedItems,
              shipping: {
                email: payload.shipping.email,
                phone: payload.shipping.phone,
                name: payload.shipping.name,
                district: payload.shipping.district,
                department: payload.shipping.department,
              },
              buyerId,
              currency: quote.currency,
            });
        return NextResponse.json({
          status: "succeeded",
          order: sanitizeOrderArtworkForBuyer(recovered.order, isAdmin),
          isGuestOrder,
          trackingId: recovered.order.tracking_id,
          metaEventId,
          idempotentReplay: recovered.alreadyFinalized,
        });
      }

      activeIntentId = acquired.intentId;
    } else {
      if (!acquireChargeLock(buyerId, payload.idempotencyKey)) {
        return NextResponse.json(
          {
            status: "failed",
            error: "Ya hay un cobro en proceso para esta orden.",
            userMessage:
              "Estamos terminando de procesar tu pago anterior. No cierres esta ventana.",
            declineCode: "charge_in_progress",
            retryable: false,
          },
          { status: 409 },
        );
      }
      memoryLockBuyerId = buyerId;
      memoryLockAcquired = true;
      memoryLockIdempotencyKey = payload.idempotencyKey;
    }

    // 6. Ejecutar cobro en el proveedor enviando paymentIntentId en metadata
    const { firstName, lastName } = splitFullName(payload.shipping.name);
    const totalQty = quote.itemsSummary.reduce((sum, it) => sum + it.quantity, 0);
    const chargeResult = await adapter.charge({
      provider: adapter.id,
      paymentIntentId: activeIntentId || undefined,
      currency: quote.currency,
      amountMajor: quote.totalInCurrency,
      amountMinor: quote.amountMinor,
      idempotencyKey: payload.idempotencyKey,
      buyerId,
      description: `Apolena - ${totalQty} ${totalQty === 1 ? "Cuadro Personalizado" : "Cuadros Personalizados"}`,
      tokenId: payload.tokenId,
      installments: payload.installments,
      authentication3DS: payload.authentication3DS || null,
      antifraud: {
        firstName,
        lastName,
        email: payload.shipping.email,
        phone: payload.shipping.phone,
        address: payload.shipping.address,
        city: payload.shipping.district || payload.shipping.department,
        countryCode: "PE",
        deviceFingerprintId: payload.deviceFingerprintId || null,
      },
      metadata: {
        items_count: totalQty,
        coupon_code: quote.appliedCouponCode,
        buyer_email: payload.shipping.email,
      },
    });

    // 6A. Desafío 3D Secure / acción requerida: mantener cupón reservado y liberar lock
    if (
      chargeResult.status === "requires_3ds" ||
      chargeResult.status === "pending_action"
    ) {
      if (activeIntentId) {
        await markIntentRequiresAction(activeIntentId, {
          gatewayResponse: chargeResult as unknown as Record<string, unknown>,
        });
      }

      return NextResponse.json({
        status: chargeResult.status,
        provider: adapter.id,
        userMessage: chargeResult.userMessage,
        redirectUrl: chargeResult.redirectUrl || null,
      });
    }

    // 6B. Rechazo o error del banco/pasarela: liberar cupón reservado y NO crear orden
    if (chargeResult.status !== "succeeded" || !chargeResult.providerChargeId) {
      if (activeIntentId) {
        await markIntentFailedAndReleaseCoupon(activeIntentId, {
          error:
            chargeResult.merchantMessage ||
            chargeResult.userMessage ||
            "payment_declined",
          gatewayResponse: chargeResult as unknown as Record<string, unknown>,
        });
      }

      return NextResponse.json(
        {
          status: "failed",
          provider: adapter.id,
          code: chargeResult.declineCode || "payment_declined",
          userMessage: chargeResult.userMessage,
          merchantMessage: chargeResult.merchantMessage || null,
          retryable: chargeResult.retryable,
        },
        { status: 402 },
      );
    }

    gatewayApproved = true;

    // 7. Cobro confirmado: registrar autorización + materializar orden atómicamente (+ Outbox + compensación Saga)
    let createdOrder;
    if (useDbSaga && activeIntentId) {
      const finalized = await recordGatewayApprovalAndFinalize(
        activeIntentId,
        adapter,
        chargeResult,
      );

      if (finalized.outcome === "auto_refunded") {
        return NextResponse.json(
          {
            status: "failed",
            provider: adapter.id,
            code: "order_error_auto_refunded",
            refundId: finalized.refundId,
            userMessage:
              "Hubo un inconveniente técnico al registrar tu pedido y revertimos automáticamente el cobro a tu tarjeta. Puedes intentar nuevamente.",
            retryable: true,
          },
          { status: 500 },
        );
      }

      if (finalized.outcome === "needs_reconciliation") {
        return NextResponse.json(
          {
            status: "failed",
            provider: adapter.id,
            code: "post_payment_order_error",
            chargeId: finalized.chargeId,
            userMessage: `Tu pago fue aprobado (Referencia: ${finalized.chargeId}), pero hubo un inconveniente al registrar el pedido. Escríbenos por WhatsApp con esta referencia y lo resolvemos de inmediato.`,
            retryable: false,
          },
          { status: 500 },
        );
      }

      createdOrder = finalized.order;
    } else {
      createdOrder = await createOrderWithSplitPayment({
        buyer_id: buyerId,
        product_id: firstEnriched.product_id,
        app_url: getRequestOrigin(request),
        generation_job_id: firstEnriched.generation_job_id,
        pet_photo_url: firstEnriched.pet_photo_url,
        generated_art_url: firstEnriched.generated_art_url,
        quantity: firstEnriched.quantity,
        unit_price: firstEnriched.unit_price,
        items: enrichedItems,
        shipping_cost: quote.shippingCostPen,
        payment_method: adapter.id,
        operation_number: chargeResult.providerChargeId,
        proof_image_url: null,
        preverified_payment: {
          provider: adapter.id,
          currency: chargeResult.currency,
          amount: chargeResult.amountMajor,
          charge_id: chargeResult.providerChargeId,
          authorization_code: chargeResult.authorizationCode || null,
          card_brand: chargeResult.cardBrand || null,
          card_last4: chargeResult.cardLast4 || null,
          payment_subtype: chargeResult.paymentSubtype || null,
          raw_metadata: {
            ...(chargeResult.rawMetadata || {}),
            idempotencyKey: payload.idempotencyKey,
          },
        },
        coupon_code: quote.appliedCouponCode,
        notes: payload.notes || null,
        customizations: firstEnriched.customizations,
        shipping: preparedSnapshot.shipping,
        invoice: preparedSnapshot.invoice,
      });
    }

    const metaEventId = await sendOrderPurchaseMetaCapi({
      request,
      createdOrder,
      enrichedItems,
      shipping: {
        email: payload.shipping.email,
        phone: payload.shipping.phone,
        name: payload.shipping.name,
        district: payload.shipping.district,
        department: payload.shipping.department,
      },
      buyerId,
      currency: chargeResult.currency,
    });

    return NextResponse.json({
      status: "succeeded",
      order: sanitizeOrderArtworkForBuyer(createdOrder, isAdmin),
      isGuestOrder,
      trackingId: createdOrder.tracking_id,
      metaEventId,
      payment: {
        provider: adapter.id,
        chargeId: chargeResult.providerChargeId,
        authorizationCode: chargeResult.authorizationCode || null,
        cardBrand: chargeResult.cardBrand || null,
        cardLast4: chargeResult.cardLast4 || null,
        paymentSubtype: chargeResult.paymentSubtype || null,
        currency: chargeResult.currency,
        amount: chargeResult.amountMajor,
      },
    });
  } catch (err: any) {
    console.error("[api/payments/charge POST] Error:", err);
    if (activeIntentId && !gatewayApproved) {
      await markIntentFailedAndReleaseCoupon(activeIntentId, {
        error: err?.message || "unexpected_error_before_charge",
      }).catch(() => null);
    }
    if (err instanceof OrderValidationError) {
      return NextResponse.json(
        {
          status: "failed",
          code: err.code,
          error: err.message,
          userMessage: err.message,
          retryable: true,
        },
        { status: err.status },
      );
    }
    return NextResponse.json(
      {
        status: "failed",
        userMessage:
          err?.message || "No pudimos procesar tu pago. Intenta nuevamente.",
        declineCode: "internal_error",
        retryable: true,
      },
      { status: 500 },
    );
  } finally {
    if (memoryLockAcquired && memoryLockIdempotencyKey) {
      releaseChargeLock(memoryLockBuyerId, memoryLockIdempotencyKey);
    }
  }
}
