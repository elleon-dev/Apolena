import dynamic from "next/dynamic";
import Header from "@/components/Header";
import BannerCarousel, {
  type HeroProductOffer,
} from "@/components/BannerCarousel";
import HomePromoBannerSection, {
  type HomeActivePromoProduct,
} from "@/components/HomePromoBannerSection";
import StyleSelectionSection from "@/components/StyleSelectionSection";
import FotolienzoHomeSection from "@/components/FotolienzoHomeSection";
import HolidayCampaignBanner from "@/components/HolidayCampaignBanner";
import StepsSection from "@/components/StepsSection";
import AboutSection from "@/components/AboutSection";
import Footer from "@/components/Footer";
import {
  getProducts,
  getWallArtCharacters,
  type ProductRecord,
} from "@/lib/db-service";
import { applyPricingDiscountToSizes } from "@/lib/pricing-discounts";
import { ENABLE_HOLIDAY_THEME } from "@/lib/seasonal-theme";

const TestimonialsSection = dynamic(
  () => import("@/components/TestimonialsSection"),
);
const FaqSection = dynamic(() => import("@/components/FaqSection"));
const HolidayGrinchWidget = dynamic(
  () => import("@/components/HolidayGrinchWidget"),
);

// ISR cada 60s: sirve el Home desde el Edge CDN en ~50 ms (mejora directa en tasa de carga Meta Ads)
export const revalidate = 60;

function extractHomeActivePromos(
  products: ProductRecord[],
): HomeActivePromoProduct[] {
  const specs: Array<{
    slug: "cuadros-personalizados" | "fotolienzo";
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
        "Convierte la foto de tu mascota en una obra artística única en más de 20 estilos.",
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
      ? "En todas las medidas"
      : discountedSizes.length === 1
        ? `En ${discountedSizes[0].cmDimensions}`
        : `En ${discountedSizes.length} medidas seleccionadas`;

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
      ? Number(bestDiscounted.sizeDiscount?.value || bestDiscounted.promoDiscountPen || 0)
      : Number(cfg.pricingDiscount?.value || bestDiscounted.promoDiscountPen || 0);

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

function extractHeroProductOffers(
  products: ProductRecord[],
): HeroProductOffer[] {
  const specs: Array<{
    slug: "cuadros-personalizados" | "fotolienzo";
    label: string;
    hint: string;
    href: string;
  }> = [
    {
      slug: "cuadros-personalizados",
      label: "Estilos Personalizados",
      hint: "Retrato con IA · 20+ estilos",
      href: "/products/cuadros-personalizados?step=1",
    },
    {
      slug: "fotolienzo",
      label: "Fotolienzo",
      hint: "Tu foto real en canvas",
      href: "/products/fotolienzo",
    },
  ];

  const offers: HeroProductOffer[] = [];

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
    const cheapest = resolved.reduce((min, s) =>
      s.pricePen < min.pricePen ? s : min,
    );

    offers.push({
      slug: spec.slug,
      label: spec.label,
      hint: spec.hint,
      href: spec.href,
      fromPricePen: cheapest.pricePen,
      originalFromPricePen: cheapest.originalPricePen ?? cheapest.pricePen,
      badgeLabel: cheapest.isPromoApplied
        ? cheapest.promoBadgeLabel || "Oferta"
        : null,
    });
  }

  return offers;
}

export default async function Home() {
  const [characters, products] = await Promise.all([
    getWallArtCharacters(true),
    getProducts(true),
  ]);
  const activePromos = extractHomeActivePromos(products);
  const heroProductOffers = extractHeroProductOffers(products);
  const heroPromo =
    activePromos.find((p) => p.slug === "cuadros-personalizados") ||
    activePromos[0] ||
    null;

  return (
    <main className="min-h-screen bg-[#FFFBF2] text-[#141414]">
      <Header />
      {/* 1. Carrusel de Banners / Hero con Franja de Propuesta de Valor */}
      <BannerCarousel
        productOffers={heroProductOffers}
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
      {/* 1.5 Sección Dinámica de Promociones Activas con Countdown (solo visible cuando hay descuentos activos) */}
      {activePromos.length > 0 && (
        <HomePromoBannerSection promos={activePromos} />
      )}
      {/* 2. Colección Exclusiva de Navidad (solo categoría Navidad, se oculta automáticamente si no hay estilos navideños) */}
      <StyleSelectionSection
        initialCharacters={characters}
        sectionId="estilos-navidad"
        filterCategory="Navidad"
        hideIfEmpty
        variant="holiday"
        kickerText="Edición Limitada · Colección Navideña"
        titlePrefix="Estilos de"
        titleHighlight="Navidad"
        subtitleText="Papá Noel, duendes, realeza invernal y más atuendos festivos listos para sorprender esta Navidad."
        ctaLabel="Ver colección navideña en el Estudio"
        ctaHref="/products/cuadros-personalizados?step=1"
        showArtisanFooter={false}
      />
      {/* 2.5 Catálogo General de Estilos IA (cargado dinámicamente desde la BD) */}
      <StyleSelectionSection initialCharacters={characters} />
      {/* 3. Fotolienzo Personalizado (foto real sin IA) */}
      <FotolienzoHomeSection />
      {/* Banner Editorial de Navidad solo si no hay promoción activa (evita duplicidad visual) */}
      {ENABLE_HOLIDAY_THEME && activePromos.length === 0 && (
        <HolidayCampaignBanner />
      )}
      {/* 4. Prueba Social / Testimonios (ubicado justo tras los productos para maximizar conversión) */}
      <TestimonialsSection />
      {/* 5. Cómo Funciona (3 pasos sin fricción) */}
      <StepsSection />
      {/* 6. Quiénes Somos / Taller Artesanal (respalda calidad Fine Art 300 DPI) */}
      <AboutSection />
      {/* 7. Preguntas Frecuentes (resuelve objeciones finales antes de comprar) */}
      <FaqSection />
      {/* 8. Footer */}
      <Footer />
      {/* Widget navideño solo en desktop para mantener el viewport móvil limpio para Meta Ads */}
      {ENABLE_HOLIDAY_THEME && (
        <div className="hidden lg:block">
          <HolidayGrinchWidget />
        </div>
      )}
    </main>
  );
}
