/**
 * Helper híbrido de Meta Pixel (Cliente) + Conversions API (Servidor) con deduplicación
 * estricta mediante `event_id` compartido.
 */

export const FACEBOOK_PIXEL_ID =
  process.env.NEXT_PUBLIC_FACEBOOK_PIXEL_ID?.trim() || "";

export const isMetaPixelEnabled = Boolean(
  FACEBOOK_PIXEL_ID && /^\d{8,20}$/.test(FACEBOOK_PIXEL_ID),
);

declare global {
  interface Window {
    fbq?: ((...args: unknown[]) => void) & {
      callMethod?: (...args: unknown[]) => void;
      queue?: unknown[];
      push?: (...args: unknown[]) => void;
      loaded?: boolean;
      version?: string;
    };
    _fbq?: unknown;
    __apolenaMetaPixelInit?: boolean;
    __apolenaMetaPixelId?: string;
  }
}

/**
 * Inicializa el stub oficial de `window.fbq` y encola `fbq('init', PIXEL_ID)` una sola vez.
 * Permite encolar el primer `PageView`/`ViewContent` inmediatamente en el mount sin carrera
 * contra la descarga asíncrona de `fbevents.js`, manteniendo 100% deduplicación con CAPI.
 */
export function isValidMetaPixelId(id?: string | null): boolean {
  const clean = (id || "").trim();
  return Boolean(clean && /^\d{8,20}$/.test(clean));
}

export function ensureMetaFbqInitialized(overridePixelId?: string): void {
  if (typeof window === "undefined") return;
  const activePixelId = (
    overridePixelId ??
    window.__apolenaMetaPixelId ??
    FACEBOOK_PIXEL_ID
  ).trim();
  if (!isValidMetaPixelId(activePixelId)) return;
  window.__apolenaMetaPixelId = activePixelId;

  if (!window.fbq) {
    const fbqStub = function (...args: unknown[]) {
      if (fbqStub.callMethod) {
        fbqStub.callMethod(...args);
      } else {
        fbqStub.queue = fbqStub.queue || [];
        fbqStub.queue.push(args);
      }
    } as NonNullable<Window["fbq"]>;
    fbqStub.push = fbqStub;
    fbqStub.loaded = true;
    fbqStub.version = "2.0";
    fbqStub.queue = [];
    window.fbq = fbqStub;
    if (!window._fbq) window._fbq = fbqStub;
  }

  if (!window.__apolenaMetaPixelInit) {
    window.__apolenaMetaPixelInit = true;
    window.fbq("init", activePixelId);
  }
}

export type MetaClientBridgeEvent =
  | "PageView"
  | "ViewContent"
  | "CustomizeProduct"
  | "InitiateCheckout";

export function generateMetaEventId(prefix = "evt"): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Si la URL contiene ?fbclid=..., persiste la cookie _fbc en formato oficial de Meta (90 días)
 * para que tanto el navegador como los endpoints del servidor compartan atribución exacta.
 */
export function syncMetaFbcCookieFromUrl(): void {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  try {
    const params = new URLSearchParams(window.location.search);
    const fbclid = params.get("fbclid")?.trim();
    if (!fbclid) return;

    const existingFbc = document.cookie
      .split(";")
      .map((c) => c.trim())
      .find((c) => c.startsWith("_fbc="));
    if (existingFbc && existingFbc.endsWith(`.${fbclid}`)) return;

    const fbcValue = `fb.1.${Date.now()}.${fbclid}`;
    const maxAge = 60 * 60 * 24 * 90; // 90 días
    const secureFlag = window.location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `_fbc=${encodeURIComponent(fbcValue)}; path=/; max-age=${maxAge}; SameSite=Lax${secureFlag}`;
  } catch {
    // Ignorar errores de cookies bloqueadas
  }
}

function sendBridgeCapiEvent(payload: {
  eventName: MetaClientBridgeEvent;
  eventId: string;
  eventSourceUrl: string;
  customData?: Record<string, unknown>;
}): void {
  if (typeof window === "undefined") return;
  const body = JSON.stringify(payload);
  try {
    fetch("/api/analytics/meta", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: true,
    }).catch(() => {});
  } catch {
    // No-op
  }
}

/**
 * Dispara un evento híbrido (Navegador `fbq` + Servidor CAPI `/api/analytics/meta`)
 * usando exactamente el mismo `eventId` para deduplicación garantizada en Meta.
 */
export function trackMetaHybridEvent(
  eventName: MetaClientBridgeEvent,
  customData?: Record<string, unknown>,
  explicitEventId?: string,
): string | null {
  if (typeof window === "undefined") return null;
  const activePixelId = (window.__apolenaMetaPixelId || FACEBOOK_PIXEL_ID).trim();
  if (!isValidMetaPixelId(activePixelId)) return null;

  ensureMetaFbqInitialized(activePixelId);
  const eventId = explicitEventId || generateMetaEventId(eventName.toLowerCase());

  // 1. Navegador (Meta Pixel) con eventID explícito (encolado si fbevents.js aún carga)
  if (typeof window.fbq === "function") {
    if (customData && Object.keys(customData).length > 0) {
      window.fbq("track", eventName, customData, { eventID: eventId });
    } else {
      window.fbq("track", eventName, {}, { eventID: eventId });
    }
  }

  // 2. Servidor (Conversions API vía puente interno) con el MISMO eventId
  sendBridgeCapiEvent({
    eventName,
    eventId,
    eventSourceUrl: window.location.href,
    customData,
  });

  return eventId;
}

/**
 * Dispara únicamente el lado navegador de `Purchase` usando el `eventId` exacto
 * devuelto por el servidor (`POST /api/orders`), donde el servidor ya envió el evento CAPI.
 * Garantiza 0% de duplicidad y nunca dispara si `value <= 0`.
 */
export function trackMetaBrowserPurchase(params: {
  eventId: string;
  value: number;
  orderId: string;
  itemName: string;
  contentId?: string;
}): void {
  if (typeof window === "undefined") return;
  const activePixelId = (window.__apolenaMetaPixelId || FACEBOOK_PIXEL_ID).trim();
  if (!isValidMetaPixelId(activePixelId)) return;
  if (!Number.isFinite(params.value) || params.value <= 0) return;

  ensureMetaFbqInitialized(activePixelId);
  if (typeof window.fbq !== "function") return;

  const roundedValue = Number(params.value.toFixed(2));
  const contentId = params.contentId || params.orderId;

  window.fbq(
    "track",
    "Purchase",
    {
      currency: "PEN",
      value: roundedValue,
      order_id: params.orderId,
      content_name: params.itemName,
      content_type: "product",
      content_ids: [contentId],
      contents: [{ id: contentId, quantity: 1, item_price: roundedValue }],
      num_items: 1,
    },
    { eventID: params.eventId },
  );
}
