"use client";

import React, {
  Suspense,
  memo,
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import Image from "next/image";
import { useSearchParams } from "next/navigation";
import {
  ArrowRight,
  ArrowUp,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Flame,
  Frame,
  Heart,
  Images,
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
import { WhatsappAssistButton } from "@/components/WhatsappAssistButton";
import { CharacterHoverGalleryOverlay } from "@/components/CharacterHoverGalleryOverlay";
import { HomeAudienceCategoryStrip } from "@/components/HomeAudienceCategoryStrip";
import { HorizontalScrollStrip } from "@/components/ui/HorizontalScrollStrip";
import { useModalBackNavigation } from "@/lib/useModalBackNavigation";
import {
  filterAndSortCatalogItems,
  normalizeCatalogSearchText,
  type CatalogCollectionPreset,
  type CatalogPetCountOption,
  type CatalogSortOption,
  type HomeUnifiedCatalogItem,
  type HomeUnifiedItemKind,
} from "@/lib/home-catalog-mix";

export interface CatalogThemeFacet {
  label: string;
  count: number;
}

interface ProductsCatalogClientProps {
  initialItems: HomeUnifiedCatalogItem[];
  themeFacets: CatalogThemeFacet[];
  hasAnyDiscount: boolean;
}

const INITIAL_BATCH_SIZE = 12;
const LOAD_MORE_STEP = 12;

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

function formatPrice(val: number): string {
  const rounded = Number(val.toFixed(2));
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2);
}

function parseProductKindsParam(raw: string | null): HomeUnifiedItemKind[] {
  if (!raw) return [];
  const valid: HomeUnifiedItemKind[] = [
    "cuadros_personalizados",
    "cuadros_duo",
    "retrato_lapiz",
    "fotolienzo",
  ];
  return raw
    .split(",")
    .map((part) => part.trim().toLowerCase().replace(/-/g, "_"))
    .map((norm) => (norm === "retrato_a_lapiz" ? "retrato_lapiz" : norm))
    .filter((norm): norm is HomeUnifiedItemKind =>
      valid.includes(norm as HomeUnifiedItemKind),
    );
}

function parsePetCountsParam(raw: string | null): CatalogPetCountOption[] {
  if (!raw) return [];
  return raw
    .split(",")
    .map((part) => part.trim())
    .filter(
      (v): v is CatalogPetCountOption => v === "1" || v === "2" || v === "3+",
    );
}

function parseCollectionParam(raw: string | null): CatalogCollectionPreset {
  if (raw === "bestsellers" || raw === "new") return raw;
  return "all";
}

function parseSortParam(raw: string | null): CatalogSortOption {
  if (
    raw === "featured" ||
    raw === "popular" ||
    raw === "price_asc" ||
    raw === "price_desc" ||
    raw === "name_asc" ||
    raw === "name_desc"
  ) {
    return raw;
  }
  return "featured";
}

interface ParsedUrlFilters {
  query: string;
  collection: CatalogCollectionPreset;
  categories: string[];
  productKinds: HomeUnifiedItemKind[];
  petCounts: CatalogPetCountOption[];
  onlyDiscounted: boolean;
  sortBy: CatalogSortOption;
}

/**
 * Lector aislado de `useSearchParams` montado dentro de `<Suspense fallback={null}>`
 * para que la página `/products` sirva SSR/ISR completo sin bloquear con skeleton.
 */
function CatalogUrlParamsSync({
  onSync,
}: {
  onSync: (parsed: ParsedUrlFilters) => void;
}) {
  const searchParams = useSearchParams();
  const serialized = searchParams.toString();

  useEffect(() => {
    const params = new URLSearchParams(serialized);
    const rawCats = params.get("category");
    const categories = rawCats
      ? rawCats
          .split(",")
          .map((c) => c.trim())
          .filter((c) => c.length > 0 && c.toLowerCase() !== "all")
      : [];

    onSync({
      query: params.get("q") || "",
      collection: parseCollectionParam(params.get("collection")),
      categories,
      productKinds: parseProductKindsParam(params.get("product")),
      petCounts: parsePetCountsParam(params.get("pets")),
      onlyDiscounted: params.get("promo") === "1",
      sortBy: parseSortParam(params.get("sort")),
    });
  }, [serialized, onSync]);

  return null;
}

function renderCardBadge(item: HomeUnifiedCatalogItem) {
  if (!item.badgeText) return null;
  if (item.badgeTone === "duo") {
    return (
      <span className="absolute top-2 left-2 z-10 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#174B3D]/95 text-[#f4dcab] border border-[#e6c88e]/60 text-[10px] font-bold tracking-wide backdrop-blur-xs shadow-xs">
        <Users className="w-3 h-3 text-[#f0d59c] shrink-0" />
        <span>{item.badgeText}</span>
      </span>
    );
  }
  if (item.badgeTone === "new") {
    return (
      <span className="absolute top-2 left-2 z-10 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#9B1C24]/95 text-white border border-white/25 text-[10px] font-bold tracking-wide backdrop-blur-xs shadow-xs">
        <Pencil className="w-2.5 h-2.5 shrink-0" />
        <span>{item.badgeText}</span>
      </span>
    );
  }
  if (item.badgeTone === "classic") {
    return (
      <span className="absolute top-2 left-2 z-10 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-stone-900/85 text-[#f4dcab] border border-white/20 text-[10px] font-bold tracking-wide backdrop-blur-xs shadow-xs">
        <Camera className="w-2.5 h-2.5 shrink-0" />
        <span>{item.badgeText}</span>
      </span>
    );
  }
  return (
    <span className="absolute top-2 left-2 z-10 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#174B3D]/90 text-[#f4dcab] border border-[#e6c88e]/60 text-[10px] font-bold tracking-wide backdrop-blur-xs shadow-xs">
      <Flame className="w-3 h-3 text-[#f0d59c] shrink-0" />
      <span>{item.badgeText}</span>
    </span>
  );
}

/**
 * Tarjeta memorizada con estado local de hover y ciclo táctil de variantes:
 * interactuar con una tarjeta solo re-renderiza esa tarjeta (0 re-renders en la grilla).
 */
const CatalogProductCard = memo(function CatalogProductCard({
  item,
  priority,
  deferPaint,
}: {
  item: HomeUnifiedCatalogItem;
  priority: boolean;
  deferPaint: boolean;
}) {
  const [isHovered, setIsHovered] = useState(false);
  const [manualSlideIdx, setManualSlideIdx] = useState<number | null>(null);

  const extraGalleryCount = item.extraVariantImages.length;
  const totalSlides = extraGalleryCount + 1;
  const hasHoverGallery = extraGalleryCount > 0;
  const isDataImage = item.primaryImage.startsWith("data:");
  const itemHasDiscount = Boolean(
    item.originalFromPricePen && item.originalFromPricePen > item.fromPricePen,
  );
  const savingsPen =
    itemHasDiscount && item.originalFromPricePen
      ? Math.round(item.originalFromPricePen - item.fromPricePen)
      : 0;

  const handleThumbnailClick = () => {
    if (!hasHoverGallery) return;
    setManualSlideIdx((prev) => ((prev ?? 0) + 1) % totalSlides);
  };

  return (
    <article
      onMouseEnter={() => hasHoverGallery && setIsHovered(true)}
      onMouseLeave={() => hasHoverGallery && setIsHovered(false)}
      className={`group flex flex-col ${deferPaint ? "cv-card" : ""}`}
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
          className={`relative aspect-square w-full overflow-hidden rounded-2xl bg-[#EFE6D5] shadow-[0_6px_20px_-8px_rgba(24,18,12,0.18)] group-hover:shadow-[0_14px_30px_-8px_rgba(23,75,61,0.26)] transition-all duration-300 cursor-pointer focus:outline-none ${
            manualSlideIdx !== null
              ? "ring-2 ring-[#174B3D] ring-offset-2 ring-offset-[#FFFBF2]"
              : "group-focus-visible:ring-2 group-focus-visible:ring-[#174B3D]"
          }`}
        >
          <Image
            src={item.primaryImage}
            alt={`${item.title} · ${item.subtitle}`}
            fill
            quality={80}
            priority={priority}
            loading={priority ? "eager" : "lazy"}
            unoptimized={isDataImage}
            sizes="(min-width: 1280px) 275px, (min-width: 768px) 31vw, 46vw"
            className={`object-cover ${item.imageObjectPosition} transition-transform duration-500 ease-out group-hover:scale-[1.03]`}
          />
          <CharacterHoverGalleryOverlay
            lifestylePreviewUrl={null}
            variantPreviewUrls={item.extraVariantImages}
            showcaseImages={null}
            altPrefix={item.title}
            isHovered={isHovered}
            forcedSlideIndex={manualSlideIdx}
            isSelected={manualSlideIdx !== null}
            includeBaseInHoverCycle={true}
          />
          {renderCardBadge(item)}
          <span className="pointer-events-none absolute bottom-2 right-2 z-10 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-black/70 text-white text-[10px] font-bold tracking-tight backdrop-blur-xs tabular-nums">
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
          className="relative block aspect-square w-full overflow-hidden rounded-2xl bg-[#EFE6D5] shadow-[0_6px_20px_-8px_rgba(24,18,12,0.18)] group-hover:shadow-[0_14px_30px_-8px_rgba(23,75,61,0.26)] transition-all duration-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#174B3D]"
        >
          <Image
            src={item.primaryImage}
            alt={`${item.title} · ${item.subtitle}`}
            fill
            quality={80}
            priority={priority}
            loading={priority ? "eager" : "lazy"}
            unoptimized={isDataImage}
            sizes="(min-width: 1280px) 275px, (min-width: 768px) 31vw, 46vw"
            className={`object-cover ${item.imageObjectPosition} transition-transform duration-500 ease-out group-hover:scale-[1.03]`}
          />
          {renderCardBadge(item)}
        </Link>
      )}

      <div className="mt-2.5 flex flex-col gap-1 px-0.5">
        <Link href={item.href} className="min-w-0 group/meta focus:outline-none">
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

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5 sm:gap-2 pt-0.5">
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
});

export default function ProductsCatalogClient({
  initialItems,
  themeFacets,
  hasAnyDiscount,
}: ProductsCatalogClientProps) {
  const [searchText, setSearchText] = useState("");
  const deferredSearch = useDeferredValue(searchText);
  const [isMobileSearchOpen, setIsMobileSearchOpen] = useState(false);

  const [selectedCollection, setSelectedCollection] =
    useState<CatalogCollectionPreset>("all");
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [selectedProductKinds, setSelectedProductKinds] = useState<
    HomeUnifiedItemKind[]
  >([]);
  const [selectedPetCounts, setSelectedPetCounts] = useState<
    CatalogPetCountOption[]
  >([]);
  const [onlyDiscounted, setOnlyDiscounted] = useState(false);
  const [sortBy, setSortBy] = useState<CatalogSortOption>("featured");

  // Paginación progresiva escalable (12 ítems iniciales + carga automática al hacer scroll)
  const [visibleCount, setVisibleCount] = useState(INITIAL_BATCH_SIZE);
  const loadMoreSentinelRef = useRef<HTMLDivElement | null>(null);
  const mobileSearchInputRef = useRef<HTMLInputElement | null>(null);
  const hasHydratedUrlRef = useRef(false);

  // UI: sidebar desktop + drawer móvil + sheet de ordenamiento móvil + pill flotante
  const [isDesktopSidebarOpen, setIsDesktopSidebarOpen] = useState(true);
  const [isMobileFilterOpen, setIsMobileFilterOpen] = useState(false);
  const [isSortMenuOpen, setIsSortMenuOpen] = useState(false);
  const [showFloatingFilterJump, setShowFloatingFilterJump] = useState(false);
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    collections: true,
    pets: true,
    theme: true,
    productType: true,
    promos: false,
  });

  // Sincronización inicial y navegación desde Header (?q=, ?category=, etc.)
  const handleUrlSync = useCallback((parsed: ParsedUrlFilters) => {
    setSearchText(parsed.query);
    if (parsed.query.trim()) {
      setIsMobileSearchOpen(true);
    }
    setSelectedCollection(parsed.collection);
    setSelectedCategories(parsed.categories);
    setSelectedProductKinds(parsed.productKinds);
    setSelectedPetCounts(parsed.petCounts);
    setOnlyDiscounted(parsed.onlyDiscounted);
    setSortBy(parsed.sortBy);
    hasHydratedUrlRef.current = true;
  }, []);

  // Sincronizar filtros activos a la URL con 0ms de costo (preserva filtros al pulsar Atrás en móvil)
  // Se omite mientras hay un drawer/sheet abierto para no interferir con `useModalBackNavigation`
  // y conserva `window.history.state` de Next.js App Router.
  useEffect(() => {
    if (
      !hasHydratedUrlRef.current ||
      typeof window === "undefined" ||
      isMobileFilterOpen ||
      isSortMenuOpen
    ) {
      return;
    }
    const params = new URLSearchParams();
    if (deferredSearch.trim()) params.set("q", deferredSearch.trim());
    if (selectedCollection !== "all")
      params.set("collection", selectedCollection);
    if (selectedCategories.length > 0)
      params.set("category", selectedCategories.join(","));
    if (selectedProductKinds.length > 0)
      params.set("product", selectedProductKinds.join(","));
    if (selectedPetCounts.length > 0)
      params.set("pets", selectedPetCounts.join(","));
    if (onlyDiscounted) params.set("promo", "1");
    if (sortBy !== "featured") params.set("sort", sortBy);

    const nextSearch = params.toString();
    const nextUrl = nextSearch
      ? `${window.location.pathname}?${nextSearch}`
      : window.location.pathname;
    if (nextUrl !== `${window.location.pathname}${window.location.search}`) {
      window.history.replaceState(window.history.state, "", nextUrl);
    }
  }, [
    deferredSearch,
    selectedCollection,
    selectedCategories,
    selectedProductKinds,
    selectedPetCounts,
    onlyDiscounted,
    sortBy,
    isMobileFilterOpen,
    isSortMenuOpen,
  ]);

  // Cerrar dropdown desktop de ordenamiento al hacer clic fuera
  useEffect(() => {
    if (!isSortMenuOpen) return;
    const handleClick = () => setIsSortMenuOpen(false);
    window.addEventListener("click", handleClick);
    return () => window.removeEventListener("click", handleClick);
  }, [isSortMenuOpen]);

  // Back nativo móvil + bloqueo de scroll de fondo en Drawer de filtros o Sheet móvil de ordenamiento
  const isMobileSortSheetOpen =
    isSortMenuOpen && typeof window !== "undefined" && window.innerWidth < 640;
  const hasMobileOverlayOpen = isMobileFilterOpen || isMobileSortSheetOpen;
  useModalBackNavigation(isMobileFilterOpen, () =>
    setIsMobileFilterOpen(false),
  );
  useModalBackNavigation(isMobileSortSheetOpen, () => setIsSortMenuOpen(false));

  useEffect(() => {
    if (!isMobileFilterOpen && !isSortMenuOpen) return;
    const shouldLockScroll =
      (isMobileFilterOpen && window.innerWidth < 1024) ||
      (isSortMenuOpen && window.innerWidth < 640);
    const prevOverflow = document.body.style.overflow;
    if (shouldLockScroll) {
      document.body.style.overflow = "hidden";
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsMobileFilterOpen(false);
        setIsSortMenuOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      if (shouldLockScroll) {
        document.body.style.overflow = prevOverflow;
      }
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isMobileFilterOpen, isSortMenuOpen]);

  // Botón flotante rápido en móvil para volver a filtros/arriba al hacer scroll profundo
  useEffect(() => {
    let ticking = false;
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(() => {
        setShowFloatingFilterJump(window.scrollY > 680);
        ticking = false;
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Conteo de ítems por tipo de producto (calculado una sola vez)
  const productKindCounts = useMemo(() => {
    const counts: Record<HomeUnifiedItemKind, number> = {
      cuadros_personalizados: 0,
      cuadros_duo: 0,
      retrato_lapiz: 0,
      fotolienzo: 0,
    };
    for (const item of initialItems) {
      counts[item.kind] += 1;
    }
    return counts;
  }, [initialItems]);

  const filteredItems = useMemo(
    () =>
      filterAndSortCatalogItems(initialItems, {
        query: deferredSearch,
        collection: selectedCollection,
        petCounts: selectedPetCounts,
        productKinds: selectedProductKinds,
        categories: selectedCategories,
        onlyDiscounted,
        sortBy,
      }),
    [
      initialItems,
      deferredSearch,
      selectedCollection,
      selectedPetCounts,
      selectedProductKinds,
      selectedCategories,
      onlyDiscounted,
      sortBy,
    ],
  );

  // Reiniciar paginación al cambiar filtros o búsqueda
  useEffect(() => {
    setVisibleCount(INITIAL_BATCH_SIZE);
  }, [
    deferredSearch,
    selectedCollection,
    selectedPetCounts,
    selectedProductKinds,
    selectedCategories,
    onlyDiscounted,
    sortBy,
  ]);

  const visibleItems = useMemo(
    () => filteredItems.slice(0, visibleCount),
    [filteredItems, visibleCount],
  );
  const remainingCount = Math.max(0, filteredItems.length - visibleItems.length);

  // Carga automática progresiva (escalable a cientos de estilos sin inflar el DOM inicial)
  useEffect(() => {
    if (remainingCount <= 0) return;
    const sentinel = loadMoreSentinelRef.current;
    if (!sentinel || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisibleCount((prev) =>
            Math.min(filteredItems.length, prev + LOAD_MORE_STEP),
          );
        }
      },
      { rootMargin: "320px 0px" },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [remainingCount, filteredItems.length]);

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
    setIsMobileSearchOpen(false);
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
      return label
        ? `Retratos para ${label}`
        : "Cuadros Personalizados para Mascotas";
    }
    return "Cuadros Personalizados para Mascotas";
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
          className="w-full flex items-center justify-between text-left text-[11px] font-extrabold uppercase tracking-[0.11em] text-stone-900 cursor-pointer py-0.5"
        >
          <span>Colecciones destacadas</span>
          {openSections.collections ? (
            <ChevronUp className="w-4 h-4 text-stone-500" />
          ) : (
            <ChevronDown className="w-4 h-4 text-stone-500" />
          )}
        </button>

        {openSections.collections && (
          <ul className="mt-3 space-y-2.5 text-[13px]">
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
          className="w-full flex items-center justify-between text-left text-[11px] font-extrabold uppercase tracking-[0.11em] text-stone-900 cursor-pointer py-0.5"
        >
          <span>Número de mascotas</span>
          {openSections.pets ? (
            <ChevronUp className="w-4 h-4 text-stone-500" />
          ) : (
            <ChevronDown className="w-4 h-4 text-stone-500" />
          )}
        </button>

        {openSections.pets && (
          <div className="mt-3 space-y-2.5">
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

      {/* Acordeón 3: TEMA Y ESTILO */}
      <div className="border-t border-[#E8DEC8] pt-3.5">
        <button
          type="button"
          onClick={() => toggleSection("theme")}
          className="w-full flex items-center justify-between text-left text-[11px] font-extrabold uppercase tracking-[0.11em] text-stone-900 cursor-pointer py-0.5"
        >
          <span>Tema y estilo</span>
          {openSections.theme ? (
            <ChevronUp className="w-4 h-4 text-stone-500" />
          ) : (
            <ChevronDown className="w-4 h-4 text-stone-500" />
          )}
        </button>

        {openSections.theme && (
          <div className="mt-3 space-y-2.5">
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
          className="w-full flex items-center justify-between text-left text-[11px] font-extrabold uppercase tracking-[0.11em] text-stone-900 cursor-pointer py-0.5"
        >
          <span>Tipo de producto</span>
          {openSections.productType ? (
            <ChevronUp className="w-4 h-4 text-stone-500" />
          ) : (
            <ChevronDown className="w-4 h-4 text-stone-500" />
          )}
        </button>

        {openSections.productType && (
          <div className="mt-3 space-y-2.5">
            {PRODUCT_KIND_META.map((prod) => {
              const checked = selectedProductKinds.includes(prod.id);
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
                    ({productKindCounts[prod.id]})
                  </span>
                </label>
              );
            })}
          </div>
        )}
      </div>

      {/* Acordeón 5: PROMOCIONES */}
      {hasAnyDiscount && (
        <div className="border-t border-[#E8DEC8] pt-3.5">
          <button
            type="button"
            onClick={() => toggleSection("promos")}
            className="w-full flex items-center justify-between text-left text-[11px] font-extrabold uppercase tracking-[0.11em] text-stone-900 cursor-pointer py-0.5"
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

  return (
    <main className="flex-1 w-full min-w-0">
      <Suspense fallback={null}>
        <CatalogUrlParamsSync onSync={handleUrlSync} />
      </Suspense>

      {/* ================================================================ */}
      {/* 1. HERO EDITORIAL COMPACTO + SELECTOR CIRCULAR FRAME & TAIL      */}
      {/* ================================================================ */}
      <section className="bg-[#174B3D] text-white">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-8 text-center space-y-1.5 sm:space-y-2">
          <h1 className="font-serif text-[22px] sm:text-4xl lg:text-[42px] font-bold tracking-tight text-white leading-tight">
            {pageTitle}
          </h1>
          <p className="text-[11.5px] sm:text-sm text-white/85 leading-snug sm:leading-relaxed max-w-2xl mx-auto line-clamp-2 sm:line-clamp-none">
            Elige el estilo que más le va: 1 mascota, 2 mascotas (Dúo), Retrato
            a Lápiz o Fotolienzo. Vista previa gratis en ~15 seg.
          </p>
        </div>
      </section>

      <HomeAudienceCategoryStrip
        compact
        title="¿Quién sale en el cuadro?"
        activeId={
          selectedCollection === "bestsellers" &&
          selectedProductKinds.length === 0
            ? "bestsellers"
            : selectedProductKinds.length === 1
              ? selectedProductKinds[0]
              : activeFilterCount === 0
                ? "all"
                : null
        }
        onSelect={(id) => {
          if (id === "all") {
            selectFeaturedCollection({ type: "all" });
          } else if (id === "bestsellers") {
            selectFeaturedCollection({
              type: "collection",
              value: "bestsellers",
            });
          } else if (
            id === "cuadros_personalizados" ||
            id === "cuadros_duo" ||
            id === "retrato_lapiz" ||
            id === "fotolienzo"
          ) {
            selectFeaturedCollection({ type: "kind", value: id });
          }
        }}
        items={[
          {
            id: "all",
            label: "Todos",
            imageSrc: "/images/characters/duo/duo-dinastia-inca.webp",
            imageAlt: "Ver todos los diseños de Apolena",
          },
          {
            id: "bestsellers",
            label: "Más vendidos",
            imageSrc: "/images/services/estilos-personalizados.jpg",
            imageAlt: "Los más vendidos de Apolena",
            badge: "Top",
          },
          {
            id: "cuadros_personalizados",
            label: "1 Mascota",
            imageSrc: "/images/quienes-somos/perro-policia.jpg",
            imageAlt: "Estilos personalizados para 1 mascota",
          },
          {
            id: "cuadros_duo",
            label: "2 Mascotas",
            imageSrc: "/images/services/cuadros-duo.webp",
            imageAlt: "Cuadros Dúo para 2 mascotas juntas",
            badge: "Dúo",
          },
          {
            id: "retrato_lapiz",
            label: "Lápiz / Fine Art",
            imageSrc: "/images/services/retrato-a-lapiz.webp",
            imageAlt: "Retrato a Lápiz grafito Fine Art",
          },
          {
            id: "fotolienzo",
            label: "Fotolienzo",
            imageSrc: "/images/services/fotolienzo.jpg",
            imageAlt: "Fotolienzo con tu foto original",
          },
        ]}
      />

      {/* ================================================================ */}
      {/* 2. CATÁLOGO CON SIDEBAR DE FILTROS + GRILLA 4 COLS CUADRADA 1:1  */}
      {/* ================================================================ */}
      <section className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-8">
        <div className="flex flex-col lg:flex-row items-start gap-6 lg:gap-9 min-w-0">
          {/* SIDEBAR IZQUIERDO DESKTOP (colapsable con "Filtrar por") */}
          {isDesktopSidebarOpen && (
            <aside className="hidden lg:block w-[248px] shrink-0 sticky top-28 self-start">
              {renderSidebarFiltersContent()}
            </aside>
          )}

          {/* COLUMNA PRINCIPAL DE RESULTADOS */}
          <div className="flex-1 min-w-0 w-full space-y-3.5 sm:space-y-5">
            {/* Barra Superior Mobile-First: 1 fila compacta en móvil (Filtrar + Ordenar + Lupa) */}
            <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-2.5 sm:gap-3">
              <div className="flex items-center gap-2 sm:gap-2.5 w-full sm:w-auto">
                {/* Botón Filtrar por */}
                <button
                  type="button"
                  onClick={() => {
                    if (window.innerWidth < 1024) {
                      setIsMobileFilterOpen(true);
                    } else {
                      setIsDesktopSidebarOpen((prev) => !prev);
                    }
                  }}
                  className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 sm:gap-2 h-10 sm:h-9 px-3.5 sm:px-4 rounded-full bg-[#9B1C24] hover:bg-[#7F161D] text-white text-xs font-bold shadow-xs transition-all cursor-pointer active:scale-95"
                >
                  <span>Filtrar</span>
                  <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                  {activeFilterCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full bg-white text-[#9B1C24] text-[10px] font-extrabold leading-none">
                      {activeFilterCount}
                    </span>
                  )}
                </button>

                {/* Botón Ordenar por (Bottom Sheet en móvil · Dropdown en desktop) */}
                <div
                  className="relative flex-1 sm:flex-none"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    onClick={() => setIsSortMenuOpen((prev) => !prev)}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 h-10 sm:h-9 px-3.5 sm:px-4 rounded-full bg-white hover:bg-[#FAF0E4] border border-[#D9C7AE] text-stone-800 text-xs font-bold transition-colors cursor-pointer active:scale-95"
                  >
                    <span className="truncate">
                      <span className="sm:hidden">{currentSortLabel}</span>
                      <span className="hidden sm:inline">
                        Ordenar por: {currentSortLabel}
                      </span>
                    </span>
                    <ChevronDown className="w-3.5 h-3.5 text-stone-500 shrink-0" />
                  </button>

                  {/* Dropdown Desktop (sm+) */}
                  {isSortMenuOpen && (
                    <div className="hidden sm:block absolute left-0 top-full mt-2 w-56 rounded-2xl bg-white border border-[#E6D7BE] shadow-xl py-1.5 z-30">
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
                            className={`w-full px-3.5 py-2 text-left text-xs flex items-center justify-between transition-colors cursor-pointer ${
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

                {/* Botón lupa compacto en móvil (despliega buscador sin quitar altura inicial) */}
                <button
                  type="button"
                  onClick={() => {
                    setIsMobileSearchOpen((prev) => {
                      const next = !prev;
                      if (next) {
                        window.setTimeout(
                          () => mobileSearchInputRef.current?.focus(),
                          40,
                        );
                      }
                      return next;
                    });
                  }}
                  aria-label="Buscar en resultados"
                  aria-expanded={isMobileSearchOpen}
                  className={`sm:hidden shrink-0 w-10 h-10 rounded-full border flex items-center justify-center transition-colors cursor-pointer active:scale-95 ${
                    isMobileSearchOpen || searchText.trim()
                      ? "bg-[#174B3D] text-white border-[#174B3D]"
                      : "bg-white text-stone-700 border-[#D9C7AE]"
                  }`}
                >
                  <Search className="w-4 h-4" />
                </button>

                {/* Buscador inline siempre visible en desktop/tablet (sm+) */}
                <div className="hidden sm:block relative w-56 md:w-64">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-stone-400" />
                  <input
                    type="text"
                    inputMode="search"
                    value={searchText}
                    onChange={(e) => setSearchText(e.target.value)}
                    placeholder="Buscar estilo o producto..."
                    className="w-full h-9 pl-9 pr-8 rounded-full bg-white border border-[#D9C7AE] focus:border-[#174B3D] text-xs text-stone-800 placeholder:text-stone-400 focus:outline-none"
                  />
                  {searchText && (
                    <button
                      type="button"
                      onClick={() => setSearchText("")}
                      aria-label="Limpiar búsqueda"
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Contador de resultados (desktop derecha; en móvil solo si no choca) */}
              <span className="hidden sm:inline text-xs sm:text-sm font-semibold text-stone-500 tabular-nums shrink-0">
                {filteredItems.length}{" "}
                {filteredItems.length === 1 ? "resultado" : "resultados"}
              </span>
            </div>

            {/* Buscador desplegable en móvil (16px para evitar auto-zoom en iOS Safari) */}
            {(isMobileSearchOpen || searchText.trim().length > 0) && (
              <div className="sm:hidden relative">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-stone-400" />
                <input
                  ref={mobileSearchInputRef}
                  type="text"
                  inputMode="search"
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  placeholder="Buscar estilo, mascota o formato..."
                  className="w-full h-11 pl-10 pr-10 rounded-full bg-white border border-[#174B3D]/40 focus:border-[#174B3D] text-base text-stone-800 placeholder:text-stone-400 focus:outline-none shadow-2xs"
                />
                {searchText && (
                  <button
                    type="button"
                    onClick={() => setSearchText("")}
                    aria-label="Limpiar búsqueda"
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            )}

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

            {/* Resumen móvil compacto (conteo + chips activos removibles) */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="sm:hidden text-[11.5px] font-semibold text-stone-500 tabular-nums">
                {filteredItems.length}{" "}
                {filteredItems.length === 1 ? "resultado" : "resultados"}
              </span>

              {activeFilterCount > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 w-full sm:w-auto">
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
            </div>

            {/* GRILLA PROGRESIVA DE RESULTADOS (1:1 cuadrado, escalable a 500+ ítems) */}
            {visibleItems.length > 0 ? (
              <>
                <div
                  className={`grid grid-cols-2 md:grid-cols-3 ${
                    isDesktopSidebarOpen ? "xl:grid-cols-4" : "lg:grid-cols-4"
                  } gap-x-3.5 gap-y-6 sm:gap-x-5 sm:gap-y-8`}
                >
                  {visibleItems.map((item, idx) => (
                    <CatalogProductCard
                      key={item.id}
                      item={item}
                      priority={idx < 4}
                      deferPaint={idx >= 4}
                    />
                  ))}
                </div>

                {/* Sentinel de carga progresiva + Botón manual accesible */}
                {remainingCount > 0 && (
                  <div
                    ref={loadMoreSentinelRef}
                    className="pt-4 sm:pt-6 flex flex-col items-center gap-2.5 text-center"
                  >
                    <p className="text-[11.5px] font-medium text-stone-500 tabular-nums">
                      Mostrando {visibleItems.length} de {filteredItems.length}{" "}
                      resultados
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        setVisibleCount((prev) =>
                          Math.min(filteredItems.length, prev + LOAD_MORE_STEP),
                        )
                      }
                      className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-white hover:bg-[#FAF0E4] border border-[#D9C7AE] text-[#174B3D] text-xs font-bold shadow-2xs transition-all cursor-pointer active:scale-95"
                    >
                      <span>Cargar más ({remainingCount} restantes)</span>
                      <ChevronDown className="w-4 h-4 text-[#c6a26c]" />
                    </button>
                  </div>
                )}
              </>
            ) : (
              <div className="rounded-3xl bg-white border border-[#E8DEC8] p-8 sm:p-10 text-center space-y-3.5 shadow-2xs">
                <div className="w-12 h-12 rounded-2xl bg-[#FAF0E4] text-[#174B3D] flex items-center justify-center mx-auto">
                  <Sparkles className="w-5 h-5 text-[#c6a26c]" />
                </div>
                <div className="space-y-1">
                  <p className="font-serif text-lg font-bold text-[#174B3D]">
                    No encontramos resultados con esos filtros
                  </p>
                  <p className="text-xs text-stone-500 max-w-md mx-auto">
                    Prueba quitar alguno de los filtros activos o explorar todo
                    el catálogo de Apolena.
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
      {/* 3. SELLO DE CALIDAD APOLENA + ASISTENCIA WHATSAPP (cv-auto)      */}
      {/* ================================================================ */}
      <section className="cv-auto max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pb-12 sm:pb-20 pt-2 sm:pt-4">
        <div className="rounded-3xl sm:rounded-[28px] bg-[#174B3D] text-white p-5 sm:p-10 shadow-card overflow-hidden relative">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-center">
            <div className="lg:col-span-5 space-y-2.5 sm:space-y-3">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-[#f4dcab] text-[11px] font-bold">
                <Star className="w-3.5 h-3.5 fill-[#f4dcab]" />
                <span>5.0 en Google · +100 clientes felices</span>
              </div>
              <h2 className="font-serif text-xl sm:text-3xl font-bold leading-tight">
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

            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-3.5">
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
                  desc: "Paga online con tarjeta o Yape vía Culqi, o coordina Plin/transferencia por WhatsApp.",
                },
              ].map((pillar) => {
                const PIcon = pillar.icon;
                return (
                  <div
                    key={pillar.title}
                    className="rounded-2xl bg-white/10 border border-white/15 p-3.5 sm:p-4 space-y-1.5 backdrop-blur-xs"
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

      {/* PILL FLOTANTE MÓVIL: acceso rápido a Filtros y volver arriba tras scroll profundo */}
      {showFloatingFilterJump && !hasMobileOverlayOpen && (
        <div className="lg:hidden fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2 z-30 flex items-center gap-1.5 bg-[#174B3D]/95 backdrop-blur-md text-white p-1.5 rounded-full shadow-[0_12px_30px_rgba(0,0,0,0.28)] border border-[#e6c88e]/45">
          <button
            type="button"
            onClick={() => setIsMobileFilterOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#9B1C24] text-white text-xs font-bold cursor-pointer active:scale-95"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Filtros</span>
            {activeFilterCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-white text-[#9B1C24] text-[10px] font-extrabold leading-none">
                {activeFilterCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
            aria-label="Volver arriba"
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-[#f4dcab] flex items-center justify-center cursor-pointer active:scale-95"
          >
            <ArrowUp className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* BOTTOM SHEET DE ORDENAMIENTO EN MÓVIL (< sm) */}
      {isSortMenuOpen && (
        <div
          className="fixed inset-0 z-50 sm:hidden flex items-end"
          role="dialog"
          aria-modal="true"
          aria-label="Ordenar resultados"
          onClick={() => setIsSortMenuOpen(false)}
        >
          <div className="fixed inset-0 bg-stone-950/60 backdrop-blur-xs" />
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative z-10 w-full bg-[#FFFBF2] rounded-t-3xl border-t border-[#E8DEC8] shadow-2xl animate-in slide-in-from-bottom duration-200 pb-[max(1rem,env(safe-area-inset-bottom))]"
          >
            <div className="w-10 h-1 rounded-full bg-stone-300 mx-auto mt-2.5 mb-1" />
            <div className="px-5 py-3 border-b border-[#E8DEC8] flex items-center justify-between">
              <span className="font-serif text-base font-bold text-[#174B3D]">
                Ordenar resultados
              </span>
              <button
                type="button"
                onClick={() => setIsSortMenuOpen(false)}
                aria-label="Cerrar"
                className="w-8 h-8 rounded-full bg-[#FAF0E4] text-stone-700 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="px-3 py-2 space-y-1">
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
                    className={`w-full px-4 py-3.5 rounded-2xl text-left text-sm flex items-center justify-between transition-colors cursor-pointer ${
                      active
                        ? "bg-[#174B3D]/10 font-bold text-[#174B3D]"
                        : "text-stone-700 active:bg-[#FAF0E4]"
                    }`}
                  >
                    <span>{opt.label}</span>
                    {active && <Check className="w-4 h-4 text-[#174B3D]" />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* DRAWER DE FILTROS MÓVIL (< lg) */}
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
    </main>
  );
}
