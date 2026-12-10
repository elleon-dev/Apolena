import type { PrintPreset } from "@/lib/print-export";

export type PricingDiscountType = "percentage" | "fixed";
export type PricingDiscountScope = "all" | "selected";

export interface ProductPricingDiscount {
  enabled: boolean;
  label?: string | null;
  type: PricingDiscountType;
  value: number;
  scope: PricingDiscountScope;
  sizeIds: string[];
  endsAt?: string | null;
  allowCouponStacking?: boolean;
}

export interface ResolvedSizePricing {
  originalPricePen: number;
  finalPricePen: number;
  compareAtPricePen: number | undefined;
  promoDiscountPen: number;
  totalSavingsPen: number;
  isPromoApplied: boolean;
  discountSource: "size" | "product" | "none";
  promoBadgeLabel: string | null;
  promoCampaignLabel: string | null;
  allowCouponStacking: boolean;
}

export interface ResolvedPrintPreset extends PrintPreset {
  originalPricePen?: number;
  promoDiscountPen?: number;
  isPromoApplied?: boolean;
  discountSource?: "size" | "product" | "none";
  promoBadgeLabel?: string | null;
  promoCampaignLabel?: string | null;
  allowCouponStacking?: boolean;
}

export const DEFAULT_PRODUCT_PRICING_DISCOUNT: ProductPricingDiscount = {
  enabled: false,
  label: null,
  type: "percentage",
  value: 10,
  scope: "all",
  sizeIds: [],
  endsAt: null,
  allowCouponStacking: false,
};

export function normalizeProductPricingDiscount(
  raw: unknown,
): ProductPricingDiscount | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const type: PricingDiscountType =
    obj.type === "fixed" ? "fixed" : "percentage";
  const scope: PricingDiscountScope =
    obj.scope === "selected" ? "selected" : "all";
  const rawVal = Number(obj.value);
  const value = Number.isFinite(rawVal)
    ? type === "percentage"
      ? Math.min(90, Math.max(0, Math.round(rawVal * 100) / 100))
      : Math.max(0, Math.round(rawVal * 100) / 100)
    : 0;
  const sizeIds = Array.isArray(obj.sizeIds)
    ? Array.from(
        new Set(
          obj.sizeIds
            .filter((id): id is string => typeof id === "string" && id.trim().length > 0)
            .map((id) => id.trim()),
        ),
      )
    : [];
  const label =
    typeof obj.label === "string" && obj.label.trim().length > 0
      ? obj.label.trim().slice(0, 60)
      : null;
  const endsAt =
    typeof obj.endsAt === "string" && obj.endsAt.trim().length > 0
      ? obj.endsAt.trim()
      : null;

  return {
    enabled: Boolean(obj.enabled),
    label,
    type,
    value,
    scope,
    sizeIds,
    endsAt,
    allowCouponStacking: Boolean(obj.allowCouponStacking),
  };
}

/**
 * Parsea endsAt interpretando fechas YYYY-MM-DD como fin de día en hora Perú (UTC-5).
 */
export function parseDiscountEndTimestamp(endsAt?: string | null): number | null {
  if (!endsAt) return null;
  const trimmed = endsAt.trim();
  if (!trimmed) return null;
  const isoCandidate = /^\d{4}-\d{2}-\d{2}$/.test(trimmed)
    ? `${trimmed}T23:59:59.999-05:00`
    : trimmed;
  const ms = new Date(isoCandidate).getTime();
  return Number.isNaN(ms) ? null : ms;
}

export function isPricingDiscountExpired(
  discount?: ProductPricingDiscount | null,
  nowMs: number = Date.now(),
): boolean {
  if (!discount?.endsAt) return false;
  const endMs = parseDiscountEndTimestamp(discount.endsAt);
  if (endMs === null) return false;
  return nowMs > endMs;
}

export function isPricingDiscountActive(
  discount?: ProductPricingDiscount | null,
  nowMs: number = Date.now(),
): boolean {
  if (!discount || !discount.enabled) return false;
  if (!Number.isFinite(discount.value) || discount.value <= 0) return false;
  if (discount.scope === "selected" && (!discount.sizeIds || discount.sizeIds.length === 0)) {
    return false;
  }
  if (isPricingDiscountExpired(discount, nowMs)) return false;
  return true;
}

export function doesDiscountApplyToSize(
  sizeId: string,
  discount?: ProductPricingDiscount | null,
  nowMs: number = Date.now(),
): boolean {
  if (!isPricingDiscountActive(discount, nowMs)) return false;
  if (!discount) return false;
  if (discount.scope === "all") return true;
  return discount.sizeIds.includes(sizeId);
}

/**
 * Calcula el precio efectivo de una medida SIN mutar ni sobrescribir el precio base.
 * Prioridad:
 * 1) Descuento individual activo en la propia medida (`preset.sizeDiscount`).
 * 2) Descuento general del producto (`discount`) si está activo y aplica a esta medida.
 */
export function resolveSizePricing(
  preset: Pick<PrintPreset, "id" | "pricePen" | "compareAtPricePen" | "sizeDiscount">,
  discount?: ProductPricingDiscount | null,
  nowMs: number = Date.now(),
): ResolvedSizePricing {
  const originalPricePen = Math.max(0, Number(preset.pricePen) || 0);
  const staticCompareAt =
    preset.compareAtPricePen && preset.compareAtPricePen > originalPricePen
      ? Number(preset.compareAtPricePen)
      : undefined;

  const hasOwnSizeDiscount = Boolean(
    preset.sizeDiscount?.enabled &&
      Number.isFinite(Number(preset.sizeDiscount.value)) &&
      Number(preset.sizeDiscount.value) > 0,
  );
  const hasProductDiscount = Boolean(
    discount && doesDiscountApplyToSize(preset.id, discount, nowMs),
  );

  if ((!hasOwnSizeDiscount && !hasProductDiscount) || originalPricePen <= 1) {
    return {
      originalPricePen,
      finalPricePen: originalPricePen,
      compareAtPricePen: staticCompareAt,
      promoDiscountPen: 0,
      totalSavingsPen: staticCompareAt
        ? Math.round((staticCompareAt - originalPricePen) * 100) / 100
        : 0,
      isPromoApplied: false,
      discountSource: "none",
      promoBadgeLabel: null,
      promoCampaignLabel: null,
      allowCouponStacking: true,
    };
  }

  const activeRule = hasOwnSizeDiscount
    ? {
        source: "size" as const,
        type:
          preset.sizeDiscount!.type === "fixed"
            ? ("fixed" as const)
            : ("percentage" as const),
        value: Number(preset.sizeDiscount!.value),
        label: preset.sizeDiscount!.label?.trim() || null,
        allowCouponStacking: Boolean(discount?.allowCouponStacking),
      }
    : {
        source: "product" as const,
        type: discount!.type,
        value: Number(discount!.value),
        label: discount!.label || null,
        allowCouponStacking: Boolean(discount!.allowCouponStacking),
      };

  let rawDiscount = 0;
  if (activeRule.type === "percentage") {
    const pct = Math.min(90, Math.max(0, activeRule.value || 0));
    rawDiscount = (originalPricePen * pct) / 100;
  } else {
    rawDiscount = Math.max(0, activeRule.value || 0);
  }

  // Nunca permitir que el precio final baje de S/ 1.00
  const maxDiscount = Math.max(0, originalPricePen - 1);
  const promoDiscountPen =
    Math.round(Math.min(rawDiscount, maxDiscount) * 100) / 100;
  const finalPricePen =
    Math.round(Math.max(1, originalPricePen - promoDiscountPen) * 100) / 100;

  if (promoDiscountPen <= 0) {
    return {
      originalPricePen,
      finalPricePen: originalPricePen,
      compareAtPricePen: staticCompareAt,
      promoDiscountPen: 0,
      totalSavingsPen: staticCompareAt
        ? Math.round((staticCompareAt - originalPricePen) * 100) / 100
        : 0,
      isPromoApplied: false,
      discountSource: "none",
      promoBadgeLabel: null,
      promoCampaignLabel: null,
      allowCouponStacking: true,
    };
  }

  const formattedValue =
    activeRule.type === "percentage"
      ? `-${Number.isInteger(activeRule.value) ? activeRule.value : activeRule.value.toFixed(1)}%`
      : `-S/ ${Number.isInteger(promoDiscountPen) ? promoDiscountPen : promoDiscountPen.toFixed(2)}`;

  return {
    originalPricePen,
    finalPricePen,
    compareAtPricePen: originalPricePen,
    promoDiscountPen,
    totalSavingsPen: promoDiscountPen,
    isPromoApplied: true,
    discountSource: activeRule.source,
    promoBadgeLabel: formattedValue,
    promoCampaignLabel: activeRule.label,
    allowCouponStacking: activeRule.allowCouponStacking,
  };
}

/**
 * Devuelve una copia derivada de las medidas con los precios promocionales calculados
 * en tiempo real, sin modificar los valores base almacenados en la base de datos.
 */
export function applyPricingDiscountToSizes(
  sizes: PrintPreset[],
  discount?: ProductPricingDiscount | null,
  nowMs: number = Date.now(),
): ResolvedPrintPreset[] {
  return sizes.map((preset) => {
    const resolved = resolveSizePricing(preset, discount, nowMs);
    if (!resolved.isPromoApplied) {
      return {
        ...preset,
        originalPricePen: preset.pricePen,
        promoDiscountPen: 0,
        isPromoApplied: false,
        promoBadgeLabel: null,
        promoCampaignLabel: null,
        allowCouponStacking: true,
      };
    }
    return {
      ...preset,
      pricePen: resolved.finalPricePen,
      compareAtPricePen: resolved.compareAtPricePen,
      originalPricePen: resolved.originalPricePen,
      promoDiscountPen: resolved.promoDiscountPen,
      isPromoApplied: true,
      discountSource: resolved.discountSource,
      promoBadgeLabel: resolved.promoBadgeLabel,
      promoCampaignLabel: resolved.promoCampaignLabel,
      allowCouponStacking: resolved.allowCouponStacking,
    };
  });
}

// ============================================================================
// MOTOR COMPARTIDO DE MEJOR BENEFICIO (PROMO CATÁLOGO vs. CUPÓN)
// ============================================================================

export interface DiscountResolutionItemInput {
  /** Precio unitario actual del ítem (ya con descuento promocional aplicado si existe + marco) */
  unitPriceWithPromo: number;
  quantity: number;
  /** Descuento promocional del catálogo aplicado por unidad (0 si no tiene promo) */
  catalogDiscountUnitPen: number;
  /** true si permite acumular con cupones (o si no tiene promo) */
  allowCouponStacking: boolean;
}

export interface CouponCandidateInput {
  code: string;
  type: "percentage" | "fixed";
  value: number;
  minOrderAmount?: number;
}

export interface ResolvedOrderDiscountResult {
  promoSubtotal: number;
  nonStackablePromoSavings: number;
  baseSubtotalWithoutNonStackablePromo: number;
  hasNonStackablePromo: boolean;
  /** Subtotal sobre el cual se debe validar `min_order_amount` y calcular el cupón */
  validationSubtotalForCoupon: number;
  effectiveSubtotal: number;
  effectiveCouponDiscount: number;
  finalProductsTotal: number;
  mode:
    | "none"
    | "promo_only"
    | "stacked"
    | "coupon_only"
    | "coupon_replaced_promo";
  couponBeatenByPromo: boolean;
  couponBelowMinOrder: boolean;
  couponCandidateDiscountOnBase: number;
  extraSavingsOverPromo: number;
}

function roundPen(value: number): number {
  return Math.round(Math.max(0, value) * 100) / 100;
}

export function computeCouponDiscountAmount(
  subtotal: number,
  coupon?: Pick<CouponCandidateInput, "type" | "value"> | null,
): number {
  if (!coupon || subtotal <= 0 || !Number.isFinite(coupon.value) || coupon.value <= 0) {
    return 0;
  }
  if (coupon.type === "percentage") {
    const pct = Math.min(100, Math.max(0, coupon.value));
    return roundPen(Math.min((subtotal * pct) / 100, subtotal));
  }
  return roundPen(Math.min(coupon.value, subtotal));
}

/**
 * Motor único (Frontend + Backend) de resolución de descuentos:
 * - Si los productos NO tienen promociones no-acumulables (o la promo permite acumular),
 *   el cupón se suma directamente sobre `promoSubtotal`.
 * - Si uno o más productos tienen una promoción NO acumulable (`allowCouponStacking === false`),
 *   evalúa el cupón sobre el precio base (sin la promo no-acumulable):
 *     * Si el cupón ahorra ESTRICTAMENTE MÁS que la promo -> reemplaza la promo (sin acumular).
 *     * Si el cupón ahorra MENOS O IGUAL que la promo -> conserva la promo (`couponBeatenByPromo: true`).
 */
export function resolveBestDiscountOrder(
  items: DiscountResolutionItemInput[],
  coupon?: CouponCandidateInput | null,
): ResolvedOrderDiscountResult {
  let promoSubtotalRaw = 0;
  let totalCatalogSavingsRaw = 0;
  let nonStackableSavingsRaw = 0;

  for (const item of items) {
    const qty = Math.max(1, Math.floor(Number(item.quantity) || 1));
    const unitPromo = Math.max(0, Number(item.unitPriceWithPromo) || 0);
    const unitCatalogDisc = Math.max(0, Number(item.catalogDiscountUnitPen) || 0);
    promoSubtotalRaw += unitPromo * qty;
    totalCatalogSavingsRaw += unitCatalogDisc * qty;
    if (unitCatalogDisc > 0 && item.allowCouponStacking === false) {
      nonStackableSavingsRaw += unitCatalogDisc * qty;
    }
  }

  const promoSubtotal = roundPen(promoSubtotalRaw);
  const nonStackablePromoSavings = roundPen(nonStackableSavingsRaw);
  const hasNonStackablePromo = nonStackablePromoSavings > 0;
  const baseSubtotalWithoutNonStackablePromo = roundPen(
    promoSubtotal + nonStackablePromoSavings,
  );
  const validationSubtotalForCoupon = hasNonStackablePromo
    ? baseSubtotalWithoutNonStackablePromo
    : promoSubtotal;

  if (!coupon) {
    return {
      promoSubtotal,
      nonStackablePromoSavings,
      baseSubtotalWithoutNonStackablePromo,
      hasNonStackablePromo,
      validationSubtotalForCoupon,
      effectiveSubtotal: promoSubtotal,
      effectiveCouponDiscount: 0,
      finalProductsTotal: promoSubtotal,
      mode: totalCatalogSavingsRaw > 0 ? "promo_only" : "none",
      couponBeatenByPromo: false,
      couponBelowMinOrder: false,
      couponCandidateDiscountOnBase: 0,
      extraSavingsOverPromo: 0,
    };
  }

  const minOrder = Math.max(0, Number(coupon.minOrderAmount || 0));
  if (minOrder > 0 && validationSubtotalForCoupon < minOrder) {
    return {
      promoSubtotal,
      nonStackablePromoSavings,
      baseSubtotalWithoutNonStackablePromo,
      hasNonStackablePromo,
      validationSubtotalForCoupon,
      effectiveSubtotal: promoSubtotal,
      effectiveCouponDiscount: 0,
      finalProductsTotal: promoSubtotal,
      mode: totalCatalogSavingsRaw > 0 ? "promo_only" : "none",
      couponBeatenByPromo: false,
      couponBelowMinOrder: true,
      couponCandidateDiscountOnBase: 0,
      extraSavingsOverPromo: 0,
    };
  }

  // Caso 1: Acumulable o sin promoción no-acumulable
  if (!hasNonStackablePromo) {
    const couponDisc = computeCouponDiscountAmount(promoSubtotal, coupon);
    return {
      promoSubtotal,
      nonStackablePromoSavings: 0,
      baseSubtotalWithoutNonStackablePromo: promoSubtotal,
      hasNonStackablePromo: false,
      validationSubtotalForCoupon: promoSubtotal,
      effectiveSubtotal: promoSubtotal,
      effectiveCouponDiscount: couponDisc,
      finalProductsTotal: roundPen(promoSubtotal - couponDisc),
      mode: totalCatalogSavingsRaw > 0 ? "stacked" : "coupon_only",
      couponBeatenByPromo: false,
      couponBelowMinOrder: false,
      couponCandidateDiscountOnBase: couponDisc,
      extraSavingsOverPromo: couponDisc,
    };
  }

  // Caso 2: Existe promoción NO acumulable -> Regla de Mejor Beneficio (sin sumar ambos)
  const couponOnBase = computeCouponDiscountAmount(
    baseSubtotalWithoutNonStackablePromo,
    coupon,
  );

  if (couponOnBase > nonStackablePromoSavings) {
    const finalTotal = roundPen(
      baseSubtotalWithoutNonStackablePromo - couponOnBase,
    );
    return {
      promoSubtotal,
      nonStackablePromoSavings,
      baseSubtotalWithoutNonStackablePromo,
      hasNonStackablePromo: true,
      validationSubtotalForCoupon: baseSubtotalWithoutNonStackablePromo,
      effectiveSubtotal: baseSubtotalWithoutNonStackablePromo,
      effectiveCouponDiscount: couponOnBase,
      finalProductsTotal: finalTotal,
      mode: "coupon_replaced_promo",
      couponBeatenByPromo: false,
      couponBelowMinOrder: false,
      couponCandidateDiscountOnBase: couponOnBase,
      extraSavingsOverPromo: roundPen(couponOnBase - nonStackablePromoSavings),
    };
  }

  // La promoción actual ahorra igual o más que el cupón -> conservar promoción
  return {
    promoSubtotal,
    nonStackablePromoSavings,
    baseSubtotalWithoutNonStackablePromo,
    hasNonStackablePromo: true,
    validationSubtotalForCoupon: baseSubtotalWithoutNonStackablePromo,
    effectiveSubtotal: promoSubtotal,
    effectiveCouponDiscount: 0,
    finalProductsTotal: promoSubtotal,
    mode: "promo_only",
    couponBeatenByPromo: true,
    couponBelowMinOrder: false,
    couponCandidateDiscountOnBase: couponOnBase,
    extraSavingsOverPromo: 0,
  };
}
