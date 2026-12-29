import crypto from "crypto";
import { validateCouponCode } from "@/lib/coupons";
import {
  DEFAULT_DUO_WALL_ART_PRODUCT,
  DEFAULT_FOTOLIENZO_PRODUCT,
  DEFAULT_PENCIL_PORTRAIT_PRODUCT,
  DEFAULT_WALL_ART_PRODUCT,
  getPlatformSettings,
  getProducts,
  type ProductRecord,
} from "@/lib/db-service";
import {
  applyPricingDiscountToSizes,
  isPricingDiscountActive,
  resolveBestDiscountOrder,
} from "@/lib/pricing-discounts";
import {
  isWallArtCanvasProduct,
  normalizeFulfillmentType,
} from "@/lib/product-registry";
import {
  ACTIVE_PUBLIC_CURRENCIES,
  convertFromPen,
  DEFAULT_CURRENCY,
  normalizeCurrency,
  toMinorUnits,
} from "@/lib/payments/currencies";
import type { SupportedCurrency } from "@/lib/payments/types";

export class QuoteCouponError extends Error {
  code = "INVALID_COUPON";
  status = 400;

  constructor(message: string) {
    super(message);
    this.name = "QuoteCouponError";
  }
}

export interface QuoteRequestItem {
  product_id?: string | null;
  product_type?: string | null;
  size_id?: string | null;
  frame_id?: string | null;
  finish_mode?: string | null;
  selected_options?:
    | Record<string, string | string[]>
    | Array<{ group_id: string; value_id: string }>;
  quantity?: number;
  customizations?: Record<string, any>;
}

export interface AuthoritativeQuoteInput {
  items: QuoteRequestItem[];
  department: string;
  couponCode?: string | null;
  currency?: string | null;
}

export interface AuthoritativeQuoteItem {
  index: number;
  productId: string;
  productType: string;
  quantity: number;
  unitPricePen: number;
  originalSizePricePen: number;
  catalogDiscountPen: number;
  catalogDiscountLabel: string | null;
  allowCouponStacking: boolean;
  framePricePen: number;
  finishPricePen: number;
  subtotalPen: number;
}

export interface AuthoritativeQuoteResult {
  currency: SupportedCurrency;
  subtotalPen: number;
  discountAmountPen: number;
  shippingCostPen: number;
  totalPen: number;
  totalInCurrency: number;
  amountMinor: number;
  isCourtesyOrder: boolean;
  appliedCouponCode: string | null;
  itemsSummary: AuthoritativeQuoteItem[];
  quoteToken: string;
}

function getQuoteSecret(): string {
  return (
    process.env.SESSION_SECRET ||
    process.env.AUTH_SECRET ||
    process.env.INTEGRATIONS_ENCRYPTION_KEY ||
    process.env.DATABASE_URL ||
    "apolena-quote-fallback"
  );
}

function signQuoteToken(payload: {
  currency: SupportedCurrency;
  amountMinor: number;
  totalPen: number;
  couponCode: string | null;
  exp: number;
}): string {
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", getQuoteSecret())
    .update(encoded)
    .digest("base64url")
    .slice(0, 24);
  return `${encoded}.${sig}`;
}

export function verifyQuoteToken(token?: string | null): boolean {
  if (!token || typeof token !== "string") return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [encoded, sig] = parts;
  const expected = crypto
    .createHmac("sha256", getQuoteSecret())
    .update(encoded)
    .digest("base64url")
    .slice(0, 24);
  if (sig.length !== expected.length) return false;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) {
    return false;
  }
  try {
    const data = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
    return typeof data?.exp === "number" && Date.now() <= data.exp;
  } catch {
    return false;
  }
}

function resolveCatalogProduct(
  rawItem: QuoteRequestItem,
  products: ProductRecord[],
): ProductRecord {
  const rawProductId = String(rawItem.product_id || "").trim();
  const rawProductType = String(
    rawItem.product_type || rawItem.customizations?.product_type || "",
  )
    .trim()
    .toLowerCase();

  // 1. Resolución directa data-driven por ID, slug o product_type (soporta cualquier producto futuro)
  if (rawProductId) {
    const exactByIdOrSlug = products.find(
      (p) => p.id === rawProductId || p.slug === rawProductId,
    );
    if (exactByIdOrSlug) return exactByIdOrSlug;
  }
  if (rawProductType) {
    const exactByType = products.find(
      (p) =>
        p.product_type.toLowerCase() === rawProductType ||
        p.slug.toLowerCase() === rawProductType.replace(/_/g, "-"),
    );
    if (exactByType) return exactByType;
  }

  // 2. Retrocompatibilidad con alias históricos de los 4 productos de cuadros
  const isFotolienzo =
    rawProductType === "fotolienzo" ||
    rawItem.customizations?.theme_id === "fotolienzo" ||
    rawProductId === "fotolienzo" ||
    rawProductId === DEFAULT_FOTOLIENZO_PRODUCT.id;

  if (isFotolienzo) {
    return (
      products.find(
        (p) => p.slug === "fotolienzo" || p.product_type === "fotolienzo",
      ) || DEFAULT_FOTOLIENZO_PRODUCT
    );
  }

  const isPencilPortrait =
    rawProductType === "retrato_lapiz" ||
    rawItem.customizations?.theme_id === "retrato-a-lapiz" ||
    rawProductId === "retrato-a-lapiz" ||
    rawProductId === DEFAULT_PENCIL_PORTRAIT_PRODUCT.id;

  if (isPencilPortrait) {
    return (
      products.find(
        (p) =>
          p.slug === "retrato-a-lapiz" || p.product_type === "retrato_lapiz",
      ) || DEFAULT_PENCIL_PORTRAIT_PRODUCT
    );
  }

  const isDuoWallArt =
    rawProductType === "cuadros_duo" ||
    rawProductId === "cuadros-duo" ||
    rawProductId === DEFAULT_DUO_WALL_ART_PRODUCT.id;

  if (isDuoWallArt) {
    return (
      products.find(
        (p) => p.slug === "cuadros-duo" || p.product_type === "cuadros_duo",
      ) || DEFAULT_DUO_WALL_ART_PRODUCT
    );
  }

  return (
    products.find(
      (p) =>
        p.slug === "cuadros-personalizados" ||
        p.slug === "personalized-wall-art",
    ) ||
    products[0] ||
    DEFAULT_WALL_ART_PRODUCT
  );
}

function extractRequestedOptionValueIds(
  rawItem: QuoteRequestItem,
): Map<string, string[]> {
  const map = new Map<string, string[]>();
  const source =
    rawItem.selected_options ?? rawItem.customizations?.selected_options;
  if (!source) return map;

  if (Array.isArray(source)) {
    for (const entry of source) {
      if (!entry || typeof entry !== "object") continue;
      const gId = String((entry as any).group_id || "").trim();
      const vId = String((entry as any).value_id || "").trim();
      if (!gId || !vId) continue;
      const prev = map.get(gId) || [];
      if (!prev.includes(vId)) prev.push(vId);
      map.set(gId, prev);
    }
  } else if (typeof source === "object") {
    for (const [gId, rawVal] of Object.entries(source)) {
      if (!gId) continue;
      const values = Array.isArray(rawVal)
        ? rawVal.map((v) => String(v || "").trim()).filter(Boolean)
        : [String(rawVal || "").trim()].filter(Boolean);
      if (values.length > 0) map.set(gId, values);
    }
  }
  return map;
}

/**
 * Calcula el total autoritativo del pedido directamente desde la base de datos.
 * Jamás confía en `unit_price` ni `shipping_cost` enviados por el cliente.
 */
export async function computeAuthoritativeCheckoutQuote(
  input: AuthoritativeQuoteInput,
): Promise<AuthoritativeQuoteResult> {
  if (!Array.isArray(input.items) || input.items.length === 0) {
    throw new Error("Tu carrito está vacío.");
  }

  const currency = normalizeCurrency(input.currency, DEFAULT_CURRENCY);
  if (!ACTIVE_PUBLIC_CURRENCIES.includes(currency)) {
    throw new Error(
      `La moneda ${currency} aún no está habilitada para cobros. Los pagos se procesan actualmente en Soles (PEN).`
    );
  }
  const [products, settings] = await Promise.all([
    getProducts(true),
    getPlatformSettings(),
  ]);

  const resolvedFulfillments: string[] = [];

  const itemsSummary: AuthoritativeQuoteItem[] = input.items.map((rawItem, index) => {
    const product = resolveCatalogProduct(rawItem, products);
    const cfg = product.customization_config || ({} as any);
    const qty = Math.min(20, Math.max(1, Math.floor(Number(rawItem.quantity) || 1)));
    const fulfillment = normalizeFulfillmentType(
      product.fulfillment_type,
      product.category,
    );
    resolvedFulfillments.push(fulfillment);

    // ── Rama A: Familia Cuadros / Lienzos 300 DPI (`wall_art_canvas`) ──
    if (isWallArtCanvasProduct(product)) {
      const sizeId =
        rawItem.size_id ||
        rawItem.customizations?.size_id ||
        cfg.sizes?.[0]?.id;
      const frameId =
        rawItem.frame_id ||
        rawItem.customizations?.frame_id ||
        "canvas-bastidor";
      const finishMode =
        rawItem.finish_mode ||
        rawItem.customizations?.finish_mode ||
        "full-bleed";

      const resolvedSizes = applyPricingDiscountToSizes(
        cfg.sizes || [],
        cfg.pricingDiscount,
      );
      const matchedSize =
        resolvedSizes.find((s) => s.id === sizeId && s.isAvailable !== false) ||
        resolvedSizes.find((s) => s.id === sizeId) ||
        resolvedSizes.find((s) => s.isAvailable !== false) ||
        resolvedSizes[0];

      if (!matchedSize) {
        throw new Error("No se encontró una medida válida en el catálogo.");
      }

      const matchedFrame =
        (cfg.frames || []).find((f) => f.id === frameId) ||
        (cfg.frames || [])[0];
      const matchedFinish = (cfg.finishes || []).find(
        (fin) => fin.id === finishMode,
      );

      const sizeEffectivePen = Number(matchedSize.pricePen || 0);
      const originalSizePricePen = Number(
        matchedSize.originalPricePen ?? matchedSize.pricePen ?? 0,
      );
      const catalogDiscountPen = Number(matchedSize.promoDiscountPen || 0);
      const allowCouponStacking = matchedSize.allowCouponStacking !== false;
      const framePricePen = Number(matchedFrame?.priceModifierPen || 0);
      const finishPricePen = Number(matchedFinish?.priceModifierPen || 0);

      const unitPricePen = Number(
        Math.max(0, sizeEffectivePen + framePricePen + finishPricePen).toFixed(2),
      );
      const subtotalPen = Number((unitPricePen * qty).toFixed(2));

      return {
        index,
        productId: product.id,
        productType: product.product_type,
        quantity: qty,
        unitPricePen,
        originalSizePricePen,
        catalogDiscountPen,
        catalogDiscountLabel:
          matchedSize.promoCampaignLabel || matchedSize.promoBadgeLabel || null,
        allowCouponStacking,
        framePricePen,
        finishPricePen,
        subtotalPen,
      };
    }

    // ── Rama B: Productos Multi-Categoría con Grupos de Opciones Propios o Precio Fijo (Tazas, Almohadas, Polos, Digital) ──
    const originalBasePen = Number(product.base_price || 0);
    const activePromo = isPricingDiscountActive(cfg.pricingDiscount)
      ? cfg.pricingDiscount
      : null;
    let catalogDiscountPen = 0;
    if (activePromo && originalBasePen > 0) {
      catalogDiscountPen =
        activePromo.type === "percentage"
          ? Number(((originalBasePen * activePromo.value) / 100).toFixed(2))
          : Number(Math.min(originalBasePen, activePromo.value).toFixed(2));
    }
    const baseEffectivePen = Math.max(
      0,
      Number((originalBasePen - catalogDiscountPen).toFixed(2)),
    );

    const requestedMap = extractRequestedOptionValueIds(rawItem);
    const optionGroups = Array.isArray(product.option_groups)
      ? product.option_groups.filter((g) => g.is_active !== false)
      : [];

    let optionsModifierPen = 0;
    for (const group of optionGroups) {
      const availableValues = (group.values || []).filter(
        (v) => v.is_available !== false,
      );
      if (availableValues.length === 0) continue;

      const requestedIds = requestedMap.get(group.id) || [];
      if (group.selection_type === "multiple") {
        const matched = availableValues.filter((v) =>
          requestedIds.includes(v.id),
        );
        for (const v of matched) {
          optionsModifierPen += Number(v.price_modifier_pen || 0);
        }
      } else {
        const matched =
          availableValues.find((v) => requestedIds.includes(v.id)) ||
          (group.is_required ? availableValues[0] : undefined);
        if (matched) {
          optionsModifierPen += Number(matched.price_modifier_pen || 0);
        }
      }
    }

    const unitPricePen = Number(
      Math.max(0, baseEffectivePen + optionsModifierPen).toFixed(2),
    );
    const subtotalPen = Number((unitPricePen * qty).toFixed(2));

    return {
      index,
      productId: product.id,
      productType: product.product_type,
      quantity: qty,
      unitPricePen,
      originalSizePricePen: originalBasePen,
      catalogDiscountPen,
      catalogDiscountLabel: activePromo?.label || null,
      allowCouponStacking: activePromo?.allowCouponStacking === true,
      framePricePen: Number(optionsModifierPen.toFixed(2)),
      finishPricePen: 0,
      subtotalPen,
    };
  });

  const discountItemsInput = itemsSummary.map((it) => ({
    unitPriceWithPromo: it.unitPricePen,
    quantity: it.quantity,
    catalogDiscountUnitPen: it.catalogDiscountPen,
    allowCouponStacking: it.allowCouponStacking,
  }));

  let appliedCouponCode: string | null = null;
  let effectiveResolution = resolveBestDiscountOrder(discountItemsInput, null);

  if (input.couponCode && input.couponCode.trim()) {
    const couponCheck = await validateCouponCode(
      input.couponCode.trim(),
      effectiveResolution.validationSubtotalForCoupon,
    );
    if (!couponCheck.valid || !couponCheck.coupon) {
      throw new QuoteCouponError(
        couponCheck.error || "El cupón de descuento ingresado no es válido.",
      );
    }

    const withCoupon = resolveBestDiscountOrder(
      discountItemsInput,
      couponCheck.coupon,
    );
    if (withCoupon.couponBeatenByPromo) {
      throw new QuoteCouponError(
        `Tu descuento promocional actual (-S/ ${withCoupon.beatenByPromoSavings.toFixed(2)}) supera al cupón ${couponCheck.coupon.code}.`,
      );
    }

    effectiveResolution = withCoupon;
    appliedCouponCode = couponCheck.coupon.code;
  }

  const allItemsDigitalOnly =
    resolvedFulfillments.length > 0 &&
    resolvedFulfillments.every((f) => f === "digital_only");
  const shippingRates = settings.SHIPPING_RATES_CONFIG;
  const isLima =
    String(input.department || "").trim().toLowerCase() === "lima";
  const shippingCostPen = allItemsDigitalOnly
    ? 0
    : Number(
        (isLima
          ? shippingRates.lima_metropolitana_pen
          : shippingRates.provincias_pen
        ).toFixed(2),
      );

  const subtotalPen = Number(effectiveResolution.effectiveSubtotal.toFixed(2));
  const discountAmountPen = Number(
    effectiveResolution.effectiveCouponDiscount.toFixed(2),
  );
  const totalPen = Number(
    Math.max(0, effectiveResolution.finalProductsTotal + shippingCostPen).toFixed(2),
  );
  const isCourtesyOrder = totalPen <= 0 && discountAmountPen > 0;

  const totalInCurrency = convertFromPen(totalPen, currency);
  const amountMinor = toMinorUnits(totalInCurrency, currency);

  const quoteToken = signQuoteToken({
    currency,
    amountMinor,
    totalPen,
    couponCode: appliedCouponCode,
    exp: Date.now() + 15 * 60 * 1000,
  });

  return {
    currency,
    subtotalPen,
    discountAmountPen,
    shippingCostPen,
    totalPen,
    totalInCurrency,
    amountMinor,
    isCourtesyOrder,
    appliedCouponCode,
    itemsSummary,
    quoteToken,
  };
}
