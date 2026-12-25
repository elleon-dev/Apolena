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
  resolveBestDiscountOrder,
} from "@/lib/pricing-discounts";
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
  const isFotolienzo =
    rawItem.product_type === "fotolienzo" ||
    rawItem.customizations?.product_type === "fotolienzo" ||
    rawItem.customizations?.theme_id === "fotolienzo" ||
    rawItem.product_id === "fotolienzo" ||
    rawItem.product_id === DEFAULT_FOTOLIENZO_PRODUCT.id;

  if (isFotolienzo) {
    return (
      products.find(
        (p) =>
          p.slug === "fotolienzo" ||
          p.product_type === "fotolienzo" ||
          p.id === rawItem.product_id,
      ) || DEFAULT_FOTOLIENZO_PRODUCT
    );
  }

  const isPencilPortrait =
    rawItem.product_type === "retrato_lapiz" ||
    rawItem.customizations?.product_type === "retrato_lapiz" ||
    rawItem.customizations?.theme_id === "retrato-a-lapiz" ||
    rawItem.product_id === "retrato-a-lapiz" ||
    rawItem.product_id === DEFAULT_PENCIL_PORTRAIT_PRODUCT.id;

  if (isPencilPortrait) {
    return (
      products.find(
        (p) =>
          p.slug === "retrato-a-lapiz" ||
          p.product_type === "retrato_lapiz" ||
          p.id === rawItem.product_id,
      ) || DEFAULT_PENCIL_PORTRAIT_PRODUCT
    );
  }

  const isDuoWallArt =
    rawItem.product_type === "cuadros_duo" ||
    rawItem.customizations?.product_type === "cuadros_duo" ||
    rawItem.product_id === "cuadros-duo" ||
    rawItem.product_id === DEFAULT_DUO_WALL_ART_PRODUCT.id;

  if (isDuoWallArt) {
    return (
      products.find(
        (p) =>
          p.slug === "cuadros-duo" ||
          p.product_type === "cuadros_duo" ||
          p.id === rawItem.product_id,
      ) || DEFAULT_DUO_WALL_ART_PRODUCT
    );
  }

  return (
    products.find(
      (p) =>
        p.id === rawItem.product_id ||
        p.slug === "cuadros-personalizados" ||
        p.slug === "personalized-wall-art",
    ) ||
    products[0] ||
    DEFAULT_WALL_ART_PRODUCT
  );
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

  const itemsSummary: AuthoritativeQuoteItem[] = input.items.map((rawItem, index) => {
    const product = resolveCatalogProduct(rawItem, products);
    const cfg = product.customization_config;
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

    const qty = Math.min(20, Math.max(1, Math.floor(Number(rawItem.quantity) || 1)));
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
      catalogDiscountLabel: matchedSize.promoCampaignLabel || matchedSize.promoBadgeLabel || null,
      allowCouponStacking,
      framePricePen,
      finishPricePen,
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

  const shippingRates = settings.SHIPPING_RATES_CONFIG;
  const isLima =
    String(input.department || "").trim().toLowerCase() === "lima";
  const shippingCostPen = Number(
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
