import { getProducts, type ProductRecord } from "@/lib/db-service";
import { getJobById } from "@/lib/supabase";
import { applyPricingDiscountToSizes } from "@/lib/pricing-discounts";
import { FRAME_OPTIONS, PRINT_PRESETS } from "@/lib/print-export";
import { FAMOUS_CHARACTERS, type FamousCharacter } from "@/data/characters";
import { DEFAULT_DUO_CHARACTERS } from "@/lib/duo-wall-art";
import {
  DEFAULT_PENCIL_PORTRAIT_PRODUCT_ID,
  PENCIL_PORTRAIT_TEMPLATE_ID,
  PENCIL_PORTRAIT_VIRTUAL_CHARACTER,
} from "@/lib/pencil-portrait";
import { getCharacterPrimaryVariantUrl } from "@/lib/character-variants";
import { inferCharacterCategory } from "@/lib/character-categories";
import type { CreatorDesignOption } from "@/components/studio/UnifiedPortraitCreatorClient";

function resolvePromoSummary(product?: ProductRecord) {
  const cfg = product?.customization_config;
  const rawSizes =
    Array.isArray(cfg?.sizes) && cfg.sizes.length > 0
      ? cfg.sizes
      : PRINT_PRESETS;
  const resolvedSizes = applyPricingDiscountToSizes(
    rawSizes,
    cfg?.pricingDiscount,
  );
  const discounted = resolvedSizes.find((s) => s.isPromoApplied);
  if (!discounted) {
    return {
      resolvedSizes,
      promoTitle: null,
      promoSubtitle: null,
      promoEndsAt: null,
      discountBadgeText: null,
      headerPromoBannerText: null,
    };
  }

  const rawBadge = (discounted.promoBadgeLabel || "30%")
    .replace(/^-/, "")
    .replace(/\s*OFF$/i, "")
    .trim();
  const title =
    cfg?.pricingDiscount?.label?.trim() ||
    discounted.promoCampaignLabel?.trim() ||
    "Promo de Lanzamiento";
  const subtitle = `${rawBadge} de descuento + delivery incluido en Lima`;

  return {
    resolvedSizes,
    promoTitle: title,
    promoSubtitle: subtitle,
    promoEndsAt: cfg?.pricingDiscount?.endsAt || null,
    discountBadgeText: `${rawBadge} de descuento`,
    headerPromoBannerText: `${title} (${discounted.promoBadgeLabel || rawBadge}) · Delivery incluido Lima`,
  };
}

function mapCharToDesignOption(
  char: FamousCharacter,
  productId: string,
  productType: CreatorDesignOption["productType"],
  productSlug: string,
  indexOrder: number,
): CreatorDesignOption {
  const previewUrl =
    getCharacterPrimaryVariantUrl(char) ||
    char.fusionSampleUrl ||
    char.characterImageUrl ||
    "/samples/dog-sample.jpg";
  const category =
    productType === "retrato_lapiz"
      ? "Fine Art"
      : inferCharacterCategory({
          category: char.category,
          slug: char.id,
          name: char.name,
          universe: char.universe,
        });

  return {
    id: char.id,
    name: char.name,
    category,
    previewUrl,
    productId,
    productType,
    productSlug,
    isFeatured: Boolean(char.isFeatured) || indexOrder < 6,
    isNew: Boolean(char.isNew),
    audienceTags: Array.isArray(char.audienceTags) ? char.audienceTags : [],
  };
}

async function loadCatalogCreatorBundle() {
  const products = await getProducts(true);

  const wallArtProduct = products.find(
    (p) =>
      p.slug === "cuadros-personalizados" ||
      p.slug === "personalized-wall-art",
  );
  const duoProduct = products.find(
    (p) => p.slug === "cuadros-duo" || p.product_type === "cuadros_duo",
  );
  const pencilProduct = products.find(
    (p) => p.slug === "retrato-a-lapiz" || p.product_type === "retrato_lapiz",
  );

  const wallArtProductId =
    wallArtProduct?.id || "00000000-0000-4000-8000-000000000101";
  const duoProductId =
    duoProduct?.id || "00000000-0000-4000-8000-000000000104";
  const pencilProductId =
    pencilProduct?.id || DEFAULT_PENCIL_PORTRAIT_PRODUCT_ID;

  const wallArtChars =
    Array.isArray(wallArtProduct?.customization_config?.characters) &&
    wallArtProduct.customization_config.characters.length > 0
      ? wallArtProduct.customization_config.characters.filter(
          (c) => c.isAvailable !== false,
        )
      : FAMOUS_CHARACTERS;

  const duoChars =
    Array.isArray(duoProduct?.customization_config?.characters) &&
    duoProduct.customization_config.characters.length > 0
      ? duoProduct.customization_config.characters.filter(
          (c) => c.isAvailable !== false,
        )
      : DEFAULT_DUO_CHARACTERS;

  const allDesigns: CreatorDesignOption[] = [];
  const seenIds = new Set<string>();

  for (let i = 0; i < wallArtChars.length; i++) {
    const ch = wallArtChars[i];
    if (seenIds.has(ch.id)) continue;
    seenIds.add(ch.id);
    const isPencilChar =
      ch.id === PENCIL_PORTRAIT_TEMPLATE_ID || ch.artMode === "pencil_graphite";
    allDesigns.push(
      mapCharToDesignOption(
        ch,
        isPencilChar ? pencilProductId : wallArtProductId,
        isPencilChar ? "retrato_lapiz" : "cuadros_personalizados",
        isPencilChar ? "retrato-a-lapiz" : "cuadros-personalizados",
        i,
      ),
    );
  }

  if (!seenIds.has(PENCIL_PORTRAIT_TEMPLATE_ID)) {
    seenIds.add(PENCIL_PORTRAIT_TEMPLATE_ID);
    allDesigns.unshift(
      mapCharToDesignOption(
        PENCIL_PORTRAIT_VIRTUAL_CHARACTER,
        pencilProductId,
        "retrato_lapiz",
        "retrato-a-lapiz",
        0,
      ),
    );
  }

  for (let i = 0; i < duoChars.length; i++) {
    const ch = duoChars[i];
    if (seenIds.has(ch.id)) continue;
    seenIds.add(ch.id);
    allDesigns.push(
      mapCharToDesignOption(
        ch,
        duoProductId,
        "cuadros_duo",
        "cuadros-duo",
        10 + i,
      ),
    );
  }

  const wallArtPromo = resolvePromoSummary(wallArtProduct);
  const duoPromo = resolvePromoSummary(duoProduct || wallArtProduct);
  const pencilPromo = resolvePromoSummary(pencilProduct || wallArtProduct);

  const wallArtFrames =
    Array.isArray(wallArtProduct?.customization_config?.frames) &&
    wallArtProduct.customization_config.frames.length > 0
      ? wallArtProduct.customization_config.frames
      : FRAME_OPTIONS;
  const duoFrames =
    Array.isArray(duoProduct?.customization_config?.frames) &&
    duoProduct.customization_config.frames.length > 0
      ? duoProduct.customization_config.frames
      : wallArtFrames;
  const pencilFrames =
    Array.isArray(pencilProduct?.customization_config?.frames) &&
    pencilProduct.customization_config.frames.length > 0
      ? pencilProduct.customization_config.frames
      : wallArtFrames;

  return {
    allDesigns,
    sizesByProductType: {
      cuadros_personalizados: wallArtPromo.resolvedSizes,
      cuadros_duo: duoPromo.resolvedSizes,
      retrato_lapiz: pencilPromo.resolvedSizes,
    },
    framesByProductType: {
      cuadros_personalizados: wallArtFrames,
      cuadros_duo: duoFrames,
      retrato_lapiz: pencilFrames,
    },
    promoByProductType: {
      cuadros_personalizados: wallArtPromo,
      cuadros_duo: duoPromo,
      retrato_lapiz: pencilPromo,
    },
  };
}

export async function resolveCreatorPageDataBySlug(rawSlug: string) {
  const slug = decodeURIComponent(rawSlug || "").trim();
  const bundle = await loadCatalogCreatorBundle();

  const matched =
    slug === "nuevo"
      ? bundle.allDesigns[0]
      : bundle.allDesigns.find(
          (d) => d.id.toLowerCase() === slug.toLowerCase(),
        ) || null;

  if (!matched) return null;

  const activePromo = bundle.promoByProductType[matched.productType];
  return {
    design: matched,
    allDesigns: bundle.allDesigns,
    sizesByProductType: bundle.sizesByProductType,
    framesByProductType: bundle.framesByProductType,
    promoTitle: activePromo.promoTitle,
    promoSubtitle: activePromo.promoSubtitle,
    promoEndsAt: activePromo.promoEndsAt,
    discountBadgeText: activePromo.discountBadgeText,
    headerPromoBannerText: activePromo.headerPromoBannerText,
  };
}

export async function resolveCreatorPageDataByJobId(rawJobId: string) {
  const jobId = decodeURIComponent(rawJobId || "").trim();
  if (!jobId) return null;

  const [bundle, job] = await Promise.all([
    loadCatalogCreatorBundle(),
    getJobById(jobId).catch(() => null),
  ]);

  const templateId = job?.templateId || "";
  const matched =
    (templateId
      ? bundle.allDesigns.find(
          (d) => d.id.toLowerCase() === templateId.toLowerCase(),
        )
      : null) || bundle.allDesigns[0];

  const activePromo = bundle.promoByProductType[matched.productType];
  return {
    jobId,
    design: matched,
    allDesigns: bundle.allDesigns,
    sizesByProductType: bundle.sizesByProductType,
    framesByProductType: bundle.framesByProductType,
    promoTitle: activePromo.promoTitle,
    promoSubtitle: activePromo.promoSubtitle,
    promoEndsAt: activePromo.promoEndsAt,
    discountBadgeText: activePromo.discountBadgeText,
    headerPromoBannerText: activePromo.headerPromoBannerText,
  };
}
