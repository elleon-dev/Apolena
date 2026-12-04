import { NextResponse } from "next/server";
import {
  getSessionUser,
  hashPassword,
  signSessionToken,
  SESSION_COOKIE_NAME,
} from "@/lib/auth";
import {
  createOrderWithSplitPayment,
  findProfileByEmail,
  createProfile,
  getAuthoritativeSessionUser,
  getOrdersByBuyer,
  PaymentMethod,
} from "@/lib/db-service";
import {
  isWatermarkedPreviewUrl,
  resolveCleanMasterArtwork,
} from "@/lib/server-watermark";
import { getRequestOrigin } from "@/lib/app-url";
import { buildPurchaseMetaEventId, sendMetaEvent } from "@/lib/meta-capi";

/**
 * Strips `master_art_url` from an order when returning to a non-admin buyer
 * unless the order is 100% completed (`status === 'completed'` and `payment_status === 'paid_full'`).
 */
function sanitizeOrderArtworkForBuyer(order: any, isAdmin: boolean) {
  const isCompletedAndPaid =
    (order.status === "delivered" || order.status === "completed") &&
    order.payment_status === "paid_full";
  if (isAdmin || isCompletedAndPaid) {
    return order;
  }
  return {
    ...order,
    packages: (order.packages || []).map((pkg: any) => ({
      ...pkg,
      items: (pkg.items || []).map((it: any) => ({
        ...it,
        customizations: it.customizations
          ? {
              ...it.customizations,
              master_art_url: null,
            }
          : it.customizations,
      })),
    })),
  };
}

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

    const paymentMethod = (body.payment_method || "yape") as PaymentMethod;
    if (!["yape", "plin", "bank_transfer"].includes(paymentMethod)) {
      return NextResponse.json(
        {
          error:
            "Selecciona un método de pago válido (Yape, Plin o Transferencia Bancaria).",
        },
        { status: 400 },
      );
    }

    const hasCouponCode =
      typeof body.coupon_code === "string" && body.coupon_code.trim().length > 0;
    const rawProofImageUrl =
      typeof body.proof_image_url === "string" ? body.proof_image_url.trim() : "";

    if (!rawProofImageUrl && !hasCouponCode) {
      return NextResponse.json(
        {
          error:
            "Adjunta la captura o voucher de tu pago para confirmar el pedido.",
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

    const isFotolienzo =
      body.customizations?.product_type === "fotolienzo" ||
      body.customizations?.theme_id === "fotolienzo" ||
      body.product_id === "fotolienzo";

    // Resolve the clean unwatermarked 300 DPI master file:
    // - For Fotolienzo: the uploaded HD client photograph IS the print master (up to 4096 px)
    // - For Estilos Personalizados: resolve clean master from the AI generation server vault
    const selectedVariantId =
      body.selected_variant_id ||
      body.customizations?.selected_variant_id ||
      "variant-1";
    let resolvedMasterArtUrl: string | null = null;
    if (isFotolienzo) {
      const candidateHd =
        body.customizations?.master_art_url ||
        body.pet_photo_url ||
        body.generated_art_url ||
        null;
      resolvedMasterArtUrl =
        candidateHd && !isWatermarkedPreviewUrl(candidateHd)
          ? candidateHd
          : null;
    } else {
      const resolvedMasterCandidate = await resolveCleanMasterArtwork(
        body.generation_job_id,
        selectedVariantId,
        body.generated_art_url || null,
      );
      resolvedMasterArtUrl =
        resolvedMasterCandidate && !isWatermarkedPreviewUrl(resolvedMasterCandidate)
          ? resolvedMasterCandidate
          : null;
    }

    const enrichedCustomizations = {
      ...(body.customizations || {}),
      selected_variant_id: selectedVariantId,
      master_art_url: resolvedMasterArtUrl,
    };

    const createdOrder = await createOrderWithSplitPayment({
      buyer_id: sessionUser.id,
      product_id: body.product_id,
      app_url: getRequestOrigin(request),
      generation_job_id: body.generation_job_id || null,
      pet_photo_url: body.pet_photo_url || null,
      generated_art_url: body.generated_art_url || "/samples/cat-suit.jpg",
      quantity: Number(body.quantity) || 1,
      unit_price: Number(body.unit_price) || 160,
      shipping_cost:
        body.shipping_cost !== undefined &&
        body.shipping_cost !== null &&
        body.shipping_cost !== "" &&
        Number.isFinite(Number(body.shipping_cost))
          ? Math.max(0, Number(body.shipping_cost))
          : 0,
      payment_method: paymentMethod,
      operation_number: body.operation_number?.trim() || null,
      proof_image_url: rawProofImageUrl || null,
      coupon_code:
        typeof body.coupon_code === "string" ? body.coupon_code.trim() : null,
      notes: body.notes || null,
      customizations: enrichedCustomizations,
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
        type: body.invoice?.type === "factura" ? "factura" : "boleta",
        doc_type: body.invoice?.type === "factura" ? "RUC" : "DNI",
        number: body.invoice?.number || shipping.document_number || "",
        legal_name: body.invoice?.legal_name || shipping.name,
        tax_address: body.invoice?.tax_address || shipping.address,
      },
    });

    const orderTotal = Number(createdOrder.total_amount ?? 0);
    const orderIdentifier = createdOrder.order_code || createdOrder.id;
    let metaEventId: string | null = null;

    // Meta Conversions API (Server-Side): Purchase autoritativo solo para órdenes con monto > 0
    if (Number.isFinite(orderTotal) && orderTotal > 0) {
      metaEventId = buildPurchaseMetaEventId(orderIdentifier);
      const itemQty = Math.max(1, Number(body.quantity) || 1);
      const contentId =
        String(
          body.product_id ||
            body.customizations?.character_id ||
            orderIdentifier,
        );
      const contentName = isFotolienzo
        ? "Fotolienzo Personalizado"
        : body.customizations?.theme_name
          ? `Cuadro Personalizado - ${body.customizations.theme_name}`
          : "Cuadro Personalizado";

      await sendMetaEvent({
        eventName: "Purchase",
        eventId: metaEventId,
        request,
        userData: {
          email: shipping.email,
          phone: shipping.phone,
          fullName: shipping.name,
          city: shipping.district,
          state: shipping.department || "Lima",
          country: "pe",
          externalId: sessionUser.id,
        },
        customData: {
          currency: "PEN",
          value: Number(orderTotal.toFixed(2)),
          order_id: orderIdentifier,
          content_name: contentName,
          content_category: isFotolienzo
            ? "fotolienzo"
            : "cuadros-personalizados",
          content_type: "product",
          content_ids: [contentId],
          contents: [
            {
              id: contentId,
              quantity: itemQty,
              item_price: Number((orderTotal / itemQty).toFixed(2)),
            },
          ],
          num_items: itemQty,
        },
      });
    }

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
