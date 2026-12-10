import {
  trackMetaHybridEvent,
  trackMetaBrowserPurchase,
} from "@/lib/meta-pixel-client";

/**
 * Helper centralizado de Google Tag Manager (GTM), Google Analytics 4 (GA4) y Meta Pixel Híbrido para Apolena.
 * Incluye tracking de vistas SPA, embudo de creación de retratos,
 * eventos virales de compartido y eventos estándar de e-commerce GA4/Meta (PEN).
 */

export const DEFAULT_GTM_ID = "GTM-54JPQQK2";
export const DEFAULT_GA_MEASUREMENT_ID = "G-QK22TGKT0M";

export const GTM_CONTAINER_ID =
  process.env.NEXT_PUBLIC_GTM_ID?.trim() || DEFAULT_GTM_ID;

export const GA_MEASUREMENT_ID =
  process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID?.trim() || DEFAULT_GA_MEASUREMENT_ID;

export const isGtmEnabled = Boolean(
  GTM_CONTAINER_ID &&
    /^GTM-[A-Z0-9]+$/i.test(GTM_CONTAINER_ID) &&
    !GTM_CONTAINER_ID.includes("XXXX"),
);

export const isGaEnabled = Boolean(
  GA_MEASUREMENT_ID &&
    /^G-[A-Z0-9]+$/i.test(GA_MEASUREMENT_ID) &&
    !GA_MEASUREMENT_ID.includes("XXXX"),
);

export const isAnalyticsEnabled = isGtmEnabled || isGaEnabled;

declare global {
  interface Window {
    dataLayer?: Record<string, unknown>[];
    gtag?: (...args: unknown[]) => void;
  }
}

function pushDataLayer(payload: Record<string, unknown>): void {
  if (typeof window === "undefined") return;
  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push(payload);
}

export function trackPageView(
  url: string,
  overrideGaId?: string,
): void {
  if (typeof window === "undefined") return;
  const activeGaId = (overrideGaId ?? GA_MEASUREMENT_ID).trim();
  const hasGa = Boolean(
    activeGaId && /^G-[A-Z0-9]+$/i.test(activeGaId) && !activeGaId.includes("XXXX"),
  );
  if (!isAnalyticsEnabled && !hasGa) return;

  if (isGtmEnabled || window.dataLayer) {
    pushDataLayer({
      event: "page_view",
      page_path: url,
      page_location: window.location.href,
      page_title: typeof document !== "undefined" ? document.title : "",
    });
  }

  if (hasGa && window.gtag) {
    window.gtag("config", activeGaId, {
      page_path: url,
    });
  }
}

export function trackEvent(
  eventName: string,
  params?: Record<string, unknown>,
): void {
  if (!isAnalyticsEnabled || typeof window === "undefined") return;

  if (isGtmEnabled) {
    pushDataLayer({
      event: eventName,
      ...(params || {}),
    });
  }

  if (isGaEnabled && window.gtag) {
    window.gtag("event", eventName, params || {});
  }
}

function trackEcommerceEvent(
  eventName: "begin_checkout" | "purchase",
  ecommerceParams: Record<string, unknown>,
): void {
  if (!isAnalyticsEnabled || typeof window === "undefined") return;

  if (isGtmEnabled) {
    // Limpieza recomendada por Google antes de cada evento ecommerce en dataLayer
    pushDataLayer({ ecommerce: null });
    pushDataLayer({
      event: eventName,
      ecommerce: ecommerceParams,
    });
  }

  if (isGaEnabled && window.gtag) {
    window.gtag("event", eventName, ecommerceParams);
  }
}

export function trackPetPhotoUploaded(species: string): void {
  trackEvent("pet_photo_uploaded", {
    pet_species: species,
  });
}

export function trackPortraitGenerated(params: {
  characterId: string;
  characterName: string;
  species: string;
  jobId?: string | null;
}): void {
  trackEvent("portrait_generated", {
    character_id: params.characterId,
    character_name: params.characterName,
    pet_species: params.species,
    job_id: params.jobId || undefined,
  });

  trackMetaHybridEvent(
    "CustomizeProduct",
    {
      content_name: params.characterName,
      content_category: "cuadros-personalizados",
      content_type: "product",
      content_ids: [params.characterId],
      currency: "PEN",
      value: 160,
    },
    params.jobId ? `gen_${params.jobId}` : undefined,
  );
}

export function trackSocialShare(params: {
  method: "modal_open" | "native_share" | "download_card" | "whatsapp" | "copy_link";
  characterId: string;
  format?: "story" | "post";
}): void {
  trackEvent("share", {
    method: params.method,
    content_type: "pet_portrait_card",
    item_id: params.characterId,
    card_format: params.format || "story",
  });
}

export function trackBeginCheckout(params: {
  value: number;
  characterId: string;
  characterName: string;
  sizeLabel: string;
  frameName: string;
}): void {
  const roundedValue = Number(params.value.toFixed(2));
  trackEcommerceEvent("begin_checkout", {
    currency: "PEN",
    value: roundedValue,
    items: [
      {
        item_id: params.characterId,
        item_name: `Cuadro Personalizado - ${params.characterName}`,
        item_category: "cuadros-personalizados",
        item_variant: `${params.sizeLabel} | ${params.frameName}`,
        price: roundedValue,
        quantity: 1,
      },
    ],
  });

  trackMetaHybridEvent("InitiateCheckout", {
    currency: "PEN",
    value: roundedValue,
    content_name: `Cuadro Personalizado - ${params.characterName}`,
    content_category: "cuadros-personalizados",
    content_type: "product",
    content_ids: [params.characterId],
    num_items: 1,
  });
}

export function trackPurchase(params: {
  transactionId: string;
  value: number;
  shipping: number;
  paymentMethod: string;
  itemName: string;
  itemVariant?: string;
  metaEventId?: string | null;
  contentId?: string;
}): void {
  trackEcommerceEvent("purchase", {
    transaction_id: params.transactionId,
    currency: "PEN",
    value: Number(params.value.toFixed(2)),
    shipping: Number(params.shipping.toFixed(2)),
    payment_type: params.paymentMethod,
    items: [
      {
        item_id: params.transactionId,
        item_name: params.itemName,
        item_category: "cuadros-personalizados",
        item_variant: params.itemVariant || undefined,
        price: Number(Math.max(0, params.value - params.shipping).toFixed(2)),
        quantity: 1,
      },
    ],
  });

  // Lado navegador de Purchase con el MISMO event_id enviado por el servidor CAPI (0% duplicidad)
  // Solo se dispara para órdenes con monto > 0 (excluye cortesías S/ 0.00)
  if (params.metaEventId && params.value > 0) {
    trackMetaBrowserPurchase({
      eventId: params.metaEventId,
      value: params.value,
      orderId: params.transactionId,
      itemName: params.itemName,
      contentId: params.contentId,
    });
  }
}
