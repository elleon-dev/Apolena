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

    const enrichedItems = await Promise.all(
      rawRequestItems.map(async (rawItem) => {
        const itemIsFotolienzo =
          rawItem.customizations?.product_type === "fotolienzo" ||
          rawItem.customizations?.theme_id === "fotolienzo" ||
          rawItem.product_id === "fotolienzo";

        const selectedVariantId =
          rawItem.selected_variant_id ||
          rawItem.customizations?.selected_variant_id ||
          "variant-1";

        let resolvedMasterArtUrl: string | null = null;
        if (itemIsFotolienzo) {
          const candidateHd =
            rawItem.customizations?.master_art_url ||
            rawItem.pet_photo_url ||
            rawItem.generated_art_url ||
            null;
          resolvedMasterArtUrl =
            candidateHd && !isWatermarkedPreviewUrl(candidateHd)
              ? candidateHd
              : null;
        } else {
          const resolvedMasterCandidate = await resolveCleanMasterArtwork(
            rawItem.generation_job_id,
            selectedVariantId,
            rawItem.generated_art_url || null,
          );
          resolvedMasterArtUrl =
            resolvedMasterCandidate &&
            !isWatermarkedPreviewUrl(resolvedMasterCandidate)
              ? resolvedMasterCandidate
              : null;
        }

        return {
          product_id: rawItem.product_id,
          generation_job_id: rawItem.generation_job_id || null,
          pet_photo_url: rawItem.pet_photo_url || null,
          generated_art_url: rawItem.generated_art_url || "/samples/cat-suit.jpg",
          quantity: Math.max(1, Number(rawItem.quantity) || 1),
          unit_price: Number(rawItem.unit_price) || 160,
          customizations: {
            ...(rawItem.customizations || {}),
            selected_variant_id: selectedVariantId,
            master_art_url: resolvedMasterArtUrl,
          },
        };
      }),
    );

    const firstEnriched = enrichedItems[0];
    const isFotolienzo =
      firstEnriched.customizations?.product_type === "fotolienzo" ||
      firstEnriched.customizations?.theme_id === "fotolienzo" ||
      firstEnriched.product_id === "fotolienzo";

    const createdOrder = await createOrderWithSplitPayment({
      buyer_id: sessionUser.id,
      product_id: firstEnriched.product_id,
      app_url: getRequestOrigin(request),
      generation_job_id: firstEnriched.generation_job_id,
      pet_photo_url: firstEnriched.pet_photo_url,
      generated_art_url: firstEnriched.generated_art_url,
      quantity: firstEnriched.quantity,
      unit_price: firstEnriched.unit_price,
      items: enrichedItems,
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
      const totalQty = enrichedItems.reduce(
        (sum, it) => sum + Math.max(1, Number(it.quantity) || 1),
        0,
      );
      const contents = enrichedItems.map((it) => ({
        id: String(
          it.product_id ||
            it.customizations?.theme_id ||
            orderIdentifier,
        ),
        quantity: Math.max(1, Number(it.quantity) || 1),
        item_price: Number(Number(it.unit_price || 0).toFixed(2)),
      }));
      const contentIds = Array.from(new Set(contents.map((c) => c.id)));
      const contentName =
        enrichedItems.length > 1
          ? `Pedido Apolena (${totalQty} productos)`
          : isFotolienzo
            ? "Fotolienzo Personalizado"
            : firstEnriched.customizations?.theme_name
              ? `Cuadro Personalizado - ${firstEnriched.customizations.theme_name}`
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
          content_category:
            enrichedItems.length > 1
              ? "multi-product"
              : isFotolienzo
                ? "fotolienzo"
                : "cuadros-personalizados",
          content_type: "product",
          content_ids: contentIds,
          contents,
          num_items: totalQty,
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
