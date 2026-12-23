import type { CreateOrderItemInput, OrderRecord } from "@/lib/db-service";
import { buildPurchaseMetaEventId, sendMetaEvent } from "@/lib/meta-capi";
import {
  isWatermarkedPreviewUrl,
  resolveCleanMasterArtwork,
} from "@/lib/server-watermark";

/**
 * Oculta `master_art_url` a compradores hasta que la orden esté pagada al 100% y entregada/completada.
 */
export function sanitizeOrderArtworkForBuyer(order: OrderRecord, isAdmin: boolean) {
  const isCompletedAndPaid =
    (order.status === "delivered" || order.status === "completed") &&
    order.payment_status === "paid_full";
  if (isAdmin || isCompletedAndPaid) {
    return order;
  }
  return {
    ...order,
    packages: (order.packages || []).map((pkg) => ({
      ...pkg,
      items: (pkg.items || []).map((it) => ({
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

export async function enrichOrderItemsWithMasterArt(
  rawRequestItems: Array<Record<string, any>>,
): Promise<CreateOrderItemInput[]> {
  return Promise.all(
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
}

/**
 * Envía el evento autoritativo Purchase a Meta Conversions API (server-side)
 * únicamente para órdenes con monto > 0 (excluye cortesías S/ 0.00).
 */
export async function sendOrderPurchaseMetaCapi(params: {
  request: Request;
  createdOrder: OrderRecord;
  enrichedItems: CreateOrderItemInput[];
  shipping: {
    email: string;
    phone: string;
    name: string;
    district: string;
    department?: string;
  };
  buyerId?: string | null;
  currency?: string;
}): Promise<string | null> {
  const { request, createdOrder, enrichedItems, shipping, buyerId } = params;
  const orderTotal = Number(createdOrder.total_amount ?? 0);
  if (!Number.isFinite(orderTotal) || orderTotal <= 0) {
    return null;
  }

  const firstEnriched = enrichedItems[0];
  const isFotolienzo =
    firstEnriched?.customizations?.product_type === "fotolienzo" ||
    firstEnriched?.customizations?.theme_id === "fotolienzo" ||
    firstEnriched?.product_id === "fotolienzo";

  const orderIdentifier = createdOrder.order_code || createdOrder.id;
  const metaEventId = buildPurchaseMetaEventId(orderIdentifier);
  const totalQty = enrichedItems.reduce(
    (sum, it) => sum + Math.max(1, Number(it.quantity) || 1),
    0,
  );
  const contents = enrichedItems.map((it) => ({
    id: String(
      it.product_id || it.customizations?.theme_id || orderIdentifier,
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
        : firstEnriched?.customizations?.theme_name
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
      externalId: buyerId || undefined,
    },
    customData: {
      currency: (params.currency || "PEN").toUpperCase(),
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

  return metaEventId;
}
