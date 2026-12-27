import { NextResponse } from "next/server";
import { z } from "zod";
import { isAdminRole } from "@/lib/auth";
import { isDatabaseConfigured, prisma } from "@/lib/prisma";
import { reserveCouponUsageTx } from "@/lib/coupons";
import { resolveBestDiscountOrder } from "@/lib/pricing-discounts";
import {
  getAuthoritativeSessionUser,
  materializeOrderInTransaction,
  OrderValidationError,
  prepareOrderAssetsBeforePayment,
  runPostOrderSideEffects,
  type ManualPaymentPartInput,
  type PaymentMethod,
} from "@/lib/db-service";
import {
  enrichOrderItemsWithMasterArt,
  sendOrderPurchaseMetaCapi,
} from "@/lib/order-creation-helpers";
import { getRequestOrigin } from "@/lib/app-url";
import {
  computeAuthoritativeCheckoutQuote,
  QuoteCouponError,
} from "@/lib/payments/authoritative-quote";
import { broadcastAdminOrderEvent } from "@/lib/realtime-broadcast";

export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const manualPaymentPartSchema = z.object({
  method: z.enum(["yape", "plin", "bank_transfer"]),
  amount: z.number().positive("Ingresa un monto válido mayor a S/ 0.00."),
  operation_number: z
    .string()
    .trim()
    .min(2, "Ingresa el número de operación o código de verificación del pago.")
    .max(100),
  proof_image_url: z.string().trim().nullable().optional(),
  notes: z.string().trim().max(300).nullable().optional(),
});

const legacySinglePaymentSchema = z.object({
  method: z.enum(["yape", "plin", "bank_transfer"]),
  amount: z.number().positive().optional(),
  operation_number: z.string().trim().min(2).max(100),
  proof_image_url: z.string().trim().nullable().optional(),
  notes: z.string().trim().max(300).nullable().optional(),
});

const completeManualOrderSchema = z
  .object({
    cartId: z.string().trim().nullable().optional(),
    coupon_code: z.string().trim().max(60).nullable().optional(),
    notes: z.string().trim().max(600).nullable().optional(),
    items: z
      .array(
        z.object({
          product_id: z.string().trim().min(1),
          generation_job_id: z.string().trim().nullable().optional(),
          selected_variant_id: z.string().trim().nullable().optional(),
          pet_photo_url: z.string().trim().nullable().optional(),
          generated_art_url: z.string().trim().min(1),
          quantity: z.number().int().min(1).max(10).default(1),
          unit_price: z.number().min(0).default(0),
          customizations: z.record(z.string(), z.any()).default({}),
        }),
      )
      .min(1, "Agrega al menos un producto para registrar la orden.")
      .max(15),
    shipping: z.object({
      name: z
        .string()
        .trim()
        .min(2, "Ingresa el nombre completo del cliente.")
        .max(120),
      phone: z
        .string()
        .trim()
        .min(7, "Ingresa el celular/WhatsApp del cliente.")
        .max(30),
      email: z
        .string()
        .trim()
        .email(
          "Ingresa un correo electrónico válido para enviar su Order ID y seguimiento.",
        ),
      address: z
        .string()
        .trim()
        .min(4, "Ingresa la dirección exacta de entrega.")
        .max(260),
      department: z.string().trim().min(2).max(80).default("Lima"),
      province: z.string().trim().max(80).optional().default("Lima"),
      district: z
        .string()
        .trim()
        .min(2, "Ingresa el distrito o ciudad.")
        .max(100),
      reference: z.string().trim().max(260).optional().default(""),
      document_type: z.enum(["DNI", "CE", "RUC"]).optional().default("DNI"),
      document_number: z.string().trim().max(30).optional().default(""),
      latitude: z.number().min(-90).max(90).nullable().optional(),
      longitude: z.number().min(-180).max(180).nullable().optional(),
      map_url: z.string().trim().max(400).nullable().optional(),
    }),
    invoice: z
      .object({
        type: z.enum(["boleta", "factura"]).default("boleta"),
        number: z.string().trim().max(30).optional().default(""),
        legal_name: z.string().trim().max(160).optional().default(""),
        tax_address: z.string().trim().max(260).optional().default(""),
      })
      .optional(),
    payments: z.array(manualPaymentPartSchema).min(1).max(10).optional(),
    payment: legacySinglePaymentSchema.optional(),
  })
  .refine((d) => Boolean((d.payments && d.payments.length > 0) || d.payment), {
    message: "Registra al menos un pago manual para crear la orden.",
    path: ["payments"],
  });

export async function POST(request: Request) {
  try {
    const adminUser = await getAuthoritativeSessionUser(request);
    if (!adminUser || !isAdminRole(adminUser.role)) {
      return NextResponse.json(
        { error: "Acceso denegado. Exclusivo para administradores." },
        { status: 403 },
      );
    }

    if (!isDatabaseConfigured()) {
      return NextResponse.json(
        { error: "Base de datos no configurada." },
        { status: 503 },
      );
    }

    const rawBody = await request.json().catch(() => null);
    const parsed = completeManualOrderSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ||
            "Revisa los datos de la orden y los pagos manuales.",
          issues: parsed.error.issues,
        },
        { status: 400 },
      );
    }

    const {
      cartId,
      coupon_code,
      notes,
      items,
      shipping,
      invoice,
      payments,
      payment,
    } = parsed.data;
    const cleanEmail = shipping.email.trim().toLowerCase();
    const cleanCouponCode = coupon_code?.trim().toUpperCase() || null;
    const validCartId = cartId && UUID_REGEX.test(cartId) ? cartId : null;

    // 1. Cotización autoritativa en servidor desde PostgreSQL
    const quote = await computeAuthoritativeCheckoutQuote({
      items: items as Array<Record<string, any>>,
      department: shipping.department || "Lima",
      couponCode: cleanCouponCode,
      currency: "PEN",
    });

    if (cleanCouponCode && !quote.appliedCouponCode) {
      return NextResponse.json(
        {
          error:
            "El cupón ingresado no es válido o no supera el descuento promocional vigente.",
          code: "INVALID_COUPON",
        },
        { status: 400 },
      );
    }

    const isCourtesy = quote.isCourtesyOrder || quote.totalPen <= 0;

    // Normalizar lista de 1 o varios pagos manuales
    const normalizedManualPayments: ManualPaymentPartInput[] = isCourtesy
      ? []
      : payments && payments.length > 0
        ? payments.map((p) => ({
            method: p.method,
            amount: Number(p.amount.toFixed(2)),
            operation_number: p.operation_number.trim(),
            proof_image_url: p.proof_image_url || null,
            notes: p.notes?.trim() || null,
          }))
        : payment
          ? [
              {
                method: payment.method,
                amount: Number(
                  (payment.amount ?? quote.totalPen).toFixed(2),
                ),
                operation_number: payment.operation_number.trim(),
                proof_image_url: payment.proof_image_url || null,
                notes: payment.notes?.trim() || null,
              },
            ]
          : [];

    if (!isCourtesy) {
      const totalPaid = Number(
        normalizedManualPayments
          .reduce((sum, p) => sum + p.amount, 0)
          .toFixed(2),
      );
      if (totalPaid <= 0) {
        return NextResponse.json(
          { error: "El monto total de los pagos debe ser mayor a S/ 0.00." },
          { status: 400 },
        );
      }
      if (totalPaid > quote.totalPen + 1) {
        return NextResponse.json(
          {
            error: `La suma de los pagos (S/ ${totalPaid.toFixed(2)}) supera el total oficial de la orden (S/ ${quote.totalPen.toFixed(2)}).`,
          },
          { status: 400 },
        );
      }
    }

    const itemsWithServerPrices = items.map((rawItem, idx) => {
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

    // 2. Resolver archivos maestros HD 300 DPI desde generation_jobs
    const enrichedItems = await enrichOrderItemsWithMasterArt(
      itemsWithServerPrices,
    );

    // 3. Asociar buyer_id si el cliente ya tiene cuenta registrada con ese correo
    const existingProfile = await prisma.profile
      .findFirst({
        where: { email: { equals: cleanEmail, mode: "insensitive" } },
        select: { id: true },
      })
      .catch(() => null);

    const primaryManual = normalizedManualPayments[0];
    const resolvedMethod: PaymentMethod = isCourtesy
      ? "courtesy"
      : primaryManual.method;

    const firstEnriched = enrichedItems[0];
    const orderInput = {
      buyer_id: existingProfile?.id || null,
      product_id: firstEnriched.product_id,
      app_url: getRequestOrigin(request),
      generation_job_id: firstEnriched.generation_job_id,
      pet_photo_url: firstEnriched.pet_photo_url,
      generated_art_url: firstEnriched.generated_art_url,
      quantity: firstEnriched.quantity,
      unit_price: firstEnriched.unit_price,
      items: enrichedItems,
      shipping_cost: quote.shippingCostPen,
      payment_method: resolvedMethod,
      operation_number: primaryManual?.operation_number || null,
      proof_image_url: primaryManual?.proof_image_url || null,
      manual_payments:
        normalizedManualPayments.length > 0
          ? normalizedManualPayments
          : undefined,
      coupon_code: quote.appliedCouponCode || null,
      notes: notes?.trim() || null,
      customizations: firstEnriched.customizations,
      shipping: {
        name: shipping.name.trim(),
        phone: shipping.phone.trim(),
        email: cleanEmail,
        address: shipping.address.trim(),
        department: shipping.department.trim() || "Lima",
        province:
          shipping.province?.trim() || shipping.department.trim() || "Lima",
        district: shipping.district.trim(),
        reference: shipping.reference?.trim() || "",
        document_type: shipping.document_type || "DNI",
        document_number: shipping.document_number?.trim() || "",
        latitude:
          typeof shipping.latitude === "number" ? shipping.latitude : null,
        longitude:
          typeof shipping.longitude === "number" ? shipping.longitude : null,
        map_url: shipping.map_url || null,
      },
      invoice: {
        type: (invoice?.type === "factura" ? "factura" : "boleta") as
          | "boleta"
          | "factura",
        doc_type: invoice?.type === "factura" ? "RUC" : "DNI",
        number: invoice?.number?.trim() || shipping.document_number?.trim() || "",
        legal_name: invoice?.legal_name?.trim() || shipping.name.trim(),
        tax_address: invoice?.tax_address?.trim() || shipping.address.trim(),
      },
    };

    // 4. Aislar activos y todos los vouchers en orders/<orderId>/ antes de la transacción
    const snapshot = await prepareOrderAssetsBeforePayment(orderInput);

    const validationSubtotalForCoupon = resolveBestDiscountOrder(
      snapshot.items.map((it) => ({
        unitPriceWithPromo: Number(it.unit_price || 0),
        quantity: it.quantity,
        catalogDiscountUnitPen: Number(
          it.customizations?.catalog_discount_pen || 0,
        ),
        allowCouponStacking:
          it.customizations?.allow_coupon_stacking !== false,
      })),
      null,
    ).validationSubtotalForCoupon;

    // 5. Transacción atómica: cupón + orden + todas las payment_transactions verificadas + carrito convertido
    const materialized = await prisma.$transaction(
      async (tx) => {
        let prevalidatedCoupon = null;
        if (quote.appliedCouponCode) {
          const reservation = await reserveCouponUsageTx(
            tx,
            quote.appliedCouponCode,
            validationSubtotalForCoupon,
          );
          if (!reservation.ok) {
            throw new OrderValidationError(
              reservation.error,
              "INVALID_COUPON",
              400,
            );
          }
          prevalidatedCoupon = reservation.coupon;
        }

        const result = await materializeOrderInTransaction(tx, {
          snapshot,
          prevalidated_coupon: prevalidatedCoupon,
          admin_manual_verified_payment: isCourtesy
            ? null
            : {
                verified_by: adminUser.id,
                verified_by_email: adminUser.email,
                notes: primaryManual?.notes || null,
                channel: "whatsapp_admin_assisted",
                cart_id: validCartId,
              },
        });

        if (validCartId) {
          await tx.leadRecoveryCart
            .updateMany({
              where: { id: validCartId },
              data: {
                converted_at: new Date(),
                converted_order_code: result.order.order_code,
              },
            })
            .catch(() => {});
        }

        return result;
      },
      { maxWait: 5000, timeout: 15000 },
    );

    // 6. Efectos post-commit
    await runPostOrderSideEffects(materialized);

    await broadcastAdminOrderEvent({
      action: "created",
      orderId: materialized.order.id,
      orderCode: materialized.order.order_code,
    }).catch(() => {});

    await sendOrderPurchaseMetaCapi({
      request,
      createdOrder: materialized.order,
      enrichedItems,
      shipping: {
        email: cleanEmail,
        phone: shipping.phone,
        name: shipping.name,
        district: shipping.district,
        department: shipping.department,
      },
      buyerId: existingProfile?.id || null,
      currency: "PEN",
    }).catch(() => {});

    return NextResponse.json(
      {
        ok: true,
        order: materialized.order,
        orderCode: materialized.order.order_code,
        trackingId: materialized.order.tracking_id,
        totalAmount: materialized.order.total_amount,
        paidAmount: materialized.order.advance_amount,
        remainingAmount: materialized.order.remaining_amount,
        paymentStatus: materialized.order.payment_status,
        paymentsCount: materialized.order.paymentTransactions.length,
      },
      { status: 201 },
    );
  } catch (error: any) {
    if (error instanceof QuoteCouponError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.status },
      );
    }
    if (error instanceof OrderValidationError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.status },
      );
    }
    console.error("[admin/abandoned-carts/complete-order] POST error:", error);
    return NextResponse.json(
      {
        error:
          error?.message ||
          "No se pudo registrar los pagos manuales ni crear la orden.",
      },
      { status: 500 },
    );
  }
}
