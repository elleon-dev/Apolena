"use client";

import { FAMOUS_CHARACTERS, type FamousCharacter } from "@/data/characters";
import { DEFAULT_DUO_CHARACTERS } from "@/lib/duo-wall-art";
import { applyPricingDiscountToSizes } from "@/lib/pricing-discounts";

export interface CatalogStyleCategory {
  id: string;
  label: string;
  imageSrc: string;
  href: string;
  count: number;
}

export interface CatalogSearchResult {
  id: string;
  title: string;
  subtitle: string;
  imageSrc: string;
  href: string;
  badge?: string;
  pricePen?: number;
  compareAtPen?: number | null;
}

export interface PredictiveSearchBundle {
  suggestions: string[];
  categories: CatalogStyleCategory[];
  items: CatalogSearchResult[];
  pages: Array<{ label: string; href: string }>;
}

export interface HeaderCatalogSnapshot {
  characters: FamousCharacter[];
  duoCharacters: FamousCharacter[];
  categories: CatalogStyleCategory[];
  bestSellers: Array<{
    id: string;
    title: string;
    subtitle: string;
    imageSrc: string;
    href: string;
    badge?: string;
    pricePen?: number;
    compareAtPen?: number | null;
  }>;
  startingPrices: {
    estilos: { pricePen: number; compareAtPen: number | null };
    duo: { pricePen: number; compareAtPen: number | null };
    lapiz: { pricePen: number; compareAtPen: number | null };
    fotolienzo: { pricePen: number; compareAtPen: number | null };
  };
}

export const POPULAR_SEARCH_TERMS = [
  "Cuadros Dúo",
  "Retrato a Lápiz",
  "2 Mascotas",
  "Navidad",
  "Policía",
  "Fotolienzo",
];

const HELPFUL_PAGES = [
  { label: "Ver todos los productos y estilos", href: "/products" },
  { label: "Rastrear mi pedido en vivo", href: "/track" },
  { label: "Conoce Apolena Studio", href: "/quienes-somos" },
  { label: "Ayuda y contacto", href: "/contacto" },
];

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

function resolveProductStartingPrice(
  product: any,
  fallbackPrice = 160,
): { pricePen: number; compareAtPen: number | null } {
  const cfg = product?.customization_config;
  if (Array.isArray(cfg?.sizes) && cfg.sizes.length > 0) {
    const avail = cfg.sizes.filter((s: any) => s.isAvailable !== false);
    const resolved = applyPricingDiscountToSizes(
      avail.length > 0 ? avail : cfg.sizes,
      cfg.pricingDiscount,
    );
    if (resolved.length > 0) {
      const lowest = resolved.reduce((min, curr) =>
        curr.pricePen < min.pricePen ? curr : min,
      );
      return {
        pricePen: lowest.pricePen,
        compareAtPen:
          lowest.isPromoApplied &&
          lowest.compareAtPricePen &&
          lowest.compareAtPricePen > lowest.pricePen
            ? lowest.compareAtPricePen
            : null,
      };
    }
  }
  return {
    pricePen: Number(product?.base_price) || fallbackPrice,
    compareAtPen: null,
  };
}

function buildSnapshotFromProducts(
  chars: FamousCharacter[],
  duoChars: FamousCharacter[],
  startingPrices: HeaderCatalogSnapshot["startingPrices"],
): HeaderCatalogSnapshot {
  const activeChars = chars.filter((c) => c.isAvailable !== false);
  const safeChars = activeChars.length > 0 ? activeChars : FAMOUS_CHARACTERS;
  const activeDuoChars = duoChars.filter((c) => c.isAvailable !== false);
  const safeDuoChars =
    activeDuoChars.length > 0 ? activeDuoChars : DEFAULT_DUO_CHARACTERS;

  const categoryMap = new Map<string, CatalogStyleCategory>();
  for (const ch of safeChars) {
    const catName = (ch.category || "Clásicos").trim();
    const key = normalizeText(catName);
    const existing = categoryMap.get(key);
    const thumb = ch.characterImageUrl || ch.fusionSampleUrl;
    if (!existing) {
      categoryMap.set(key, {
        id: key,
        label: catName,
        imageSrc: thumb,
        href: `/products?category=${encodeURIComponent(catName)}`,
        count: 1,
      });
    } else {
      existing.count += 1;
    }
  }

  const categories = Array.from(categoryMap.values()).slice(0, 5);
  categories.push({
    id: "cuadros-duo",
    label: "Cuadros Dúo (2 Mascotas)",
    imageSrc: "/images/services/cuadros-duo.webp",
    href: "/products/cuadros-duo",
    count: safeDuoChars.length,
  });
  categories.push({
    id: "retrato-a-lapiz",
    label: "Retrato a Lápiz",
    imageSrc: "/images/services/retrato-a-lapiz.webp",
    href: "/products/retrato-a-lapiz",
    count: 1,
  });
  categories.push({
    id: "fotolienzo",
    label: "Fotolienzo Original",
    imageSrc: "/images/services/fotolienzo.jpg",
    href: "/products/fotolienzo",
    count: 1,
  });

  const topChars = safeChars.slice(0, 4).map((ch) => ({
    id: ch.id,
    title: ch.name,
    subtitle: "Lienzo 300 DPI",
    imageSrc: ch.characterImageUrl || ch.fusionSampleUrl,
    href: `/products/cuadros-personalizados?character=${encodeURIComponent(ch.id)}`,
    pricePen: startingPrices.estilos.pricePen,
    compareAtPen: startingPrices.estilos.compareAtPen,
  }));

  const bestSellers = [
    {
      id: "cuadros-duo-featured",
      title: "Cuadros Dúo (2 Mascotas)",
      subtitle: "2 Mascotas juntas · Nuevo",
      imageSrc: "/images/services/cuadros-duo.webp",
      href: "/products/cuadros-duo",
      badge: "2 Mascotas",
      pricePen: startingPrices.duo.pricePen,
      compareAtPen: startingPrices.duo.compareAtPen,
    },
    {
      id: "retrato-a-lapiz-featured",
      title: "Retrato a Lápiz",
      subtitle: "Grafito Fine Art · Nuevo",
      imageSrc: "/images/services/retrato-a-lapiz.webp",
      href: "/products/retrato-a-lapiz",
      badge: "Nuevo",
      pricePen: startingPrices.lapiz.pricePen,
      compareAtPen: startingPrices.lapiz.compareAtPen,
    },
    ...topChars,
  ];

  return {
    characters: safeChars,
    duoCharacters: safeDuoChars,
    categories,
    bestSellers,
    startingPrices,
  };
}

const DEFAULT_PRICES: HeaderCatalogSnapshot["startingPrices"] = {
  estilos: { pricePen: 160, compareAtPen: null },
  duo: { pricePen: 190, compareAtPen: null },
  lapiz: { pricePen: 160, compareAtPen: null },
  fotolienzo: { pricePen: 160, compareAtPen: null },
};

let cachedSnapshot: HeaderCatalogSnapshot | null = null;
let cachedAt = 0;
let inflightPromise: Promise<HeaderCatalogSnapshot> | null = null;
const CACHE_TTL_MS = 5 * 60 * 1000;

export function getInitialHeaderCatalogSnapshot(): HeaderCatalogSnapshot {
  if (cachedSnapshot) return cachedSnapshot;
  return buildSnapshotFromProducts(
    FAMOUS_CHARACTERS,
    DEFAULT_DUO_CHARACTERS,
    DEFAULT_PRICES,
  );
}

export async function fetchHeaderCatalogSnapshot(): Promise<HeaderCatalogSnapshot> {
  const now = Date.now();
  if (cachedSnapshot && now - cachedAt < CACHE_TTL_MS) {
    return cachedSnapshot;
  }
  if (inflightPromise) return inflightPromise;

  inflightPromise = fetch("/api/products", { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : null))
    .then((data) => {
      const products = Array.isArray(data?.products) ? data.products : [];
      const wallArt = products.find(
        (p: any) =>
          p.slug === "cuadros-personalizados" ||
          p.product_type === "cuadros_personalizados",
      );
      const duoProduct = products.find(
        (p: any) =>
          p.slug === "cuadros-duo" || p.product_type === "cuadros_duo",
      );
      const fotolienzo = products.find(
        (p: any) => p.slug === "fotolienzo" || p.product_type === "fotolienzo",
      );
      const lapiz = products.find(
        (p: any) =>
          p.slug === "retrato-a-lapiz" || p.product_type === "retrato_lapiz",
      );

      const estilosPrice = resolveProductStartingPrice(wallArt, 160);
      const duoPrice = resolveProductStartingPrice(duoProduct, 190);
      const fotolienzoPrice = resolveProductStartingPrice(fotolienzo, 160);
      const lapizPrice = lapiz?.customization_config?.pricingDiscount?.enabled
        ? resolveProductStartingPrice(lapiz, 160)
        : fotolienzo?.customization_config?.pricingDiscount?.enabled
          ? fotolienzoPrice
          : resolveProductStartingPrice(lapiz, 160);

      const dbChars: FamousCharacter[] = Array.isArray(
        wallArt?.customization_config?.characters,
      )
        ? wallArt.customization_config.characters
        : [];
      const dbDuoChars: FamousCharacter[] = Array.isArray(
        duoProduct?.customization_config?.characters,
      )
        ? duoProduct.customization_config.characters
        : [];

      const snap = buildSnapshotFromProducts(
        dbChars.length > 0 ? dbChars : FAMOUS_CHARACTERS,
        dbDuoChars.length > 0 ? dbDuoChars : DEFAULT_DUO_CHARACTERS,
        {
          estilos: estilosPrice,
          duo: duoPrice,
          lapiz: lapizPrice,
          fotolienzo: fotolienzoPrice,
        },
      );
      cachedSnapshot = snap;
      cachedAt = Date.now();
      return snap;
    })
    .catch(() => getInitialHeaderCatalogSnapshot())
    .finally(() => {
      inflightPromise = null;
    });

  return inflightPromise;
}

export function buildPredictiveSearch(
  rawQuery: string,
  snapshot: HeaderCatalogSnapshot,
): PredictiveSearchBundle {
  const q = normalizeText(rawQuery);

  const coreProducts: Array<CatalogSearchResult & { keywords: string }> = [
    {
      id: "prod-estilos",
      title: "Estilos Personalizados",
      subtitle: "Tu mascota en 30+ personajes icónicos sobre lienzo canvas.",
      imageSrc: "/images/services/estilos-personalizados.jpg",
      href: "/products/cuadros-personalizados",
      badge: "Más elegido",
      pricePen: snapshot.startingPrices.estilos.pricePen,
      compareAtPen: snapshot.startingPrices.estilos.compareAtPen,
      keywords:
        "estilos personalizados cuadro retrato pintura oleo personaje disfraz perro gato mascota regalo",
    },
    {
      id: "prod-duo",
      title: "Cuadros Dúo (2 Mascotas)",
      subtitle:
        "2 mascotas juntas en un solo cuadro icónico, eligiendo el lado de cada una.",
      imageSrc: "/images/services/cuadros-duo.webp",
      href: "/products/cuadros-duo",
      badge: "2 Mascotas",
      pricePen: snapshot.startingPrices.duo.pricePen,
      compareAtPen: snapshot.startingPrices.duo.compareAtPen,
      keywords:
        "duo 2 mascotas dos perros dos gatos pareja hermanos doble cuadro personalizado alianza universitario inca star wars magos halcones policia gangster",
    },
    {
      id: "prod-lapiz",
      title: "Retrato a Lápiz",
      subtitle:
        "Dibujo hiperrealista a grafito fiel a tu foto con nombre y dedicatoria.",
      imageSrc: "/images/services/retrato-a-lapiz.webp",
      href: "/products/retrato-a-lapiz",
      badge: "Nuevo",
      pricePen: snapshot.startingPrices.lapiz.pricePen,
      compareAtPen: snapshot.startingPrices.lapiz.compareAtPen,
      keywords:
        "retrato lapiz dibujo grafito carboncillo blanco y negro bosquejo homenaje dedicatoria perro gato mascota regalo",
    },
    {
      id: "prod-fotolienzo",
      title: "Fotolienzo Personalizado",
      subtitle:
        "Impresión HD de tu foto original en lienzo canvas 300 DPI.",
      imageSrc: "/images/services/fotolienzo.jpg",
      href: "/products/fotolienzo",
      badge: "Tu foto",
      pricePen: snapshot.startingPrices.fotolienzo.pricePen,
      compareAtPen: snapshot.startingPrices.fotolienzo.compareAtPen,
      keywords:
        "fotolienzo foto fotografia original canvas cuadro impresion directo perro gato mascota familia regalo",
    },
  ];

  // Sin texto aún: mostrar estado inicial útil (sugerencias populares + 3 productos destacados)
  if (!q) {
    return {
      suggestions: POPULAR_SEARCH_TERMS.slice(0, 5),
      categories: snapshot.categories.slice(0, 4),
      items: coreProducts.map(({ keywords: _kw, ...rest }) => rest),
      pages: HELPFUL_PAGES.slice(0, 3),
    };
  }

  const tokens = q.split(/\s+/).filter(Boolean);
  const matchesAllTokens = (haystack: string) => {
    const norm = normalizeText(haystack);
    return tokens.every((tok) => norm.includes(tok));
  };

  const matchedProducts: CatalogSearchResult[] = coreProducts
    .filter((p) =>
      matchesAllTokens(`${p.title} ${p.subtitle} ${p.keywords}`),
    )
    .map(({ keywords: _kw, ...rest }) => rest);

  const matchedChars: CatalogSearchResult[] = snapshot.characters
    .filter((c) =>
      matchesAllTokens(
        `${c.name} ${c.category || ""} ${c.characterTitle || ""} ${c.universe || ""} ${c.description || ""} cuadro retrato mascota`,
      ),
    )
    .slice(0, 6)
    .map((c) => ({
      id: `char-${c.id}`,
      title: c.name,
      subtitle: `${c.category || "Estilo"} · Lienzo 300 DPI personalizado`,
      imageSrc: c.characterImageUrl || c.fusionSampleUrl,
      href: `/products/cuadros-personalizados?character=${encodeURIComponent(c.id)}`,
      pricePen: snapshot.startingPrices.estilos.pricePen,
      compareAtPen: snapshot.startingPrices.estilos.compareAtPen,
    }));

  const matchedDuoChars: CatalogSearchResult[] = snapshot.duoCharacters
    .filter((c) =>
      matchesAllTokens(
        `${c.name} ${c.category || ""} ${c.characterTitle || ""} ${c.universe || ""} ${c.description || ""} duo 2 mascotas dos`,
      ),
    )
    .slice(0, 4)
    .map((c) => ({
      id: `duo-${c.id}`,
      title: c.name,
      subtitle: `Dúo 2 Mascotas · ${c.category || "Colección Dúo"}`,
      imageSrc: c.characterImageUrl || c.fusionSampleUrl,
      href: `/products/cuadros-duo?character=${encodeURIComponent(c.id)}`,
      badge: "2 Mascotas",
      pricePen: snapshot.startingPrices.duo.pricePen,
      compareAtPen: snapshot.startingPrices.duo.compareAtPen,
    }));

  const items = [
    ...matchedProducts,
    ...matchedDuoChars,
    ...matchedChars,
  ].slice(0, 6);

  const matchedCategories = snapshot.categories
    .filter((cat) => matchesAllTokens(cat.label))
    .slice(0, 4);

  const suggestionCandidates = [
    ...POPULAR_SEARCH_TERMS.filter((t) => normalizeText(t).includes(q)),
    ...snapshot.characters
      .map((c) => c.name)
      .filter((name) => normalizeText(name).includes(q)),
  ];
  const uniqueSuggestions = Array.from(new Set(suggestionCandidates)).slice(
    0,
    4,
  );

  const matchedPages = HELPFUL_PAGES.filter((p) => matchesAllTokens(p.label));

  return {
    suggestions:
      uniqueSuggestions.length > 0
        ? uniqueSuggestions
        : POPULAR_SEARCH_TERMS.slice(0, 4),
    categories:
      matchedCategories.length > 0
        ? matchedCategories
        : snapshot.categories.slice(0, 3),
    items,
    pages: matchedPages.length > 0 ? matchedPages : HELPFUL_PAGES.slice(0, 3),
  };
}
