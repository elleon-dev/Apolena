import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db-service", () => ({
  getProducts: vi.fn().mockResolvedValue([]),
}));

import {
  ALL_SEO_PRODUCT_SLUGS,
  buildResolvedProductSeoData,
} from "@/lib/seo-products";
import sitemap from "@/app/sitemap";
import type { ProductRecord } from "@/lib/db-service";

function makeMockProduct(
  slug: string,
  productType: string,
  basePricePen: number,
  discountPercent = 30,
): ProductRecord {
  return {
    id: `prod-${slug}`,
    slug,
    title: slug,
    description: "",
    base_price: basePricePen,
    currency: "PEN",
    product_type: productType,
    status: "active",
    image_url: null,
    customization_config: {
      sizes: [
        {
          id: "small",
          label: "Pequeño (S)",
          cmDimensions: "20 × 30 cm",
          inchesDimensions: '8 × 12"',
          widthCm: 20,
          heightCm: 30,
          pricePen: basePricePen,
          isAvailable: true,
        },
        {
          id: "medium",
          label: "Mediano (M)",
          cmDimensions: "30 × 40 cm",
          inchesDimensions: '12 × 16"',
          widthCm: 30,
          heightCm: 40,
          pricePen: basePricePen + 30,
          isAvailable: false,
        },
        {
          id: "large",
          label: "Grande (L)",
          cmDimensions: "40 × 60 cm",
          inchesDimensions: '16 × 24"',
          widthCm: 40,
          heightCm: 60,
          pricePen: basePricePen + 50,
          isAvailable: true,
        },
      ],
      pricingDiscount: {
        enabled: discountPercent > 0,
        label: "Promo De Lanzamiento",
        type: "percentage",
        value: discountPercent,
        scope: "all",
        sizeIds: [],
        endsAt: "2099-01-31",
        allowCouponStacking: false,
      },
    },
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  } as unknown as ProductRecord;
}

describe("SEO products structured data and sitemap hygiene", () => {
  it("computes real discounted prices from DB sizes and excludes unavailable sizes", () => {
    const product = makeMockProduct("fotolienzo", "fotolienzo", 130, 30);
    const data = buildResolvedProductSeoData("fotolienzo", product);

    expect(data.sizes).toHaveLength(2);
    expect(data.lowPricePen).toBe(91);
    expect(data.originalLowPricePen).toBe(130);
    expect(data.priceValidUntil).toBe("2099-01-31");

    const offers = data.productJsonLd.offers as {
      lowPrice: string;
      offerCount: string;
      offers: Array<{ price: string; priceCurrency: string; availability: string }>;
    };
    expect(offers.lowPrice).toBe("91.00");
    expect(offers.offerCount).toBe("2");
    expect(offers.offers[0].price).toBe("91.00");
    expect(offers.offers[0].priceCurrency).toBe("PEN");
    expect(offers.offers[0].availability).toBe("https://schema.org/InStock");
  });

  it("generates valid Product, BreadcrumbList, and FAQPage schemas without fake aggregateRating or AI jargon", () => {
    for (const slug of ALL_SEO_PRODUCT_SLUGS) {
      const data = buildResolvedProductSeoData(slug, undefined);

      expect(data.productJsonLd["@type"]).toBe("Product");
      expect(data.productJsonLd.aggregateRating).toBeUndefined();
      expect(data.breadcrumbJsonLd["@type"]).toBe("BreadcrumbList");
      expect(data.faqJsonLd["@type"]).toBe("FAQPage");

      const serialized = JSON.stringify({
        intro: data.spec.intro,
        highlights: data.spec.highlights,
        faqs: data.spec.faqs,
      });
      expect(serialized).not.toMatch(/\b(IA|inteligencia artificial)\b/i);
    }
  });

  it("keeps sitemap clean of noindex pages and non-HTML files", async () => {
    const entries = await sitemap();
    const urls = entries.map((e) => e.url);

    expect(urls.some((u) => u.includes("/libro-de-reclamaciones"))).toBe(false);
    expect(urls.some((u) => u.includes("/llms.txt"))).toBe(false);
    expect(urls.some((u) => u.includes("/cart"))).toBe(false);
    expect(urls.some((u) => u.includes("/checkout"))).toBe(false);
    expect(urls.some((u) => u.includes("/preview/"))).toBe(false);
    expect(urls.some((u) => u.endsWith("/productos"))).toBe(true);
    expect(urls.some((u) => u.endsWith("/productos/mas-vendidos"))).toBe(true);
    expect(urls.some((u) => u.endsWith("/productos/colecciones"))).toBe(true);
    expect(urls.some((u) => u.endsWith("/productos/fotolienzo"))).toBe(true);
    expect(urls.some((u) => u.endsWith("/producto/retrato-a-lapiz"))).toBe(true);
    expect(urls.some((u) => u.endsWith("/quienes-somos"))).toBe(true);
  });
});
