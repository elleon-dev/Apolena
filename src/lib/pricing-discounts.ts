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

export type CouponApplyScope = "single_unit" | "entire_order";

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
  /** Por defecto `"single_unit"` (aplica a 1 sola unidad de 1 producto) */
  applyScope?: CouponApplyScope;
}

export interface ResolvedOrderDiscountResult {
  promoSubtotal: number;
  nonStackablePromoSavings: number;
  baseSubtotalWithoutNonStackablePromo: number;
  hasNonStackablePromo: boolean;
  /** Subtotal sobre el cual se debe validar `min_order_amount` */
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
  appliedScope: CouponApplyScope;
  /** Índice del ítem al que aplica el cupón cuando `appliedScope === "single_unit"` */
  appliedItemIndex: number | null;
  /** Unidades cubiertas por el cupón (1 para `single_unit`, total de unidades para `entire_order`, 0 si no aplica) */
  appliedUnits: number;
  /** Ahorro promocional exacto reemplazado por el cupón (1 unidad en `single_unit`, o todo en `entire_order`) */
  replacedPromoSavings: number;
  /** Ahorro promocional comparable cuando la promo supera al cupón (para mensajes claros al usuario) */
  beatenByPromoSavings: number;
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
 * - Alcance por defecto `"single_unit"`: el cupón se aplica a 1 sola unidad de 1 solo producto
 *   (eligiendo automáticamente la unidad donde genera mayor ahorro neto extra; las demás unidades
 *   conservan intacto su precio promocional o regular).
 * - Alcance opcional `"entire_order"`: aplica el cupón sobre el pedido completo.
 * - Regla de Mejor Beneficio sin Acumulación: si un ítem tiene promoción NO acumulable
 *   (`allowCouponStacking === false`), evalúa el cupón contra su precio base y solo reemplaza
 *   la promoción si el cupón ahorra ESTRICTAMENTE MÁS.
 */
export function resolveBestDiscountOrder(
  items: DiscountResolutionItemInput[],
  coupon?: CouponCandidateInput | null,
): ResolvedOrderDiscountResult {
  let promoSubtotalRaw = 0;
  let totalCatalogSavingsRaw = 0;
  let nonStackableSavingsRaw = 0;
  let totalUnits = 0;

  const normalizedItems = items.map((item, idx) => {
    const qty = Math.max(1, Math.floor(Number(item.quantity) || 1));
    const unitPromo = Math.max(0, Number(item.unitPriceWithPromo) || 0);
    const unitCatalogDisc = Math.max(0, Number(item.catalogDiscountUnitPen) || 0);
    const isNonStackable = unitCatalogDisc > 0 && item.allowCouponStacking === false;
    promoSubtotalRaw += unitPromo * qty;
    totalCatalogSavingsRaw += unitCatalogDisc * qty;
    totalUnits += qty;
    if (isNonStackable) {
      nonStackableSavingsRaw += unitCatalogDisc * qty;
    }
    return {
      idx,
      qty,
      unitPromo,
      unitCatalogDisc,
      isNonStackable,
      unitBase: isNonStackable ? roundPen(unitPromo + unitCatalogDisc) : unitPromo,
    };
  });

  const promoSubtotal = roundPen(promoSubtotalRaw);
  const nonStackablePromoSavings = roundPen(nonStackableSavingsRaw);
  const hasNonStackablePromo = nonStackablePromoSavings > 0;
  const baseSubtotalWithoutNonStackablePromo = roundPen(
    promoSubtotal + nonStackablePromoSavings,
  );
  const validationSubtotalForCoupon = hasNonStackablePromo
    ? baseSubtotalWithoutNonStackablePromo
    : promoSubtotal;

  const applyScope: CouponApplyScope =
    coupon?.applyScope === "entire_order" ? "entire_order" : "single_unit";

  if (!coupon || normalizedItems.length === 0) {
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
      appliedScope: applyScope,
      appliedItemIndex: null,
      appliedUnits: 0,
      replacedPromoSavings: 0,
      beatenByPromoSavings: 0,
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
      appliedScope: applyScope,
      appliedItemIndex: null,
      appliedUnits: 0,
      replacedPromoSavings: 0,
      beatenByPromoSavings: 0,
      couponBeatenByPromo: false,
      couponBelowMinOrder: true,
      couponCandidateDiscountOnBase: 0,
      extraSavingsOverPromo: 0,
    };
  }

  // ════════════════════════════════════════════════════════════════════════
  // ALCANCE 1 (OFICIAL POR DEFECTO): 1 SOLA UNIDAD DE 1 PRODUCTO
  // ════════════════════════════════════════════════════════════════════════
  if (applyScope === "single_unit") {
    let bestWinner: {
      idx: number;
      replacesPromo: boolean;
      replacedPromoDelta: number;
      couponDisc: number;
      extraSavings: number;
    } | null = null;

    let bestBeatenPromo = 0;
    let bestBeatenCandidate = 0;

    for (const item of normalizedItems) {
      if (item.isNonStackable) {
        const candidateOnUnit = computeCouponDiscountAmount(
          item.unitBase,
          coupon,
        );
        if (candidateOnUnit > item.unitCatalogDisc) {
          const extraSavings = roundPen(candidateOnUnit - item.unitCatalogDisc);
          if (
            !bestWinner ||
            extraSavings > bestWinner.extraSavings ||
            (extraSavings === bestWinner.extraSavings &&
              candidateOnUnit > bestWinner.couponDisc)
          ) {
            bestWinner = {
              idx: item.idx,
              replacesPromo: true,
              replacedPromoDelta: item.unitCatalogDisc,
              couponDisc: candidateOnUnit,
              extraSavings,
            };
          }
        } else if (
          item.unitCatalogDisc > bestBeatenPromo ||
          (item.unitCatalogDisc === bestBeatenPromo &&
            candidateOnUnit > bestBeatenCandidate)
        ) {
          bestBeatenPromo = item.unitCatalogDisc;
          bestBeatenCandidate = candidateOnUnit;
        }
      } else {
        const candidateOnUnit = computeCouponDiscountAmount(
          item.unitPromo,
          coupon,
        );
        if (candidateOnUnit > 0) {
          if (
            !bestWinner ||
            candidateOnUnit > bestWinner.extraSavings ||
            (candidateOnUnit === bestWinner.extraSavings &&
              candidateOnUnit > bestWinner.couponDisc)
          ) {
            bestWinner = {
              idx: item.idx,
              replacesPromo: false,
              replacedPromoDelta: 0,
              couponDisc: candidateOnUnit,
              extraSavings: candidateOnUnit,
            };
          }
        }
      }
    }

    if (bestWinner) {
      const replacedPromoSavings = roundPen(bestWinner.replacedPromoDelta);
      const effectiveSubtotal = roundPen(promoSubtotal + replacedPromoSavings);
      const finalTotal = roundPen(effectiveSubtotal - bestWinner.couponDisc);
      return {
        promoSubtotal,
        nonStackablePromoSavings,
        baseSubtotalWithoutNonStackablePromo,
        hasNonStackablePromo,
        validationSubtotalForCoupon,
        effectiveSubtotal,
        effectiveCouponDiscount: bestWinner.couponDisc,
        finalProductsTotal: finalTotal,
        mode: bestWinner.replacesPromo
          ? "coupon_replaced_promo"
          : totalCatalogSavingsRaw > 0
            ? "stacked"
            : "coupon_only",
        appliedScope: "single_unit",
        appliedItemIndex: bestWinner.idx,
        appliedUnits: 1,
        replacedPromoSavings,
        beatenByPromoSavings: 0,
        couponBeatenByPromo: false,
        couponBelowMinOrder: false,
        couponCandidateDiscountOnBase: bestWinner.couponDisc,
        extraSavingsOverPromo: bestWinner.extraSavings,
      };
    }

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
      appliedScope: "single_unit",
      appliedItemIndex: null,
      appliedUnits: 0,
      replacedPromoSavings: 0,
      beatenByPromoSavings: roundPen(bestBeatenPromo),
      couponBeatenByPromo: hasNonStackablePromo,
      couponBelowMinOrder: false,
      couponCandidateDiscountOnBase: roundPen(bestBeatenCandidate),
      extraSavingsOverPromo: 0,
    };
  }

  // ════════════════════════════════════════════════════════════════════════
  // ALCANCE 2 (OPCIONAL): TODO EL CARRITO / PEDIDO COMPLETO
  // ════════════════════════════════════════════════════════════════════════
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
      appliedScope: "entire_order",
      appliedItemIndex: null,
      appliedUnits: totalUnits,
      replacedPromoSavings: 0,
      beatenByPromoSavings: 0,
      couponBeatenByPromo: false,
      couponBelowMinOrder: false,
      couponCandidateDiscountOnBase: couponDisc,
      extraSavingsOverPromo: couponDisc,
    };
  }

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
      appliedScope: "entire_order",
      appliedItemIndex: null,
      appliedUnits: totalUnits,
      replacedPromoSavings: nonStackablePromoSavings,
      beatenByPromoSavings: 0,
      couponBeatenByPromo: false,
      couponBelowMinOrder: false,
      couponCandidateDiscountOnBase: couponOnBase,
      extraSavingsOverPromo: roundPen(couponOnBase - nonStackablePromoSavings),
    };
  }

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
    appliedScope: "entire_order",
    appliedItemIndex: null,
    appliedUnits: 0,
    replacedPromoSavings: 0,
    beatenByPromoSavings: nonStackablePromoSavings,
    couponBeatenByPromo: true,
    couponBelowMinOrder: false,
    couponCandidateDiscountOnBase: couponOnBase,
    extraSavingsOverPromo: 0,
  };
}
