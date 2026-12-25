"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useSearchParams } from "next/navigation";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { WhatsappAssistButton } from "@/components/WhatsappAssistButton";
import {
  ArrowRight,
  Camera,
  Check,
  Frame,
  Heart,
  Loader2,
  PenTool,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  Truck,
  Users,
  X,
} from "lucide-react";
import { FAMOUS_CHARACTERS, type FamousCharacter } from "@/data/characters";
import type { ProductRecord } from "@/lib/db-service";
import { applyPricingDiscountToSizes } from "@/lib/pricing-discounts";

type ProductSlugKey =
  | "cuadros-personalizados"
  | "cuadros-duo"
  | "retrato-a-lapiz"
  | "fotolienzo";

interface ShowcaseItem {
  slug: ProductSlugKey;
  href: string;
  title: string;
  tagline: string;
  badge: string;
  badgeTone: "featured" | "new" | "classic";
  imageSrc: string;
  imageAlt: string;
  imagePos: string;
  description: string;
  idealFor: string;
  highlights: string[];
  ctaLabel: string;
  previewNote: string;
  icon: React.ComponentType<{ className?: string }>;
  fallbackPricePen: number;
}

const SHOWCASE_ITEMS: ShowcaseItem[] = [
  {
    slug: "cuadros-personalizados",
    href: "/products/cuadros-personalizados",
    title: "Estilos Personalizados",
    tagline: "Tu mascota como personaje icónico",
    badge: "Más elegido",
    badgeTone: "featured",
    imageSrc: "/images/services/estilos-personalizados.jpg",
    imageAlt: "Cuadro personalizado de mascota estilo policía en lienzo",
    imagePos: "object-center",
    description:
      "Transformamos la foto de tu mascota en una obra épica sobre lienzo Fine Art: realeza, policía, Navidad Andina, romano y más de 30 colecciones exclusivas.",
    idealFor: "Sorprender con un regalo original, divertido y lleno de carácter.",
    highlights: [
      "Más de 30 estilos artísticos exclusivos",
      "2 propuestas gratis antes de pagar",
      "Nombre opcional en 4 tonos curados",
    ],
    ctaLabel: "Explorar estilos GRATIS",
    previewNote: "Vista previa gratis en segundos",
    icon: Sparkles,
    fallbackPricePen: 160,
  },
  {
    slug: "cuadros-duo",
    href: "/products/cuadros-duo",
    title: "Cuadros Dúo (2 Mascotas)",
    tagline: "Dos mascotas juntas en una sola obra",
    badge: "2 Mascotas",
    badgeTone: "new",
    imageSrc: "/images/services/cuadros-duo.webp",
    imageAlt: "Cuadro dúo personalizado de dos mascotas juntas estilo Dinastía Inca",
    imagePos: "object-center",
    description:
      "Inmortaliza a tus 2 mascotas en un mismo lienzo icónico: Dinastía Inca, Alianza, Universitario, Magos, Star Wars y más. Sube 2 fotos separadas o 1 foto grupal y elige qué mascota va en cada lado.",
    idealFor: "Quienes tienen 2 compañeros inseparables y quieren lucirlos juntos.",
    highlights: [
      "Sube 2 fotos separadas o 1 foto con ambas mascotas",
      "Elige qué mascota va a la izquierda y cuál a la derecha",
      "8 estilos exclusivos para dúos · 2 propuestas gratis",
    ],
    ctaLabel: "Crear Cuadro Dúo GRATIS",
    previewNote: "Vista previa gratis en segundos",
    icon: Users,
    fallbackPricePen: 190,
  },
  {
    slug: "retrato-a-lapiz",
    href: "/products/retrato-a-lapiz",
    title: "Retrato a Lápiz",
    tagline: "Grafito hiperrealista fiel a su foto real",
    badge: "Nuevo",
    badgeTone: "new",
    imageSrc: "/images/services/retrato-a-lapiz.webp",
    imageAlt: "Retrato a lápiz grafito hiperrealista de mascota en marco negro",
    imagePos: "object-center",
    description:
      "Dibujo artístico pelo a pelo en grafito y carboncillo sobre papel blanco puro, preservando su pose y mirada real (1 o más mascotas juntas) con nombre caligráfico y dedicatoria.",
    idealFor: "Un homenaje atemporal, elegante y profundamente emotivo.",
    highlights: [
      "100% fiel a su foto real (sin disfraces)",
      "Nombre caligráfico + dedicatoria gratis",
      "Recorta y enfoca tu foto antes de dibujar",
    ],
    ctaLabel: "Probar Retrato a Lápiz GRATIS",
    previewNote: "Apruebas el dibujo antes de pedir",
    icon: PenTool,
    fallbackPricePen: 160,
  },
  {
    slug: "fotolienzo",
    href: "/products/fotolienzo",
    title: "Fotolienzo",
    tagline: "Tu fotografía favorita en lienzo galería",
    badge: "Tu foto original",
    badgeTone: "classic",
    imageSrc: "/images/services/fotolienzo.jpg",
    imageAlt: "Fotolienzo personalizado de persona abrazando a su perro",
    imagePos: "object-top",
    description:
      "Imprimimos tu foto real favorita en alta definición a 300 DPI sobre tela canvas tensada en bastidor de madera. Se adapta automáticamente a orientación vertical, horizontal o cuadrada.",
    idealFor: "Inmortalizar un recuerdo fotográfico especial tal como fue capturado.",
    highlights: [
      "Conserva tu foto original en alta definición",
      "Orientación automática y encuadre táctil",
      "Disponible en 5 medidas y 5 marcos",
    ],
    ctaLabel: "Subir mi fotografía",
    previewNote: "Vista previa en sala al instante",
    icon: Camera,
    fallbackPricePen: 160,
  },
];

interface ResolvedStartingPrice {
  pricePen: number;
  compareAtPen: number | null;
  promoBadge: string | null;
}

function getStartingPrice(
  product: ProductRecord | undefined,
  fallbackPricePen: number,
): ResolvedStartingPrice {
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
        pricePen: lowest.pricePen,
        compareAtPen:
          lowest.isPromoApplied &&
          lowest.compareAtPricePen &&
          lowest.compareAtPricePen > lowest.pricePen
            ? lowest.compareAtPricePen
            : null,
        promoBadge: lowest.isPromoApplied
          ? lowest.promoBadgeLabel || null
          : null,
      };
    }
  }
  return {
    pricePen: product?.base_price || fallbackPricePen,
    compareAtPen: null,
    promoBadge: null,
  };
}

function formatPrice(val: number): string {
  const rounded = Number(val.toFixed(2));
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2);
}

function ProductsCatalogContent() {
  const searchParams = useSearchParams();
  const initialQuery = searchParams.get("q") || "";
  const initialCategory = searchParams.get("category") || "all";

  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [searchText, setSearchText] = useState(initialQuery);
  const [selectedCategory, setSelectedCategory] = useState(initialCategory);

  useEffect(() => {
    setSearchText(searchParams.get("q") || "");
    setSelectedCategory(searchParams.get("category") || "all");
  }, [searchParams]);

  useEffect(() => {
    fetch("/api/products", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (Array.isArray(data?.products)) {
          setProducts(data.products);
        }
      })
      .catch(() => {});
  }, []);

  const productBySlug = useMemo(() => {
    const map = new Map<string, ProductRecord>();
    for (const p of products) {
      map.set(p.slug, p);
    }
    return map;
  }, [products]);

  const wallArtProduct = productBySlug.get("cuadros-personalizados");
  const styleStartingPrice = getStartingPrice(wallArtProduct, 160);

  const characters = useMemo<FamousCharacter[]>(() => {
    const dbChars = wallArtProduct?.customization_config?.characters;
    const list =
      Array.isArray(dbChars) && dbChars.length > 0
        ? dbChars
        : FAMOUS_CHARACTERS;
    return list.filter((c) => c.isAvailable !== false);
  }, [wallArtProduct]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const c of characters) {
      if (c.category?.trim()) set.add(c.category.trim());
    }
    return Array.from(set);
  }, [characters]);

  const filteredCharacters = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return characters.filter((c) => {
      const catMatch =
        selectedCategory === "all" ||
        (c.category || "").trim().toLowerCase() ===
          selectedCategory.trim().toLowerCase();
      if (!catMatch) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        (c.category || "").toLowerCase().includes(q) ||
        (c.characterTitle || "").toLowerCase().includes(q) ||
        (c.description || "").toLowerCase().includes(q)
      );
    });
  }, [characters, selectedCategory, searchText]);

  const filteredCoreProducts = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    if (!q) return SHOWCASE_ITEMS;
    return SHOWCASE_ITEMS.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.tagline.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q),
    );
  }, [searchText]);

  const isCollectionView =
    selectedCategory !== "all" || searchText.trim().length > 0;

  return (
    <div className="min-h-screen flex flex-col bg-[#FFFBF2] text-[#141414]">
      <Header />

      <main className="flex-1 w-full">
        {/* ================================================================ */}
        {/* 1. HERO EDITORIAL (Compacto cuando se filtra una colección)      */}
        {/* ================================================================ */}
        {!isCollectionView ? (
          <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-7 sm:pt-11 pb-6 sm:pb-9">
            <div className="text-center max-w-3xl mx-auto space-y-3.5">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white border border-[#E6D7BE] shadow-2xs text-[11px] font-bold uppercase tracking-[0.14em] text-[#174B3D]">
                <Sparkles className="w-3.5 h-3.5 text-[#c6a26c]" />
                <span>Apolena Studio · Lienzo Fine Art 300 DPI</span>
              </div>

              <h1 className="font-serif text-3xl sm:text-5xl font-bold text-[#174B3D] tracking-tight leading-[1.1]">
                Cuatro formas únicas de{" "}
                <span className="text-[#9B1C24] italic font-semibold">
                  inmortalizar
                </span>{" "}
                a tu mascota
              </h1>

              <p className="text-sm sm:text-base text-stone-600 max-w-xl mx-auto leading-relaxed">
                Desde retratos temáticos llenos de carácter hasta dibujos a lápiz
                hechos a la medida de su foto real. Siempre ves tu obra antes de
                pedir.
              </p>
            </div>
          </section>
        ) : (
          <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-8 pb-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategory("all");
                    setSearchText("");
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-[#9B1C24] hover:underline cursor-pointer"
                >
                  <span>← Ver todos los productos</span>
                </button>
                <h1 className="font-serif text-2xl sm:text-4xl font-bold text-[#174B3D] tracking-tight">
                  {searchText.trim()
                    ? `Resultados para “${searchText.trim()}”`
                    : `Colección · ${selectedCategory}`}
                </h1>
              </div>
              <span className="px-3 py-1.5 rounded-full bg-white border border-[#E6D7BE] text-xs font-bold text-[#174B3D]">
                {filteredCharacters.length}{" "}
                {filteredCharacters.length === 1
                  ? "estilo disponible"
                  : "estilos disponibles"}
              </span>
            </div>
          </section>
        )}

        {/* ================================================================ */}
        {/* 2. SHOWCASE DE LOS 3 PRODUCTOS PRINCIPALES (solo vista general)  */}
        {/* ================================================================ */}
        {!isCollectionView && filteredCoreProducts.length > 0 && (
          <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-10 sm:pb-14">
            <div
              className={`grid gap-6 lg:gap-7 ${
                filteredCoreProducts.length === 1
                  ? "grid-cols-1 max-w-md mx-auto"
                  : filteredCoreProducts.length === 2
                    ? "grid-cols-1 md:grid-cols-2 max-w-4xl mx-auto"
                    : filteredCoreProducts.length === 4
                      ? "grid-cols-1 md:grid-cols-2"
                      : "grid-cols-1 md:grid-cols-3"
              }`}
            >
              {filteredCoreProducts.map((item) => {
                const Icon = item.icon;
                const catalogProduct = productBySlug.get(item.slug);
                const fallbackRef =
                  item.slug === "retrato-a-lapiz"
                    ? productBySlug.get("fotolienzo")
                    : undefined;
                const pricing = getStartingPrice(
                  catalogProduct?.customization_config?.pricingDiscount?.enabled
                    ? catalogProduct
                    : fallbackRef?.customization_config?.pricingDiscount
                          ?.enabled
                      ? fallbackRef
                      : catalogProduct,
                  item.fallbackPricePen,
                );

                return (
                  <article
                    key={item.slug}
                    className="group relative bg-white rounded-[28px] border border-[#E8DEC8] hover:border-[#c6a26c] shadow-soft hover:shadow-[0_20px_48px_rgba(23,75,61,0.12)] transition-all duration-300 overflow-hidden flex flex-col"
                  >
                    <Link
                      href={item.href}
                      className="relative aspect-[4/3] sm:aspect-[5/4] w-full overflow-hidden bg-[#F2E9D9] block"
                    >
                      <Image
                        src={item.imageSrc}
                        alt={item.imageAlt}
                        fill
                        sizes="(min-width: 1024px) 380px, (min-width: 768px) 33vw, 94vw"
                        className={`object-cover ${item.imagePos} transition-transform duration-700 group-hover:scale-105`}
                      />
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/55 via-black/10 to-transparent"
                      />

                      <div className="absolute top-3.5 left-3.5 right-3.5 flex items-center justify-between gap-2">
                        <span
                          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider backdrop-blur-md shadow-xs ${
                            item.badgeTone === "new"
                              ? "bg-[#9B1C24] text-white border border-white/25"
                              : item.badgeTone === "featured"
                                ? "bg-[#174B3D]/95 text-[#f4dcab] border border-[#e6c88e]/50"
                                : "bg-white/92 text-[#174B3D] border border-[#E6D7BE]"
                          }`}
                        >
                          <Icon className="w-3 h-3" />
                          <span>{item.badge}</span>
                        </span>

                        {pricing.promoBadge && (
                          <span className="px-2.5 py-1 rounded-full bg-[#DC2626] text-white text-[10px] font-extrabold shadow-xs">
                            {pricing.promoBadge}
                          </span>
                        )}
                      </div>

                      <div className="absolute bottom-3.5 left-3.5 right-3.5 flex items-end justify-between gap-2">
                        <div className="text-white">
                          <p className="text-[10px] uppercase tracking-wider font-semibold text-[#f4dcab]">
                            {item.tagline}
                          </p>
                          <h2 className="font-serif text-2xl font-bold leading-tight drop-shadow-xs">
                            {item.title}
                          </h2>
                        </div>

                        <div className="shrink-0 text-right bg-white/95 backdrop-blur-md rounded-2xl px-3 py-1.5 shadow-sm border border-[#E8DEC8]">
                          <span className="block text-[9px] font-bold uppercase tracking-wider text-stone-500 leading-none">
                            Desde
                          </span>
                          <div className="flex items-baseline justify-end gap-1 mt-0.5">
                            {pricing.compareAtPen && (
                              <span className="text-[10px] text-stone-400 line-through tabular-nums">
                                S/{formatPrice(pricing.compareAtPen)}
                              </span>
                            )}
                            <span className="text-sm font-extrabold text-[#174B3D] tabular-nums">
                              S/{formatPrice(pricing.pricePen)}
                            </span>
                          </div>
                        </div>
                      </div>
                    </Link>

                    <div className="p-5 sm:p-6 flex-1 flex flex-col justify-between space-y-5">
                      <div className="space-y-4">
                        <p className="text-xs sm:text-[13px] text-stone-600 leading-relaxed">
                          {item.description}
                        </p>

                        <ul className="space-y-2">
                          {item.highlights.map((hl) => (
                            <li
                              key={hl}
                              className="flex items-start gap-2 text-xs text-stone-700 font-medium"
                            >
                              <span className="w-4 h-4 rounded-full bg-[#174B3D]/10 text-[#174B3D] flex items-center justify-center shrink-0 mt-0.5">
                                <Check className="w-2.5 h-2.5 stroke-[3]" />
                              </span>
                              <span>{hl}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div className="pt-3 border-t border-[#F0E6D6] space-y-2.5">
                        <Link
                          href={item.href}
                          className="w-full py-3.5 px-5 rounded-full bg-[#174B3D] hover:bg-[#0E2F26] text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-sm transition-all active:scale-[0.99]"
                        >
                          <span>{item.ctaLabel}</span>
                          <ArrowRight className="w-4 h-4 text-[#f0d59c] transition-transform group-hover:translate-x-0.5" />
                        </Link>
                        <p className="text-center text-[11px] font-medium text-stone-500">
                          {item.previewNote} · Delivery incluido Lima
                        </p>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {/* ================================================================ */}
        {/* 3. COLECCIÓN EXPLORABLE DE ESTILOS (ESTILO CROWN & PAW)          */}
        {/* ================================================================ */}
        <section
          id="colecciones"
          className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-12 sm:pb-16 space-y-6"
        >
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#E8DEC8] pb-5">
            {!isCollectionView ? (
              <div className="space-y-1">
                <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#94713F]">
                  Colección completa de estilos
                </span>
                <h2 className="font-serif text-2xl sm:text-3xl font-bold text-[#174B3D]">
                  Explora nuestros estilos disponibles
                </h2>
              </div>
            ) : (
              <p className="text-xs sm:text-sm text-stone-600">
                Elige tu estilo favorito para subir la foto de tu mascota y ver
                el resultado gratis en segundos.
              </p>
            )}

            {/* Buscador local sincronizado con ?q= */}
            <div className="relative w-full md:w-72">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-stone-400" />
              <input
                type="text"
                inputMode="search"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Filtrar estilos (ej. Navidad, Policía...)"
                className="w-full h-10 pl-10 pr-9 rounded-full bg-white border border-[#E5D7C0] focus:border-[#174B3D] text-xs text-stone-800 placeholder:text-stone-400 focus:outline-none"
              />
              {searchText && (
                <button
                  type="button"
                  onClick={() => setSearchText("")}
                  aria-label="Limpiar filtro"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Chips de categorías */}
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
            <button
              type="button"
              onClick={() => setSelectedCategory("all")}
              className={`shrink-0 px-4 py-2 rounded-full text-xs font-bold transition-all cursor-pointer ${
                selectedCategory === "all"
                  ? "bg-[#174B3D] text-white shadow-xs"
                  : "bg-white hover:bg-[#FAF0E4] text-stone-700 border border-[#E5D7C0]"
              }`}
            >
              Todos ({characters.length})
            </button>
            {categories.map((cat) => {
              const active =
                selectedCategory.toLowerCase() === cat.toLowerCase();
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`shrink-0 px-4 py-2 rounded-full text-xs font-bold transition-all cursor-pointer ${
                    active
                      ? "bg-[#174B3D] text-white shadow-xs"
                      : "bg-white hover:bg-[#FAF0E4] text-stone-700 border border-[#E5D7C0]"
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>

          {/* Grid visual de estilos comprables */}
          {filteredCharacters.length > 0 ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-5">
              {filteredCharacters.map((char) => (
                <Link
                  key={char.id}
                  href={`/products/cuadros-personalizados?character=${encodeURIComponent(char.id)}`}
                  className="group bg-white rounded-2xl border border-[#E8DEC8] hover:border-[#c6a26c] overflow-hidden shadow-2xs hover:shadow-md transition-all flex flex-col"
                >
                  <div className="relative aspect-[4/5] bg-[#FAF4E8] overflow-hidden">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={char.characterImageUrl || char.fusionSampleUrl}
                      alt={char.name}
                      loading="lazy"
                      className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-500"
                    />
                    {styleStartingPrice.promoBadge && (
                      <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-full bg-[#DC2626] text-white text-[9.5px] font-extrabold shadow-xs">
                        {styleStartingPrice.promoBadge}
                      </span>
                    )}
                  </div>
                  <div className="p-3.5 space-y-1 flex-1 flex flex-col justify-between">
                    <div>
                      {char.category && (
                        <p className="text-[10px] font-bold uppercase tracking-wider text-[#94713F] truncate">
                          {char.category}
                        </p>
                      )}
                      <h3 className="font-serif text-base font-bold text-[#174B3D] group-hover:text-[#9B1C24] transition-colors truncate">
                        {char.name}
                      </h3>
                    </div>
                    <div className="pt-1.5 flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-baseline gap-1.5">
                        <span className="font-extrabold text-stone-900 tabular-nums">
                          Desde S/{formatPrice(styleStartingPrice.pricePen)}
                        </span>
                        {styleStartingPrice.compareAtPen && (
                          <span className="text-[10px] text-stone-400 line-through tabular-nums">
                            S/{formatPrice(styleStartingPrice.compareAtPen)}
                          </span>
                        )}
                      </div>
                      <ArrowRight className="w-3.5 h-3.5 text-[#174B3D] shrink-0 transition-transform group-hover:translate-x-0.5" />
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <div className="rounded-2xl bg-white border border-[#E8DEC8] p-8 text-center space-y-3">
              <p className="text-sm text-stone-600">
                No encontramos estilos que coincidan con tu búsqueda.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchText("");
                  setSelectedCategory("all");
                }}
                className="px-4 py-2 rounded-full bg-[#174B3D] text-white text-xs font-bold cursor-pointer"
              >
                Ver todos los estilos
              </button>
            </div>
          )}
        </section>

        {/* ================================================================ */}
        {/* 4. SELLO DE CALIDAD APOLENA + ASISTENCIA WHATSAPP                */}
        {/* ================================================================ */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-14 sm:pb-20">
          <div className="rounded-[28px] bg-[#174B3D] text-white p-6 sm:p-10 shadow-card overflow-hidden relative">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
              <div className="lg:col-span-5 space-y-3">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-[#f4dcab] text-[11px] font-bold">
                  <Star className="w-3.5 h-3.5 fill-[#f4dcab]" />
                  <span>5.0 en Google · +100 clientes felices</span>
                </div>
                <h2 className="font-serif text-2xl sm:text-3xl font-bold leading-tight">
                  Calidad de galería, listo para colgar en tu hogar
                </h2>
                <p className="text-xs sm:text-sm text-white/80 leading-relaxed">
                  ¿Tienes dudas sobre qué foto subir o qué medida queda mejor en
                  tu pared? Escríbenos directo y te asesoramos al instante.
                </p>
                <div className="pt-1">
                  <WhatsappAssistButton
                    variant="compact"
                    context={{
                      stage: "studio",
                      productType: "cuadros_personalizados",
                    }}
                  />
                </div>
              </div>

              <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {[
                  {
                    icon: Frame,
                    title: "Lienzo Canvas 300 DPI",
                    desc: "Pigmentos minerales con durabilidad de museo, tensado en bastidor de madera.",
                  },
                  {
                    icon: Heart,
                    title: "Apruebas antes de pagar",
                    desc: "Visualiza tu obra en el cuadro y en sala a escala real antes de confirmar.",
                  },
                  {
                    icon: Truck,
                    title: "Delivery incluido Lima",
                    desc: "Entrega segura en 3 a 5 días hábiles en Lima y envíos a todo el Perú.",
                  },
                  {
                    icon: ShieldCheck,
                    title: "Pago 100% seguro",
                    desc: "Paga con Yape, Plin, transferencia o tarjeta con seguimiento en vivo.",
                  },
                ].map((pillar) => {
                  const PIcon = pillar.icon;
                  return (
                    <div
                      key={pillar.title}
                      className="rounded-2xl bg-white/10 border border-white/15 p-4 space-y-1.5 backdrop-blur-xs"
                    >
                      <PIcon className="w-4 h-4 text-[#f0d59c]" />
                      <h3 className="text-sm font-bold text-white">
                        {pillar.title}
                      </h3>
                      <p className="text-xs text-white/75 leading-relaxed">
                        {pillar.desc}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}

export default function ProductsCatalogPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#FFFBF2] text-xs text-stone-500">
          <Loader2 className="w-5 h-5 animate-spin mr-2 text-[#174B3D]" />
          <span>Cargando catálogo Apolena...</span>
        </div>
      }
    >
      <ProductsCatalogContent />
    </Suspense>
  );
}
