import { NextResponse } from "next/server";
import { SESSION_COOKIE_NAME } from "@/lib/auth";
import { prisma, isDatabaseConfigured } from "@/lib/prisma";
import { reserveCouponUsageTx } from "@/lib/coupons";
import { resolveBestDiscountOrder } from "@/lib/pricing-discounts";
import {
  createOrderWithSplitPayment,
  getAuthoritativeSessionUser,
  getOrdersByBuyer,
  materializeOrderInTransaction,
  PaymentMethod,
  prepareOrderAssetsBeforePayment,
  runPostOrderSideEffects,
} from "@/lib/db-service";
import {
  enrichOrderItemsWithMasterArt,
  sanitizeOrderArtworkForBuyer,
  sendOrderPurchaseMetaCapi,
} from "@/lib/order-creation-helpers";
import { getRequestOrigin } from "@/lib/app-url";
import { computeAuthoritativeCheckoutQuote } from "@/lib/payments/authoritative-quote";

export async function GET(request: Request) {
  const user = await getAuthoritativeSessionUser(request);
  if (!user) {
    return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  }
  const isAdmin = user.role === "admin" || user.role === "super_admin";
  const orders = await getOrdersByBuyer(user.id, user.email);
  const safeOrders = orders.map((o) =>
    sanitizeOrderArtworkForBuyer(o, isAdmin),
  );
  return NextResponse.json({ orders: safeOrders });
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    let sessionUser = await getAuthoritativeSessionUser(request);
    let newSessionToken: string | null = null;

    const shipping = body.shipping;
    if (
      !shipping?.name ||
      !shipping?.phone ||
      !shipping?.email ||
      !shipping?.address ||
      !shipping?.district
    ) {
      return NextResponse.json(
        {
          error:
            "Completa todos tus datos de contacto y dirección de entrega para el delivery.",
        },
        { status: 400 },
      );
    }

    const paymentMethod = (body.payment_method || "courtesy") as PaymentMethod;
    if (paymentMethod !== "courtesy") {
      return NextResponse.json(
        {
          error:
            "Las órdenes pagadas deben procesarse de forma segura a través de la pasarela de pago online.",
        },
        { status: 400 },
      );
    }

    const couponCode =
      typeof body.coupon_code === "string" ? body.coupon_code.trim() : "";
    if (!couponCode) {
      return NextResponse.json(
        {
          error:
            "Se requiere un cupón del 100% válido para confirmar una orden de cortesía sin cobro.",
        },
        { status: 400 },
      );
    }

    // Seguridad e integridad de cuentas: Se exige autenticación previa para generar la orden
    if (!sessionUser) {
      return NextResponse.json(
        {
          error:
            "Debes iniciar sesión o registrar tu cuenta antes de completar tu pedido. Esto garantiza el seguimiento seguro y resguardo de tus obras.",
          requires_auth: true,
        },
        { status: 401 },
      );
    }

    const rawRequestItems: Array<Record<string, any>> =
      Array.isArray(body.items) && body.items.length > 0
        ? body.items
        : [
            {
              product_id: body.product_id,
              generation_job_id: body.generation_job_id || null,
              selected_variant_id: body.selected_variant_id,
              pet_photo_url: body.pet_photo_url || null,
              generated_art_url: body.generated_art_url || "/samples/cat-suit.jpg",
              quantity: Number(body.quantity) || 1,
              unit_price: Number(body.unit_price) || 160,
              customizations: body.customizations || {},
            },
          ];

    // Validación autoritativa en servidor: solo se permite esta ruta si el cupón deja totalPen === 0
    const quote = await computeAuthoritativeCheckoutQuote({
      items: rawRequestItems,
      department: shipping.department || "Lima",
      couponCode,
      currency: "PEN",
    });

    if (!quote.isCourtesyOrder || quote.totalPen > 0) {
      return NextResponse.json(
        {
          error:
            "Esta orden tiene un saldo pendiente y debe cobrarse mediante la pasarela de pago online.",
        },
        { status: 400 },
      );
    }

    const itemsWithServerPrices = rawRequestItems.map((rawItem, idx) => {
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

    const enrichedItems = await enrichOrderItemsWithMasterArt(
      itemsWithServerPrices,
    );

    const firstEnriched = enrichedItems[0];
    const orderInput = {
      buyer_id: sessionUser.id,
      product_id: firstEnriched.product_id,
      app_url: getRequestOrigin(request),
      generation_job_id: firstEnriched.generation_job_id,
      pet_photo_url: firstEnriched.pet_photo_url,
      generated_art_url: firstEnriched.generated_art_url,
      quantity: firstEnriched.quantity,
      unit_price: firstEnriched.unit_price,
      items: enrichedItems,
      shipping_cost: quote.shippingCostPen,
      payment_method: "courtesy" as PaymentMethod,
      operation_number: `CUPON-${quote.appliedCouponCode || couponCode}`,
      proof_image_url: null,
      coupon_code: quote.appliedCouponCode || couponCode,
      notes: body.notes || null,
      customizations: firstEnriched.customizations,
      shipping: {
        name: shipping.name,
        phone: shipping.phone,
        email: shipping.email,
        address: shipping.address,
        department: shipping.department || "Lima",
        province: shipping.province || "Lima",
        district: shipping.district,
        reference: shipping.reference || "",
        document_type: shipping.document_type || "DNI",
        document_number: shipping.document_number || "",
        latitude:
          typeof shipping.latitude === "number" ? shipping.latitude : null,
        longitude:
          typeof shipping.longitude === "number" ? shipping.longitude : null,
        map_url: shipping.map_url || null,
      },
      invoice: {
        type: (body.invoice?.type === "factura" ? "factura" : "boleta") as
          | "boleta"
          | "factura",
        doc_type: body.invoice?.type === "factura" ? "RUC" : "DNI",
        number: body.invoice?.number || shipping.document_number || "",
        legal_name: body.invoice?.legal_name || shipping.name,
        tax_address: body.invoice?.tax_address || shipping.address,
      },
    };

    let createdOrder;
    if (isDatabaseConfigured()) {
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

      const materialized = await prisma.$transaction(
        async (tx) => {
          const reservation = await reserveCouponUsageTx(
            tx,
            quote.appliedCouponCode || couponCode,
            validationSubtotalForCoupon,
          );
          if (!reservation.ok) {
            throw new Error(reservation.error);
          }
          return materializeOrderInTransaction(tx, {
            snapshot,
            prevalidated_coupon: reservation.coupon,
          });
        },
        { maxWait: 5000, timeout: 15000 },
      );

      await runPostOrderSideEffects(materialized);
      createdOrder = materialized.order;
    } else {
      createdOrder = await createOrderWithSplitPayment(orderInput);
    }

    const metaEventId = await sendOrderPurchaseMetaCapi({
      request,
      createdOrder,
      enrichedItems,
      shipping: {
        email: shipping.email,
        phone: shipping.phone,
        name: shipping.name,
        district: shipping.district,
        department: shipping.department,
      },
      buyerId: sessionUser.id,
      currency: "PEN",
    });

    const isAdmin =
      sessionUser.role === "admin" || sessionUser.role === "super_admin";
    const response = NextResponse.json({
      order: sanitizeOrderArtworkForBuyer(createdOrder, isAdmin),
      trackingId: createdOrder.tracking_id,
      metaEventId,
    });

    if (newSessionToken) {
      response.cookies.set(SESSION_COOKIE_NAME, newSessionToken, {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        maxAge: 60 * 60 * 24 * 7,
      });
    }

    return response;
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || "No se pudo generar la orden de compra." },
      { status: 500 },
    );
  }
}
