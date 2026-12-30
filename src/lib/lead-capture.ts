"use client";

import type { CartItem } from "@/lib/cart";
import { loadSavedCreations } from "@/lib/studio-drafts";

export const LEAD_EMAIL_STORAGE_KEY = "apolena_lead_email";
export const LEAD_PHONE_STORAGE_KEY = "apolena_lead_phone";
export const LEAD_CART_ID_STORAGE_KEY = "apolena_lead_cart_id";

export interface LeadShippingDraft {
  name?: string | null;
  phone?: string | null;
  email?: string | null;
  docType?: "DNI" | "CE" | "RUC" | string | null;
  docNumber?: string | null;
  department?: string | null;
  province?: string | null;
  district?: string | null;
  address?: string | null;
  reference?: string | null;
  notes?: string | null;
  invoiceType?: "boleta" | "factura" | string | null;
  rucNumber?: string | null;
  legalName?: string | null;
  taxAddress?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  map_url?: string | null;
}

export function getKnownLeadCartId(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const val = (window.localStorage.getItem(LEAD_CART_ID_STORAGE_KEY) || "").trim();
    return val || null;
  } catch {
    return null;
  }
}

export function saveKnownLeadCartId(cartId?: string | null): string | null {
  const clean = typeof cartId === "string" ? cartId.trim() : "";
  if (!clean || typeof window === "undefined") return clean || null;
  try {
    window.localStorage.setItem(LEAD_CART_ID_STORAGE_KEY, clean);
  } catch {}
  return clean;
}

export function clearKnownLeadCartId(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(LEAD_CART_ID_STORAGE_KEY);
  } catch {}
}

const SIMPLE_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeLeadEmail(raw?: string | null): string | null {
  if (!raw || typeof raw !== "string") return null;
  const clean = raw.trim().toLowerCase();
  if (!clean || !SIMPLE_EMAIL_REGEX.test(clean)) return null;
  return clean;
}

/**
 * Normaliza un celular WhatsApp peruano (acepta "999 888 777" o "+51 999888777" -> "999888777").
 */
export function normalizeLeadPhone(raw?: string | null): string | null {
  if (!raw || typeof raw !== "string") return null;
  const digits = raw.replace(/\D/g, "");
  if (!digits) return null;
  const local =
    digits.length === 11 && digits.startsWith("519") ? digits.slice(2) : digits;
  if (/^9\d{8}$/.test(local)) return local;
  if (digits.length >= 9 && digits.length <= 15) return digits;
  return null;
}

export function getKnownLeadPhone(sessionPhone?: string | null): string | null {
  const fromSession = normalizeLeadPhone(sessionPhone);
  if (fromSession) {
    saveKnownLeadPhone(fromSession);
    return fromSession;
  }

  if (typeof window === "undefined") return null;

  try {
    const direct = normalizeLeadPhone(
      window.localStorage.getItem(LEAD_PHONE_STORAGE_KEY),
    );
    if (direct) return direct;

    const pendingRaw = window.localStorage.getItem("apolena_pending_checkout");
    if (pendingRaw) {
      const parsed = JSON.parse(pendingRaw);
      const fromCheckout = normalizeLeadPhone(parsed?.phone);
      if (fromCheckout) {
        window.localStorage.setItem(LEAD_PHONE_STORAGE_KEY, fromCheckout);
        return fromCheckout;
      }
    }
  } catch {}

  return null;
}

export function saveKnownLeadPhone(rawPhone?: string | null): string | null {
  const clean = normalizeLeadPhone(rawPhone);
  if (!clean || typeof window === "undefined") return clean;
  try {
    window.localStorage.setItem(LEAD_PHONE_STORAGE_KEY, clean);
  } catch {}
  return clean;
}

/**
 * Devuelve el correo conocido del visitante (sesión, localStorage propio o borrador de checkout).
 * Si devuelve un valor no nulo, NO debe volver a mostrarse el gate de primera vez.
 */
export function getKnownLeadEmail(sessionEmail?: string | null): string | null {
  const fromSession = normalizeLeadEmail(sessionEmail);
  if (fromSession) {
    saveKnownLeadEmail(fromSession);
    return fromSession;
  }

  if (typeof window === "undefined") return null;

  try {
    const direct = normalizeLeadEmail(
      window.localStorage.getItem(LEAD_EMAIL_STORAGE_KEY),
    );
    if (direct) return direct;

    const pendingRaw = window.localStorage.getItem("apolena_pending_checkout");
    if (pendingRaw) {
      const parsed = JSON.parse(pendingRaw);
      const fromCheckout = normalizeLeadEmail(parsed?.email);
      if (fromCheckout) {
        window.localStorage.setItem(LEAD_EMAIL_STORAGE_KEY, fromCheckout);
        return fromCheckout;
      }
    }
  } catch {}

  return null;
}

export function saveKnownLeadEmail(rawEmail: string): string | null {
  const clean = normalizeLeadEmail(rawEmail);
  if (!clean || typeof window === "undefined") return clean;
  try {
    window.localStorage.setItem(LEAD_EMAIL_STORAGE_KEY, clean);
  } catch {}
  return clean;
}

export function collectKnownStudioJobIds(extraJobIds?: Array<string | null | undefined>): string[] {
  const set = new Set<string>();
  if (Array.isArray(extraJobIds)) {
    for (const id of extraJobIds) {
      if (typeof id === "string" && id.trim()) set.add(id.trim());
    }
  }
  try {
    const saved = loadSavedCreations();
    for (const item of saved) {
      if (item.jobId && typeof item.jobId === "string") {
        set.add(item.jobId.trim());
      }
    }
  } catch {}
  return Array.from(set).slice(0, 20);
}

export interface SyncLeadPayload {
  email?: string | null;
  cartId?: string | null;
  name?: string | null;
  phone?: string | null;
  source?:
    | "studio_gate"
    | "studio_auto"
    | "fotolienzo"
    | "retrato_lapiz"
    | "cuadros_duo"
    | "checkout"
    | "whatsapp_checkout";
  jobIds?: string[];
  cartItems?: CartItem[];
  shippingDraft?: LeadShippingDraft | null;
  couponCode?: string | null;
  lastProductType?:
    | "cuadros_personalizados"
    | "cuadros_duo"
    | "fotolienzo"
    | "retrato_lapiz";
  lastJobId?: string | null;
}

export interface SyncLeadResult {
  ok: boolean;
  cartId: string | null;
  email: string | null;
}

function buildLeadRequestBody(payload: SyncLeadPayload): Record<string, unknown> | null {
  const cleanEmail = normalizeLeadEmail(payload.email);
  const cleanPhone =
    normalizeLeadPhone(payload.phone) || getKnownLeadPhone() || undefined;
  const knownCartId =
    (typeof payload.cartId === "string" && payload.cartId.trim()) ||
    getKnownLeadCartId() ||
    undefined;

  if (cleanEmail) {
    saveKnownLeadEmail(cleanEmail);
  }
  if (cleanPhone) {
    saveKnownLeadPhone(cleanPhone);
  }

  const safeItems = Array.isArray(payload.cartItems)
    ? payload.cartItems.slice(0, 12).map((it) => ({
        id: it.id,
        product_id: it.product_id,
        generation_job_id: it.generation_job_id ?? null,
        selected_variant_id: it.selected_variant_id ?? null,
        pet_photo_url:
          it.pet_photo_url && !it.pet_photo_url.startsWith("data:")
            ? it.pet_photo_url
            : null,
        generated_art_url:
          it.generated_art_url &&
          !it.generated_art_url.startsWith("data:") &&
          !it.generated_art_url.toLowerCase().includes("/masters/")
            ? it.generated_art_url
            : "",
        quantity: Math.max(1, Number(it.quantity || 1)),
        unit_price: Number(it.unit_price || 0),
        customizations: it.customizations,
      }))
    : undefined;

  const allowAnonymousCheckout =
    (payload.source === "checkout" || payload.source === "whatsapp_checkout") &&
    Boolean(safeItems && safeItems.length > 0);

  if (!cleanEmail && !allowAnonymousCheckout) {
    return null;
  }

  return {
    ...(cleanEmail ? { email: cleanEmail } : {}),
    ...(knownCartId ? { cartId: knownCartId } : {}),
    name: payload.name || undefined,
    phone: cleanPhone,
    source: payload.source || "studio_auto",
    jobIds: payload.jobIds,
    cartItems: safeItems,
    shippingDraft: payload.shippingDraft || undefined,
    couponCode: payload.couponCode?.trim() || undefined,
    lastProductType: payload.lastProductType,
    lastJobId: payload.lastJobId || undefined,
  };
}

/**
 * Envía en segundo plano la vinculación de correo + WhatsApp opcional + jobs + carrito + borrador de envío.
 * Operación O(1), no bloqueante y segura (nunca envía base64 pesados ni rutas /masters/).
 */
export async function syncLeadActivity(payload: SyncLeadPayload): Promise<SyncLeadResult> {
  const body = buildLeadRequestBody(payload);
  if (!body) return { ok: false, cartId: null, email: null };

  try {
    const res = await fetch("/api/lead-capture", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!res.ok) return { ok: false, cartId: null, email: null };
    const json = await res.json().catch(() => null);
    const savedId =
      typeof json?.cartId === "string" && json.cartId.trim()
        ? saveKnownLeadCartId(json.cartId)
        : getKnownLeadCartId();
    return {
      ok: true,
      cartId: savedId,
      email: typeof json?.email === "string" ? json.email : null,
    };
  } catch {
    return { ok: false, cartId: null, email: null };
  }
}

/**
 * Envía un beacon síncrono/no bloqueante (ideal al tocar "Pedir por WhatsApp" sin bloquear popups en iOS).
 */
export function sendLeadActivityBeacon(payload: SyncLeadPayload): void {
  if (typeof window === "undefined") return;
  const body = buildLeadRequestBody(payload);
  if (!body) return;
  const serialized = JSON.stringify(body);
  try {
    if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
      const blob = new Blob([serialized], { type: "application/json" });
      if (navigator.sendBeacon("/api/lead-capture", blob)) {
        return;
      }
    }
  } catch {}
  fetch("/api/lead-capture", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: serialized,
    keepalive: true,
  }).catch(() => {});
}
