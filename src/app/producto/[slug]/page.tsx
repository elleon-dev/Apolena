import React from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getProducts, type ProductRecord } from "@/lib/db-service";
import { applyPricingDiscountToSizes } from "@/lib/pricing-discounts";
import { PRINT_PRESETS } from "@/lib/print-export";
import { FAMOUS_CHARACTERS, type FamousCharacter } from "@/data/characters";
import { DEFAULT_DUO_CHARACTERS } from "@/lib/duo-wall-art";
import {
  PENCIL_PORTRAIT_TEMPLATE_ID,
  PENCIL_PORTRAIT_VIRTUAL_CHARACTER,
} from "@/lib/pencil-portrait";
import {
  getCharacterPrimaryVariantUrl,
  parseCharacterVariantUrls,
} from "@/lib/character-variants";
import { inferCharacterCategory } from "@/lib/character-categories";
import { resolveTemplateMeta } from "@/lib/studio-templates";
import { buildCombinedHomeCatalogItems } from "@/lib/home-catalog-mix";
import { getCommunityCreationsForTarget } from "@/lib/community-creations";
import {
  ProductDetailClient,
  type ProductDetailData,
} from "@/components/studio/ProductDetailClient";

export const revalidate = 60;

const AUDIENCE_LABEL_MAP: Record<string, { label: string; isHuman?: boolean }> = {
  dogs: { label: "Perros" },
  cats: { label: "Gatos" },
  other_pets: { label: "Otras mascotas" },
  multi_pets: { label: "Múltiples mascotas" },
  duo_pets: { label: "Múltiples mascotas" },
  man_pet: { label: "Hombre y mascota", isHuman: true },
  woman_pet: { label: "Mujer y mascota", isHuman: true },
  couple_pet: { label: "Pareja y mascota", isHuman: true },
  owner_pet: { label: "Dueño y mascota", isHuman: true },
  fine_art: { label: "Fine Art" },
};

function resolvePromoMeta(product?: ProductRecord) {
  const cfg = product?.customization_config;
  const rawSizes =
    Array.isArray(cfg?.sizes) && cfg.sizes.length > 0
      ? cfg.sizes
      : PRINT_PRESETS;
  const resolved = applyPricingDiscountToSizes(rawSizes, cfg?.pricingDiscount);
  const lowest = resolved.reduce(
    (min, curr) => (curr.pricePen < min.pricePen ? curr : min),
    resolved[0],
  );
  const discounted = resolved.find((s) => s.isPromoApplied);

  if (!discounted) {
    return {
      fromPricePen: lowest?.pricePen ?? 160,
      originalFromPricePen: null as number | null,
      promoTitle: null,
      promoSubtitle: null,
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

  return {
    fromPricePen: lowest?.pricePen ?? 160,
    originalFromPricePen:
      lowest?.isPromoApplied &&
      lowest.originalPricePen &&
      lowest.originalPricePen > lowest.pricePen
        ? lowest.originalPricePen
        : null,
    promoTitle: title,
    promoSubtitle: `${rawBadge} de descuento + delivery incluido en Lima`,
    discountBadgeText: `${rawBadge} de descuento`,
    headerPromoBannerText: `${title} (${discounted.promoBadgeLabel || rawBadge}) · Delivery incluido Lima`,
  };
}

async function loadProductDetailPageData(rawSlug: string) {
  const slug = decodeURIComponent(rawSlug || "").trim();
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
  const fotolienzoProduct = products.find((p) => p.slug === "fotolienzo");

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

  let matchedChar: FamousCharacter | null =
    wallArtChars.find((c) => c.id.toLowerCase() === slug.toLowerCase()) || null;
  let matchedProduct = wallArtProduct;
  let matchedProductSlug = "cuadros-personalizados";

  if (
    matchedChar &&
    (matchedChar.id.toLowerCase() === PENCIL_PORTRAIT_TEMPLATE_ID ||
      matchedChar.artMode === "pencil_graphite")
  ) {
    matchedProduct = pencilProduct || wallArtProduct;
    matchedProductSlug = "retrato-a-lapiz";
  }

  if (!matchedChar && slug.toLowerCase() === PENCIL_PORTRAIT_TEMPLATE_ID) {
    matchedChar = PENCIL_PORTRAIT_VIRTUAL_CHARACTER;
    matchedProduct = pencilProduct || wallArtProduct;
    matchedProductSlug = "retrato-a-lapiz";
  }

  if (!matchedChar) {
    const duoMatch = duoChars.find(
      (c) => c.id.toLowerCase() === slug.toLowerCase(),
    );
    if (duoMatch) {
      matchedChar = duoMatch;
      matchedProduct = duoProduct || wallArtProduct;
      matchedProductSlug = "cuadros-duo";
    }
  }

  if (!matchedChar) {
    return null;
  }

  const wallArtPromo = resolvePromoMeta(wallArtProduct);
  const duoPromo = resolvePromoMeta(duoProduct || wallArtProduct);
  const pencilPromo = resolvePromoMeta(pencilProduct || wallArtProduct);
  const fotolienzoPromo = resolvePromoMeta(fotolienzoProduct || wallArtProduct);
  const activePromo = resolvePromoMeta(matchedProduct);

  const primaryImage =
    getCharacterPrimaryVariantUrl(matchedChar) ||
    matchedChar.fusionSampleUrl ||
    matchedChar.characterImageUrl ||
    "/samples/dog-sample.jpg";

  // Galería "Mira lo que hicieron otros": variantes reales del diseño + entregas reales Apolena hasta 5
  const rawVariants = parseCharacterVariantUrls(
    matchedChar.lifestylePreviewUrl,
    matchedChar.variantPreviewUrls,
  );
  const showcaseExtras = Array.isArray(matchedChar.showcaseImages)
    ? matchedChar.showcaseImages.filter(
        (s): s is string => typeof s === "string" && Boolean(s.trim()),
      )
    : [];

  // Variantes propias del diseño (para la galería interactiva del Hero del producto)
  const ownVariantSet = new Set<string>();
  const variantImages: string[] = [];
  for (const url of [primaryImage, ...rawVariants, ...showcaseExtras]) {
    if (!url || ownVariantSet.has(url)) continue;
    ownVariantSet.add(url);
    variantImages.push(url);
  }

  // Creaciones reales generadas por usuarios para este diseño (solo se muestran si hay > 3)
  const communityCreations = await getCommunityCreationsForTarget({
    templateId: matchedChar.id,
    label: matchedChar.name,
    limit: 10,
  });

  const meta = resolveTemplateMeta(matchedChar);
  const seenTagLabels = new Set<string>();
  const worksWithTags: ProductDetailData["worksWithTags"] = [];
  for (const tag of meta.audienceTags) {
    const mapped = AUDIENCE_LABEL_MAP[String(tag).toLowerCase()];
    if (!mapped || seenTagLabels.has(mapped.label)) continue;
    seenTagLabels.add(mapped.label);
    worksWithTags.push({
      id: String(tag),
      label: mapped.label,
      isHuman: mapped.isHuman,
    });
  }
  if (worksWithTags.length === 0) {
    worksWithTags.push(
      { id: "dogs", label: "Perros" },
      { id: "cats", label: "Gatos" },
      { id: "multi_pets", label: "Múltiples mascotas" },
    );
  }

  const category = inferCharacterCategory({
    category: matchedChar.category,
    slug: matchedChar.id,
    name: matchedChar.name,
    universe: matchedChar.universe,
  });

  const cleanDescription =
    matchedChar.description?.trim() ||
    `Convierte tu foto favorita en una pieza de galería única con el estilo ${matchedChar.name}. Pintado digitalmente conservando cada expresión y detalle real, listo para imprimir en lienzo Fine Art 300 DPI.`;

  const { combinedAll } = buildCombinedHomeCatalogItems({
    wallArtCharacters: wallArtChars,
    duoCharacters: duoChars,
    wallArtPrice: {
      fromPricePen: wallArtPromo.fromPricePen,
      originalFromPricePen: wallArtPromo.originalFromPricePen,
    },
    duoPrice: {
      fromPricePen: duoPromo.fromPricePen,
      originalFromPricePen: duoPromo.originalFromPricePen,
    },
    pencilPrice: {
      fromPricePen: pencilPromo.fromPricePen,
      originalFromPricePen: pencilPromo.originalFromPricePen,
    },
    fotolienzoPrice: {
      fromPricePen: fotolienzoPromo.fromPricePen,
      originalFromPricePen: fotolienzoPromo.originalFromPricePen,
    },
    includeStandaloneProducts: true,
  });

  const relatedItems = combinedAll
    .filter(
      (item) =>
        item.kind !== "fotolienzo" &&
        !item.id.endsWith(`:${matchedChar!.id}`),
    )
    .slice(0, 10);

  return {
    design: {
      id: matchedChar.id,
      name: matchedChar.name,
      category,
      description: cleanDescription,
      primaryImage,
      variantImages,
      worksWithTags,
      productSlug: matchedProductSlug,
    } satisfies ProductDetailData,
    communityCreations,
    relatedItems,
    promoTitle: activePromo.promoTitle,
    promoSubtitle: activePromo.promoSubtitle,
    discountBadgeText: activePromo.discountBadgeText,
    headerPromoBannerText: activePromo.headerPromoBannerText,
  };
}

export async function generateMetadata({
  params,
}: {
  params: { slug: string };
}): Promise<Metadata> {
  const data = await loadProductDetailPageData(params.slug);
  if (!data) {
    return { title: "Cuadro Personalizado | Apolena" };
  }
  return {
    title: `${data.design.name} · Cuadro personalizado de mascota | Apolena`,
    description: data.design.description.slice(0, 155),
  };
}

export default async function ProductDetailPage({
  params,
}: {
  params: { slug: string };
}) {
  const data = await loadProductDetailPageData(params.slug);
  if (!data) {
    notFound();
  }

  return (
    <ProductDetailClient
      design={data.design}
      communityCreations={data.communityCreations}
      relatedItems={data.relatedItems}
      promoTitle={data.promoTitle}
      promoSubtitle={data.promoSubtitle}
      discountBadgeText={data.discountBadgeText}
      headerPromoBannerText={data.headerPromoBannerText}
    />
  );
}
