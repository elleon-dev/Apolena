"use client";

import React, { useMemo, useState, useEffect } from "react";
import Link from "next/link";
import {
  Sparkles,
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
import { GalleryPortraitCard } from "@/components/GalleryPortraitCard";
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
  ctaHref = "/products",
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
}: StyleSelectionSectionProps) {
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

    if (ENABLE_HOLIDAY_THEME) {
      const holidayIdx = withCounts.findIndex((t) => t.isHoliday);
      if (holidayIdx > 1) {
        const [holidayTab] = withCounts.splice(holidayIdx, 1);
        withCounts.splice(1, 0, holidayTab);
      }
    }

    return withCounts;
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
      className={`relative py-10 sm:py-16 lg:py-20 text-[#141414] overflow-x-clip scroll-mt-20 ${
        isHolidayVariant
          ? "bg-gradient-to-b from-[#FAF3E6] via-[#FFFBF2] to-[#FFFBF2] border-b border-[#E8DEC8]/70"
          : "bg-[#FFFBF2]"
      }`}
    >
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8">
        {/* Cabecera de Sección */}
        <div className="text-left sm:text-center max-w-2xl sm:mx-auto mb-5 sm:mb-8">
          <div
            className={`inline-flex items-center gap-1.5 sm:gap-2 px-3 py-1 rounded-full text-[10px] sm:text-xs font-bold tracking-wider uppercase mb-2 sm:mb-3 ${
              isHolidayVariant
                ? "bg-[#9B1C24] text-[#FFFBF2] border border-[#e2c287]/70 shadow-xs"
                : ENABLE_HOLIDAY_THEME
                  ? "bg-gradient-to-r from-[#174B3D]/10 via-[#c6a26c]/20 to-[#174B3D]/10 border border-[#c6a26c]/55 text-[#174B3D] shadow-xs"
                  : "bg-[#174B3D]/8 text-[#174B3D]"
            }`}
          >
            {isHolidayVariant ? (
              <Gift className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#f0d59c]" />
            ) : (
              <Sparkles className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#c6a26c]" />
            )}
            <span>{kickerText || "Colecciones Exclusivas"}</span>
          </div>

          <h2 className="font-serif text-[26px] sm:text-4xl lg:text-5xl font-bold text-[#174B3D] tracking-tight leading-[1.12]">
            {titlePrefix || titleHighlight ? (
              <>
                {titlePrefix}{" "}
                {titleHighlight && (
                  <span className="text-[#9B1C24]">{titleHighlight}</span>
                )}
              </>
            ) : ENABLE_HOLIDAY_THEME ? (
              <>
                Elige su{" "}
                <span className="text-[#9B1C24]">retrato favorito</span>
              </>
            ) : (
              "Encuentra su estilo"
            )}
          </h2>

          <p className="mt-1.5 sm:mt-2.5 text-stone-600 text-[13px] sm:text-base font-normal leading-snug sm:leading-relaxed">
            {subtitleText ||
              "Estilos personalizados, Cuadros Dúo, Retrato a Lápiz y Fotolienzo. Toca tu favorito y mira la vista previa gratis en segundos."}
          </p>

          <div className="mt-2.5 inline-flex flex-wrap items-baseline gap-1.5 text-xs sm:text-sm font-semibold text-stone-700">
            <span>Cuadros desde</span>
            {hasDiscount && originalFromPricePen ? (
              <>
                <span className="line-through text-stone-400 tabular-nums">
                  S/ {formatPenShort(originalFromPricePen)}
                </span>
                <strong className="text-[#DC2626] font-extrabold tabular-nums">
                  S/ {formatPenShort(fromPricePen)}
                </strong>
              </>
            ) : (
              <strong className="text-[#174B3D] font-extrabold tabular-nums">
                S/ {formatPenShort(fromPricePen)}
              </strong>
            )}
            <span className="text-stone-400">·</span>
            <span className="text-[#174B3D]">Delivery incluido Lima</span>
          </div>
        </div>

        {/* Barra de Filtros de Productos y Categorías estilo Chips */}
        {filterTabs.length > 1 && (
          <div className="mb-6 sm:mb-8">
            <HorizontalScrollStrip
              role="tablist"
              ariaLabel="Filtrar productos y estilos por categoría"
              wrapOnDesktop
              fadeFromClass="from-[#FFFBF2]"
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
                          ? "bg-[#9B1C24] text-white border-[#9B1C24] shadow-sm"
                          : "bg-[#174B3D] text-white border-[#174B3D] shadow-sm"
                        : tab.isHoliday && ENABLE_HOLIDAY_THEME
                          ? "bg-[#9B1C24]/8 text-[#9B1C24] border-[#9B1C24]/30 hover:bg-[#9B1C24]/15"
                          : "bg-white text-stone-700 border-[#E8DEC8] hover:border-[#174B3D]/45 hover:text-[#174B3D]"
                    }`}
                  >
                    {tab.isHoliday && ENABLE_HOLIDAY_THEME && (
                      <Gift
                        className={`w-3.5 h-3.5 shrink-0 ${
                          isSelected ? "text-[#f0d59c]" : "text-[#9B1C24]"
                        }`}
                      />
                    )}
                    {tab.isDuo && (
                      <Users
                        className={`w-3.5 h-3.5 shrink-0 ${
                          isSelected ? "text-[#f0d59c]" : "text-[#174B3D]"
                        }`}
                      />
                    )}
                    <span>{tab.label}</span>
                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded-full font-extrabold leading-none ${
                        isSelected
                          ? "bg-white/20 text-white"
                          : tab.isHoliday && ENABLE_HOLIDAY_THEME
                            ? "bg-[#9B1C24]/15 text-[#9B1C24]"
                            : "bg-[#FAF0E4] text-stone-600"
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
                <div className="relative aspect-square w-full bg-[#EFE6D5] rounded-2xl animate-pulse" />
                <div className="space-y-1.5 px-0.5">
                  <div className="h-4 w-3/4 rounded-full bg-[#EFE6D5]" />
                  <div className="h-3 w-1/2 rounded-full bg-[#EFE6D5]/70" />
                  <div className="h-3.5 w-2/5 rounded-full bg-[#EFE6D5]/80" />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-3.5 gap-y-6 sm:gap-x-5 sm:gap-y-8">
            {renderedItems.map((item, idx) => (
              <GalleryPortraitCard
                key={item.id}
                item={item}
                priority={idx < 4}
                deferPaint={idx >= 4}
                hasSessionPhoto={hasSessionPhoto}
                sizes={sharedSizes}
              />
            ))}
          </div>
        )}

        {/* Expansión progresiva + Enlace al Catálogo Completo */}
        <div className="mt-8 sm:mt-10 flex flex-col items-center justify-center gap-4 text-center">
          {hiddenRemainingCount > 0 && (
            <button
              type="button"
              onClick={() => setShowAllInGrid(true)}
              className="inline-flex items-center gap-2 px-7 py-2.5 rounded-full bg-[#174B3D] hover:bg-[#0E2F26] text-white text-xs sm:text-sm font-bold shadow-sm border border-[#e6c88e]/45 transition-all cursor-pointer active:scale-95"
            >
              <span>Ver más ({hiddenRemainingCount} estilos restantes)</span>
              <ChevronDown className="w-4 h-4 text-[#f0d59c]" />
            </button>
          )}

          <div className="flex flex-col sm:flex-row items-center justify-center gap-1.5 sm:gap-3">
            <span className="text-xs font-semibold text-stone-600">
              Vista previa 100% gratis
            </span>
            <span className="hidden sm:inline text-[#c6a26c]">·</span>
            <Link
              href={ctaHref}
              className="inline-flex items-center gap-2 text-xs sm:text-sm font-bold text-[#174B3D] hover:text-[#0E2F26] border-b-2 border-[#c6a26c] pb-0.5 transition-all group"
            >
              <span>{ctaLabel}</span>
              <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1 text-[#c6a26c]" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
