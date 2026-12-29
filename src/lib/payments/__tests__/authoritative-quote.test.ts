import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CouponValidationResult } from "@/lib/coupons";

const mocks = vi.hoisted(() => ({
  getProducts: vi.fn(),
  getPlatformSettings: vi.fn(),
  validateCouponCode: vi.fn(),
}));

vi.mock("@/lib/db-service", () => ({
  DEFAULT_WALL_ART_PRODUCT: {
    id: "prod-wall-art",
    slug: "cuadros-personalizados",
    product_type: "cuadros_personalizados",
    customization_config: { sizes: [], frames: [], finishes: [] },
  },
  DEFAULT_FOTOLIENZO_PRODUCT: {
    id: "prod-fotolienzo",
    slug: "fotolienzo",
    product_type: "fotolienzo",
    customization_config: { sizes: [], frames: [], finishes: [] },
  },
  DEFAULT_PENCIL_PORTRAIT_PRODUCT: {
    id: "prod-retrato-lapiz",
    slug: "retrato-a-lapiz",
    product_type: "retrato_lapiz",
    customization_config: { sizes: [], frames: [], finishes: [] },
  },
  DEFAULT_DUO_WALL_ART_PRODUCT: {
    id: "prod-cuadros-duo",
    slug: "cuadros-duo",
    product_type: "cuadros_duo",
    customization_config: { sizes: [], frames: [], finishes: [] },
  },
  getProducts: mocks.getProducts,
  getPlatformSettings: mocks.getPlatformSettings,
}));

vi.mock("@/lib/coupons", () => ({
  validateCouponCode: mocks.validateCouponCode,
}));

import {
  computeAuthoritativeCheckoutQuote,
  verifyQuoteToken,
} from "@/lib/payments/authoritative-quote";

function buildMockProducts(opts?: {
  promoEnabled?: boolean;
  promoValue?: number;
  allowCouponStacking?: boolean;
}) {
  return [
    {
      id: "prod-wall-art",
      slug: "cuadros-personalizados",
      product_type: "cuadros_personalizados",
      customization_config: {
        pricingDiscount: opts?.promoEnabled
          ? {
              enabled: true,
              type: "percentage",
              value: opts.promoValue ?? 20,
              scope: "all",
              sizeIds: [],
              allowCouponStacking: opts.allowCouponStacking ?? false,
              campaignLabel: "Promo Temporada",
              badgeLabel: "-20%",
              startsAt: null,
              endsAt: null,
            }
          : { enabled: false },
        sizes: [
          { id: "size-30x40", label: "30x40 cm", pricePen: 160, isAvailable: true },
          { id: "size-60x90", label: "60x90 cm", pricePen: 280, isAvailable: true },
        ],
        frames: [
          { id: "canvas-bastidor", name: "Bastidor 3D", priceModifierPen: 0 },
          { id: "frame-gold", name: "Marco Gold", priceModifierPen: 50 },
        ],
        finishes: [
          { id: "full-bleed", name: "Full Bleed", priceModifierPen: 0 },
        ],
      },
    },
    {
      id: "prod-fotolienzo",
      slug: "fotolienzo",
      product_type: "fotolienzo",
      customization_config: {
        pricingDiscount: { enabled: false },
        sizes: [
          { id: "foto-40x60", label: "40x60 cm", pricePen: 180, isAvailable: true },
        ],
        frames: [
          { id: "canvas-bastidor", name: "Bastidor 3D", priceModifierPen: 0 },
        ],
        finishes: [],
      },
    },
  ];
}

describe("payments/authoritative-quote", () => {
  beforeEach(() => {
    mocks.getProducts.mockResolvedValue(buildMockProducts());
    mocks.getPlatformSettings.mockResolvedValue({
      SHIPPING_RATES_CONFIG: {
        lima_metropolitana_pen: 0,
        provincias_pen: 20,
      },
    });
    mocks.validateCouponCode.mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("rejects empty cart and currencies not enabled in ACTIVE_PUBLIC_CURRENCIES", async () => {
    await expect(
      computeAuthoritativeCheckoutQuote({
        items: [],
        department: "Lima",
      }),
    ).rejects.toThrow("Tu carrito está vacío.");

    await expect(
      computeAuthoritativeCheckoutQuote({
        items: [{ product_id: "prod-wall-art", customizations: { size_id: "size-30x40" } }],
        department: "Lima",
        currency: "USD",
      }),
    ).rejects.toThrow("La moneda USD aún no está habilitada");
  });

  it("computes authoritative prices from PostgreSQL ignoring client tampering (Lima vs Provincias)", async () => {
    const limaQuote = await computeAuthoritativeCheckoutQuote({
      items: [
        {
          product_id: "prod-wall-art",
          quantity: 1,
          customizations: {
            size_id: "size-60x90",
            frame_id: "frame-gold",
            unit_price: 1, // intento de manipulación del cliente
          },
        },
      ],
      department: "  lima ",
    });

    expect(limaQuote.currency).toBe("PEN");
    expect(limaQuote.subtotalPen).toBe(330);
    expect(limaQuote.shippingCostPen).toBe(0);
    expect(limaQuote.totalPen).toBe(330);
    expect(limaQuote.amountMinor).toBe(33000);
    expect(limaQuote.isCourtesyOrder).toBe(false);
    expect(verifyQuoteToken(limaQuote.quoteToken)).toBe(true);

    const provinciaQuote = await computeAuthoritativeCheckoutQuote({
      items: [
        {
          product_id: "prod-wall-art",
          quantity: 1,
          customizations: { size_id: "size-30x40", frame_id: "canvas-bastidor" },
        },
      ],
      department: "Arequipa",
    });

    expect(provinciaQuote.subtotalPen).toBe(160);
    expect(provinciaQuote.shippingCostPen).toBe(20);
    expect(provinciaQuote.totalPen).toBe(180);
    expect(provinciaQuote.amountMinor).toBe(18000);
  });

  it("calculates multi-product carts and clamps quantity between 1 and 20", async () => {
    const quote = await computeAuthoritativeCheckoutQuote({
      items: [
        {
          product_id: "prod-wall-art",
          quantity: 2,
          customizations: { size_id: "size-30x40", frame_id: "canvas-bastidor" },
        },
        {
          product_id: "prod-fotolienzo",
          product_type: "fotolienzo",
          quantity: 99, // debe limitarse a 20
          customizations: { size_id: "foto-40x60", frame_id: "canvas-bastidor" },
        },
      ],
      department: "Lima",
    });

    expect(quote.itemsSummary[0].quantity).toBe(2);
    expect(quote.itemsSummary[1].quantity).toBe(20);
    expect(quote.subtotalPen).toBe(2 * 160 + 20 * 180);
    expect(quote.totalPen).toBe(3920);
    expect(quote.amountMinor).toBe(392000);
  });

  it("applies single_unit coupon replacing non-stackable promo on ONLY 1 unit when qty > 1", async () => {
    // Promo -20% en size-60x90 (280 -> 224, descuento S/ 56) + Marco Gold (50) => unitPriceWithPromo = 274
    // Cupón TEST50 (-50% single_unit) sobre base 330 => S/ 165 ahorro > S/ 56 promo
    // Total esperado para qty=3: 1 unidad con cupón (330 - 165 = 165) + 2 unidades con promo (2 * 274 = 548) = 713
    mocks.getProducts.mockResolvedValue(
      buildMockProducts({
        promoEnabled: true,
        promoValue: 20,
        allowCouponStacking: false,
      }),
    );

    const couponRes: CouponValidationResult = {
      valid: true,
      coupon: {
        id: "cp-1",
        code: "TEST50",
        type: "percentage",
        value: 50,
        applyScope: "single_unit",
        minOrderAmount: 0,
      },
      discountAmount: 165,
      finalSubtotal: 165,
    };
    mocks.validateCouponCode.mockResolvedValue(couponRes);

    const quote = await computeAuthoritativeCheckoutQuote({
      items: [
        {
          product_id: "prod-wall-art",
          quantity: 3,
          customizations: { size_id: "size-60x90", frame_id: "frame-gold" },
        },
      ],
      department: "Lima",
      couponCode: "TEST50",
    });

    expect(quote.appliedCouponCode).toBe("TEST50");
    expect(quote.discountAmountPen).toBe(165);
    expect(quote.totalPen).toBe(713);
    expect(quote.amountMinor).toBe(71300);
  });

  it("applies entire_order coupon replacing non-stackable promo across all units", async () => {
    mocks.getProducts.mockResolvedValue(
      buildMockProducts({
        promoEnabled: true,
        promoValue: 20,
        allowCouponStacking: false,
      }),
    );
    mocks.validateCouponCode.mockResolvedValue({
      valid: true,
      coupon: {
        id: "cp-2",
        code: "VIP50ALL",
        type: "percentage",
        value: 50,
        applyScope: "entire_order",
        minOrderAmount: 0,
      },
      discountAmount: 330,
      finalSubtotal: 330,
    });

    const quote = await computeAuthoritativeCheckoutQuote({
      items: [
        {
          product_id: "prod-wall-art",
          quantity: 2,
          customizations: { size_id: "size-60x90", frame_id: "frame-gold" },
        },
      ],
      department: "Lima",
      couponCode: "VIP50ALL",
    });

    // Base 2 * 330 = 660; -50% = 330
    expect(quote.totalPen).toBe(330);
    expect(quote.discountAmountPen).toBe(330);
  });

  it("rejects non-stackable coupon when active catalog promo already gives greater savings", async () => {
    mocks.getProducts.mockResolvedValue(
      buildMockProducts({
        promoEnabled: true,
        promoValue: 30,
        allowCouponStacking: false,
      }),
    );
    mocks.validateCouponCode.mockResolvedValue({
      valid: true,
      coupon: {
        id: "cp-3",
        code: "SMALL10",
        type: "percentage",
        value: 10,
        applyScope: "single_unit",
        minOrderAmount: 0,
      },
      discountAmount: 16,
      finalSubtotal: 144,
    });

    await expect(
      computeAuthoritativeCheckoutQuote({
        items: [
          {
            product_id: "prod-wall-art",
            quantity: 1,
            customizations: { size_id: "size-30x40", frame_id: "canvas-bastidor" },
          },
        ],
        department: "Lima",
        couponCode: "SMALL10",
      }),
    ).rejects.toThrow("supera al cupón SMALL10");
  });

  it("handles 100% courtesy order in Lima vs shipping-only charge in Provincias", async () => {
    mocks.validateCouponCode.mockResolvedValue({
      valid: true,
      coupon: {
        id: "cp-100",
        code: "REGALO100",
        type: "percentage",
        value: 100,
        applyScope: "entire_order",
        minOrderAmount: 0,
      },
      discountAmount: 160,
      finalSubtotal: 0,
    });

    const courtesyLima = await computeAuthoritativeCheckoutQuote({
      items: [
        {
          product_id: "prod-wall-art",
          quantity: 1,
          customizations: { size_id: "size-30x40", frame_id: "canvas-bastidor" },
        },
      ],
      department: "Lima",
      couponCode: "REGALO100",
    });

    expect(courtesyLima.totalPen).toBe(0);
    expect(courtesyLima.amountMinor).toBe(0);
    expect(courtesyLima.isCourtesyOrder).toBe(true);

    const provinciaWith100Coupon = await computeAuthoritativeCheckoutQuote({
      items: [
        {
          product_id: "prod-wall-art",
          quantity: 1,
          customizations: { size_id: "size-30x40", frame_id: "canvas-bastidor" },
        },
      ],
      department: "Cusco",
      couponCode: "REGALO100",
    });

    expect(provinciaWith100Coupon.totalPen).toBe(20);
    expect(provinciaWith100Coupon.isCourtesyOrder).toBe(false);
  });

  it("rejects invalid coupons and tampered or expired quote tokens", async () => {
    mocks.validateCouponCode.mockResolvedValue({
      valid: false,
      error: "Este cupón alcanzó el límite máximo de usos.",
      discountAmount: 0,
      finalSubtotal: 160,
    });

    await expect(
      computeAuthoritativeCheckoutQuote({
        items: [
          {
            product_id: "prod-wall-art",
            quantity: 1,
            customizations: { size_id: "size-30x40" },
          },
        ],
        department: "Lima",
        couponCode: "AGOTADO",
      }),
    ).rejects.toThrow("límite máximo de usos");

    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-17T12:00:00Z"));
    const q = await computeAuthoritativeCheckoutQuote({
      items: [{ product_id: "prod-wall-art", customizations: { size_id: "size-30x40" } }],
      department: "Lima",
    });
    expect(verifyQuoteToken(q.quoteToken)).toBe(true);
    expect(verifyQuoteToken(`${q.quoteToken}x`)).toBe(false);
    expect(verifyQuoteToken("malformed-token")).toBe(false);
    expect(verifyQuoteToken(null)).toBe(false);

    // Avanzar 16 minutos (> 15 min de vigencia)
    vi.advanceTimersByTime(16 * 60 * 1000);
    expect(verifyQuoteToken(q.quoteToken)).toBe(false);
  });

  it("quotes mixed 4-product carts independently (only products with their own active promo receive catalog discount)", async () => {
    const baseProducts = buildMockProducts();
    const withFourProducts = [
      {
        ...baseProducts[0],
        customization_config: {
          ...baseProducts[0].customization_config,
          pricingDiscount: {
            enabled: true,
            type: "percentage",
            value: 30,
            campaignLabel: "Promo De Lanzamiento",
            allowCouponStacking: false,
            scope: "all",
            sizeIds: [],
          },
        },
      },
      {
        ...baseProducts[1],
        customization_config: {
          ...baseProducts[1].customization_config,
          pricingDiscount: {
            enabled: true,
            type: "percentage",
            value: 30,
            campaignLabel: "Promo De Lanzamiento",
            allowCouponStacking: false,
            scope: "all",
            sizeIds: [],
          },
        },
      },
      {
        id: "prod-pencil",
        slug: "retrato-a-lapiz",
        product_type: "retrato_lapiz",
        title: "Retrato a Lápiz",
        customization_config: {
          sizes: [
            { id: "size-40x60", name: "40x60", pricePen: 210, isAvailable: true },
          ],
          frames: [
            { id: "frame-black", name: "Negro", priceModifierPen: 45 },
          ],
          finishes: [{ id: "full-bleed", priceModifierPen: 0 }],
          pricingDiscount: null,
        },
      },
      {
        id: "prod-duo",
        slug: "cuadros-duo",
        product_type: "cuadros_duo",
        title: "Cuadros Dúo (2 Mascotas)",
        customization_config: {
          sizes: [
            { id: "size-40x60", name: "40x60", pricePen: 240, isAvailable: true },
          ],
          frames: [
            { id: "frame-natural", name: "Natural", priceModifierPen: 45 },
          ],
          finishes: [{ id: "full-bleed", priceModifierPen: 0 }],
          pricingDiscount: null,
        },
      },
    ];
    mocks.getProducts.mockResolvedValue(withFourProducts);

    const quote = await computeAuthoritativeCheckoutQuote({
      items: [
        {
          product_id: "prod-fotolienzo",
          quantity: 1,
          customizations: {
            product_type: "fotolienzo",
            size_id: "size-30x40",
            frame_id: "canvas-bastidor",
          },
        },
        {
          product_id: "prod-pencil",
          quantity: 1,
          customizations: {
            product_type: "retrato_lapiz",
            size_id: "size-40x60",
            frame_id: "frame-black",
          },
        },
        {
          product_id: "prod-duo",
          quantity: 1,
          customizations: {
            product_type: "cuadros_duo",
            size_id: "size-40x60",
            frame_id: "frame-natural",
          },
        },
      ],
      department: "Callao",
    });

    // Fotolienzo: 180 * 0.70 = 126 (promo -54)
    // Retrato a Lápiz (sin promo propia): 210 + 45 = 255
    // Cuadros Dúo (sin promo propia): 240 + 45 = 285
    // Shipping Callao (provincia): +20
    expect(quote.itemsSummary).toHaveLength(3);
    expect(quote.itemsSummary[0].unitPricePen).toBe(126);
    expect(quote.itemsSummary[0].catalogDiscountPen).toBe(54);
    expect(quote.itemsSummary[1].unitPricePen).toBe(255);
    expect(quote.itemsSummary[1].catalogDiscountPen).toBe(0);
    expect(quote.itemsSummary[2].unitPricePen).toBe(285);
    expect(quote.itemsSummary[2].catalogDiscountPen).toBe(0);
    expect(quote.subtotalPen).toBe(666);
    expect(quote.shippingCostPen).toBe(20);
    expect(quote.totalPen).toBe(686);
  });

  it("quotes future non-canvas categories (tazas/polos with isolated option_groups) and skips shipping for digital-only orders", async () => {
    const multiFamilyProducts: any[] = [
      ...buildMockProducts(),
      {
        id: "prod-taza-1",
        slug: "taza-personalizada",
        product_type: "taza_personalizada",
        category: "drinkware",
        variant_schema: "option_groups",
        creation_mode: "artwork_reuse",
        fulfillment_type: "physical_merch",
        base_price: 49,
        title: "Taza Cerámica Personalizada",
        customization_config: {
          sizes: [],
          frames: [],
          finishes: [],
          pricingDiscount: {
            enabled: true,
            type: "percentage",
            value: 10,
            label: "Promo Tazas -10%",
            allowCouponStacking: false,
            scope: "all",
            sizeIds: [],
          },
        },
        option_groups: [
          {
            id: "mug-capacity",
            name: "Capacidad",
            product_category: "drinkware",
            selection_type: "single",
            ui_style: "pills",
            is_required: true,
            position: 0,
            is_active: true,
            values: [
              {
                id: "mug-11oz",
                group_id: "mug-capacity",
                label: "11 oz",
                price_modifier_pen: 0,
                is_available: true,
              },
              {
                id: "mug-15oz",
                group_id: "mug-capacity",
                label: "15 oz Grande",
                price_modifier_pen: 12,
                is_available: true,
              },
            ],
          },
          {
            id: "mug-box",
            name: "Presentación",
            product_category: "drinkware",
            selection_type: "single",
            ui_style: "cards",
            is_required: false,
            position: 1,
            is_active: true,
            values: [
              {
                id: "gift-box",
                group_id: "mug-box",
                label: "Caja de Regalo",
                price_modifier_pen: 8,
                is_available: true,
              },
            ],
          },
        ],
      },
      {
        id: "prod-digital-1",
        slug: "retrato-digital-hd",
        product_type: "retrato_digital",
        category: "digital",
        variant_schema: "fixed",
        creation_mode: "artwork_reuse",
        fulfillment_type: "digital_only",
        base_price: 59,
        title: "Descarga Digital HD",
        customization_config: {
          sizes: [],
          frames: [],
          finishes: [],
          pricingDiscount: null,
        },
        option_groups: [],
      },
    ];
    mocks.getProducts.mockResolvedValue(multiFamilyProducts);

    // 1. Taza 15oz + Caja de Regalo: base 49 - 10% (4.90) = 44.10 + 12 + 8 = 64.10 * 2 = 128.20 + Provincias (Arequipa) 20 = 148.20
    const mugQuote = await computeAuthoritativeCheckoutQuote({
      items: [
        {
          product_id: "prod-taza-1",
          product_type: "taza_personalizada",
          quantity: 2,
          selected_options: {
            "mug-capacity": "mug-15oz",
            "mug-box": "gift-box",
          },
        },
      ],
      department: "Arequipa",
    });

    expect(mugQuote.itemsSummary[0].unitPricePen).toBe(64.1);
    expect(mugQuote.itemsSummary[0].catalogDiscountPen).toBe(4.9);
    expect(mugQuote.shippingCostPen).toBe(20);
    expect(mugQuote.totalPen).toBe(148.2);

    // 2. Orden 100% digital en Cusco -> envío automático S/ 0.00
    const digitalQuote = await computeAuthoritativeCheckoutQuote({
      items: [
        {
          product_id: "prod-digital-1",
          product_type: "retrato_digital",
          quantity: 1,
        },
      ],
      department: "Cusco",
    });

    expect(digitalQuote.itemsSummary[0].unitPricePen).toBe(59);
    expect(digitalQuote.shippingCostPen).toBe(0);
    expect(digitalQuote.totalPen).toBe(59);
  });
});
