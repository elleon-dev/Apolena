import dynamic from "next/dynamic";
import Header from "@/components/Header";
import BannerCarousel from "@/components/BannerCarousel";
import HomeProductsStripSection from "@/components/HomeProductsStripSection";
import HomeFormatsShowcaseSection from "@/components/HomeFormatsShowcaseSection";
import StyleSelectionSection from "@/components/StyleSelectionSection";
import HomeFinalCtaSection from "@/components/HomeFinalCtaSection";
import HomePaymentMethodsSection from "@/components/HomePaymentMethodsSection";
import Footer from "@/components/Footer";
import MobileStickyHomeCta from "@/components/MobileStickyHomeCta";
import FloatingWhatsappSupport from "@/components/FloatingWhatsappSupport";
import CommunityGallerySection from "@/components/CommunityGallerySection";
import RealDeliveriesGallerySection from "@/components/RealDeliveriesGallerySection";
import type { HomeActivePromoProduct } from "@/components/HomePromoBannerSection";
import type { FaqSizePriceItem } from "@/components/FaqSection";
import {
  getPlatformSettings,
  getProducts,
  type ProductRecord,
} from "@/lib/db-service";
import { applyPricingDiscountToSizes } from "@/lib/pricing-discounts";
import { resolveCatalogCategories } from "@/lib/character-categories";
import { getFlattenedShowcaseGallery } from "@/lib/character-showcase";
import { ENABLE_HOLIDAY_THEME } from "@/lib/seasonal-theme";
import { DEFAULT_DUO_CHARACTERS } from "@/lib/duo-wall-art";
import type { FamousCharacter } from "@/data/characters";

// Secciones below-the-fold cargadas en chunks independientes para un bundle inicial ultra ligero
const TestimonialsSection = dynamic(
  () => import("@/components/TestimonialsSection"),
);
const GoogleReviewsSection = dynamic(
  () => import("@/components/GoogleReviewsSection"),
);
const StepsSection = dynamic(() => import("@/components/StepsSection"));
const HomePromoBannerSection = dynamic(
  () => import("@/components/HomePromoBannerSection"),
);
const HolidayCampaignBanner = dynamic(
  () => import("@/components/HolidayCampaignBanner"),
);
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
      href: "/products/fotolienzo",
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
  };
}

export default async function Home() {
  // Una sola carga deduplicada: getProducts(true) ya incluye personajes ordenados y categorías en caché
  const [products, settings, communityGallery] = await Promise.all([
    getProducts(true),
    getPlatformSettings(),
    getFlattenedShowcaseGallery(16),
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

  const faqSizes = buildFaqSizesFromProduct(wallArtProduct);
  const supportWhatsapp =
    settings?.ADMIN_NOTIFICATION_EMAILS?.whatsapp_support || null;
  const provinceShippingPen =
    settings?.SHIPPING_RATES_CONFIG?.provincias_pen ?? 20;

  const headerPromoBannerText = heroPromo
    ? `${heroPromo.campaignLabel || "Oferta"} (${heroPromo.badgeLabel}) · Delivery incluido Lima`
    : null;

  return (
    <main className="min-h-screen bg-[#FFFBF2] text-[#141414] pb-16 lg:pb-0">
      <Header promoBannerText={headerPromoBannerText} />

      {/* 1. Hero de Conversión Inmediata (1 H1, 1 <picture> móvil 62KB, 5.0★, ancla precio + Fotolienzo) */}
      <BannerCarousel
        baseFromPricePen={wallArtBaseFromPrice}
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

      {/* 1B. Tira compacta de los 4 formatos oficiales (estilo Crown & Paw · 0 KB JS cliente) */}
      <HomeProductsStripSection
        items={[
          {
            slug: "cuadros-personalizados",
            href: "/products/cuadros-personalizados",
            title: "Estilos Personalizados",
            subtitle: "1 mascota · 30+ personajes icónicos",
            badge: "Más elegido",
            badgeTone: "featured",
            imageSrc: "/images/services/estilos-personalizados.jpg",
            imageAlt: "Estilos Personalizados de mascotas en lienzo Apolena",
            fromPricePen: wallArtEffectiveFromPrice,
            originalFromPricePen: wallArtOriginalFromPrice,
            promoBadgeLabel: wallArtPromo?.badgeLabel || null,
          },
          {
            slug: "cuadros-duo",
            href: "/products/cuadros-duo",
            title: "Cuadros Dúo",
            subtitle: "2 mascotas juntas · Elige su lado",
            badge: "2 Mascotas",
            badgeTone: "duo",
            imageSrc: "/images/services/cuadros-duo.webp",
            imageAlt: "Cuadro Dúo de dos mascotas juntas Apolena",
            fromPricePen: duoEffectiveFromPrice,
            originalFromPricePen: duoOriginalFromPrice,
            promoBadgeLabel: duoPromo?.badgeLabel || null,
          },
          {
            slug: "retrato-a-lapiz",
            href: "/products/retrato-a-lapiz",
            title: "Retrato a Lápiz",
            subtitle: "Grafito fiel + dedicatoria gratis",
            badge: "Nuevo",
            badgeTone: "new",
            imageSrc: "/images/services/retrato-a-lapiz.webp",
            imageAlt: "Retrato a Lápiz grafito hiperrealista de mascota Apolena",
            fromPricePen: pencilEffectiveFromPrice,
            originalFromPricePen: pencilOriginalFromPrice,
            promoBadgeLabel: pencilPromo?.badgeLabel || null,
          },
          {
            slug: "fotolienzo",
            href: "/products/fotolienzo",
            title: "Fotolienzo",
            subtitle: "Tu foto original en canvas 300 DPI",
            badge: "Tu foto",
            badgeTone: "classic",
            imageSrc: "/images/services/fotolienzo.jpg",
            imageAlt: "Fotolienzo personalizado con foto original Apolena",
            imageObjectPosition: "object-top",
            fromPricePen: fotolienzoEffectiveFromPrice,
            originalFromPricePen: fotolienzoOriginalFromPrice,
            promoBadgeLabel: fotolienzoPromo?.badgeLabel || null,
          },
        ]}
      />

      {/* 2. Catálogo Combinado de los 4 Productos (1:1 cuadrado estilo editorial, 0 KB Swiper) */}
      <StyleSelectionSection
        initialCharacters={leanHomeCharacters}
        initialDuoCharacters={leanDuoCharacters}
        initialCategories={catalogCategories}
        fromPricePen={wallArtEffectiveFromPrice}
        originalFromPricePen={wallArtOriginalFromPrice}
        duoFromPricePen={duoEffectiveFromPrice}
        duoOriginalFromPricePen={duoOriginalFromPrice}
        pencilFromPricePen={pencilEffectiveFromPrice}
        pencilOriginalFromPricePen={pencilOriginalFromPrice}
        fotolienzoFromPricePen={fotolienzoEffectiveFromPrice}
        fotolienzoOriginalFromPricePen={fotolienzoOriginalFromPrice}
        subtitleText="Estilos personalizados, Cuadros Dúo, Retrato a Lápiz y Fotolienzo. Toca tu favorito y mira la vista previa gratis en segundos."
      />

      {/* 3. Prueba Social Física Inmediata: Videos Reales de Entregas (sube de #4 a #3) */}
      <TestimonialsSection />

      {/* 4. Confianza Racional Verificada en Google 5.0★ con Fotos Reales */}
      <GoogleReviewsSection />

      {/* 5. Cómo Funciona en 3 Pasos (100% Español) + Calidad Física Real de Galería */}
      <StepsSection />

      {/* 5A. Galería de Entregas Reales ("Ya están en sus hogares.") — 0 KB JS cliente */}
      <RealDeliveriesGallerySection />

      {/* 5B. Galería Real "Hechos en Apolena" (se activa automáticamente al tener >= 8 creaciones curadas, máx. 16) */}
      {communityGallery.length >= 8 && (
        <CommunityGallerySection items={communityGallery} />
      )}

      {/* 6. Oferta Activa con Countdown y Precios Tachados (máxima urgencia tras enamorar y demostrar calidad) */}
      {activePromos.length > 0 && (
        <HomePromoBannerSection promos={activePromos} />
      )}

      {/* Banner Editorial Navideño solo si no hay promoción activa */}
      {ENABLE_HOLIDAY_THEME && activePromos.length === 0 && (
        <HolidayCampaignBanner />
      )}

      {/* 7. Más formas de inmortalizar a tus mascotas: Cuadros Dúo, Retrato a Lápiz y Fotolienzo (0 KB JS cliente) */}
      <HomeFormatsShowcaseSection
        items={[
          {
            slug: "cuadros-duo",
            href: "/products/cuadros-duo",
            badge: "Nuevo · 2 Mascotas",
            badgeTone: "duo",
            title: "Cuadros Dúo",
            tagline: "Dos compañeros en una sola obra",
            description:
              "Junta a tus 2 mascotas en un mismo lienzo artístico eligiendo entre 8 colecciones exclusivas para dúos.",
            highlights: [
              "Sube 2 fotos separadas o 1 foto con ambas",
              "Elige qué mascota va a la izquierda y derecha",
            ],
            ctaLabel: "Crear Cuadro Dúo GRATIS",
            imageSrc: "/images/services/cuadros-duo.webp",
            imageAlt: "Cuadro Dúo personalizado de dos mascotas juntas Apolena",
            fromPricePen: duoEffectiveFromPrice,
            originalFromPricePen: duoOriginalFromPrice,
            promoBadgeLabel: duoPromo?.badgeLabel || null,
          },
          {
            slug: "retrato-a-lapiz",
            href: "/products/retrato-a-lapiz",
            badge: "Nuevo · Grafito",
            badgeTone: "new",
            title: "Retrato a Lápiz",
            tagline: "Dibujo hiperrealista fiel a tu foto",
            description:
              "Conserva su pose y mirada real (1 o más mascotas juntas) en grafito fino sobre fondo blanco puro, sin disfraces.",
            highlights: [
              "Nombre caligráfico + dedicatoria gratis",
              "Recorta y enfoca tu foto antes de dibujar",
            ],
            ctaLabel: "Probar Retrato a Lápiz GRATIS",
            imageSrc: "/images/services/retrato-a-lapiz.webp",
            imageAlt: "Retrato a Lápiz de mascota con nombre y dedicatoria Apolena",
            fromPricePen: pencilEffectiveFromPrice,
            originalFromPricePen: pencilOriginalFromPrice,
            promoBadgeLabel: pencilPromo?.badgeLabel || null,
          },
          {
            slug: "fotolienzo",
            href: "/products/fotolienzo",
            badge: "Tu foto original",
            badgeTone: "classic",
            title: "Fotolienzo Personalizado",
            tagline: "Tu recuerdo favorito en canvas 300 DPI",
            description:
              "Imprimimos tu fotografía real tal cual sobre lienzo 100% algodón en bastidor 3D o marcos de galería.",
            highlights: [
              "Adaptación vertical, horizontal o cuadrada",
              "Vista previa instantánea en sala a escala real",
            ],
            ctaLabel: "Subir mi fotografía",
            imageSrc: "/images/services/fotolienzo.jpg",
            imageAlt: "Fotolienzo personalizado con fotografía real en sala Apolena",
            imageObjectPosition: "object-top",
            fromPricePen: fotolienzoEffectiveFromPrice,
            originalFromPricePen: fotolienzoOriginalFromPrice,
            promoBadgeLabel: fotolienzoPromo?.badgeLabel || null,
          },
        ]}
      />

      {/* 8. Preguntas Frecuentes Orientadas a Objeciones (con precios reales por medida y WA dinámico) */}
      <FaqSection
        sizes={faqSizes}
        supportWhatsapp={supportWhatsapp}
        provinceShippingPen={provinceShippingPen}
      />

      {/* 8B. Medios de Pago Oficiales Aceptados vía Culqi (0 KB JS cliente) */}
      <HomePaymentMethodsSection />

      {/* 9. Cierre Final de Conversión Pre-Footer (captura la compra justo tras resolver dudas) */}
      <HomeFinalCtaSection
        fromPricePen={wallArtEffectiveFromPrice}
        originalFromPricePen={wallArtOriginalFromPrice}
        promoBadgeLabel={wallArtPromo?.badgeLabel || null}
        promoCampaignLabel={wallArtPromo?.campaignLabel || null}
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
