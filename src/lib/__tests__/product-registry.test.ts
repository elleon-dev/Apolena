import { describe, expect, it } from "vitest";
import {
  getProductFamilyMeta,
  humanizeSlugOrType,
  isWallArtCanvasProduct,
  listAllProductFamilies,
  normalizeFulfillmentType,
  normalizeVariantSchema,
  resolveProductRoute,
} from "@/lib/product-registry";
import { buildCartItemSignature } from "@/lib/cart";

describe("product-registry (Multi-Family Isolation)", () => {
  it("shares wall-art canvas options ONLY for wall_art_canvas family", () => {
    expect(
      isWallArtCanvasProduct({
        category: "wall_art",
        variant_schema: "wall_art_canvas",
      }),
    ).toBe(true);
    expect(isWallArtCanvasProduct({ slug: "cuadros-duo" })).toBe(true);
    expect(isWallArtCanvasProduct({ slug: "fotolienzo" })).toBe(true);

    // Futuras categorías: tazas, almohadas, polos, accesorios y digital JAMÁS heredan tablas de cuadros
    expect(
      isWallArtCanvasProduct({
        category: "drinkware",
        variant_schema: "option_groups",
      }),
    ).toBe(false);
    expect(isWallArtCanvasProduct({ category: "home_decor" })).toBe(false);
    expect(isWallArtCanvasProduct({ category: "apparel" })).toBe(false);
    expect(isWallArtCanvasProduct({ category: "digital" })).toBe(false);
  });

  it("resolves family defaults cleanly for future categories", () => {
    const drinkware = getProductFamilyMeta("drinkware");
    expect(drinkware.sharesCanvasComponents).toBe(false);
    expect(drinkware.supportsPrintBleedExport).toBe(false);
    expect(drinkware.defaultVariantSchema).toBe("option_groups");
    expect(drinkware.requiresShippingAddress).toBe(true);

    const digital = getProductFamilyMeta("digital");
    expect(digital.defaultFulfillmentType).toBe("digital_only");
    expect(digital.requiresShippingAddress).toBe(false);

    expect(normalizeVariantSchema(undefined, "apparel")).toBe("option_groups");
    expect(normalizeFulfillmentType(undefined, "digital")).toBe("digital_only");
    expect(resolveProductRoute({ slug: "taza-magica" })).toBe(
      "/products/taza-magica",
    );
    expect(humanizeSlugOrType("polo_oversize")).toBe("Polo Oversize");
    expect(listAllProductFamilies().length).toBeGreaterThanOrEqual(6);
  });

  it("differentiates cart item signatures when selected_options differ (tazas, polos, almohadas)", () => {
    const baseItem = {
      product_id: "prod-polo-1",
      generated_art_url: "https://cdn.example.com/art.webp",
      unit_price: 89,
      customizations: {
        product_type: "polo_oversize",
        selected_options: [
          {
            group_id: "apparel-size",
            group_name: "Talla",
            value_id: "size-m",
            value_label: "M",
            price_modifier_pen: 0,
          },
          {
            group_id: "apparel-color",
            group_name: "Color",
            value_id: "color-black",
            value_label: "Negro",
            price_modifier_pen: 5,
          },
        ],
      },
    };

    const reorderedSame = {
      ...baseItem,
      customizations: {
        ...baseItem.customizations,
        selected_options: [...baseItem.customizations.selected_options].reverse(),
      },
    };

    const differentSize = {
      ...baseItem,
      customizations: {
        ...baseItem.customizations,
        selected_options: [
          {
            group_id: "apparel-size",
            group_name: "Talla",
            value_id: "size-xl",
            value_label: "XL",
            price_modifier_pen: 10,
          },
          baseItem.customizations.selected_options[1],
        ],
      },
    };

    expect(buildCartItemSignature(baseItem)).toBe(
      buildCartItemSignature(reorderedSame),
    );
    expect(buildCartItemSignature(baseItem)).not.toBe(
      buildCartItemSignature(differentSize),
    );
  });
});
