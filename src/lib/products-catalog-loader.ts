import {
  getPortraitCategories,
  getPortraitCollections,
  getProducts,
  type PortraitCategoryRecord,
  type ProductRecord,
} from "@/lib/db-service";
import { applyPricingDiscountToSizes } from "@/lib/pricing-discounts";
import { FAMOUS_CHARACTERS, type FamousCharacter } from "@/data/characters";
import { DEFAULT_DUO_CHARACTERS } from "@/lib/duo-wall-art";
import {
  buildCombinedHomeCatalogItems,
  normalizeCatalogSearchText,
  type HomeProductPriceSpec,
  type HomeUnifiedCatalogItem,
} from "@/lib/home-catalog-mix";
import { PORTRAIT_AUDIENCE_NAV_ITEMS } from "@/lib/studio-templates";
import type { AudienceCircleItem } from "@/components/HomeAudienceCategoryStrip";

export interface CatalogThemeFacet {
  label: string;
  count: number;
  coverImageUrl?: string | null;
}

export interface LoadedProductsCatalogData {
  initialItems: HomeUnifiedCatalogItem[];
  themeFacets: CatalogThemeFacet[];
  hasAnyDiscount: boolean;
  audienceItems: AudienceCircleItem[];
  subcategoriesByParent: Record<string, Array<{ id: string; name: string }>>;
  fallbackDiscountText: string | null;
  promoBannerText: string | null;
  allPortraitCategories: PortraitCategoryRecord[];
}

function resolveProductStartingPrice(
  product: ProductRecord | undefined,
  fallbackPricePen: number,
): HomeProductPriceSpec {
  const cfg = product?.customization_config;
  if (Array.isArray(cfg?.sizes) && cfg.sizes.length > 0) {
    const avail = cfg.sizes.filter((s) => s.isAvailable !== false);
    const resolved = applyPricingDiscountToSizes(
      avail.length > 0 ? avail : cfg.sizes,
      cfg.pricingDiscount,
    );
    if (resolved.length > 0) {
      const lowest = resolved.reduce((min, curr) =>
        curr.pricePen < min.pricePen ? curr : min,
      );
      return {
        fromPricePen: lowest.pricePen,
        originalFromPricePen:
          lowest.isPromoApplied &&
          lowest.compareAtPricePen &&
          lowest.compareAtPricePen > lowest.pricePen
            ? lowest.compareAtPricePen
            : null,
      };
    }
  }
  return {
    fromPricePen: Number(product?.base_price) || fallbackPricePen,
    originalFromPricePen: null,
  };
}

function toLeanCatalogCharacter(char: FamousCharacter): FamousCharacter {
  return {
    id: char.id,
    name: char.name,
    characterTitle: char.characterTitle || "",
    category: char.category,
    universe: char.universe || "",
    description: "",
    characterImageUrl: char.characterImageUrl,
    maskUrl: "",
    fusionSampleUrl: char.fusionSampleUrl,
    lifestylePreviewUrl: char.lifestylePreviewUrl || "",
    variantPreviewUrls: Array.isArray(char.variantPreviewUrls)
      ? char.variantPreviewUrls
      : [],
    accentColor: "",
    tagColor: "",
    prompt: "",
    negativePrompt: "",
    isAvailable: char.isAvailable,
    subjectMode: char.subjectMode,
    artMode: char.artMode,
    audienceTags: char.audienceTags,
    isFeatured: char.isFeatured,
    isNew: char.isNew,
  };
}

export async function loadProductsCatalogData(): Promise<LoadedProductsCatalogData> {
  const [products, dbPortraitCategories, dbPortraitCollections] =
    await Promise.all([
      getProducts(true),
      getPortraitCategories(true, { includeSubcategories: true }),
      getPortraitCollections(),
    ]);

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

  const rawWallArtChars = Array.isArray(
    wallArtProduct?.customization_config?.characters,
  )
    ? wallArtProduct.customization_config.characters.filter(
        (c) => c.isAvailable !== false,
      )
    : [];
  const wallArtChars = (
    rawWallArtChars.length > 0 ? rawWallArtChars : FAMOUS_CHARACTERS
  ).map(toLeanCatalogCharacter);

  const rawDuoChars = Array.isArray(
    duoProduct?.customization_config?.characters,
  )
    ? duoProduct.customization_config.characters.filter(
        (c) => c.isAvailable !== false,
      )
    : [];
  const duoChars = (
    rawDuoChars.length > 0 ? rawDuoChars : DEFAULT_DUO_CHARACTERS
  ).map(toLeanCatalogCharacter);

  const { combinedAll, wallArtItems, duoItems } = buildCombinedHomeCatalogItems(
    {
      wallArtCharacters: wallArtChars,
      duoCharacters: duoChars,
      wallArtPrice: resolveProductStartingPrice(wallArtProduct, 160),
      duoPrice: resolveProductStartingPrice(duoProduct, 190),
      pencilPrice: resolveProductStartingPrice(pencilProduct, 160),
      fotolienzoPrice: resolveProductStartingPrice(fotolienzoProduct, 160),
      includeStandaloneProducts: true,
    },
  );

  // Estadísticas por colección desde los diseños activos
  const designStatsByCollection = new Map<
    string,
    { label: string; count: number; fallbackImage: string | null }
  >();
  for (const item of [...wallArtItems, ...duoItems]) {
    const label = item.category.trim();
    if (!label) continue;
    const key = normalizeCatalogSearchText(label);
    const prev = designStatsByCollection.get(key);
    if (prev) {
      prev.count += 1;
      if (!prev.fallbackImage && item.primaryImage) {
        prev.fallbackImage = item.primaryImage;
      }
    } else {
      designStatsByCollection.set(key, {
        label,
        count: 1,
        fallbackImage: item.primaryImage || null,
      });
    }
  }

  // Construir `themeFacets` desde `portrait_collections` en BD (orden editorial `position ASC`)
  const seenCollectionKeys = new Set<string>();
  const themeFacets: CatalogThemeFacet[] = [];

  for (const col of dbPortraitCollections) {
    if (col.is_active === false) continue;
    const key = normalizeCatalogSearchText(col.name);
    const stats = designStatsByCollection.get(key);
    const count = stats?.count || 0;
    if (count === 0) continue;
    seenCollectionKeys.add(key);
    themeFacets.push({
      label: col.name,
      count,
      coverImageUrl:
        col.cover_image_url?.trim() || stats?.fallbackImage || null,
    });
  }

  // Respaldo: si algún diseño activo usa una colección aún no sembrada en `portrait_collections`
  for (const [key, stats] of Array.from(designStatsByCollection.entries())) {
    if (seenCollectionKeys.has(key)) continue;
    themeFacets.push({
      label: stats.label,
      count: stats.count,
      coverImageUrl: stats.fallbackImage,
    });
  }

  // Ordenar colecciones de mayor a menor cantidad de diseños disponibles
  themeFacets.sort(
    (a, b) => b.count - a.count || a.label.localeCompare(b.label, "es"),
  );

  const hasAnyDiscount = combinedAll.some(
    (i) => i.originalFromPricePen && i.originalFromPricePen > i.fromPricePen,
  );
  const firstDiscounted = combinedAll.find(
    (i) => i.originalFromPricePen && i.originalFromPricePen > i.fromPricePen,
  );
  const discountPct =
    firstDiscounted && firstDiscounted.originalFromPricePen
      ? Math.round(
          ((firstDiscounted.originalFromPricePen -
            firstDiscounted.fromPricePen) /
            firstDiscounted.originalFromPricePen) *
            100,
        )
      : 0;
  const fallbackDiscountText =
    discountPct > 0 ? `${discountPct}% de descuento` : null;

  const activePromoLabel =
    wallArtProduct?.customization_config?.pricingDiscount?.label?.trim() ||
    "PROMO DE LANZAMIENTO";
  const promoBannerText =
    discountPct > 0
      ? `${activePromoLabel.toUpperCase()} · ${discountPct}% de descuento + delivery incluido en Lima`
      : null;

  const parentPortraitCategories = dbPortraitCategories.filter(
    (c) => !c.parent_id,
  );
  const subcategoriesByParent: Record<
    string,
    Array<{ id: string; name: string }>
  > = {};
  for (const cat of dbPortraitCategories) {
    if (cat.parent_id) {
      if (!subcategoriesByParent[cat.parent_id]) {
        subcategoriesByParent[cat.parent_id] = [];
      }
      subcategoriesByParent[cat.parent_id].push({
        id: cat.id,
        name: cat.name,
      });
    }
  }

  const bestSellerImage =
    combinedAll.find((i) => i.isPopular)?.primaryImage ||
    "/images/characters/realeza-monarca-real-2.webp";

  const baseAudiences: AudienceCircleItem[] =
    parentPortraitCategories.length > 0
      ? parentPortraitCategories.map((cat) => ({
          id: cat.id,
          label: cat.name,
          imageSrc:
            cat.image_url ||
            PORTRAIT_AUDIENCE_NAV_ITEMS.find((p) => p.id === cat.id)
              ?.imageSrc ||
            "/samples/dog-sample.jpg",
          imageAlt: `Retratos de ${cat.name.toLowerCase()}`,
          imagePosition: cat.image_position || "object-top",
        }))
      : PORTRAIT_AUDIENCE_NAV_ITEMS.map((item) => ({
          id: item.id,
          label: item.label,
          imageSrc: item.imageSrc,
          imageAlt: item.imageAlt,
          imagePosition: item.imagePosition,
        }));

  const audienceItems: AudienceCircleItem[] = [
    {
      id: "bestsellers",
      label: "Los más vendidos",
      imageSrc: bestSellerImage,
      imageAlt: "Los retratos más vendidos de Apolena",
      imagePosition: "object-top",
    },
    ...baseAudiences,
  ];

  return {
    initialItems: combinedAll,
    themeFacets,
    hasAnyDiscount,
    audienceItems,
    subcategoriesByParent,
    fallbackDiscountText,
    promoBannerText,
    allPortraitCategories: dbPortraitCategories,
  };
}
