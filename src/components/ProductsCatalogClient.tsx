"use client";

import React, {
  Suspense,
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import {
  MinimalShelfPortraitCard,
  resolveEngagementSlug,
} from "@/components/HomeEditorialShelves";
import {
  AudienceCategoryCarouselTrack,
  type AudienceCircleItem,
} from "@/components/HomeAudienceCategoryStrip";
import { StorefrontPromoBar } from "@/components/StorefrontPromoBar";
import { useCharacterEngagement } from "@/hooks/useCharacterEngagement";
import {
  SESSION_PHOTO_CHANGE_EVENT,
  loadSessionStudioPhoto,
} from "@/lib/studio-photo-cache";
import {
  filterAndSortCatalogItems,
  type CatalogCollectionPreset,
  type HomeUnifiedCatalogItem,
} from "@/lib/home-catalog-mix";
import {
  PORTRAIT_AUDIENCE_NAV_ITEMS,
  type AudienceCategoryId,
} from "@/lib/studio-templates";
import { buildCatalogCategoryHref } from "@/lib/catalog-routes";
import type { CatalogThemeFacet } from "@/lib/products-catalog-loader";

export type { CatalogThemeFacet };

interface ProductsCatalogClientProps {
  initialItems: HomeUnifiedCatalogItem[];
  themeFacets: CatalogThemeFacet[];
  hasAnyDiscount: boolean;
  audienceItems?: AudienceCircleItem[];
  subcategoriesByParent?: Record<string, Array<{ id: string; name: string }>>;
  fallbackDiscountText?: string | null;
  promoBannerText?: string | null;
  initialCollection?: CatalogCollectionPreset;
  initialAudience?: string | null;
  initialSubcategory?: string | null;
  initialCategory?: string | null;
}

const INITIAL_BATCH_SIZE = 16;
const LOAD_MORE_STEP = 16;

interface ParsedQueryFallback {
  query: string;
  collection: CatalogCollectionPreset | null;
  category: string | null;
  audience: string | null;
  subcategory: string | null;
}

function CatalogQueryFallbackSync({
  onSync,
}: {
  onSync: (parsed: ParsedQueryFallback) => void;
}) {
  const searchParams = useSearchParams();
  const serialized = searchParams.toString();

  useEffect(() => {
    if (!serialized) return;
    const params = new URLSearchParams(serialized);
    const col = params.get("collection");
    onSync({
      query: params.get("q") || "",
      collection:
        col === "bestsellers" || col === "new" ? col : null,
      category: params.get("category")?.trim() || null,
      audience: params.get("audience")?.trim() || null,
      subcategory: params.get("subcategory")?.trim() || null,
    });
  }, [serialized, onSync]);

  return null;
}

export default function ProductsCatalogClient({
  initialItems,
  themeFacets,
  audienceItems,
  subcategoriesByParent = {},
  fallbackDiscountText = null,
  promoBannerText = null,
  initialCollection = "all",
  initialAudience = null,
  initialSubcategory = null,
  initialCategory = null,
}: ProductsCatalogClientProps) {
  const { getCounts, isLiked, toggleLike } = useCharacterEngagement();
  const [hasSessionPhoto, setHasSessionPhoto] = useState(false);

  useEffect(() => {
    const sync = () => {
      setHasSessionPhoto(Boolean(loadSessionStudioPhoto("primary")?.dataUrl));
    };
    sync();
    window.addEventListener(SESSION_PHOTO_CHANGE_EVENT, sync);
    return () => window.removeEventListener(SESSION_PHOTO_CHANGE_EVENT, sync);
  }, []);

  const [searchText, setSearchText] = useState("");
  const deferredSearch = useDeferredValue(searchText);
  const [selectedCollection, setSelectedCollection] =
    useState<CatalogCollectionPreset>(initialCollection);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(
    initialCategory,
  );
  const [selectedAudience, setSelectedAudience] = useState<string | null>(
    initialAudience,
  );
  const [selectedSubcategory, setSelectedSubcategory] = useState<string | null>(
    initialSubcategory,
  );

  const [visibleCount, setVisibleCount] = useState(INITIAL_BATCH_SIZE);
  const loadMoreSentinelRef = useRef<HTMLDivElement | null>(null);
  const isFirstRenderRef = useRef(true);

  const handleQueryFallback = useCallback((parsed: ParsedQueryFallback) => {
    if (parsed.query) setSearchText(parsed.query);
    if (parsed.collection) setSelectedCollection(parsed.collection);
    if (parsed.category) setSelectedCategory(parsed.category);
    if (parsed.audience) setSelectedAudience(parsed.audience);
    if (parsed.subcategory) setSelectedSubcategory(parsed.subcategory);
  }, []);

  // Sincroniza la URL limpia estilo Frame & Tail (/products/hombre-y-mascota/hombre-y-gato)
  useEffect(() => {
    if (isFirstRenderRef.current) {
      isFirstRenderRef.current = false;
      return;
    }
    if (typeof window === "undefined") return;

    let nextPath = "/productos";
    if (selectedAudience) {
      nextPath = buildCatalogCategoryHref(
        selectedAudience,
        selectedSubcategory,
      );
    } else if (selectedCollection === "bestsellers") {
      nextPath = "/productos/mas-vendidos";
    } else if (selectedCollection === "new") {
      nextPath = "/productos/recien-anadido";
    } else if (selectedCategory) {
      nextPath = `/productos/coleccion/${encodeURIComponent(selectedCategory.toLowerCase())}`;
    }

    const params = new URLSearchParams();
    if (deferredSearch.trim()) params.set("q", deferredSearch.trim());
    if (selectedAudience && selectedCategory) {
      params.set("category", selectedCategory);
    }
    const qs = params.toString();
    const nextUrl = qs ? `${nextPath}?${qs}` : nextPath;

    if (nextUrl !== `${window.location.pathname}${window.location.search}`) {
      window.history.replaceState(window.history.state, "", nextUrl);
    }
  }, [
    deferredSearch,
    selectedCollection,
    selectedCategory,
    selectedAudience,
    selectedSubcategory,
  ]);

  const filteredItems = useMemo(
    () =>
      filterAndSortCatalogItems(initialItems, {
        query: deferredSearch,
        collection: selectedCollection,
        categories: selectedCategory ? [selectedCategory] : [],
        audiences: selectedAudience
          ? [selectedAudience as AudienceCategoryId]
          : [],
        subcategory: selectedSubcategory,
        onlyDiscounted: false,
        sortBy: "featured",
      }),
    [
      initialItems,
      deferredSearch,
      selectedCollection,
      selectedCategory,
      selectedAudience,
      selectedSubcategory,
    ],
  );

  useEffect(() => {
    setVisibleCount(INITIAL_BATCH_SIZE);
  }, [
    deferredSearch,
    selectedCollection,
    selectedCategory,
    selectedAudience,
    selectedSubcategory,
  ]);

  const visibleItems = useMemo(
    () => filteredItems.slice(0, visibleCount),
    [filteredItems, visibleCount],
  );
  const remainingCount = Math.max(0, filteredItems.length - visibleItems.length);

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

  const resolvedCircles = useMemo<AudienceCircleItem[]>(
    () =>
      audienceItems && audienceItems.length > 0
        ? audienceItems
        : PORTRAIT_AUDIENCE_NAV_ITEMS.map((item) => ({
            id: item.id,
            label: item.label,
            imageSrc: item.imageSrc,
            imageAlt: item.imageAlt,
            imagePosition: item.imagePosition,
          })),
    [audienceItems],
  );

  const activeCircleId = selectedAudience
    ? selectedAudience
    : selectedCollection === "bestsellers"
      ? "bestsellers"
      : null;

  const activeSubcategories = selectedAudience
    ? subcategoriesByParent[selectedAudience] || []
    : [];

  const isSinglePetFamilySelected =
    selectedAudience === "dogs" ||
    selectedAudience === "cats" ||
    selectedAudience === "other_pets";

  const singlePetSiblingPills = useMemo(() => {
    const ids = ["dogs", "cats", "other_pets"] as const;
    const defaultLabels: Record<(typeof ids)[number], string> = {
      dogs: "Perros",
      cats: "Gatos",
      other_pets: "Otras mascotas",
    };
    return ids.map((id) => ({
      id,
      name:
        resolvedCircles.find((c) => c.id === id)?.label || defaultLabels[id],
    }));
  }, [resolvedCircles]);

  const handleSelectCircle = (id: string) => {
    if (id === "bestsellers") {
      setSelectedAudience(null);
      setSelectedSubcategory(null);
      setSelectedCategory(null);
      setSelectedCollection((prev) =>
        prev === "bestsellers" ? "all" : "bestsellers",
      );
      return;
    }
    setSelectedCollection("all");
    setSelectedSubcategory(null);
    setSelectedAudience((prev) => (prev === id ? null : id));
  };

  const resetAllFilters = () => {
    setSearchText("");
    setSelectedCollection("all");
    setSelectedCategory(null);
    setSelectedAudience(null);
    setSelectedSubcategory(null);
  };

  return (
    <main className="flex-1 bg-[#F6F8F7] text-[#111816]">
      <Suspense fallback={null}>
        <CatalogQueryFallbackSync onSync={handleQueryFallback} />
      </Suspense>

      {/* Franja promocional superior compartida */}
      {promoBannerText && (() => {
        const [promoTitle, ...rest] = promoBannerText.split("·");
        return (
          <StorefrontPromoBar
            title={promoTitle.trim()}
            subtitle={rest.join("·").trim() || null}
            href={null}
          />
        );
      })()}

      {/* Cabecera blanca minimalista: ← + "¿Quién sale en tu cuadro?" + Círculos + Subcategorías */}
      <section className="bg-white border-b border-[#E6ECE9] pt-6 sm:pt-9 pb-6 sm:pb-8">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 space-y-6 sm:space-y-8">
          <div className="relative flex items-center justify-center">
            <Link
              href="/"
              aria-label="Volver al inicio"
              className="absolute left-0 w-9 h-9 rounded-full border border-[#E6ECE9] hover:border-[#111816] text-[#111816] inline-flex items-center justify-center transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </Link>
            <h1 className="font-serif text-[24px] sm:text-4xl font-bold text-[#111816] tracking-tight text-center px-12 leading-tight">
              ¿Quién sale en{" "}
              <span className="text-primary">tu cuadro</span>?
            </h1>
          </div>

          {/* Carrusel infinito circular (Los más vendidos + Categorías) */}
          <AudienceCategoryCarouselTrack
            items={resolvedCircles}
            activeId={activeCircleId}
            onSelect={handleSelectCircle}
            size="md"
            fadeFromClass="from-white"
            activeRingStyle="dark"
          />

          {/* Subcategorías contextuales (o selector rápido Todos / Perros / Gatos / Otras mascotas) */}
          {activeSubcategories.length > 0 ? (
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => setSelectedSubcategory(null)}
                className={`px-4 py-1.5 rounded-full text-xs sm:text-[13px] font-semibold transition-all cursor-pointer border ${
                  !selectedSubcategory
                    ? "bg-[#111816] text-white border-[#111816]"
                    : "bg-white text-[#111816] border-[#D8E1DC] hover:border-[#111816]"
                }`}
              >
                Todos
              </button>
              {activeSubcategories.map((sub) => {
                const isSubSelected = selectedSubcategory === sub.id;
                return (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() =>
                      setSelectedSubcategory((prev) =>
                        prev === sub.id ? null : sub.id,
                      )
                    }
                    className={`px-4 py-1.5 rounded-full text-xs sm:text-[13px] font-semibold transition-all cursor-pointer border ${
                      isSubSelected
                        ? "bg-[#111816] text-white border-[#111816]"
                        : "bg-white text-[#111816] border-[#D8E1DC] hover:border-[#111816]"
                    }`}
                  >
                    {sub.name}
                  </button>
                );
              })}
            </div>
          ) : isSinglePetFamilySelected ? (
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setSelectedAudience(null);
                  setSelectedSubcategory(null);
                }}
                className="px-4 py-1.5 rounded-full text-xs sm:text-[13px] font-semibold transition-all cursor-pointer border bg-white text-[#111816] border-[#D8E1DC] hover:border-[#111816]"
              >
                Todos
              </button>
              {singlePetSiblingPills.map((pill) => {
                const isPillSelected = selectedAudience === pill.id;
                return (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => {
                      setSelectedCollection("all");
                      setSelectedSubcategory(null);
                      setSelectedAudience(pill.id);
                    }}
                    className={`px-4 py-1.5 rounded-full text-xs sm:text-[13px] font-semibold transition-all cursor-pointer border ${
                      isPillSelected
                        ? "bg-[#111816] text-white border-[#111816]"
                        : "bg-white text-[#111816] border-[#D8E1DC] hover:border-[#111816]"
                    }`}
                  >
                    {pill.name}
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>
      </section>

      {/* Galería limpia sobre fondo claro (#F6F8F7) */}
      <section className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pt-7 sm:pt-10 pb-16 sm:pb-20">
        {/* Grilla de 4 columnas */}
        {visibleItems.length === 0 ? (
          <div className="py-16 text-center space-y-4 rounded-2xl bg-white border border-[#E6ECE9]">
            <p className="font-serif text-xl font-bold text-[#111816]">
              Aún no hay diseños en esta selección
            </p>
            <p className="text-xs sm:text-sm text-stone-500">
              Explora otra categoría o mira todos los diseños disponibles.
            </p>
            <button
              type="button"
              onClick={resetAllFilters}
              className="inline-flex items-center px-6 py-2.5 rounded-full bg-[#111816] hover:bg-primary text-white text-xs sm:text-sm font-bold transition-colors cursor-pointer"
            >
              Ver todos los diseños
            </button>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-4 gap-y-7 sm:gap-x-6 sm:gap-y-8">
              {visibleItems.map((item, idx) => {
                const slug = resolveEngagementSlug(item.id);
                const { likes } = getCounts(slug);
                return (
                  <MinimalShelfPortraitCard
                    key={item.id}
                    item={item}
                    priority={idx < 8}
                    deferPaint={idx >= 8}
                    hasSessionPhoto={hasSessionPhoto}
                    fallbackDiscountText={fallbackDiscountText}
                    likesCount={likes}
                    liked={isLiked(slug)}
                    onToggleLike={() => void toggleLike(slug)}
                  />
                );
              })}
            </div>

            {remainingCount > 0 && (
              <div
                ref={loadMoreSentinelRef}
                className="pt-4 flex justify-center"
              >
                <button
                  type="button"
                  onClick={() =>
                    setVisibleCount((prev) =>
                      Math.min(filteredItems.length, prev + LOAD_MORE_STEP),
                    )
                  }
                  className="px-7 py-3 rounded-full bg-[#111816] hover:bg-primary text-white text-xs sm:text-sm font-bold transition-colors cursor-pointer"
                >
                  Cargar más ({remainingCount} restantes)
                </button>
              </div>
            )}
          </>
        )}
      </section>
    </main>
  );
}
