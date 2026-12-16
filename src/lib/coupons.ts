import crypto from "crypto";
import type { Prisma } from "@prisma/client";
import { prisma, isDatabaseConfigured } from "@/lib/prisma";
import type {
  CouponCommissionType,
  CouponPayoutRecord,
} from "@/lib/coupon-commissions";

export type { CouponCommissionType, CouponPayoutRecord };

export type CouponType = "percentage" | "fixed";
export type CouponApplyScope = "single_unit" | "entire_order";

export function normalizeCouponApplyScope(raw?: unknown): CouponApplyScope {
  return raw === "entire_order" ? "entire_order" : "single_unit";
}

export interface DiscountCoupon {
  id: string;
  code: string;
  type: CouponType;
  value: number;
  applyScope?: CouponApplyScope;
  description?: string | null;
  imageUrl?: string | null;
  partnerName?: string | null;
  partnerContact?: string | null;
  partnerToken?: string | null;
  commissionType?: CouponCommissionType;
  commissionValue?: number;
  minOrderAmount: number;
  maxUses: number | null;
  usedCount: number;
  expiresAt: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CouponValidationResult {
  valid: boolean;
  error?: string;
  coupon?: {
    id: string;
    code: string;
    type: CouponType;
    value: number;
    description?: string | null;
    imageUrl?: string | null;
    minOrderAmount?: number;
    applyScope?: CouponApplyScope;
  };
  discountAmount: number;
  finalSubtotal: number;
}

const SETTING_KEY = "DISCOUNT_COUPONS";
const PAYOUTS_SETTING_KEY = "COUPON_PAYOUTS";
let memoryCouponsFallback: DiscountCoupon[] = [];
let memoryPayoutsFallback: CouponPayoutRecord[] = [];

export function normalizeCouponCode(raw: string): string {
  return String(raw || "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, "")
    .slice(0, 32);
}

export function calculateCouponDiscount(
  coupon: Pick<DiscountCoupon, "type" | "value">,
  subtotal: number,
): { discountAmount: number; finalSubtotal: number } {
  const safeSubtotal = Math.max(0, Number(subtotal) || 0);
  if (safeSubtotal <= 0) {
    return { discountAmount: 0, finalSubtotal: 0 };
  }

  let rawDiscount = 0;
  if (coupon.type === "percentage") {
    const pct = Math.min(100, Math.max(1, Number(coupon.value) || 0));
    rawDiscount = (safeSubtotal * pct) / 100;
  } else {
    rawDiscount = Math.max(0, Number(coupon.value) || 0);
  }

  // Permite descuentos hasta el 100% del subtotal (cortesías / canjes con influencers = S/ 0.00)
  const maxAllowedDiscount = safeSubtotal;
  const discountAmount =
    Math.round(Math.min(rawDiscount, maxAllowedDiscount) * 100) / 100;
  const finalSubtotal =
    Math.round(Math.max(0, safeSubtotal - discountAmount) * 100) / 100;

  return { discountAmount, finalSubtotal };
}

export function evaluateCouponForSubtotal(
  coupon: DiscountCoupon | undefined,
  subtotal: number,
): CouponValidationResult {
  const safeSubtotal = Math.max(0, Number(subtotal) || 0);
  if (!coupon) {
    return {
      valid: false,
      error: "El código de cupón no existe o es incorrecto.",
      discountAmount: 0,
      finalSubtotal: safeSubtotal,
    };
  }

  if (!coupon.isActive) {
    return {
      valid: false,
      error: "Este cupón se encuentra pausado o inactivo.",
      discountAmount: 0,
      finalSubtotal: safeSubtotal,
    };
  }

  if (coupon.expiresAt) {
    const expTime = new Date(coupon.expiresAt).getTime();
    if (!Number.isNaN(expTime) && Date.now() > expTime) {
      return {
        valid: false,
        error: "Este cupón ya ha vencido.",
        discountAmount: 0,
        finalSubtotal: safeSubtotal,
      };
    }
  }

  if (
    typeof coupon.maxUses === "number" &&
    coupon.maxUses > 0 &&
    coupon.usedCount >= coupon.maxUses
  ) {
    return {
      valid: false,
      error: "Este cupón alcanzó el límite máximo de usos.",
      discountAmount: 0,
      finalSubtotal: safeSubtotal,
    };
  }

  if (coupon.minOrderAmount > 0 && safeSubtotal < coupon.minOrderAmount) {
    return {
      valid: false,
      error: `Este cupón requiere un pedido mínimo de S/ ${coupon.minOrderAmount.toFixed(2)}.`,
      discountAmount: 0,
      finalSubtotal: safeSubtotal,
    };
  }

  const { discountAmount, finalSubtotal } = calculateCouponDiscount(
    coupon,
    safeSubtotal,
  );

  return {
    valid: true,
    coupon: {
      id: coupon.id,
      code: coupon.code,
      type: coupon.type,
      value: coupon.value,
      description: coupon.description || null,
      imageUrl: coupon.imageUrl || null,
      minOrderAmount: coupon.minOrderAmount || 0,
      applyScope: normalizeCouponApplyScope(coupon.applyScope),
    },
    discountAmount,
    finalSubtotal,
  };
}

export function resolveCouponPartnerToken(
  coupon: Pick<DiscountCoupon, "id" | "code" | "partnerToken">,
): string {
  if (coupon.partnerToken && coupon.partnerToken.trim().length >= 8) {
    return coupon.partnerToken.trim();
  }
  const secret =
    process.env.SESSION_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.DATABASE_URL ||
    "apolena-partner-fallback";
  return crypto
    .createHmac("sha256", secret)
    .update(`apolena-partner:${coupon.id}:${coupon.code}`)
    .digest("hex")
    .slice(0, 16);
}

export async function getAllCoupons(): Promise<DiscountCoupon[]> {
  if (!isDatabaseConfigured()) {
    return memoryCouponsFallback.map((c) => ({
      ...c,
      applyScope: normalizeCouponApplyScope(c.applyScope),
      partnerToken: resolveCouponPartnerToken(c),
    }));
  }

  try {
    const row = await prisma.platformSetting.findUnique({
      where: { key: SETTING_KEY },
    });
    const rawList = (row?.value as any)?.coupons;
    if (!Array.isArray(rawList)) return [];
    return (rawList as DiscountCoupon[]).map((c) => ({
      ...c,
      applyScope: normalizeCouponApplyScope(c.applyScope),
      partnerToken: resolveCouponPartnerToken(c),
    }));
  } catch (err) {
    console.warn("[coupons] getAllCoupons error:", err);
    return [];
  }
}

export async function saveAllCoupons(coupons: DiscountCoupon[]): Promise<void> {
  memoryCouponsFallback = coupons;
  if (!isDatabaseConfigured()) return;

  await prisma.platformSetting.upsert({
    where: { key: SETTING_KEY },
    update: { value: { coupons } as any },
    create: {
      key: SETTING_KEY,
      value: { coupons } as any,
      description: "Cupones de descuento para campañas y colaboraciones",
    },
  });
}

export async function validateCouponCode(
  rawCode: string,
  subtotal: number,
): Promise<CouponValidationResult> {
  const cleanCode = normalizeCouponCode(rawCode);
  if (!cleanCode) {
    return {
      valid: false,
      error: "Ingresa un código de cupón.",
      discountAmount: 0,
      finalSubtotal: Math.max(0, Number(subtotal) || 0),
    };
  }

  const coupons = await getAllCoupons();
  const match = coupons.find((c) => c.code === cleanCode);
  return evaluateCouponForSubtotal(match, subtotal);
}

export async function reserveCouponUsageTx(
  tx: Prisma.TransactionClient,
  rawCode: string,
  validationSubtotal: number,
): Promise<
  | {
      ok: true;
      coupon: NonNullable<CouponValidationResult["coupon"]>;
      validation: CouponValidationResult;
    }
  | { ok: false; error: string }
> {
  const cleanCode = normalizeCouponCode(rawCode);
  if (!cleanCode) {
    return { ok: false, error: "Ingresa un código de cupón." };
  }

  const rows = await tx.$queryRaw<Array<{ value: unknown }>>`
    SELECT value FROM platform_settings WHERE key = ${SETTING_KEY} FOR UPDATE
  `;
  const rawList = (rows[0]?.value as Record<string, unknown> | undefined)?.coupons;
  const coupons: DiscountCoupon[] = Array.isArray(rawList)
    ? (rawList as DiscountCoupon[])
    : [];

  const match = coupons.find((c) => c.code === cleanCode);
  const check = evaluateCouponForSubtotal(match, validationSubtotal);
  if (!check.valid || !check.coupon) {
    return {
      ok: false,
      error: check.error || "El cupón de descuento ingresado no es válido.",
    };
  }

  const nowIso = new Date().toISOString();
  const updated = coupons.map((c) =>
    c.code === cleanCode
      ? {
          ...c,
          usedCount: (c.usedCount || 0) + 1,
          updatedAt: nowIso,
        }
      : c,
  );

  await tx.platformSetting.update({
    where: { key: SETTING_KEY },
    data: { value: { coupons: updated } as any },
  });

  memoryCouponsFallback = updated;

  return {
    ok: true,
    coupon: check.coupon,
    validation: check,
  };
}

export async function releaseCouponUsageTx(
  tx: Prisma.TransactionClient,
  rawCode: string,
): Promise<boolean> {
  const cleanCode = normalizeCouponCode(rawCode);
  if (!cleanCode) return false;

  const rows = await tx.$queryRaw<Array<{ value: unknown }>>`
    SELECT value FROM platform_settings WHERE key = ${SETTING_KEY} FOR UPDATE
  `;
  const rawList = (rows[0]?.value as Record<string, unknown> | undefined)?.coupons;
  const coupons: DiscountCoupon[] = Array.isArray(rawList)
    ? (rawList as DiscountCoupon[])
    : [];

  let changed = false;
  const nowIso = new Date().toISOString();
  const updated = coupons.map((c) => {
    if (c.code === cleanCode && (c.usedCount || 0) > 0) {
      changed = true;
      return {
        ...c,
        usedCount: Math.max(0, (c.usedCount || 0) - 1),
        updatedAt: nowIso,
      };
    }
    return c;
  });

  if (!changed) return false;

  await tx.platformSetting.update({
    where: { key: SETTING_KEY },
    data: { value: { coupons: updated } as any },
  });

  memoryCouponsFallback = updated;
  return true;
}

export async function incrementCouponUsage(rawCode: string): Promise<void> {
  const cleanCode = normalizeCouponCode(rawCode);
  if (!cleanCode) return;

  try {
    const coupons = await getAllCoupons();
    let changed = false;
    const updated = coupons.map((c) => {
      if (c.code === cleanCode) {
        changed = true;
        return {
          ...c,
          usedCount: (c.usedCount || 0) + 1,
          updatedAt: new Date().toISOString(),
        };
      }
      return c;
    });
    if (changed) {
      await saveAllCoupons(updated);
    }
  } catch (err) {
    console.warn("[coupons] incrementCouponUsage error:", err);
  }
}

export async function getAllCouponPayouts(): Promise<CouponPayoutRecord[]> {
  if (!isDatabaseConfigured()) {
    return memoryPayoutsFallback;
  }
  try {
    const row = await prisma.platformSetting.findUnique({
      where: { key: PAYOUTS_SETTING_KEY },
    });
    const rawList = (row?.value as any)?.payouts;
    if (!Array.isArray(rawList)) return [];
    return rawList as CouponPayoutRecord[];
  } catch (err) {
    console.warn("[coupons] getAllCouponPayouts error:", err);
    return [];
  }
}

export async function saveAllCouponPayouts(
  payouts: CouponPayoutRecord[],
): Promise<void> {
  memoryPayoutsFallback = payouts;
  if (!isDatabaseConfigured()) return;

  await prisma.platformSetting.upsert({
    where: { key: PAYOUTS_SETTING_KEY },
    update: { value: { payouts } as any },
    create: {
      key: PAYOUTS_SETTING_KEY,
      value: { payouts } as any,
      description:
        "Historial auditable de pagos de comisiones a influencers y empresas por cupones",
    },
  });
}

export function buildNewCouponRecord(input: {
  code: string;
  type: CouponType;
  value: number;
  applyScope?: CouponApplyScope;
  description?: string | null;
  imageUrl?: string | null;
  partnerName?: string | null;
  partnerContact?: string | null;
  partnerToken?: string | null;
  commissionType?: CouponCommissionType;
  commissionValue?: number;
  minOrderAmount?: number;
  maxUses?: number | null;
  expiresAt?: string | null;
  isActive?: boolean;
}): DiscountCoupon {
  const now = new Date().toISOString();
  const resolvedCommissionType: CouponCommissionType =
    input.commissionType === "percentage" || input.commissionType === "fixed"
      ? input.commissionType
      : "none";
  const resolvedCommissionValue =
    resolvedCommissionType === "none"
      ? 0
      : resolvedCommissionType === "percentage"
        ? Math.min(100, Math.max(0, Number(input.commissionValue) || 0))
        : Math.max(0, Number(input.commissionValue) || 0);

  return {
    id: crypto.randomUUID(),
    code: normalizeCouponCode(input.code),
    type: input.type === "fixed" ? "fixed" : "percentage",
    value:
      input.type === "percentage"
        ? Math.min(100, Math.max(1, Number(input.value) || 10))
        : Math.max(1, Number(input.value) || 10),
    applyScope: normalizeCouponApplyScope(input.applyScope),
    description: input.description?.trim().slice(0, 140) || null,
    imageUrl: input.imageUrl?.trim() || null,
    partnerName: input.partnerName?.trim().slice(0, 100) || null,
    partnerContact: input.partnerContact?.trim().slice(0, 120) || null,
    partnerToken: crypto.randomBytes(8).toString("hex"),
    commissionType: resolvedCommissionType,
    commissionValue: resolvedCommissionValue,
    minOrderAmount: Math.max(0, Number(input.minOrderAmount) || 0),
    maxUses:
      input.maxUses !== null &&
      input.maxUses !== undefined &&
      Number(input.maxUses) > 0
        ? Math.floor(Number(input.maxUses))
        : null,
    usedCount: 0,
    expiresAt: input.expiresAt ? input.expiresAt : null,
    isActive: input.isActive !== false,
    createdAt: now,
    updatedAt: now,
  };
}
