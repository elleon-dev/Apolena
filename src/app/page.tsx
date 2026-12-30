import dynamic from "next/dynamic";
import Header from "@/components/Header";
import BannerCarousel from "@/components/BannerCarousel";
import { HomeAudienceCategoryStrip } from "@/components/HomeAudienceCategoryStrip";
import {
  HomeCollectionsGrid,
  HomeCuratedPortraitRow,
  type HomeCollectionTile,
} from "@/components/HomeEditorialShelves";
import StyleSelectionSection from "@/components/StyleSelectionSection";
import HomeFinalCtaSection from "@/components/HomeFinalCtaSection";
import HomePaymentMethodsSection from "@/components/HomePaymentMethodsSection";
import Footer from "@/components/Footer";
import MobileStickyHomeCta from "@/components/MobileStickyHomeCta";
import FloatingWhatsappSupport from "@/components/FloatingWhatsappSupport";
import RealDeliveriesGallerySection from "@/components/RealDeliveriesGallerySection";
import type { HomeActivePromoProduct } from "@/components/HomePromoBannerSection";
import type { FaqSizePriceItem } from "@/components/FaqSection";
import {
  getCatalogCategories,
  getPlatformSettings,
  getPortraitCategories,
  getProducts,
  type ProductRecord,
} from "@/lib/db-service";
import { applyPricingDiscountToSizes } from "@/lib/pricing-discounts";
import {
  inferCharacterCategory,
  resolveCatalogCategories,
} from "@/lib/character-categories";
import { buildCombinedHomeCatalogItems } from "@/lib/home-catalog-mix";
import { getCharacterPrimaryVariantUrl } from "@/lib/character-variants";
import { DEFAULT_DUO_CHARACTERS } from "@/lib/duo-wall-art";
import { PORTRAIT_AUDIENCE_NAV_ITEMS } from "@/lib/studio-templates";
import { buildCatalogCategoryHref } from "@/lib/catalog-routes";
import { resolveAppUrl } from "@/lib/app-url";
import type { FamousCharacter } from "@/data/characters";

// Secciones below-the-fold cargadas en chunks independientes para un bundle inicial ultra ligero
const TestimonialsSection = dynamic(
  () => import("@/components/TestimonialsSection"),
);
const GoogleReviewsSection = dynamic(
  () => import("@/components/GoogleReviewsSection"),
);
const StepsSection = dynamic(() => import("@/components/StepsSection"));
const FaqSection = dynamic(() => import("@/components/FaqSection"));

// ISR cada 60s: sirve el Home desde el Edge CDN en ~50 ms (mejora directa en tasa de carga Meta Ads)
export const revalidate = 60;

const FAQ_SIZE_COPY_BY_DIM: Record<
  string,
  { badge: string; isFavorite?: boolean; description: string }
> = {
  "20 × 30 cm": {
    badge: "Compacto",
    description: "Ideal para escritorios, repisas o un regalo.",
  },
  "30 × 40 cm": {
    badge: "Favorito",
    isFavorite: true,
    description: "Perfecto para dormitorios y rincones acogedores.",
  },
  "40 × 60 cm": {
    badge: "Más elegido",
    description: "Equilibrio ideal para sala o espacio principal.",
  },
  "50 × 70 cm": {
    badge: "Protagonista",
    description: "Gran presencia para sala o entrada.",
  },
  "60 × 90 cm": {
    badge: "Gran formato",
    description: "Máximo impacto visual en paredes amplias.",
  },
};

function resolveBaseFromPrice(product?: ProductRecord): number {
  const sizes = product?.customization_config?.sizes;
  if (!Array.isArray(sizes) || sizes.length === 0) {
    return Number(product?.base_price) || 160;
  }
  const active = sizes.filter((s) => s.isAvailable !== false);
  if (active.length === 0) return Number(product?.base_price) || 160;
  return active.reduce(
    (min, s) => (s.pricePen < min ? s.pricePen : min),
    active[0].pricePen,
  );
}

function buildFaqSizesFromProduct(product?: ProductRecord): FaqSizePriceItem[] {
  const cfg = product?.customization_config;
  if (!cfg || !Array.isArray(cfg.sizes) || cfg.sizes.length === 0) return [];
  const activeSizes = cfg.sizes.filter((s) => s.isAvailable !== false);
  if (activeSizes.length === 0) return [];

  const resolved = applyPricingDiscountToSizes(activeSizes, cfg.pricingDiscount);
  return resolved.map((size) => {
    const dimKey = size.cmDimensions.replace(/\s*x\s*/gi, " × ").trim();
    const copy = FAQ_SIZE_COPY_BY_DIM[dimKey] || {
      badge: "300 DPI",
      description: "Lienzo Fine Art tensado a mano listo para colgar.",
    };
    return {
      dimension: dimKey,
      badge: copy.badge,
      isFavorite: copy.isFavorite,
      description: copy.description,
      pricePen: size.pricePen,
      originalPricePen:
        size.isPromoApplied &&
        size.originalPricePen &&
        size.originalPricePen > size.pricePen
          ? size.originalPricePen
          : null,
    };
  });
}

function extractHomeActivePromos(
  products: ProductRecord[],
): HomeActivePromoProduct[] {
  const specs: Array<{
    slug:
      | "cuadros-personalizados"
      | "cuadros-duo"
      | "retrato-a-lapiz"
      | "fotolienzo";
    href: string;
    title: string;
    shortTitle: string;
    subtitle: string;
  }> = [
    {
      slug: "cuadros-personalizados",
      href: "/products/cuadros-personalizados",
      title: "Estilos Personalizados",
      shortTitle: "Estilos Personalizados",
      subtitle:
        "Convierte la foto de tu mascota en una obra artística única en más de 30 estilos.",
    },
    {
      slug: "cuadros-duo",
      href: "/products/cuadros-duo",
      title: "Cuadros Dúo (2 Mascotas)",
      shortTitle: "Cuadros Dúo",
      subtitle:
        "Junta a tus 2 mascotas en un solo lienzo artístico eligiendo el lado de cada una.",
    },
    {
      slug: "retrato-a-lapiz",
      href: "/products/retrato-a-lapiz",
      title: "Retrato a Lápiz",
      shortTitle: "Retrato a Lápiz",
      subtitle:
        "Dibujo hiperrealista a grafito fiel a tu foto real con nombre y dedicatoria gratis.",
    },
    {
      slug: "fotolienzo",
      href: "/productos/fotolienzo",
      title: "Fotolienzo Personalizado",
      shortTitle: "Fotolienzo",
      subtitle:
        "Imprimimos tu fotografía favorita tal cual sobre lienzo canvas Fine Art 300 DPI.",
    },
  ];

  const results: HomeActivePromoProduct[] = [];

  for (const spec of specs) {
    const product = products.find(
      (p) =>
        p.slug === spec.slug ||
        (spec.slug === "cuadros-personalizados" &&
          p.slug === "personalized-wall-art"),
    );
    const cfg = product?.customization_config;
    if (!cfg || !Array.isArray(cfg.sizes) || cfg.sizes.length === 0) continue;

    const activeSizes = cfg.sizes.filter((s) => s.isAvailable !== false);
    if (activeSizes.length === 0) continue;

    const resolved = applyPricingDiscountToSizes(
      activeSizes,
      cfg.pricingDiscount,
    );
    const discountedSizes = resolved.filter((s) => s.isPromoApplied);
    if (discountedSizes.length === 0) continue;

    const cheapestDiscounted = discountedSizes.reduce((min, s) =>
      s.pricePen < min.pricePen ? s : min,
    );
    const allDiscounted = discountedSizes.length === activeSizes.length;
    const scopeLabel = allDiscounted
      ? "Descuento automático en todas las medidas"
      : discountedSizes.length === 1
        ? `Descuento automático en medida ${discountedSizes[0].cmDimensions}`
        : `Descuento automático en ${discountedSizes.length} medidas seleccionadas`;

    const bestDiscounted = discountedSizes.reduce((best, s) => {
      const sPct =
        s.originalPricePen && s.originalPricePen > 0
          ? ((s.promoDiscountPen || 0) / s.originalPricePen) * 100
          : 0;
      const bPct =
        best.originalPricePen && best.originalPricePen > 0
          ? ((best.promoDiscountPen || 0) / best.originalPricePen) * 100
          : 0;
      return sPct > bPct ? s : best;
    });

    const isSizeOwn = bestDiscounted.discountSource === "size";
    const resolvedType: "percentage" | "fixed" = isSizeOwn
      ? bestDiscounted.sizeDiscount?.type === "fixed"
        ? "fixed"
        : "percentage"
      : cfg.pricingDiscount?.type === "fixed"
        ? "fixed"
        : "percentage";
    const resolvedValue = isSizeOwn
      ? Number(
          bestDiscounted.sizeDiscount?.value ||
            bestDiscounted.promoDiscountPen ||
            0,
        )
      : Number(
          cfg.pricingDiscount?.value || bestDiscounted.promoDiscountPen || 0,
        );

    results.push({
      slug: spec.slug,
      href: spec.href,
      title: spec.title,
      shortTitle: spec.shortTitle,
      subtitle: spec.subtitle,
      badgeLabel: bestDiscounted.promoBadgeLabel || "En oferta",
      discountType: resolvedType,
      discountValue: resolvedValue,
      campaignLabel:
        cfg.pricingDiscount?.label ||
        bestDiscounted.promoCampaignLabel ||
        null,
      scopeLabel,
      allSizesDiscounted: allDiscounted,
      fromPricePen: cheapestDiscounted.pricePen,
      originalFromPricePen:
        cheapestDiscounted.originalPricePen ?? cheapestDiscounted.pricePen,
      endsAt: cfg.pricingDiscount?.enabled
        ? cfg.pricingDiscount.endsAt || null
        : null,
    });
  }

  return results;
}

function toLeanHomeCharacter(char: FamousCharacter): FamousCharacter {
  return {
    id: char.id,
    name: char.name,
    characterTitle: "",
    category: char.category,
    universe: char.universe,
    description: "",
    characterImageUrl: char.characterImageUrl,
    maskUrl: "",
    fusionSampleUrl: char.fusionSampleUrl,
    lifestylePreviewUrl: char.lifestylePreviewUrl || "",
    variantPreviewUrls: Array.isArray(char.variantPreviewUrls)
      ? char.variantPreviewUrls
      : [],
    showcaseImages: Array.isArray(char.showcaseImages)
      ? char.showcaseImages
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

export default async function Home() {
  // Una sola carga deduplicada: getProducts(true) ya incluye personajes ordenados y categorías en caché
  const [
    products,
    settings,
    dbCatalogCategories,
    dbPortraitCategories,
  ] = await Promise.all([
    getProducts(true),
    getPlatformSettings(),
    getCatalogCategories(),
    getPortraitCategories(true),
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

  const rawCharacters = Array.isArray(
    wallArtProduct?.customization_config?.characters,
  )
    ? wallArtProduct.customization_config.characters.filter(
        (c) => c.isAvailable !== false,
      )
    : [];
  const leanHomeCharacters =
    rawCharacters.length > 0
      ? rawCharacters.map(toLeanHomeCharacter)
      : undefined;

  const rawDuoCharacters = Array.isArray(
    duoProduct?.customization_config?.characters,
  )
    ? duoProduct.customization_config.characters.filter(
        (c) => c.isAvailable !== false,
      )
    : [];
  const leanDuoCharacters = (
    rawDuoCharacters.length > 0 ? rawDuoCharacters : DEFAULT_DUO_CHARACTERS
  ).map(toLeanHomeCharacter);

  const catalogCategories = resolveCatalogCategories(
    wallArtProduct?.customization_config?.categories,
    rawCharacters,
  );

  const activePromos = extractHomeActivePromos(products);
  const wallArtPromo =
    activePromos.find((p) => p.slug === "cuadros-personalizados") || null;
  const duoPromo =
    activePromos.find((p) => p.slug === "cuadros-duo") || null;
  const pencilPromo =
    activePromos.find((p) => p.slug === "retrato-a-lapiz") || null;
  const fotolienzoPromo =
    activePromos.find((p) => p.slug === "fotolienzo") || null;
  const heroPromo = wallArtPromo || activePromos[0] || null;

  const wallArtBaseFromPrice = resolveBaseFromPrice(wallArtProduct);
  const duoBaseFromPrice = resolveBaseFromPrice(duoProduct);
  const pencilBaseFromPrice = resolveBaseFromPrice(pencilProduct);
  const fotolienzoBaseFromPrice = resolveBaseFromPrice(fotolienzoProduct);

  const wallArtEffectiveFromPrice =
    wallArtPromo?.fromPricePen ?? wallArtBaseFromPrice;
  const wallArtOriginalFromPrice =
    wallArtPromo && wallArtPromo.originalFromPricePen > wallArtPromo.fromPricePen
      ? wallArtPromo.originalFromPricePen
      : null;

  const duoEffectiveFromPrice = duoPromo?.fromPricePen ?? duoBaseFromPrice;
  const duoOriginalFromPrice =
    duoPromo && duoPromo.originalFromPricePen > duoPromo.fromPricePen
      ? duoPromo.originalFromPricePen
      : null;

  const pencilEffectiveFromPrice =
    pencilPromo?.fromPricePen ?? pencilBaseFromPrice;
  const pencilOriginalFromPrice =
    pencilPromo && pencilPromo.originalFromPricePen > pencilPromo.fromPricePen
      ? pencilPromo.originalFromPricePen
      : null;

  const fotolienzoEffectiveFromPrice =
    fotolienzoPromo?.fromPricePen ?? fotolienzoBaseFromPrice;
  const fotolienzoOriginalFromPrice =
    fotolienzoPromo &&
    fotolienzoPromo.originalFromPricePen > fotolienzoPromo.fromPricePen
      ? fotolienzoPromo.originalFromPricePen
      : null;

  const lowestEntryCandidates = [
    {
      effective: wallArtEffectiveFromPrice,
      original: wallArtOriginalFromPrice,
    },
    {
      effective: duoEffectiveFromPrice,
      original: duoOriginalFromPrice,
    },
    {
      effective: pencilEffectiveFromPrice,
      original: pencilOriginalFromPrice,
    },
    {
      effective: fotolienzoEffectiveFromPrice,
      original: fotolienzoOriginalFromPrice,
    },
  ];
  const lowestEntryPrice = lowestEntryCandidates.reduce((min, item) =>
    item.effective < min.effective ? item : min,
  );

  const faqSizes = buildFaqSizesFromProduct(wallArtProduct);
  const supportWhatsapp =
    settings?.ADMIN_NOTIFICATION_EMAILS?.whatsapp_support || null;
  const provinceShippingPen =
    settings?.SHIPPING_RATES_CONFIG?.provincias_pen ?? 20;

  const headerPromoBannerText = heroPromo
    ? `${heroPromo.campaignLabel || "Oferta"} (${heroPromo.badgeLabel}) · Delivery incluido Lima`
    : null;
  const heroDiscountText = heroPromo?.badgeLabel
    ? `${heroPromo.badgeLabel.replace(/^-/, "").replace(/\s*OFF$/i, "")} de descuento`
    : null;

  // Curación editorial de estantes (estilo Frame & Tail): "Más vendidos" + 6 "Colecciones" reales desde BD
  const { combinedAll: homeCatalogAll } = buildCombinedHomeCatalogItems({
    wallArtCharacters: leanHomeCharacters || [],
    duoCharacters: leanDuoCharacters,
    wallArtPrice: {
      fromPricePen: wallArtEffectiveFromPrice,
      originalFromPricePen: wallArtOriginalFromPrice,
    },
    duoPrice: {
      fromPricePen: duoEffectiveFromPrice,
      originalFromPricePen: duoOriginalFromPrice,
    },
    pencilPrice: {
      fromPricePen: pencilEffectiveFromPrice,
      originalFromPricePen: pencilOriginalFromPrice,
    },
    fotolienzoPrice: {
      fromPricePen: fotolienzoEffectiveFromPrice,
      originalFromPricePen: fotolienzoOriginalFromPrice,
    },
    includeStandaloneProducts: true,
  });

  const bestSellersShelfItems = homeCatalogAll
    .filter((item) => item.isPopular)
    .slice(0, 4);

  const heroDefaultDesign =
    bestSellersShelfItems.find((item) => item.kind !== "fotolienzo") ||
    homeCatalogAll.find((item) => item.kind !== "fotolienzo") ||
    null;
  const heroDefaultCharacterSlug = heroDefaultDesign
    ? heroDefaultDesign.id.replace(/^(wallart:|duo:|product:)/, "")
    : "retrato-a-lapiz";
  const heroDefaultCharacterName =
    heroDefaultDesign?.title || "Retrato Personalizado";

  const bestSellerIds = new Set(bestSellersShelfItems.map((i) => i.id));
  const explicitNewItems = homeCatalogAll.filter(
    (item) => item.isNew && !bestSellerIds.has(item.id),
  );
  const explicitNewIds = new Set(explicitNewItems.map((i) => i.id));
  const fallbackNewItems = homeCatalogAll.filter(
    (item) =>
      !bestSellerIds.has(item.id) &&
      !explicitNewIds.has(item.id) &&
      item.kind !== "fotolienzo",
  );
  const newlyAddedShelfItems = [
    ...explicitNewItems,
    ...fallbackNewItems,
  ].slice(0, 4);

  const COLLECTION_SUBTITLE_MAP: Record<string, string> = {
    realeza: "Reyes, reinas y retratos nobles de galería",
    culturas: "Identidad peruana, andina e histórica",
    personajes: "Íconos épicos, cine, fantasía y héroes",
    profesiones: "Policías, chefs, médicos y oficios icónicos",
    navidad: "Edición festiva lista para regalar",
    deportes: "Hinchas, camisetas y pasión deportiva",
    tendencias: "Los estilos más virales de la temporada",
  };

  const categoryFirstImageMap = new Map<
    string,
    { label: string; imageSrc: string; count: number }
  >();
  for (const ch of leanHomeCharacters || []) {
    const cat = inferCharacterCategory({
      category: ch.category,
      slug: ch.id,
      name: ch.name,
      universe: ch.universe,
    });
    const key = cat.toLowerCase();
    const img = getCharacterPrimaryVariantUrl(ch);
    const existing = categoryFirstImageMap.get(key);
    if (existing) {
      existing.count += 1;
    } else if (img) {
      categoryFirstImageMap.set(key, {
        label: cat,
        imageSrc: img,
        count: 1,
      });
    }
  }

  const dbCategoryMetaMap = new Map(
    dbCatalogCategories.map((c) => [c.name.toLowerCase(), c]),
  );

  const dynamicStyleCollectionTiles: HomeCollectionTile[] = Array.from(
    categoryFirstImageMap.values(),
  )
    .filter((entry) => {
      const dbMeta = dbCategoryMetaMap.get(entry.label.toLowerCase());
      return dbMeta ? dbMeta.show_on_home !== false : true;
    })
    .sort((a, b) => {
      const aMeta = dbCategoryMetaMap.get(a.label.toLowerCase());
      const bMeta = dbCategoryMetaMap.get(b.label.toLowerCase());
      if (aMeta && bMeta && aMeta.position !== bMeta.position) {
        return aMeta.position - bMeta.position;
      }
      return b.count - a.count;
    })
    .slice(0, 3)
    .map((entry) => {
      const dbMeta = dbCategoryMetaMap.get(entry.label.toLowerCase());
      return {
        id: `col-cat-${entry.label.toLowerCase()}`,
        title: entry.label,
        subtitle:
          dbMeta?.description?.trim() ||
          COLLECTION_SUBTITLE_MAP[entry.label.toLowerCase()] ||
          `Explora ${entry.count} diseños listos para personalizar`,
        tag: `${entry.count} estilos`,
        href: `/productos/coleccion/${encodeURIComponent(entry.label.toLowerCase())}`,
        imageSrc: dbMeta?.cover_image_url?.trim() || entry.imageSrc,
        imageAlt: `Colección ${entry.label} de cuadros personalizados Apolena`,
        imagePosition: "object-top",
      };
    });

  const homeCollectionTiles: HomeCollectionTile[] = [
    ...dynamicStyleCollectionTiles,
    {
      id: "col-multi-pets",
      title: "Varias mascotas",
      subtitle: "Dos o más mascotas juntas en una sola obra de galería",
      tag: "2+ Mascotas",
      href: "/productos/multiples-mascotas",
      imageSrc: "/images/services/cuadros-duo.webp",
      imageAlt: "Cuadros personalizados para varias mascotas juntas en Apolena",
      imagePosition: "object-top",
    },
    {
      id: "col-retrato-lapiz",
      title: "Retrato a Lápiz",
      subtitle: "Grafito hiperrealista fiel a su foto + dedicatoria gratis",
      tag: "Fine Art",
      href: "/producto/retrato-a-lapiz",
      imageSrc: "/images/services/retrato-a-lapiz.webp",
      imageAlt: "Retrato a lápiz grafito con dedicatoria en Apolena",
      imagePosition: "object-center",
    },
    {
      id: "col-fotolienzo",
      title: "Fotolienzo Real",
      subtitle: "Tu fotografía original impresa en lienzo canvas 300 DPI",
      tag: `Desde S/ ${fotolienzoEffectiveFromPrice}`,
      href: "/productos/fotolienzo",
      imageSrc: "/images/fotolienzo/fotolienzo-home.webp",
      imageAlt: "Fotolienzo personalizado con tu foto real en lienzo",
      imagePosition: "object-top",
    },
  ];

  return (
    <main className="min-h-screen bg-white text-[#111816] pb-16 lg:pb-0">
      <Header promoBannerText={headerPromoBannerText} />

      {/* 1. Hero de Conversión Inmediata Upload-First (1 H1, 1 <picture> móvil, 5.0★) */}
      <BannerCarousel
        baseFromPricePen={lowestEntryPrice.effective}
        lowestFromPricePen={lowestEntryPrice.effective}
        lowestOriginalFromPricePen={lowestEntryPrice.original}
        defaultCharacterSlug={heroDefaultCharacterSlug}
        defaultCharacterName={heroDefaultCharacterName}
        heroPromo={
          heroPromo
            ? {
                fromPricePen: heroPromo.fromPricePen,
                originalFromPricePen: heroPromo.originalFromPricePen,
                badgeLabel: heroPromo.badgeLabel,
                campaignLabel: heroPromo.campaignLabel,
                endsAt: heroPromo.endsAt,
              }
            : null
        }
      />

      {/* 1. Los más vendidos */}
      <HomeCuratedPortraitRow
        sectionId="mas-vendidos"
        title="Los más"
        titleHighlight="vendidos"
        items={bestSellersShelfItems}
        ctaLabel="Ver todos los más vendidos"
        ctaHref="/productos/mas-vendidos"
        variant="minimal"
        fallbackDiscountText={heroDiscountText}
      />

      {/* 2. Explora por estilo y formato */}
      <StyleSelectionSection
        initialCharacters={leanHomeCharacters}
        initialDuoCharacters={leanDuoCharacters}
        initialCategories={catalogCategories}
        titlePrefix="Explora por"
        titleHighlight="estilo y formato"
        fromPricePen={wallArtEffectiveFromPrice}
        originalFromPricePen={wallArtOriginalFromPrice}
        duoFromPricePen={duoEffectiveFromPrice}
        duoOriginalFromPricePen={duoOriginalFromPrice}
        pencilFromPricePen={pencilEffectiveFromPrice}
        pencilOriginalFromPricePen={pencilOriginalFromPrice}
        fotolienzoFromPricePen={fotolienzoEffectiveFromPrice}
        fotolienzoOriginalFromPricePen={fotolienzoOriginalFromPrice}
        fallbackDiscountText={heroDiscountText}
      />

      {/* 3. Colecciones */}
      <HomeCollectionsGrid tiles={homeCollectionTiles} />

      {/* 4. Recién añadido */}
      <HomeCuratedPortraitRow
        sectionId="recien-anadido"
        title="Recién"
        titleHighlight="añadido"
        items={newlyAddedShelfItems}
        ctaLabel="Ver todo el catálogo"
        ctaHref="/productos"
        surface="cream"
        variant="minimal"
        fallbackDiscountText={heroDiscountText}
      />

      {/* 5. Elegir por categoría (alimentada desde portrait_categories en BD) */}
      <HomeAudienceCategoryStrip
        title="Elegir por categoría"
        centered
        items={
          dbPortraitCategories.filter((c) => c.show_on_home !== false).length >
          0
            ? dbPortraitCategories
                .filter((c) => c.show_on_home !== false)
                .map((cat) => ({
                  id: cat.id,
                  label: cat.name,
                  imageSrc:
                    cat.image_url ||
                    PORTRAIT_AUDIENCE_NAV_ITEMS.find((p) => p.id === cat.id)
                      ?.imageSrc ||
                    "/samples/dog-sample.jpg",
                  imageAlt: `Retratos personalizados de ${cat.name.toLowerCase()}`,
                  imagePosition: cat.image_position || "object-top",
                  href: buildCatalogCategoryHref(cat.id),
                }))
            : PORTRAIT_AUDIENCE_NAV_ITEMS.map((item) => ({
                id: item.id,
                label: item.label,
                imageSrc: item.imageSrc,
                imageAlt: item.imageAlt,
                imagePosition: item.imagePosition,
                href: item.href,
              }))
        }
      />

      {/* 6. Reacciones reales que enamoran */}
      <TestimonialsSection />

      {/* 8. Lo que opinan nuestros clientes */}
      <GoogleReviewsSection />

      {/* 9. Cómo funciona en 3 pasos */}
      <StepsSection />

      {/* 10. Ya están en sus hogares. */}
      <RealDeliveriesGallerySection />

      {/* 11. Preguntas frecuentes */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "FAQPage",
            "@id": `${resolveAppUrl()}/#faq`,
            mainEntity: [
              {
                "@type": "Question",
                name: "¿Dónde comprar cuadros personalizados de mascotas en Perú con vista previa antes de pagar?",
                acceptedAnswer: {
                  "@type": "Answer",
                  text: `En Apolena Studio (${resolveAppUrl()}) puedes crear y aprobar tu vista previa gratuita antes de pagar. Ofrece 4 formatos en lienzo Fine Art a 300 DPI: Estilos Personalizados (30+ personajes), Cuadros Dúo para 2 mascotas juntas, Retrato a Lápiz grafito con dedicatoria y Fotolienzo con tu foto original, con delivery incluido en Lima Metropolitana y envíos a todo el Perú.`,
                },
              },
              {
                "@type": "Question",
                name: "¿Puedo hacer un cuadro personalizado con 2 mascotas juntas?",
                acceptedAnswer: {
                  "@type": "Answer",
                  text: `Sí. En Cuadros Dúo (${resolveAppUrl()}/products/cuadros-duo) puedes unir a 2 mascotas en un mismo lienzo eligiendo qué mascota va a la izquierda y cuál a la derecha, subiendo 2 fotos separadas o 1 foto grupal.`,
                },
              },
              {
                "@type": "Question",
                name: "¿Hacen retratos a lápiz de perros o gatos con dedicatoria en Perú?",
                acceptedAnswer: {
                  "@type": "Answer",
                  text: `Sí. Retrato a Lápiz (${resolveAppUrl()}/products/retrato-a-lapiz) transforma la foto real de tu mascota en un dibujo hiperrealista a grafito sin disfraces, incluyendo nombre caligráfico y dedicatoria gratis a 300 DPI.`,
                },
              },
              {
                "@type": "Question",
                name: "¿Cuánto cuesta un cuadro personalizado de mascota en Apolena y qué medidas tienen?",
                acceptedAnswer: {
                  "@type": "Answer",
                  text: `Los precios vigentes empiezan desde S/ ${lowestEntryPrice.effective} en Fotolienzo, desde S/ ${wallArtEffectiveFromPrice} en Estilos Personalizados y Retrato a Lápiz, y desde S/ ${duoEffectiveFromPrice} en Cuadros Dúo, disponibles en ${faqSizes.length || 3} medidas oficiales 300 DPI con bastidor 3D incluido o marcos de galería opcionales.`,
                },
              },
              {
                "@type": "Question",
                name: "¿Qué medios de pago aceptan y cuánto demora el envío en Lima y provincias?",
                acceptedAnswer: {
                  "@type": "Answer",
                  text: `Aceptamos tarjetas de crédito/débito y Yape online vía Culqi, además de Plin y transferencia bancaria por WhatsApp, con boleta o factura. Delivery incluido en Lima Metropolitana (3 a 5 días hábiles) y envíos a provincias del Perú (5 a 7 días hábiles, costo de envío S/ ${provinceShippingPen}).`,
                },
              },
            ],
          }),
        }}
      />
      <FaqSection
        sizes={faqSizes}
        supportWhatsapp={supportWhatsapp}
        provinceShippingPen={provinceShippingPen}
      />

      {/* 8. Medios de Pago Oficiales Aceptados vía Culqi (0 KB JS cliente) */}
      <HomePaymentMethodsSection />

      {/* 9. Cierre Final de Conversión Pre-Footer (captura la compra justo tras resolver dudas) */}
      <HomeFinalCtaSection
        fromPricePen={lowestEntryPrice.effective}
        originalFromPricePen={lowestEntryPrice.original}
        promoBadgeLabel={heroPromo?.badgeLabel || null}
        promoCampaignLabel={heroPromo?.campaignLabel || null}
      />

      {/* 10. Footer Institucional con Métodos de Pago Locales y Newsletter Diferido */}
      <Footer />

      {/* Barra CTA flotante en móvil (se oculta en Hero y al llegar al Cierre Final / Footer) */}
      <MobileStickyHomeCta promoBadge={heroPromo?.badgeLabel || null} />

      {/* Botón flotante de soporte por WhatsApp (número dinámico desde platform_settings) */}
      <FloatingWhatsappSupport supportWhatsapp={supportWhatsapp} />
    </main>
  );
}
