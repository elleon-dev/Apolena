"use client";

import React, { useMemo, useState, useEffect } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Gift,
  ChevronDown,
  Users,
} from "lucide-react";
import type { FamousCharacter } from "@/data/characters";
import {
  buildCharacterFilterTabs,
  inferCharacterCategory,
  resolveCatalogCategories,
} from "@/lib/character-categories";
import { ENABLE_HOLIDAY_THEME } from "@/lib/seasonal-theme";
import {
  MinimalShelfPortraitCard,
  resolveEngagementSlug,
} from "@/components/HomeEditorialShelves";
import { useCharacterEngagement } from "@/hooks/useCharacterEngagement";
import { HorizontalScrollStrip } from "@/components/ui/HorizontalScrollStrip";
import {
  buildCombinedHomeCatalogItems,
  type HomeUnifiedCatalogItem,
} from "@/lib/home-catalog-mix";
import {
  SESSION_PHOTO_CHANGE_EVENT,
  loadSessionStudioPhoto,
} from "@/lib/studio-photo-cache";

interface StyleSelectionSectionProps {
  initialCharacters?: FamousCharacter[];
  initialDuoCharacters?: FamousCharacter[];
  initialCategories?: string[];
  sectionId?: string;
  filterCategory?: string | null;
  hideIfEmpty?: boolean;
  kickerText?: string;
  titlePrefix?: string;
  titleHighlight?: string;
  subtitleText?: string;
  ctaLabel?: string;
  ctaHref?: string;
  showCategoryFilters?: boolean;
  variant?: "default" | "holiday";
  fromPricePen?: number;
  originalFromPricePen?: number | null;
  duoFromPricePen?: number;
  duoOriginalFromPricePen?: number | null;
  pencilFromPricePen?: number;
  pencilOriginalFromPricePen?: number | null;
  fotolienzoFromPricePen?: number;
  fotolienzoOriginalFromPricePen?: number | null;
  combineProducts?: boolean;
  fallbackDiscountText?: string | null;
}

const SKELETON_COUNT = 8;
const INITIAL_VISIBLE_ALL_COUNT = 8;
const TAB_DUO = "Cuadros Dúo (2)";
const TAB_OTHER_FORMATS = "Lápiz y Fotolienzo";

function matchesCategoryFilter(
  char: FamousCharacter,
  filterCategory?: string | null,
): boolean {
  if (!filterCategory) return true;
  const resolved = inferCharacterCategory({
    category: char.category,
    slug: char.id,
    name: char.name,
    universe: char.universe,
  });
  return resolved.toLowerCase() === filterCategory.trim().toLowerCase();
}

function formatPenShort(amount: number): string {
  return Number.isInteger(amount) ? String(amount) : amount.toFixed(2);
}

export default function StyleSelectionSection({
  initialCharacters,
  initialDuoCharacters,
  initialCategories,
  sectionId = "estilos",
  filterCategory = null,
  hideIfEmpty = false,
  kickerText,
  titlePrefix,
  titleHighlight,
  subtitleText,
  ctaLabel = "Ver catálogo completo",
  ctaHref = "/productos",
  showCategoryFilters = true,
  variant = "default",
  fromPricePen = 160,
  originalFromPricePen = null,
  duoFromPricePen = 190,
  duoOriginalFromPricePen = null,
  pencilFromPricePen,
  pencilOriginalFromPricePen = null,
  fotolienzoFromPricePen,
  fotolienzoOriginalFromPricePen = null,
  combineProducts = true,
  fallbackDiscountText = null,
}: StyleSelectionSectionProps) {
  const { getCounts, isLiked, toggleLike } = useCharacterEngagement();
  const initialFiltered =
    initialCharacters && initialCharacters.length > 0
      ? initialCharacters.filter((c) => matchesCategoryFilter(c, filterCategory))
      : [];

  const [characters, setCharacters] =
    useState<FamousCharacter[]>(initialFiltered);
  const [activeTab, setActiveTab] = useState<string>("Todos");
  const [showAllInGrid, setShowAllInGrid] = useState(false);
  const [hasSessionPhoto, setHasSessionPhoto] = useState(false);

  useEffect(() => {
    const sync = () => {
      setHasSessionPhoto(Boolean(loadSessionStudioPhoto("primary")?.dataUrl));
    };
    sync();
    window.addEventListener(SESSION_PHOTO_CHANGE_EVENT, sync);
    return () => window.removeEventListener(SESSION_PHOTO_CHANGE_EVENT, sync);
  }, []);

  // Solo hace fetch como fallback si SSR no envió personajes
  const hasServerInitialCharacters = initialCharacters !== undefined;
  useEffect(() => {
    if (hasServerInitialCharacters) return;
    fetch("/api/templates", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (
          data?.fromDatabase &&
          Array.isArray(data.templates) &&
          data.templates.length > 0
        ) {
          const active = data.templates.filter(
            (c: FamousCharacter) =>
              c.isAvailable !== false &&
              matchesCategoryFilter(c, filterCategory),
          );
          setCharacters(active);
        }
      })
      .catch(() => {});
  }, [filterCategory, hasServerInitialCharacters]);

  const shouldCombine = combineProducts && !filterCategory;

  const { combinedAll, wallArtItems, duoItems, standaloneItems } = useMemo(
    () =>
      buildCombinedHomeCatalogItems({
        wallArtCharacters: characters,
        duoCharacters: shouldCombine ? initialDuoCharacters || [] : [],
        wallArtPrice: {
          fromPricePen,
          originalFromPricePen,
        },
        duoPrice: {
          fromPricePen: duoFromPricePen,
          originalFromPricePen: duoOriginalFromPricePen,
        },
        pencilPrice: {
          fromPricePen: pencilFromPricePen ?? fromPricePen,
          originalFromPricePen:
            pencilFromPricePen !== undefined
              ? pencilOriginalFromPricePen
              : originalFromPricePen,
        },
        fotolienzoPrice: {
          fromPricePen: fotolienzoFromPricePen ?? fromPricePen,
          originalFromPricePen:
            fotolienzoFromPricePen !== undefined
              ? fotolienzoOriginalFromPricePen
              : originalFromPricePen,
        },
        includeStandaloneProducts: shouldCombine,
      }),
    [
      characters,
      initialDuoCharacters,
      shouldCombine,
      fromPricePen,
      originalFromPricePen,
      duoFromPricePen,
      duoOriginalFromPricePen,
      pencilFromPricePen,
      pencilOriginalFromPricePen,
      fotolienzoFromPricePen,
      fotolienzoOriginalFromPricePen,
    ],
  );

  const filterTabs = useMemo(() => {
    if (!showCategoryFilters || filterCategory || combinedAll.length === 0) {
      return [];
    }
    const baseCategories = resolveCatalogCategories(
      initialCategories,
      characters,
    );
    const allTabs = buildCharacterFilterTabs(baseCategories);

    const stylePool = [...wallArtItems, ...duoItems];
    const counts = new Map<string, number>();
    for (const item of stylePool) {
      const key = item.category.toLowerCase();
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }

    const withCounts: Array<{
      label: string;
      count: number;
      isHoliday: boolean;
      isDuo?: boolean;
    }> = [];

    for (const tab of allTabs) {
      if (tab === "Todos") {
        withCounts.push({
          label: "Todos",
          count: combinedAll.length,
          isHoliday: false,
        });
        if (shouldCombine && duoItems.length > 0) {
          withCounts.push({
            label: TAB_DUO,
            count: duoItems.length,
            isHoliday: false,
            isDuo: true,
          });
        }
        if (shouldCombine && standaloneItems.length > 0) {
          withCounts.push({
            label: TAB_OTHER_FORMATS,
            count: standaloneItems.length,
            isHoliday: false,
          });
        }
        continue;
      }
      if (tab === "Tendencias") {
        const trendingCount = Math.min(combinedAll.length, 8);
        if (trendingCount > 0) {
          withCounts.push({
            label: "Tendencias",
            count: trendingCount,
            isHoliday: false,
          });
        }
        continue;
      }
      const cCount = counts.get(tab.toLowerCase()) ?? 0;
      if (cCount > 0) {
        withCounts.push({
          label: tab,
          count: cCount,
          isHoliday: tab.toLowerCase() === "navidad",
        });
      }
    }

    const todosTab = withCounts.find((t) => t.label === "Todos");
    const restTabs = withCounts
      .filter((t) => t.label !== "Todos")
      .sort(
        (a, b) =>
          b.count - a.count || a.label.localeCompare(b.label, "es"),
      );

    if (ENABLE_HOLIDAY_THEME) {
      const holidayIdx = restTabs.findIndex((t) => t.isHoliday);
      if (holidayIdx > 0) {
        const [holidayTab] = restTabs.splice(holidayIdx, 1);
        restTabs.unshift(holidayTab);
      }
    }

    return todosTab ? [todosTab, ...restTabs] : restTabs;
  }, [
    showCategoryFilters,
    filterCategory,
    combinedAll.length,
    characters,
    initialCategories,
    wallArtItems,
    duoItems,
    standaloneItems.length,
    shouldCombine,
  ]);

  const visibleItems = useMemo<HomeUnifiedCatalogItem[]>(() => {
    if (!showCategoryFilters || activeTab === "Todos") {
      return combinedAll;
    }
    if (activeTab === TAB_DUO) {
      return duoItems;
    }
    if (activeTab === TAB_OTHER_FORMATS) {
      return standaloneItems;
    }
    if (activeTab === "Tendencias") {
      return combinedAll.slice(0, 8);
    }
    const target = activeTab.toLowerCase();
    return [...wallArtItems, ...duoItems].filter(
      (item) => item.category.toLowerCase() === target,
    );
  }, [
    showCategoryFilters,
    activeTab,
    combinedAll,
    wallArtItems,
    duoItems,
    standaloneItems,
  ]);

  useEffect(() => {
    setShowAllInGrid(false);
  }, [activeTab]);

  if (hideIfEmpty && combinedAll.length === 0) {
    return null;
  }

  const isHolidayVariant = variant === "holiday";
  const showSkeleton = combinedAll.length === 0;
  const hasDiscount = Boolean(
    originalFromPricePen && originalFromPricePen > fromPricePen,
  );
  const renderedItems =
    activeTab === "Todos" && !showAllInGrid
      ? visibleItems.slice(0, INITIAL_VISIBLE_ALL_COUNT)
      : visibleItems;
  const hiddenRemainingCount = Math.max(
    0,
    visibleItems.length - renderedItems.length,
  );
  const sharedSizes =
    "(min-width: 1024px) 340px, (min-width: 768px) 32vw, 48vw";

  return (
    <section
      id={sectionId}
      className={`relative py-10 sm:py-16 lg:py-20 text-[#111816] overflow-x-clip scroll-mt-20 ${
        isHolidayVariant
          ? "bg-gradient-to-b from-[#FAF3E6] via-white to-white border-b border-[#E6ECE9]/70"
          : "bg-white"
      }`}
    >
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8">
        {/* Cabecera limpia estilo Apolena */}
        <div className="text-center max-w-2xl mx-auto mb-6 sm:mb-8">
          <h2 className="font-serif text-[28px] sm:text-4xl font-bold text-[#111816] tracking-tight leading-tight">
            {titlePrefix || titleHighlight ? (
              <>
                {titlePrefix}
                {titleHighlight && (
                  <>
                    {" "}
                    <span className="text-primary">{titleHighlight}</span>
                  </>
                )}
              </>
            ) : (
              <>
                Explora por <span className="text-primary">estilo y formato</span>
              </>
            )}
          </h2>
        </div>

        {/* Barra de Filtros de Productos y Categorías estilo Chips */}
        {filterTabs.length > 1 && (
          <div className="mb-6 sm:mb-8">
            <HorizontalScrollStrip
              role="tablist"
              ariaLabel="Filtrar productos y estilos por categoría"
              fadeFromClass="from-white"
            >
              {filterTabs.map((tab) => {
                const isSelected = activeTab === tab.label;
                return (
                  <button
                    key={tab.label}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => setActiveTab(tab.label)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs sm:text-[13px] font-bold whitespace-nowrap shrink-0 transition-all cursor-pointer border active:scale-95 ${
                      isSelected
                        ? tab.isHoliday && ENABLE_HOLIDAY_THEME
                          ? "bg-[#E11D48] text-white border-[#E11D48] shadow-sm"
                          : "bg-primary text-white border-primary shadow-sm"
                        : tab.isHoliday && ENABLE_HOLIDAY_THEME
                          ? "bg-[#E11D48]/8 text-[#111816] border-[#E11D48]/30 hover:bg-[#E11D48]/15"
                          : "bg-white text-stone-700 border-[#E6ECE9] hover:border-primary/45 hover:text-primary"
                    }`}
                  >
                    {tab.isHoliday && ENABLE_HOLIDAY_THEME && (
                      <Gift
                        className={`w-3.5 h-3.5 shrink-0 ${
                          isSelected ? "text-[#F5C451]" : "text-[#111816]"
                        }`}
                      />
                    )}
                    {tab.isDuo && (
                      <Users
                        className={`w-3.5 h-3.5 shrink-0 ${
                          isSelected ? "text-[#F5C451]" : "text-primary"
                        }`}
                      />
                    )}
                    <span>{tab.label}</span>
                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded-full font-extrabold leading-none ${
                        isSelected
                          ? "bg-white/20 text-white"
                          : tab.isHoliday && ENABLE_HOLIDAY_THEME
                            ? "bg-[#E11D48]/15 text-[#111816]"
                            : "bg-[#F6F8F7] text-stone-600"
                      }`}
                    >
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </HorizontalScrollStrip>
          </div>
        )}

        {/* Grilla Combinada Enmarcada de Galería (4 cols desktop · 3 cols tablet · 2 cols mobile) */}
        {showSkeleton ? (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-3.5 gap-y-6 sm:gap-x-5 sm:gap-y-8">
            {Array.from({ length: SKELETON_COUNT }).map((_, idx) => (
              <div
                key={`style-skeleton-${idx}`}
                aria-hidden="true"
                className="space-y-3"
              >
                <div className="relative aspect-square w-full bg-[#F2F5F3] rounded-2xl animate-pulse" />
                <div className="space-y-1.5 px-0.5">
                  <div className="h-4 w-3/4 rounded-full bg-[#F2F5F3]" />
                  <div className="h-3 w-1/2 rounded-full bg-[#F2F5F3]/70" />
                  <div className="h-3.5 w-2/5 rounded-full bg-[#F2F5F3]/80" />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-4 gap-y-7 sm:gap-x-6 sm:gap-y-8">
            {renderedItems.map((item, idx) => {
              const slug = resolveEngagementSlug(item.id);
              const { likes } = getCounts(slug);
              return (
                <MinimalShelfPortraitCard
                  key={item.id}
                  item={item}
                  priority={idx < 4}
                  deferPaint={idx >= 4}
                  hasSessionPhoto={hasSessionPhoto}
                  fallbackDiscountText={fallbackDiscountText}
                  likesCount={likes}
                  liked={isLiked(slug)}
                  onToggleLike={() => void toggleLike(slug)}
                  sizes={sharedSizes}
                />
              );
            })}
          </div>
        )}

        {/* Expansión progresiva + Enlace al Catálogo Completo */}
        <div className="mt-8 sm:mt-10 flex flex-col items-center justify-center gap-3.5 text-center">
          {hiddenRemainingCount > 0 ? (
            <button
              type="button"
              onClick={() => setShowAllInGrid(true)}
              className="inline-flex items-center gap-2 px-7 py-3 rounded-full bg-[#111816] hover:bg-primary text-white text-xs sm:text-sm font-bold shadow-xs transition-all cursor-pointer active:scale-95"
            >
              <span>Ver más ({hiddenRemainingCount} estilos restantes)</span>
              <ChevronDown className="w-4 h-4 text-[#F5C451]" />
            </button>
          ) : (
            <Link
              href={ctaHref}
              className="inline-flex items-center justify-center gap-2 px-7 py-3 rounded-full bg-[#111816] hover:bg-primary text-white text-xs sm:text-sm font-bold shadow-xs transition-all"
            >
              <span>{ctaLabel}</span>
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}
