"use client";

import type { CartItem } from "@/lib/cart";
import { loadSavedCreations } from "@/lib/studio-drafts";

export const LEAD_EMAIL_STORAGE_KEY = "apolena_lead_email";

const SIMPLE_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeLeadEmail(raw?: string | null): string | null {
  if (!raw || typeof raw !== "string") return null;
  const clean = raw.trim().toLowerCase();
  if (!clean || !SIMPLE_EMAIL_REGEX.test(clean)) return null;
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
  email: string;
  name?: string | null;
  source?:
    | "studio_gate"
    | "studio_auto"
    | "fotolienzo"
    | "retrato_lapiz"
    | "cuadros_duo"
    | "checkout";
  jobIds?: string[];
  cartItems?: CartItem[];
  lastProductType?:
    | "cuadros_personalizados"
    | "cuadros_duo"
    | "fotolienzo"
    | "retrato_lapiz";
  lastJobId?: string | null;
}

/**
 * Envía en segundo plano la vinculación de correo + jobs + ítems del carrito al backend.
 * Operación O(1), no bloqueante y segura (nunca envía base64 pesados ni rutas /masters/).
 */
export async function syncLeadActivity(payload: SyncLeadPayload): Promise<boolean> {
  const cleanEmail = normalizeLeadEmail(payload.email);
  if (!cleanEmail) return false;

  saveKnownLeadEmail(cleanEmail);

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

  try {
    const res = await fetch("/api/lead-capture", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: cleanEmail,
        name: payload.name || undefined,
        source: payload.source || "studio_auto",
        jobIds: payload.jobIds,
        cartItems: safeItems,
        lastProductType: payload.lastProductType,
        lastJobId: payload.lastJobId || undefined,
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}
