const PENDING_COUPON_KEY = "apolena_pending_coupon";
const TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 días de atribución de campaña

interface StoredPendingCoupon {
  code: string;
  savedAt: number;
}

export function normalizePendingCouponCode(raw: string): string {
  return String(raw || "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, "")
    .slice(0, 32);
}

export function savePendingCoupon(rawCode: string): string | null {
  if (typeof window === "undefined") return null;
  const code = normalizePendingCouponCode(rawCode);
  if (code.length < 3) return null;
  try {
    const payload: StoredPendingCoupon = { code, savedAt: Date.now() };
    window.localStorage.setItem(PENDING_COUPON_KEY, JSON.stringify(payload));
    return code;
  } catch {
    return null;
  }
}

export function getPendingCoupon(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(PENDING_COUPON_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredPendingCoupon;
    if (!parsed?.code || typeof parsed.savedAt !== "number") {
      window.localStorage.removeItem(PENDING_COUPON_KEY);
      return null;
    }
    if (Date.now() - parsed.savedAt > TTL_MS) {
      window.localStorage.removeItem(PENDING_COUPON_KEY);
      return null;
    }
    return normalizePendingCouponCode(parsed.code);
  } catch {
    return null;
  }
}

export function clearPendingCoupon(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(PENDING_COUPON_KEY);
  } catch {
    // ignore
  }
}
