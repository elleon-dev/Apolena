import { describe, expect, it } from "vitest";
import {
  resolveEffectiveCampaignForProduct,
  resolveEffectivePricingDiscountForProduct,
  type PromotionalCampaignRecord,
} from "@/lib/promotional-campaigns";

const wallArtLaunchCampaign: PromotionalCampaignRecord = {
  id: "camp-wall-art-30",
  name: "Promo De Lanzamiento",
  type: "percentage",
  value: 30,
  target_scope: "family",
  target_families: ["wall_art"],
  target_product_ids: [],
  size_scope: "all",
  size_ids: [],
  ends_at: "2027-01-31",
  allow_coupon_stacking: false,
  is_active: true,
  priority: 10,
};

describe("promotional-campaigns (Unified Multi-Family Campaigns)", () => {
  it("applies 1 single family campaign across all wall_art products without leaking to future families", () => {
    const now = new Date("2026-12-28T15:00:00Z");

    const cuadros = resolveEffectivePricingDiscountForProduct(
      { id: "p1", slug: "cuadros-personalizados", category: "wall_art" },
      [wallArtLaunchCampaign],
      now,
    );
    const duo = resolveEffectivePricingDiscountForProduct(
      { id: "p2", slug: "cuadros-duo", category: "wall_art" },
      [wallArtLaunchCampaign],
      now,
    );
    const mug = resolveEffectivePricingDiscountForProduct(
      { id: "p5", slug: "taza-personalizada", category: "drinkware" },
      [wallArtLaunchCampaign],
      now,
    );

    expect(cuadros?.value).toBe(30);
    expect(cuadros?.label).toBe("Promo De Lanzamiento");
    expect(duo?.value).toBe(30);
    expect(mug).toBeNull();
  });

  it("prioritizes product-specific campaign over family campaign, and family over all_store", () => {
    const now = new Date("2026-12-28T15:00:00Z");
    const storeWide: PromotionalCampaignRecord = {
      ...wallArtLaunchCampaign,
      id: "camp-store-10",
      name: "Store 10%",
      value: 10,
      target_scope: "all_store",
      target_families: [],
    };
    const duoOnly: PromotionalCampaignRecord = {
      ...wallArtLaunchCampaign,
      id: "camp-duo-15",
      name: "Especial Dúo",
      value: 15,
      target_scope: "products",
      target_families: [],
      target_product_ids: ["cuadros-duo"],
    };

    const campaigns = [storeWide, wallArtLaunchCampaign, duoOnly];

    expect(
      resolveEffectiveCampaignForProduct(
        { id: "p2", slug: "cuadros-duo", category: "wall_art" },
        campaigns,
        now,
      )?.id,
    ).toBe("camp-duo-15");

    expect(
      resolveEffectiveCampaignForProduct(
        { id: "p1", slug: "cuadros-personalizados", category: "wall_art" },
        campaigns,
        now,
      )?.id,
    ).toBe("camp-wall-art-30");

    expect(
      resolveEffectiveCampaignForProduct(
        { id: "p6", slug: "polo-oversize", category: "apparel" },
        campaigns,
        now,
      )?.id,
    ).toBe("camp-store-10");
  });

  it("ignores paused or expired campaigns and restores base pricing cleanly", () => {
    const expiredCampaign: PromotionalCampaignRecord = {
      ...wallArtLaunchCampaign,
      ends_at: "2026-01-01",
    };
    const pausedCampaign: PromotionalCampaignRecord = {
      ...wallArtLaunchCampaign,
      is_active: false,
    };

    const now = new Date("2026-12-28T15:00:00Z");
    expect(
      resolveEffectivePricingDiscountForProduct(
        { id: "p1", slug: "cuadros-personalizados", category: "wall_art" },
        [expiredCampaign, pausedCampaign],
        now,
      ),
    ).toBeNull();
  });
});
