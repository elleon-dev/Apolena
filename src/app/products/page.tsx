import type { Metadata } from "next";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { resolveAppUrl } from "@/lib/app-url";
import ProductsCatalogClient, {
  type CatalogThemeFacet,
} from "@/components/ProductsCatalogClient";
import { getProducts, type ProductRecord } from "@/lib/db-service";
import { applyPricingDiscountToSizes } from "@/lib/pricing-discounts";
import { FAMOUS_CHARACTERS, type FamousCharacter } from "@/data/characters";
import { DEFAULT_DUO_CHARACTERS } from "@/lib/duo-wall-art";
import {
  buildCombinedHomeCatalogItems,
  normalizeCatalogSearchText,
  type HomeProductPriceSpec,
} from "@/lib/home-catalog-mix";

// ISR cada 60s + revalidación inmediata desde Dashboard admin: sirve /products desde Edge CDN en ~50 ms
export const revalidate = 60;

export const metadata: Metadata = {
  title: "Catálogo de Cuadros y Productos Personalizados para Mascotas",
  description:
    "Explora todos los cuadros personalizados para mascotas en Perú: Estilos Personalizados, Cuadros Dúo (2 mascotas), Retrato a Lápiz y Fotolienzo 300 DPI. Vista previa gratis antes de pagar y delivery incluido en Lima.",
  alternates: {
    canonical: "/products",
  },
};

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

export default async function ProductsCatalogPage() {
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

  // Precalcular facetas de temas en servidor (0 trabajo inicial en cliente)
  const facetMap = new Map<string, CatalogThemeFacet>();
  for (const item of [...wallArtItems, ...duoItems]) {
    const label = item.category.trim();
    if (!label) continue;
    const key = normalizeCatalogSearchText(label);
    const prev = facetMap.get(key);
    if (prev) {
      prev.count += 1;
    } else {
      facetMap.set(key, { label, count: 1 });
    }
  }
  const themeFacets = Array.from(facetMap.values()).sort(
    (a, b) => b.count - a.count,
  );

  const hasAnyDiscount = combinedAll.some(
    (i) => i.originalFromPricePen && i.originalFromPricePen > i.fromPricePen,
  );

  const baseUrl = resolveAppUrl();
  const collectionJsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    "@id": `${baseUrl}/products#collection`,
    url: `${baseUrl}/products`,
    name: "Catálogo de Cuadros y Productos Personalizados para Mascotas — Apolena",
    description:
      "Colección oficial de cuadros personalizados de mascotas en Perú: Estilos Personalizados, Cuadros Dúo (2 mascotas), Retrato a Lápiz y Fotolienzo 300 DPI.",
    inLanguage: "es-PE",
    mainEntity: {
      "@id": `${baseUrl}/#products`,
    },
  };
  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: "Inicio",
        item: baseUrl,
      },
      {
        "@type": "ListItem",
        position: 2,
        name: "Productos",
        item: `${baseUrl}/products`,
      },
    ],
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FFFBF2] text-[#141414]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(collectionJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <Header />
      <ProductsCatalogClient
        initialItems={combinedAll}
        themeFacets={themeFacets}
        hasAnyDiscount={hasAnyDiscount}
      />
      <Footer />
    </div>
  );
}
