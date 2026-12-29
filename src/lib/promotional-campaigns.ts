import {
  isPricingDiscountExpired,
  type ProductPricingDiscount,
} from "@/lib/pricing-discounts";

export type CampaignTargetScope = "all_store" | "family" | "products";

export interface PromotionalCampaignRecord {
  id: string;
  name: string;
  type: "percentage" | "fixed";
  value: number;
  target_scope: CampaignTargetScope;
  target_families: string[];
  target_product_ids: string[];
  size_scope: "all" | "selected";
  size_ids: string[];
  ends_at: string | null;
  allow_coupon_stacking: boolean;
  is_active: boolean;
  priority: number;
  created_at?: string;
  updated_at?: string;
}

export interface CampaignProductTarget {
  id: string;
  slug: string;
  category: string;
}

export function isCampaignMatchingProduct(
  campaign: PromotionalCampaignRecord,
  product: CampaignProductTarget,
): boolean {
  if (campaign.target_scope === "all_store") {
    return true;
  }
  if (campaign.target_scope === "family") {
    const prodCategory = String(product.category || "wall_art")
      .trim()
      .toLowerCase();
    return (campaign.target_families || []).some(
      (f) => String(f || "").trim().toLowerCase() === prodCategory,
    );
  }
  if (campaign.target_scope === "products") {
    const prodId = String(product.id || "").trim().toLowerCase();
    const prodSlug = String(product.slug || "").trim().toLowerCase();
    return (campaign.target_product_ids || []).some((target) => {
      const clean = String(target || "").trim().toLowerCase();
      return clean === prodId || clean === prodSlug;
    });
  }
  return false;
}

export function campaignToPricingDiscount(
  campaign: PromotionalCampaignRecord,
): ProductPricingDiscount {
  return {
    enabled: Boolean(campaign.is_active),
    label: campaign.name?.trim() || null,
    type: campaign.type === "fixed" ? "fixed" : "percentage",
    value: Number(campaign.value) || 0,
    scope: campaign.size_scope === "selected" ? "selected" : "all",
    sizeIds:
      campaign.size_scope === "selected" && Array.isArray(campaign.size_ids)
        ? campaign.size_ids
        : [],
    endsAt: campaign.ends_at || null,
    allowCouponStacking: Boolean(campaign.allow_coupon_stacking),
  };
}

function getScopeSpecificityRank(scope: CampaignTargetScope): number {
  if (scope === "products") return 3;
  if (scope === "family") return 2;
  return 1;
}

/**
 * Resuelve la campaña promocional vigente para un producto dado.
 *
 * Regla de precedencia (estilo Shopify / Frame & Tail):
 * 1. Solo participan campañas activas (`is_active === true`), con `value > 0` y no vencidas (`UTC-5`).
 * 2. Especificidad: `products` (específica del producto) > `family` (ej. toda la familia Cuadros) > `all_store` (toda la tienda).
 * 3. A igual especificidad, gana mayor `priority`, luego mayor `value`.
 */
export function resolveEffectiveCampaignForProduct(
  product: CampaignProductTarget,
  campaigns: PromotionalCampaignRecord[],
  now: Date = new Date(),
): PromotionalCampaignRecord | null {
  const candidates = campaigns.filter((c) => {
    if (!c.is_active || Number(c.value) <= 0) return false;
    const asDiscount = campaignToPricingDiscount(c);
    if (isPricingDiscountExpired(asDiscount, now.getTime())) return false;
    return isCampaignMatchingProduct(c, product);
  });

  if (candidates.length === 0) return null;

  candidates.sort((a, b) => {
    const specDiff =
      getScopeSpecificityRank(b.target_scope) -
      getScopeSpecificityRank(a.target_scope);
    if (specDiff !== 0) return specDiff;
    const prioDiff = (b.priority || 0) - (a.priority || 0);
    if (prioDiff !== 0) return prioDiff;
    return Number(b.value) - Number(a.value);
  });

  return candidates[0];
}

export function resolveEffectivePricingDiscountForProduct(
  product: CampaignProductTarget,
  campaigns: PromotionalCampaignRecord[],
  now: Date = new Date(),
): ProductPricingDiscount | null {
  const winner = resolveEffectiveCampaignForProduct(product, campaigns, now);
  return winner ? campaignToPricingDiscount(winner) : null;
}
