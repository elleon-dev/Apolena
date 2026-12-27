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
  ChevronDown,
  ChevronUp,
  Flame,
  Frame,
  Heart,
  Images,
  Loader2,
  Pencil,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Star,
  Tag,
  Truck,
  Users,
  X,
} from "lucide-react";
import { FAMOUS_CHARACTERS, type FamousCharacter } from "@/data/characters";
import { DEFAULT_DUO_CHARACTERS } from "@/lib/duo-wall-art";
import type { ProductRecord } from "@/lib/db-service";
import { applyPricingDiscountToSizes } from "@/lib/pricing-discounts";
import { CharacterHoverGalleryOverlay } from "@/components/CharacterHoverGalleryOverlay";
import { HorizontalScrollStrip } from "@/components/ui/HorizontalScrollStrip";
import { useModalBackNavigation } from "@/lib/useModalBackNavigation";
import {
  buildCombinedHomeCatalogItems,
  filterAndSortCatalogItems,
  normalizeCatalogSearchText,
  type CatalogCollectionPreset,
  type CatalogPetCountOption,
  type CatalogSortOption,
  type HomeUnifiedCatalogItem,
  type HomeUnifiedItemKind,
} from "@/lib/home-catalog-mix";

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

const PRODUCT_KIND_META: Array<{
  id: HomeUnifiedItemKind;
  label: string;
  shortLabel: string;
}> = [
  {
    id: "cuadros_personalizados",
    label: "Estilos Personalizados",
    shortLabel: "Estilos 1 Mascota",
  },
  {
    id: "cuadros_duo",
    label: "Cuadros Dúo (2 Mascotas)",
    shortLabel: "Cuadros Dúo",
  },
  {
    id: "retrato_lapiz",
    label: "Retrato a Lápiz",
    shortLabel: "Retrato a Lápiz",
  },
  {
    id: "fotolienzo",
    label: "Fotolienzo Personalizado",
    shortLabel: "Fotolienzo",
  },
];

const PET_COUNT_OPTIONS: Array<{
  id: CatalogPetCountOption;
  label: string;
  pillLabel: string;
}> = [
  { id: "1", label: "1 mascota", pillLabel: "1 mascota" },
  { id: "2", label: "2 mascotas", pillLabel: "2 mascotas" },
  { id: "3+", label: "3 o más mascotas", pillLabel: "3+ mascotas" },
];

const SORT_OPTIONS: Array<{ id: CatalogSortOption; label: string }> = [
  { id: "featured", label: "Destacados" },
  { id: "popular", label: "Más pedidos" },
  { id: "price_asc", label: "Precio: menor a mayor" },
  { id: "price_desc", label: "Precio: mayor a menor" },
  { id: "name_asc", label: "Nombre: A – Z" },
  { id: "name_desc", label: "Nombre: Z – A" },
];

function parseInitialProductKinds(raw: string | null): HomeUnifiedItemKind[] {
  if (!raw) return [];
  const valid: HomeUnifiedItemKind[] = [
    "cuadros_personalizados",
    "cuadros_duo",
    "retrato_lapiz",
    "fotolienzo",
  ];
  const normalized = raw.trim().toLowerCase().replace(/-/g, "_");
  if (normalized === "retrato_a_lapiz") return ["retrato_lapiz"];
  return valid.includes(normalized as HomeUnifiedItemKind)
    ? [normalized as HomeUnifiedItemKind]
    : [];
}

function parseInitialPetCounts(raw: string | null): CatalogPetCountOption[] {
  if (!raw) return [];
  const clean = raw.trim();
  if (clean === "1" || clean === "2" || clean === "3+") return [clean];
  return [];
}

function parseInitialCollection(raw: string | null): CatalogCollectionPreset {
  if (raw === "bestsellers" || raw === "new") return raw;
  return "all";
}

function ProductsCatalogContent() {
  const searchParams = useSearchParams();

  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [isLoadingCatalog, setIsLoadingCatalog] = useState(true);

  // Estado de filtros y ordenamiento (sincronizable con query params)
  const [searchText, setSearchText] = useState(
    () => searchParams.get("q") || "",
  );
  const [selectedCollection, setSelectedCollection] =
    useState<CatalogCollectionPreset>(() =>
      parseInitialCollection(searchParams.get("collection")),
    );
  const [selectedCategories, setSelectedCategories] = useState<string[]>(() => {
    const cat = searchParams.get("category");
    return cat && cat.toLowerCase() !== "all" ? [cat] : [];
  });
  const [selectedProductKinds, setSelectedProductKinds] = useState<
    HomeUnifiedItemKind[]
  >(() => parseInitialProductKinds(searchParams.get("product")));
  const [selectedPetCounts, setSelectedPetCounts] = useState<
    CatalogPetCountOption[]
  >(() => parseInitialPetCounts(searchParams.get("pets")));
  const [onlyDiscounted, setOnlyDiscounted] = useState(false);
  const [sortBy, setSortBy] = useState<CatalogSortOption>("featured");

  // UI: sidebar desktop colapsable + drawer móvil + acordeones
  const [isDesktopSidebarOpen, setIsDesktopSidebarOpen] = useState(true);
  const [isMobileFilterOpen, setIsMobileFilterOpen] = useState(false);
  const [isSortMenuOpen, setIsSortMenuOpen] = useState(false);
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    collections: true,
    pets: true,
    theme: true,
    productType: true,
    promos: false,
  });

  // Hover & tap en variantes de cada tarjeta
  const [hoveredItemId, setHoveredItemId] = useState<string | null>(null);
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [slideIndexByCard, setSlideIndexByCard] = useState<
    Record<string, number>
  >({});

  // Sincronizar cuando cambian parámetros de URL desde el Header (ej. buscar o elegir categoría)
  useEffect(() => {
    const q = searchParams.get("q") || "";
    const cat = searchParams.get("category");
    const prod = searchParams.get("product");
    const pets = searchParams.get("pets");
    const col = searchParams.get("collection");

    setSearchText(q);
    setSelectedCategories(cat && cat.toLowerCase() !== "all" ? [cat] : []);
    setSelectedProductKinds(parseInitialProductKinds(prod));
    setSelectedPetCounts(parseInitialPetCounts(pets));
    setSelectedCollection(parseInitialCollection(col));
  }, [searchParams]);

  useEffect(() => {
    let active = true;
    fetch("/api/products", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active) return;
        if (Array.isArray(data?.products)) {
          setProducts(data.products);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setIsLoadingCatalog(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Cerrar menú de ordenamiento al hacer clic fuera
  useEffect(() => {
    if (!isSortMenuOpen) return;
    const handleClick = () => setIsSortMenuOpen(false);
    window.addEventListener("click", handleClick);
    return () => window.removeEventListener("click", handleClick);
  }, [isSortMenuOpen]);

  // Navegación atrás nativa en móvil + bloqueo de scroll de fondo al abrir Drawer de filtros
  useModalBackNavigation(isMobileFilterOpen, () =>
    setIsMobileFilterOpen(false),
  );
  useEffect(() => {
    if (!isMobileFilterOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsMobileFilterOpen(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isMobileFilterOpen]);

  const productBySlug = useMemo(() => {
    const map = new Map<string, ProductRecord>();
    for (const p of products) {
      map.set(p.slug, p);
    }
    return map;
  }, [products]);

  const wallArtProduct =
    productBySlug.get("cuadros-personalizados") ||
    productBySlug.get("personalized-wall-art");
  const duoProduct = productBySlug.get("cuadros-duo");
  const pencilProduct = productBySlug.get("retrato-a-lapiz");
  const fotolienzoProduct = productBySlug.get("fotolienzo");

  const wallArtPricing = useMemo(
    () => getStartingPrice(wallArtProduct, 160),
    [wallArtProduct],
  );
  const duoPricing = useMemo(
    () => getStartingPrice(duoProduct, 190),
    [duoProduct],
  );
  const pencilPricing = useMemo(
    () => getStartingPrice(pencilProduct, 160),
    [pencilProduct],
  );
  const fotolienzoPricing = useMemo(
    () => getStartingPrice(fotolienzoProduct, 160),
    [fotolienzoProduct],
  );

  const wallArtCharacters = useMemo<FamousCharacter[]>(() => {
    const dbChars = wallArtProduct?.customization_config?.characters;
    const list =
      Array.isArray(dbChars) && dbChars.length > 0
        ? dbChars
        : FAMOUS_CHARACTERS;
    return list.filter((c) => c.isAvailable !== false);
  }, [wallArtProduct]);

  const duoCharacters = useMemo<FamousCharacter[]>(() => {
    const dbChars = duoProduct?.customization_config?.characters;
    const list =
      Array.isArray(dbChars) && dbChars.length > 0
        ? dbChars
        : DEFAULT_DUO_CHARACTERS;
    return list.filter((c) => c.isAvailable !== false);
  }, [duoProduct]);

  const { combinedAll, wallArtItems, duoItems } = useMemo(
    () =>
      buildCombinedHomeCatalogItems({
        wallArtCharacters,
        duoCharacters,
        wallArtPrice: {
          fromPricePen: wallArtPricing.pricePen,
          originalFromPricePen: wallArtPricing.compareAtPen,
        },
        duoPrice: {
          fromPricePen: duoPricing.pricePen,
          originalFromPricePen: duoPricing.compareAtPen,
        },
        pencilPrice: {
          fromPricePen: pencilPricing.pricePen,
          originalFromPricePen: pencilPricing.compareAtPen,
        },
        fotolienzoPrice: {
          fromPricePen: fotolienzoPricing.pricePen,
          originalFromPricePen: fotolienzoPricing.compareAtPen,
        },
        includeStandaloneProducts: true,
      }),
    [
      wallArtCharacters,
      duoCharacters,
      wallArtPricing,
      duoPricing,
      pencilPricing,
      fotolienzoPricing,
    ],
  );

  // Categorías / Temas disponibles con conteo real (Estilos Personalizados + Cuadros Dúo)
  const themeFacets = useMemo(() => {
    const map = new Map<string, { label: string; count: number }>();
    for (const item of [...wallArtItems, ...duoItems]) {
      const label = item.category.trim();
      if (!label) continue;
      const key = normalizeCatalogSearchText(label);
      const prev = map.get(key);
      if (prev) {
        prev.count += 1;
      } else {
        map.set(key, { label, count: 1 });
      }
    }
    return Array.from(map.values()).sort((a, b) => b.count - a.count);
  }, [wallArtItems, duoItems]);

  const hasAnyDiscount = useMemo(
    () =>
      combinedAll.some(
        (i) =>
          i.originalFromPricePen && i.originalFromPricePen > i.fromPricePen,
      ),
    [combinedAll],
  );

  const filteredItems = useMemo(
    () =>
      filterAndSortCatalogItems(combinedAll, {
        query: searchText,
        collection: selectedCollection,
        petCounts: selectedPetCounts,
        productKinds: selectedProductKinds,
        categories: selectedCategories,
        onlyDiscounted,
        sortBy,
      }),
    [
      combinedAll,
      searchText,
      selectedCollection,
      selectedPetCounts,
      selectedProductKinds,
      selectedCategories,
      onlyDiscounted,
      sortBy,
    ],
  );

  const toggleSection = (key: string) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const toggleCategory = (label: string) => {
    const targetNorm = normalizeCatalogSearchText(label);
    setSelectedCategories((prev) => {
      const exists = prev.some(
        (c) => normalizeCatalogSearchText(c) === targetNorm,
      );
      return exists
        ? prev.filter((c) => normalizeCatalogSearchText(c) !== targetNorm)
        : [...prev, label];
    });
  };

  const toggleProductKind = (kind: HomeUnifiedItemKind) => {
    setSelectedProductKinds((prev) =>
      prev.includes(kind) ? prev.filter((k) => k !== kind) : [...prev, kind],
    );
  };

  const togglePetCount = (pet: CatalogPetCountOption) => {
    setSelectedPetCounts((prev) =>
      prev.includes(pet) ? prev.filter((p) => p !== pet) : [...prev, pet],
    );
  };

  const resetAllFilters = () => {
    setSearchText("");
    setSelectedCollection("all");
    setSelectedCategories([]);
    setSelectedProductKinds([]);
    setSelectedPetCounts([]);
    setOnlyDiscounted(false);
    setSortBy("featured");
  };

  const selectFeaturedCollection = (
    preset:
      | { type: "all" }
      | { type: "collection"; value: CatalogCollectionPreset }
      | { type: "kind"; value: HomeUnifiedItemKind }
      | { type: "category"; value: string },
  ) => {
    setSearchText("");
    setOnlyDiscounted(false);
    setSelectedPetCounts([]);
    if (preset.type === "all") {
      setSelectedCollection("all");
      setSelectedProductKinds([]);
      setSelectedCategories([]);
    } else if (preset.type === "collection") {
      setSelectedCollection(preset.value);
      setSelectedProductKinds([]);
      setSelectedCategories([]);
    } else if (preset.type === "kind") {
      setSelectedCollection("all");
      setSelectedProductKinds([preset.value]);
      setSelectedCategories([]);
    } else {
      setSelectedCollection("all");
      setSelectedProductKinds([]);
      setSelectedCategories([preset.value]);
    }
    setIsMobileFilterOpen(false);
  };

  const activeFilterCount =
    (selectedCollection !== "all" ? 1 : 0) +
    selectedCategories.length +
    selectedProductKinds.length +
    selectedPetCounts.length +
    (onlyDiscounted ? 1 : 0) +
    (searchText.trim() ? 1 : 0);

  // Título editorial dinámico del Hero y Breadcrumb
  const pageTitle = useMemo(() => {
    if (searchText.trim()) return `Resultados para “${searchText.trim()}”`;
    if (selectedCollection === "bestsellers") return "Los más pedidos";
    if (selectedCollection === "new") return "Nuevos lanzamientos";
    if (selectedProductKinds.length === 1 && selectedCategories.length === 0) {
      return (
        PRODUCT_KIND_META.find((p) => p.id === selectedProductKinds[0])
          ?.label || "Ver todo"
      );
    }
    if (selectedCategories.length === 1 && selectedProductKinds.length === 0) {
      return `Colección · ${selectedCategories[0]}`;
    }
    if (selectedPetCounts.length === 1 && activeFilterCount === 1) {
      const label = PET_COUNT_OPTIONS.find(
        (p) => p.id === selectedPetCounts[0],
      )?.label;
      return label ? `Retratos para ${label}` : "Ver todo";
    }
    return "Ver todo";
  }, [
    searchText,
    selectedCollection,
    selectedProductKinds,
    selectedCategories,
    selectedPetCounts,
    activeFilterCount,
  ]);

  const currentSortLabel =
    SORT_OPTIONS.find((s) => s.id === sortBy)?.label || "Destacados";

  const renderSidebarFiltersContent = () => (
    <div className="space-y-5">
      {/* Breadcrumb + Título estilo Crown & Paw */}
      <div className="space-y-1.5">
        <div className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.1em] text-stone-400">
          <Link href="/" className="hover:text-[#174B3D] transition-colors">
            Inicio
          </Link>
          <span>|</span>
          <span className="text-stone-700 truncate">{pageTitle}</span>
        </div>
        <h2 className="font-serif text-xl font-bold text-[#174B3D] leading-snug">
          {pageTitle}
        </h2>
        <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-stone-400 pt-1">
          Explorar colecciones
        </p>
      </div>

      {/* Acordeón 1: COLECCIONES DESTACADAS */}
      <div className="border-t border-[#E8DEC8] pt-3.5">
        <button
          type="button"
          onClick={() => toggleSection("collections")}
          className="w-full flex items-center justify-between text-left text-[11px] font-extrabold uppercase tracking-[0.11em] text-stone-900 cursor-pointer"
        >
          <span>Colecciones destacadas</span>
          {openSections.collections ? (
            <ChevronUp className="w-4 h-4 text-stone-500" />
          ) : (
            <ChevronDown className="w-4 h-4 text-stone-500" />
          )}
        </button>

        {openSections.collections && (
          <ul className="mt-3 space-y-2 text-[13px]">
            {[
              {
                key: "all",
                label: "Ver todo el catálogo",
                active: activeFilterCount === 0,
                onClick: () => selectFeaturedCollection({ type: "all" }),
              },
              {
                key: "bestsellers",
                label: "Los más pedidos",
                active:
                  selectedCollection === "bestsellers" &&
                  selectedProductKinds.length === 0 &&
                  selectedCategories.length === 0,
                onClick: () =>
                  selectFeaturedCollection({
                    type: "collection",
                    value: "bestsellers",
                  }),
              },
              {
                key: "new",
                label: "Nuevos lanzamientos",
                active:
                  selectedCollection === "new" &&
                  selectedProductKinds.length === 0 &&
                  selectedCategories.length === 0,
                onClick: () =>
                  selectFeaturedCollection({
                    type: "collection",
                    value: "new",
                  }),
              },
              {
                key: "cuadros_duo",
                label: "Cuadros Dúo (2 Mascotas)",
                active:
                  selectedProductKinds.length === 1 &&
                  selectedProductKinds[0] === "cuadros_duo" &&
                  selectedCategories.length === 0,
                onClick: () =>
                  selectFeaturedCollection({
                    type: "kind",
                    value: "cuadros_duo",
                  }),
              },
              {
                key: "retrato_lapiz",
                label: "Retrato a Lápiz",
                active:
                  selectedProductKinds.length === 1 &&
                  selectedProductKinds[0] === "retrato_lapiz",
                onClick: () =>
                  selectFeaturedCollection({
                    type: "kind",
                    value: "retrato_lapiz",
                  }),
              },
              {
                key: "fotolienzo",
                label: "Fotolienzo Personalizado",
                active:
                  selectedProductKinds.length === 1 &&
                  selectedProductKinds[0] === "fotolienzo",
                onClick: () =>
                  selectFeaturedCollection({
                    type: "kind",
                    value: "fotolienzo",
                  }),
              },
            ].map((entry) => (
              <li key={entry.key}>
                <button
                  type="button"
                  onClick={entry.onClick}
                  className={`text-left transition-colors cursor-pointer ${
                    entry.active
                      ? "font-bold text-[#174B3D] underline underline-offset-4 decoration-[#c6a26c] decoration-2"
                      : "text-stone-600 hover:text-[#174B3D]"
                  }`}
                >
                  {entry.label}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Acordeón 2: NÚMERO DE MASCOTAS */}
      <div className="border-t border-[#E8DEC8] pt-3.5">
        <button
          type="button"
          onClick={() => toggleSection("pets")}
          className="w-full flex items-center justify-between text-left text-[11px] font-extrabold uppercase tracking-[0.11em] text-stone-900 cursor-pointer"
        >
          <span>Número de mascotas</span>
          {openSections.pets ? (
            <ChevronUp className="w-4 h-4 text-stone-500" />
          ) : (
            <ChevronDown className="w-4 h-4 text-stone-500" />
          )}
        </button>

        {openSections.pets && (
          <div className="mt-3 space-y-2">
            {PET_COUNT_OPTIONS.map((opt) => {
              const checked = selectedPetCounts.includes(opt.id);
              return (
                <label
                  key={opt.id}
                  className="flex items-center justify-between gap-2 text-[13px] text-stone-700 hover:text-[#174B3D] cursor-pointer select-none"
                >
                  <span className="flex items-center gap-2.5">
                    <span
                      className={`w-4 h-4 rounded flex items-center justify-center border transition-colors ${
                        checked
                          ? "bg-[#174B3D] border-[#174B3D] text-white"
                          : "bg-white border-stone-300"
                      }`}
                    >
                      {checked && <Check className="w-3 h-3 stroke-[3]" />}
                    </span>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => togglePetCount(opt.id)}
                      className="sr-only"
                    />
                    <span className={checked ? "font-bold text-[#174B3D]" : ""}>
                      {opt.label}
                    </span>
                  </span>
                </label>
              );
            })}
          </div>
        )}
      </div>

      {/* Acordeón 3: TEMA / CATEGORÍA */}
      <div className="border-t border-[#E8DEC8] pt-3.5">
        <button
          type="button"
          onClick={() => toggleSection("theme")}
          className="w-full flex items-center justify-between text-left text-[11px] font-extrabold uppercase tracking-[0.11em] text-stone-900 cursor-pointer"
        >
          <span>Tema y estilo</span>
          {openSections.theme ? (
            <ChevronUp className="w-4 h-4 text-stone-500" />
          ) : (
            <ChevronDown className="w-4 h-4 text-stone-500" />
          )}
        </button>

        {openSections.theme && (
          <div className="mt-3 space-y-2">
            {themeFacets.map((facet) => {
              const checked = selectedCategories.some(
                (c) =>
                  normalizeCatalogSearchText(c) ===
                  normalizeCatalogSearchText(facet.label),
              );
              return (
                <label
                  key={facet.label}
                  className="flex items-center justify-between gap-2 text-[13px] text-stone-700 hover:text-[#174B3D] cursor-pointer select-none"
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 transition-colors ${
                        checked
                          ? "bg-[#174B3D] border-[#174B3D] text-white"
                          : "bg-white border-stone-300"
                      }`}
                    >
                      {checked && <Check className="w-3 h-3 stroke-[3]" />}
                    </span>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleCategory(facet.label)}
                      className="sr-only"
                    />
                    <span
                      className={`truncate ${
                        checked ? "font-bold text-[#174B3D]" : ""
                      }`}
                    >
                      {facet.label}
                    </span>
                  </span>
                  <span className="text-[11px] text-stone-400 tabular-nums shrink-0">
                    ({facet.count})
                  </span>
                </label>
              );
            })}
          </div>
        )}
      </div>

      {/* Acordeón 4: TIPO DE PRODUCTO */}
      <div className="border-t border-[#E8DEC8] pt-3.5">
        <button
          type="button"
          onClick={() => toggleSection("productType")}
          className="w-full flex items-center justify-between text-left text-[11px] font-extrabold uppercase tracking-[0.11em] text-stone-900 cursor-pointer"
        >
          <span>Tipo de producto</span>
          {openSections.productType ? (
            <ChevronUp className="w-4 h-4 text-stone-500" />
          ) : (
            <ChevronDown className="w-4 h-4 text-stone-500" />
          )}
        </button>

        {openSections.productType && (
          <div className="mt-3 space-y-2">
            {PRODUCT_KIND_META.map((prod) => {
              const checked = selectedProductKinds.includes(prod.id);
              const count = combinedAll.filter(
                (i) => i.kind === prod.id,
              ).length;
              return (
                <label
                  key={prod.id}
                  className="flex items-center justify-between gap-2 text-[13px] text-stone-700 hover:text-[#174B3D] cursor-pointer select-none"
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 transition-colors ${
                        checked
                          ? "bg-[#174B3D] border-[#174B3D] text-white"
                          : "bg-white border-stone-300"
                      }`}
                    >
                      {checked && <Check className="w-3 h-3 stroke-[3]" />}
                    </span>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleProductKind(prod.id)}
                      className="sr-only"
                    />
                    <span
                      className={`truncate ${
                        checked ? "font-bold text-[#174B3D]" : ""
                      }`}
                    >
                      {prod.label}
                    </span>
                  </span>
                  <span className="text-[11px] text-stone-400 tabular-nums shrink-0">
                    ({count})
                  </span>
                </label>
              );
            })}
          </div>
        )}
      </div>

      {/* Acordeón 5: PROMOCIONES (solo visible si existe descuento activo) */}
      {hasAnyDiscount && (
        <div className="border-t border-[#E8DEC8] pt-3.5">
          <button
            type="button"
            onClick={() => toggleSection("promos")}
            className="w-full flex items-center justify-between text-left text-[11px] font-extrabold uppercase tracking-[0.11em] text-stone-900 cursor-pointer"
          >
            <span>Ofertas activas</span>
            {openSections.promos ? (
              <ChevronUp className="w-4 h-4 text-stone-500" />
            ) : (
              <ChevronDown className="w-4 h-4 text-stone-500" />
            )}
          </button>

          {openSections.promos && (
            <label className="mt-3 flex items-center gap-2.5 text-[13px] text-stone-700 hover:text-[#174B3D] cursor-pointer select-none">
              <span
                className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 transition-colors ${
                  onlyDiscounted
                    ? "bg-[#9B1C24] border-[#9B1C24] text-white"
                    : "bg-white border-stone-300"
                }`}
              >
                {onlyDiscounted && <Check className="w-3 h-3 stroke-[3]" />}
              </span>
              <input
                type="checkbox"
                checked={onlyDiscounted}
                onChange={(e) => setOnlyDiscounted(e.target.checked)}
                className="sr-only"
              />
              <span className="inline-flex items-center gap-1 font-semibold text-[#9B1C24]">
                <Tag className="w-3.5 h-3.5" />
                <span>Solo en promoción</span>
              </span>
            </label>
          )}
        </div>
      )}

      {/* Enlace inferior estilo Crown & Paw: COMPRAR TODO → */}
      <div className="border-t border-[#E8DEC8] pt-4">
        <button
          type="button"
          onClick={() => {
            resetAllFilters();
            setIsMobileFilterOpen(false);
          }}
          className="inline-flex items-center gap-1.5 text-[11.5px] font-extrabold uppercase tracking-[0.12em] text-[#174B3D] hover:text-[#9B1C24] underline underline-offset-4 cursor-pointer transition-colors"
        >
          <span>Comprar todo</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );

  const renderBadge = (item: HomeUnifiedCatalogItem) => {
    if (!item.badgeText) return null;
    if (item.badgeTone === "duo") {
      return (
        <span className="absolute top-2.5 left-2.5 z-10 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#174B3D]/95 text-[#f4dcab] border border-[#e6c88e]/60 text-[10px] font-bold tracking-wide backdrop-blur-xs shadow-xs">
          <Users className="w-3 h-3 text-[#f0d59c] shrink-0" />
          <span>{item.badgeText}</span>
        </span>
      );
    }
    if (item.badgeTone === "new") {
      return (
        <span className="absolute top-2.5 left-2.5 z-10 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#9B1C24]/95 text-white border border-white/25 text-[10px] font-bold tracking-wide backdrop-blur-xs shadow-xs">
          <Pencil className="w-2.5 h-2.5 shrink-0" />
          <span>{item.badgeText}</span>
        </span>
      );
    }
    if (item.badgeTone === "classic") {
      return (
        <span className="absolute top-2.5 left-2.5 z-10 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-stone-900/85 text-[#f4dcab] border border-white/20 text-[10px] font-bold tracking-wide backdrop-blur-xs shadow-xs">
          <Camera className="w-2.5 h-2.5 shrink-0" />
          <span>{item.badgeText}</span>
        </span>
      );
    }
    return (
      <span className="absolute top-2.5 left-2.5 z-10 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#174B3D]/90 text-[#f4dcab] border border-[#e6c88e]/60 text-[10px] font-bold tracking-wide backdrop-blur-xs shadow-xs">
        <Flame className="w-3 h-3 text-[#f0d59c] shrink-0" />
        <span>{item.badgeText}</span>
      </span>
    );
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FFFBF2] text-[#141414]">
      <Header />

      <main className="flex-1 w-full min-w-0">
        {/* ================================================================ */}
        {/* 1. HERO EDITORIAL OSCURO (COMPACTO EN MÓVIL PARA VER RESULTADOS) */}
        {/* ================================================================ */}
        <section className="bg-[#174B3D] text-white">
          <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-10 text-center space-y-2 sm:space-y-2.5">
            <h1 className="font-serif text-2xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-white">
              {pageTitle}
            </h1>
            <p className="text-xs sm:text-sm text-white/85 leading-relaxed max-w-2xl mx-auto line-clamp-2 sm:line-clamp-none">
              Arte personalizado para mascotas en lienzo 300 DPI: Estilos
              Personalizados, Cuadros Dúo, Retrato a Lápiz y Fotolienzo. Siempre
              apruebas tu diseño gratis antes de pagar.
            </p>
          </div>
        </section>

        {/* ================================================================ */}
        {/* 2. CATÁLOGO CON SIDEBAR DE FILTROS + GRILLA 4 COLS CUADRADA 1:1  */}
        {/* ================================================================ */}
        <section className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-9">
          <div className="flex flex-col lg:flex-row items-start gap-6 lg:gap-9 min-w-0">
            {/* SIDEBAR IZQUIERDO DESKTOP (colapsable con "Filtrar por") */}
            {isDesktopSidebarOpen && (
              <aside className="hidden lg:block w-[248px] shrink-0 sticky top-28 self-start">
                {renderSidebarFiltersContent()}
              </aside>
            )}

            {/* COLUMNA PRINCIPAL DE RESULTADOS */}
            <div className="flex-1 min-w-0 w-full space-y-4 sm:space-y-5">
              {/* Barra Superior optimizada para móvil: 2 botones equilibrados + buscador 16px (sin auto-zoom iOS) */}
              <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-2.5 sm:gap-3">
                <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 sm:gap-2.5 w-full sm:w-auto">
                  {/* Botón Filtrar por (toggle sidebar en desktop, drawer en móvil) */}
                  <button
                    type="button"
                    onClick={() => {
                      if (window.innerWidth < 1024) {
                        setIsMobileFilterOpen(true);
                      } else {
                        setIsDesktopSidebarOpen((prev) => !prev);
                      }
                    }}
                    className="inline-flex items-center justify-center gap-2 h-10 sm:h-9 px-3.5 sm:px-4 rounded-full bg-[#9B1C24] hover:bg-[#7F161D] text-white text-xs font-bold shadow-xs transition-all cursor-pointer active:scale-95"
                  >
                    <span>Filtrar por</span>
                    <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                    {activeFilterCount > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full bg-white text-[#9B1C24] text-[10px] font-extrabold leading-none">
                        {activeFilterCount}
                      </span>
                    )}
                  </button>

                  {/* Dropdown Ordenar por (alineado a derecha en móvil para no salirse del viewport) */}
                  <div
                    className="relative"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => setIsSortMenuOpen((prev) => !prev)}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 h-10 sm:h-9 px-3.5 sm:px-4 rounded-full bg-white hover:bg-[#FAF0E4] border border-[#D9C7AE] text-stone-800 text-xs font-bold transition-colors cursor-pointer"
                    >
                      <span className="truncate">
                        <span className="sm:hidden">{currentSortLabel}</span>
                        <span className="hidden sm:inline">
                          Ordenar por: {currentSortLabel}
                        </span>
                      </span>
                      <ChevronDown className="w-3.5 h-3.5 text-stone-500 shrink-0" />
                    </button>

                    {isSortMenuOpen && (
                      <div className="absolute right-0 sm:left-0 sm:right-auto top-full mt-2 w-56 rounded-2xl bg-white border border-[#E6D7BE] shadow-xl py-1.5 z-30">
                        {SORT_OPTIONS.map((opt) => {
                          const active = sortBy === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => {
                                setSortBy(opt.id);
                                setIsSortMenuOpen(false);
                              }}
                              className={`w-full px-3.5 py-2.5 sm:py-2 text-left text-xs flex items-center justify-between transition-colors cursor-pointer ${
                                active
                                  ? "bg-[#FAF0E4] font-bold text-[#174B3D]"
                                  : "text-stone-700 hover:bg-[#FFFBF2]"
                              }`}
                            >
                              <span>{opt.label}</span>
                              {active && (
                                <Check className="w-3.5 h-3.5 text-[#174B3D]" />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Buscador inline (16px en móvil para evitar zoom automático en iOS Safari) */}
                  <div className="col-span-2 sm:col-span-1 relative w-full sm:w-56 md:w-64">
                    <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-stone-400" />
                    <input
                      type="text"
                      inputMode="search"
                      value={searchText}
                      onChange={(e) => setSearchText(e.target.value)}
                      placeholder="Buscar estilo o producto..."
                      className="w-full h-10 sm:h-9 pl-9 pr-8 rounded-full bg-white border border-[#D9C7AE] focus:border-[#174B3D] text-base sm:text-xs text-stone-800 placeholder:text-stone-400 focus:outline-none"
                    />
                    {searchText && (
                      <button
                        type="button"
                        onClick={() => setSearchText("")}
                        aria-label="Limpiar búsqueda"
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 cursor-pointer"
                      >
                        <X className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Contador de resultados */}
                <span className="text-xs sm:text-sm font-semibold text-stone-500 tabular-nums self-end sm:self-center">
                  {isLoadingCatalog
                    ? "Cargando..."
                    : `${filteredItems.length} ${
                        filteredItems.length === 1 ? "resultado" : "resultados"
                      }`}
                </span>
              </div>

              {/* Fila de Pills Rápidos con scroll horizontal fluido en móvil y flechas en desktop */}
              <HorizontalScrollStrip
                ariaLabel="Filtros rápidos de catálogo"
                fadeFromClass="from-[#FFFBF2]"
              >
                {PET_COUNT_OPTIONS.map((pet) => {
                  const active = selectedPetCounts.includes(pet.id);
                  return (
                    <button
                      key={`pill-pet-${pet.id}`}
                      type="button"
                      onClick={() => togglePetCount(pet.id)}
                      className={`shrink-0 px-3.5 py-2 sm:py-1.5 rounded-full text-xs font-semibold border transition-all cursor-pointer active:scale-95 ${
                        active
                          ? "bg-[#174B3D] text-white border-[#174B3D] shadow-2xs"
                          : "bg-white hover:bg-[#FAF0E4] text-stone-700 border-[#E5D7C0]"
                      }`}
                    >
                      {pet.pillLabel}
                    </button>
                  );
                })}

                {PRODUCT_KIND_META.map((prod) => {
                  const active = selectedProductKinds.includes(prod.id);
                  return (
                    <button
                      key={`pill-kind-${prod.id}`}
                      type="button"
                      onClick={() => toggleProductKind(prod.id)}
                      className={`shrink-0 px-3.5 py-2 sm:py-1.5 rounded-full text-xs font-semibold border transition-all cursor-pointer active:scale-95 ${
                        active
                          ? "bg-[#174B3D] text-white border-[#174B3D] shadow-2xs"
                          : "bg-white hover:bg-[#FAF0E4] text-stone-700 border-[#E5D7C0]"
                      }`}
                    >
                      {prod.shortLabel}
                    </button>
                  );
                })}

                {themeFacets.slice(0, 6).map((facet) => {
                  const active = selectedCategories.some(
                    (c) =>
                      normalizeCatalogSearchText(c) ===
                      normalizeCatalogSearchText(facet.label),
                  );
                  return (
                    <button
                      key={`pill-cat-${facet.label}`}
                      type="button"
                      onClick={() => toggleCategory(facet.label)}
                      className={`shrink-0 px-3.5 py-2 sm:py-1.5 rounded-full text-xs font-semibold border transition-all cursor-pointer active:scale-95 ${
                        active
                          ? "bg-[#174B3D] text-white border-[#174B3D] shadow-2xs"
                          : "bg-white hover:bg-[#FAF0E4] text-stone-700 border-[#E5D7C0]"
                      }`}
                    >
                      {facet.label}
                    </button>
                  );
                })}
              </HorizontalScrollStrip>

              {/* Chips de filtros activos con botón de borrado rápido */}
              {activeFilterCount > 0 && (
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  {selectedCollection !== "all" && (
                    <button
                      type="button"
                      onClick={() => setSelectedCollection("all")}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#174B3D]/10 text-[#174B3D] text-[11px] font-bold hover:bg-[#174B3D]/20 cursor-pointer"
                    >
                      <span>
                        {selectedCollection === "bestsellers"
                          ? "Los más pedidos"
                          : "Nuevos lanzamientos"}
                      </span>
                      <X className="w-3 h-3" />
                    </button>
                  )}
                  {selectedPetCounts.map((pet) => (
                    <button
                      key={`active-pet-${pet}`}
                      type="button"
                      onClick={() => togglePetCount(pet)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#174B3D]/10 text-[#174B3D] text-[11px] font-bold hover:bg-[#174B3D]/20 cursor-pointer"
                    >
                      <span>
                        {PET_COUNT_OPTIONS.find((p) => p.id === pet)?.label}
                      </span>
                      <X className="w-3 h-3" />
                    </button>
                  ))}
                  {selectedProductKinds.map((kind) => (
                    <button
                      key={`active-kind-${kind}`}
                      type="button"
                      onClick={() => toggleProductKind(kind)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#174B3D]/10 text-[#174B3D] text-[11px] font-bold hover:bg-[#174B3D]/20 cursor-pointer"
                    >
                      <span>
                        {PRODUCT_KIND_META.find((p) => p.id === kind)?.label}
                      </span>
                      <X className="w-3 h-3" />
                    </button>
                  ))}
                  {selectedCategories.map((cat) => (
                    <button
                      key={`active-cat-${cat}`}
                      type="button"
                      onClick={() => toggleCategory(cat)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#174B3D]/10 text-[#174B3D] text-[11px] font-bold hover:bg-[#174B3D]/20 cursor-pointer"
                    >
                      <span>{cat}</span>
                      <X className="w-3 h-3" />
                    </button>
                  ))}
                  {onlyDiscounted && (
                    <button
                      type="button"
                      onClick={() => setOnlyDiscounted(false)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#9B1C24]/10 text-[#9B1C24] text-[11px] font-bold hover:bg-[#9B1C24]/20 cursor-pointer"
                    >
                      <span>Solo en promoción</span>
                      <X className="w-3 h-3" />
                    </button>
                  )}
                  {searchText.trim() && (
                    <button
                      type="button"
                      onClick={() => setSearchText("")}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#174B3D]/10 text-[#174B3D] text-[11px] font-bold hover:bg-[#174B3D]/20 cursor-pointer"
                    >
                      <span>“{searchText.trim()}”</span>
                      <X className="w-3 h-3" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={resetAllFilters}
                    className="text-[11px] font-bold text-[#9B1C24] hover:underline px-1.5 py-1 cursor-pointer"
                  >
                    Limpiar filtros
                  </button>
                </div>
              )}

              {/* GRILLA DE RESULTADOS (1:1 cuadrado estilo Crown & Paw) */}
              {isLoadingCatalog ? (
                <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-x-4 gap-y-7 sm:gap-x-5 sm:gap-y-8">
                  {Array.from({ length: 8 }).map((_, idx) => (
                    <div
                      key={`catalog-skeleton-${idx}`}
                      aria-hidden="true"
                      className="space-y-3"
                    >
                      <div className="aspect-square w-full rounded-2xl bg-[#EFE6D5] animate-pulse" />
                      <div className="space-y-1.5 px-0.5">
                        <div className="h-4 w-3/4 rounded-full bg-[#EFE6D5]" />
                        <div className="h-3 w-1/2 rounded-full bg-[#EFE6D5]/70" />
                        <div className="h-3.5 w-2/5 rounded-full bg-[#EFE6D5]/80" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : filteredItems.length > 0 ? (
                <div
                  className={`grid grid-cols-2 md:grid-cols-3 ${
                    isDesktopSidebarOpen ? "xl:grid-cols-4" : "lg:grid-cols-4"
                  } gap-x-4 gap-y-7 sm:gap-x-5 sm:gap-y-8`}
                >
                  {filteredItems.map((item, idx) => {
                    const extraGalleryCount = item.extraVariantImages.length;
                    const totalSlides = extraGalleryCount + 1;
                    const hasHoverGallery = extraGalleryCount > 0;
                    const isCardHovered = hoveredItemId === item.id;
                    const isCardSelected = selectedCardId === item.id;
                    const manualSlideIdx =
                      isCardSelected && item.id in slideIndexByCard
                        ? slideIndexByCard[item.id]
                        : null;
                    const isDataImage = item.primaryImage.startsWith("data:");
                    const itemHasDiscount = Boolean(
                      item.originalFromPricePen &&
                        item.originalFromPricePen > item.fromPricePen,
                    );
                    const savingsPen =
                      itemHasDiscount && item.originalFromPricePen
                        ? Math.round(
                            item.originalFromPricePen - item.fromPricePen,
                          )
                        : 0;

                    const handleThumbnailClick = () => {
                      setSelectedCardId(item.id);
                      if (!hasHoverGallery) return;
                      setSlideIndexByCard((prev) => {
                        const current = isCardSelected
                          ? (prev[item.id] ?? 0)
                          : 0;
                        return {
                          ...prev,
                          [item.id]: (current + 1) % totalSlides,
                        };
                      });
                    };

                    return (
                      <article
                        key={item.id}
                        onMouseEnter={() =>
                          hasHoverGallery && setHoveredItemId(item.id)
                        }
                        onMouseLeave={() =>
                          setHoveredItemId((prev) =>
                            prev === item.id ? null : prev,
                          )
                        }
                        className="group flex flex-col"
                      >
                        {hasHoverGallery ? (
                          <div
                            role="button"
                            tabIndex={0}
                            onClick={handleThumbnailClick}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" || e.key === " ") {
                                e.preventDefault();
                                handleThumbnailClick();
                              }
                            }}
                            aria-label={`Ver variantes de ${item.title}`}
                            className={`relative aspect-square w-full overflow-hidden rounded-2xl bg-[#EFE6D5] shadow-[0_6px_20px_-8px_rgba(24,18,12,0.2)] group-hover:shadow-[0_14px_30px_-8px_rgba(23,75,61,0.28)] transition-all duration-300 cursor-pointer focus:outline-none ${
                              isCardSelected
                                ? "ring-2 ring-[#174B3D] ring-offset-2 ring-offset-[#FFFBF2]"
                                : "group-focus-visible:ring-2 group-focus-visible:ring-[#174B3D]"
                            }`}
                          >
                            <Image
                              src={item.primaryImage}
                              alt={`${item.title} · ${item.subtitle}`}
                              fill
                              quality={84}
                              priority={idx < 4}
                              loading={idx < 4 ? "eager" : "lazy"}
                              unoptimized={isDataImage}
                              sizes="(min-width: 1280px) 280px, (min-width: 768px) 30vw, 48vw"
                              className={`object-cover ${item.imageObjectPosition} transition-transform duration-500 ease-out group-hover:scale-[1.03]`}
                            />
                            <CharacterHoverGalleryOverlay
                              lifestylePreviewUrl={null}
                              variantPreviewUrls={item.extraVariantImages}
                              showcaseImages={null}
                              altPrefix={item.title}
                              isHovered={isCardHovered}
                              forcedSlideIndex={manualSlideIdx}
                              isSelected={isCardSelected}
                              includeBaseInHoverCycle={true}
                            />
                            {renderBadge(item)}
                            <span className="pointer-events-none absolute bottom-2.5 right-2.5 z-10 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-black/70 text-white text-[10.5px] font-bold tracking-tight backdrop-blur-xs tabular-nums">
                              <Images className="w-3 h-3 text-[#f0d59c]" />
                              <span>
                                {manualSlideIdx !== null
                                  ? `${manualSlideIdx + 1} / ${totalSlides}`
                                  : `${totalSlides} fotos`}
                              </span>
                            </span>
                          </div>
                        ) : (
                          <Link
                            href={item.href}
                            aria-label={`Crear ${item.title}`}
                            className="relative block aspect-square w-full overflow-hidden rounded-2xl bg-[#EFE6D5] shadow-[0_6px_20px_-8px_rgba(24,18,12,0.2)] group-hover:shadow-[0_14px_30px_-8px_rgba(23,75,61,0.28)] transition-all duration-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#174B3D]"
                          >
                            <Image
                              src={item.primaryImage}
                              alt={`${item.title} · ${item.subtitle}`}
                              fill
                              quality={84}
                              priority={idx < 4}
                              loading={idx < 4 ? "eager" : "lazy"}
                              unoptimized={isDataImage}
                              sizes="(min-width: 1280px) 280px, (min-width: 768px) 30vw, 48vw"
                              className={`object-cover ${item.imageObjectPosition} transition-transform duration-500 ease-out group-hover:scale-[1.03]`}
                            />
                            {renderBadge(item)}
                          </Link>
                        )}

                        <div className="mt-2.5 sm:mt-3 flex flex-col gap-1 px-0.5">
                          <Link
                            href={item.href}
                            className="min-w-0 group/meta focus:outline-none"
                          >
                            <h3 className="font-serif font-bold text-[14.5px] sm:text-base text-[#174B3D] group-hover:text-[#9B1C24] transition-colors truncate leading-snug">
                              {item.title}
                            </h3>
                            <p className="text-[11px] sm:text-xs text-stone-500 mt-0.5 truncate">
                              {item.subtitle}
                            </p>
                          </Link>

                          {itemHasDiscount && item.originalFromPricePen && (
                            <div className="flex items-center gap-1.5 pt-0.5">
                              <span className="text-[11px] text-stone-400 line-through tabular-nums">
                                S/ {formatPrice(item.originalFromPricePen)}
                              </span>
                              {savingsPen > 0 && (
                                <span className="px-1.5 py-0.5 rounded bg-[#9B1C24]/10 text-[#9B1C24] text-[10px] font-extrabold leading-none tabular-nums">
                                  Ahorras S/ {savingsPen}
                                </span>
                              )}
                            </div>
                          )}

                          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pt-0.5">
                            <span className="text-[13px] sm:text-[13.5px] font-extrabold text-stone-900 tabular-nums whitespace-nowrap">
                              Desde S/ {formatPrice(item.fromPricePen)}
                            </span>

                            <Link
                              href={item.href}
                              className="w-full sm:w-auto inline-flex items-center justify-center gap-1 px-3 py-2 sm:py-1.5 rounded-full bg-[#174B3D] hover:bg-[#0E2F26] active:scale-[0.98] text-white font-bold text-xs shadow-xs border border-[#e6c88e]/40 shrink-0 transition-all"
                            >
                              <span>Crear</span>
                              <ArrowRight className="w-3 h-3 text-[#f0d59c] transition-transform group-hover:translate-x-0.5" />
                            </Link>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              ) : (
                <div className="rounded-3xl bg-white border border-[#E8DEC8] p-10 text-center space-y-3.5 shadow-2xs">
                  <div className="w-12 h-12 rounded-2xl bg-[#FAF0E4] text-[#174B3D] flex items-center justify-center mx-auto">
                    <Sparkles className="w-5 h-5 text-[#c6a26c]" />
                  </div>
                  <div className="space-y-1">
                    <p className="font-serif text-lg font-bold text-[#174B3D]">
                      No encontramos resultados con esos filtros
                    </p>
                    <p className="text-xs text-stone-500 max-w-md mx-auto">
                      Prueba quitar alguno de los filtros activos o explorar
                      todo el catálogo de Apolena.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={resetAllFilters}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#174B3D] hover:bg-[#0E2F26] text-white text-xs font-bold cursor-pointer transition-colors"
                  >
                    <span>Ver todo el catálogo</span>
                    <ArrowRight className="w-3.5 h-3.5 text-[#f0d59c]" />
                  </button>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* ================================================================ */}
        {/* 3. SELLO DE CALIDAD APOLENA + ASISTENCIA WHATSAPP                */}
        {/* ================================================================ */}
        <section className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pb-14 sm:pb-20 pt-4">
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

      {/* DRAWER DE FILTROS MÓVIL */}
      {isMobileFilterOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="Filtros del catálogo"
        >
          <div
            className="fixed inset-0 bg-stone-950/60 backdrop-blur-xs"
            onClick={() => setIsMobileFilterOpen(false)}
          />
          <div className="relative z-10 w-[86vw] max-w-sm bg-[#FFFBF2] h-full flex flex-col shadow-2xl animate-in slide-in-from-left duration-200">
            <div className="px-5 py-4 bg-white border-b border-[#E8DEC8] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-[#174B3D]" />
                <span className="font-serif text-base font-bold text-[#174B3D]">
                  Filtrar catálogo
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIsMobileFilterOpen(false)}
                aria-label="Cerrar filtros"
                className="w-8 h-8 rounded-full bg-[#FAF0E4] text-stone-700 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-5">
              {renderSidebarFiltersContent()}
            </div>

            <div className="px-5 pt-3.5 pb-[max(0.95rem,env(safe-area-inset-bottom))] bg-white border-t border-[#E8DEC8] flex items-center gap-2.5">
              {activeFilterCount > 0 && (
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="px-4 py-3 rounded-full bg-[#FAF0E4] text-stone-700 text-xs font-bold cursor-pointer"
                >
                  Limpiar
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsMobileFilterOpen(false)}
                className="flex-1 py-3 rounded-full bg-[#174B3D] text-white text-xs font-bold shadow-sm cursor-pointer active:scale-[0.98]"
              >
                Ver {filteredItems.length}{" "}
                {filteredItems.length === 1 ? "resultado" : "resultados"}
              </button>
            </div>
          </div>
        </div>
      )}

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
