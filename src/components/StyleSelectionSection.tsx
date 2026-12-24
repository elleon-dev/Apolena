"use client";

import React, { useMemo, useState, useEffect, useCallback, useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ChevronLeft,
  ChevronRight,
  Sparkles,
  ArrowRight,
  Gift,
  Flame,
} from "lucide-react";
import type { FamousCharacter } from "@/data/characters";
import {
  buildCharacterFilterTabs,
  inferCharacterCategory,
  resolveCatalogCategories,
} from "@/lib/character-categories";
import { ENABLE_HOLIDAY_THEME } from "@/lib/seasonal-theme";
import { useInfiniteHorizontalTrack } from "@/lib/useInfiniteHorizontalTrack";
import { CharacterHoverGalleryOverlay } from "@/components/CharacterHoverGalleryOverlay";
import { parseCharacterVariantUrls } from "@/lib/character-variants";

interface StyleSelectionSectionProps {
  initialCharacters?: FamousCharacter[];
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
}

const SKELETON_COUNT = 6;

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
  initialCategories,
  sectionId = "estilos",
  filterCategory = null,
  hideIfEmpty = false,
  kickerText,
  titlePrefix,
  titleHighlight,
  subtitleText,
  ctaLabel = "Ver todos los estilos en el Estudio",
  ctaHref = "/products/cuadros-personalizados?step=1",
  showCategoryFilters = true,
  variant = "default",
  fromPricePen = 160,
  originalFromPricePen = null,
}: StyleSelectionSectionProps) {
  const initialFiltered =
    initialCharacters && initialCharacters.length > 0
      ? initialCharacters.filter((c) => matchesCategoryFilter(c, filterCategory))
      : [];

  const [characters, setCharacters] =
    useState<FamousCharacter[]>(initialFiltered);
  const [activeTab, setActiveTab] = useState<string>("Todos");
  const [hoveredCardKey, setHoveredCardKey] = useState<string | null>(null);
  const [selectedCardKey, setSelectedCardKey] = useState<string | null>(null);
  const [centeredCardKey, setCenteredCardKey] = useState<string | null>(null);
  const [slideIndexByCard, setSlideIndexByCard] = useState<
    Record<string, number>
  >({});
  const centerRafRef = useRef<number | null>(null);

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

  const resolvedCategoryMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of characters) {
      map.set(
        c.id,
        inferCharacterCategory({
          category: c.category,
          slug: c.id,
          name: c.name,
          universe: c.universe,
        }),
      );
    }
    return map;
  }, [characters]);

  const filterTabs = useMemo(() => {
    if (!showCategoryFilters || filterCategory || characters.length === 0) {
      return [];
    }
    const baseCategories = resolveCatalogCategories(
      initialCategories,
      characters,
    );
    const allTabs = buildCharacterFilterTabs(baseCategories);

    const counts = new Map<string, number>();
    counts.set("Todos", characters.length);
    for (const c of characters) {
      const cat = resolvedCategoryMap.get(c.id) || "Personajes";
      const key = cat.toLowerCase();
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }

    const withCounts: Array<{ label: string; count: number; isHoliday: boolean }> =
      [];

    for (const tab of allTabs) {
      if (tab === "Todos") {
        withCounts.push({
          label: "Todos",
          count: characters.length,
          isHoliday: false,
        });
        continue;
      }
      if (tab === "Tendencias") {
        const trendingCount = Math.min(characters.length, 8);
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
    characters,
    initialCategories,
    resolvedCategoryMap,
  ]);

  const visibleCharacters = useMemo(() => {
    if (!showCategoryFilters || activeTab === "Todos") {
      return characters;
    }
    if (activeTab === "Tendencias") {
      const explicitTrending = characters.filter(
        (c) =>
          (resolvedCategoryMap.get(c.id) || "").toLowerCase() === "tendencias",
      );
      const topFill = characters.filter(
        (c) => !explicitTrending.some((t) => t.id === c.id),
      );
      return [...explicitTrending, ...topFill].slice(0, 8);
    }
    const target = activeTab.toLowerCase();
    return characters.filter(
      (c) => (resolvedCategoryMap.get(c.id) || "").toLowerCase() === target,
    );
  }, [showCategoryFilters, activeTab, characters, resolvedCategoryMap]);

  const { trackRef, copies, handleInfiniteScroll, scrollByDirection } =
    useInfiniteHorizontalTrack({
      itemCount: visibleCharacters.length,
      resetKey: activeTab,
    });

  const defaultCenterKey =
    visibleCharacters.length > 0
      ? `${copies.length > 1 ? 1 : 0}-${visibleCharacters[0].id}-0`
      : null;

  const syncMobileCenteredCard = useCallback(() => {
    const track = trackRef.current;
    if (!track || track.clientWidth <= 0) return;
    const trackCenter = track.scrollLeft + track.clientWidth / 2;
    let closestKey: string | null = null;
    let closestDist = Infinity;
    const children = track.children;
    for (let i = 0; i < children.length; i++) {
      const el = children[i] as HTMLElement;
      const key = el.dataset.cardKey;
      if (!key) continue;
      const elCenter = el.offsetLeft + el.offsetWidth / 2;
      const dist = Math.abs(elCenter - trackCenter);
      if (dist < closestDist) {
        closestDist = dist;
        closestKey = key;
      }
    }
    if (closestKey) {
      setCenteredCardKey((prev) => (prev === closestKey ? prev : closestKey));
    }
  }, [trackRef]);

  // En mobile (< 640px), centrar el primer estilo de la copia media al montar o cambiar de categoría
  useEffect(() => {
    setSelectedCardKey(null);
    setCenteredCardKey(defaultCenterKey);
    if (typeof window === "undefined" || visibleCharacters.length === 0) return;

    const raf1 = requestAnimationFrame(() => {
      const raf2 = requestAnimationFrame(() => {
        const track = trackRef.current;
        if (!track) return;
        if (window.innerWidth < 640 && defaultCenterKey) {
          const targetEl = track.querySelector<HTMLElement>(
            `[data-card-key="${CSS.escape(defaultCenterKey)}"]`,
          );
          if (targetEl) {
            const targetLeft =
              targetEl.offsetLeft -
              (track.clientWidth - targetEl.offsetWidth) / 2;
            track.scrollLeft = Math.max(0, targetLeft);
          }
        }
        syncMobileCenteredCard();
      });
      centerRafRef.current = raf2;
    });

    return () => {
      cancelAnimationFrame(raf1);
      if (centerRafRef.current !== null) {
        cancelAnimationFrame(centerRafRef.current);
        centerRafRef.current = null;
      }
    };
  }, [
    activeTab,
    visibleCharacters.length,
    defaultCenterKey,
    trackRef,
    syncMobileCenteredCard,
  ]);

  const handleTrackScroll = useCallback(() => {
    handleInfiniteScroll();
    if (centerRafRef.current !== null) {
      cancelAnimationFrame(centerRafRef.current);
    }
    centerRafRef.current = requestAnimationFrame(() => {
      centerRafRef.current = null;
      syncMobileCenteredCard();
    });
  }, [handleInfiniteScroll, syncMobileCenteredCard]);

  const scrollTrackBy = (direction: -1 | 1) => {
    scrollByDirection(direction, 0.72, 260);
  };

  if (hideIfEmpty && characters.length === 0) {
    return null;
  }

  const isHolidayVariant = variant === "holiday";
  const showSkeleton = characters.length === 0;
  const hasDiscount = Boolean(
    originalFromPricePen && originalFromPricePen > fromPricePen,
  );

  return (
    <section
      id={sectionId}
      className={`relative py-10 sm:py-16 lg:py-20 text-[#141414] overflow-hidden scroll-mt-20 ${
        isHolidayVariant
          ? "bg-gradient-to-b from-[#FAF3E6] via-[#FFFBF2] to-[#FFFBF2] border-b border-[#E8DEC8]/70"
          : "bg-[#FFFBF2]"
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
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
                <span className="text-[#9B1C24]">estilo favorito</span>
              </>
            ) : (
              "Encuentra su estilo"
            )}
          </h2>

          <p className="mt-1.5 sm:mt-2.5 text-stone-600 text-[13px] sm:text-base font-normal leading-snug sm:leading-relaxed">
            {subtitleText ||
              "Toca un cuadro para subir la foto de tu mascota y ver su vista previa gratis en segundos."}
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

        {/* Barra de Filtros Horizontal Scrolleable + Flechas Desktop */}
        {filterTabs.length > 1 && (
          <div className="flex items-center justify-between gap-4 mb-4 sm:mb-5">
            <div
              role="tablist"
              aria-label="Filtrar estilos por categoría"
              className="flex items-center gap-2 overflow-x-auto pb-1 -mx-4 px-4 sm:mx-0 sm:px-0 sm:flex-wrap flex-1 no-scrollbar"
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
            </div>

            <div className="hidden sm:flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => scrollTrackBy(-1)}
                disabled={showSkeleton}
                aria-label="Ver estilos anteriores"
                className="w-10 h-10 rounded-full border border-[#D9C7AE] bg-white text-[#174B3D] hover:bg-[#FAF0E4] disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center transition-all shadow-xs cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => scrollTrackBy(1)}
                disabled={showSkeleton}
                aria-label="Ver siguientes estilos"
                className="w-10 h-10 rounded-full border border-[#D9C7AE] bg-white text-[#174B3D] hover:bg-[#FAF0E4] disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center transition-all shadow-xs cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Carrusel Nativo CSS Scroll-Snap (0 KB Swiper JS · 0 CLS al hidratar) */}
        {showSkeleton ? (
          <div className="flex gap-4 sm:gap-5 overflow-hidden pb-6 pt-2">
            {Array.from({ length: SKELETON_COUNT }).map((_, idx) => (
              <div
                key={`style-skeleton-${idx}`}
                aria-hidden="true"
                className="relative flex-none w-[192px] sm:w-[244px] md:w-[264px] lg:w-[276px] pr-3 pb-3"
              >
                <div
                  className="relative aspect-[2/3] w-full bg-[#EFE6D5] rounded-[1px] animate-pulse"
                  style={{
                    boxShadow:
                      "4px 6px 10px -1px rgba(24, 18, 12, 0.22), 10px 14px 22px -4px rgba(24, 18, 12, 0.18)",
                  }}
                />
                <div className="mt-4 flex justify-center">
                  <div className="h-7 w-28 rounded-full bg-white/80 border border-[#E8DEC8]/60" />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div
            ref={trackRef}
            onScroll={handleTrackScroll}
            className="flex items-center gap-2 sm:gap-4 lg:gap-5 overflow-x-auto snap-x snap-mandatory no-scrollbar -mx-4 px-[calc(50%-112px)] sm:mx-0 sm:px-0 py-7 sm:pb-4 sm:pt-2"
          >
            {copies.flatMap((copyIdx) =>
              visibleCharacters.map((char, idx) => {
                const displayImage =
                  char.fusionSampleUrl || char.characterImageUrl;
                const hoverLifestyleImage = char.lifestylePreviewUrl || "";
                const variantPreviewUrls = parseCharacterVariantUrls(
                  hoverLifestyleImage,
                  char.variantPreviewUrls,
                );
                const showcaseImages = char.showcaseImages || [];
                const extraGallerySet = new Set<string>();
                for (const u of variantPreviewUrls) {
                  extraGallerySet.add(u);
                }
                for (const u of showcaseImages) {
                  if (u?.trim()) extraGallerySet.add(u.trim());
                }
                const extraGalleryCount = extraGallerySet.size;
                const hasHoverGallery = extraGalleryCount > 0;
                const cardKey = `${copyIdx}-${char.id}-${idx}`;
                const isCardHovered = hoveredCardKey === cardKey;
                const isCardSelected = selectedCardKey === cardKey;
                const isMobileFocused =
                  (centeredCardKey ?? defaultCenterKey) === cardKey;
                const manualSlideIdx =
                  (isCardSelected || isMobileFocused) &&
                  cardKey in slideIndexByCard
                    ? slideIndexByCard[cardKey]
                    : null;
                const displayName = char.name;
                const isDataImage = displayImage.startsWith("data:");
                const sharedSizes =
                  "(min-width: 1024px) 264px, (min-width: 640px) 232px, 240px";
                const isTopPopular = idx < 3 && activeTab === "Todos";
                const targetHref = `/products/cuadros-personalizados?character=${char.id}&step=2`;

                const handleSelectAndCycleImage = (
                  cardContainer?: HTMLElement | null,
                ) => {
                  const isMobileViewport =
                    typeof window !== "undefined" && window.innerWidth < 640;

                  // En mobile: si toca una tarjeta lateral, primero la centra suavemente
                  if (isMobileViewport && trackRef.current && cardContainer) {
                    if (!isMobileFocused) {
                      const track = trackRef.current;
                      const targetLeft =
                        cardContainer.offsetLeft -
                        (track.clientWidth - cardContainer.offsetWidth) / 2;
                      track.scrollTo({
                        left: Math.max(0, targetLeft),
                        behavior: "smooth",
                      });
                      setCenteredCardKey(cardKey);
                      return;
                    }
                  } else {
                    setSelectedCardKey(cardKey);
                  }

                  if (!hasHoverGallery) return;
                  const totalSlides = extraGalleryCount + 1;
                  setSlideIndexByCard((prev) => {
                    const current =
                      isCardSelected || isMobileFocused
                        ? (prev[cardKey] ?? 0)
                        : 0;
                    return {
                      ...prev,
                      [cardKey]: (current + 1) % totalSlides,
                    };
                  });
                };

                return (
                  <div
                    key={cardKey}
                    data-card-key={cardKey}
                    onMouseEnter={() =>
                      hasHoverGallery && setHoveredCardKey(cardKey)
                    }
                    onMouseLeave={() =>
                      setHoveredCardKey((prev) =>
                        prev === cardKey ? null : prev,
                      )
                    }
                    className={`group flex-none snap-center sm:snap-start w-[224px] sm:w-[240px] md:w-[260px] lg:w-[274px] transition-all duration-300 ease-out ${
                      isMobileFocused
                        ? "scale-[1.12] z-10 opacity-100 sm:scale-100 sm:z-auto sm:opacity-100"
                        : "scale-[0.84] opacity-85 sm:scale-100 sm:opacity-100"
                    }`}
                  >
                    {/* Nombre del personaje ARRIBA de la imagen */}
                    <div className="mb-1.5 sm:mb-2 pr-3 sm:pr-3.5 text-center">
                      <span
                        className={`block font-serif font-bold text-xs sm:text-sm truncate transition-colors ${
                          isMobileFocused || isCardSelected
                            ? "text-[#174B3D]"
                            : "text-stone-800 group-hover:text-[#174B3D]"
                        }`}
                      >
                        {displayName}
                      </span>
                    </div>

                    {/* Imagen interactiva: centra si es lateral, o cicla fotos si está enfocada */}
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={(e) =>
                        handleSelectAndCycleImage(
                          e.currentTarget.parentElement,
                        )
                      }
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          handleSelectAndCycleImage(
                            e.currentTarget.parentElement,
                          );
                        }
                      }}
                      aria-label={`Seleccionar estilo ${displayName}`}
                      aria-pressed={isCardSelected || isMobileFocused}
                      className="relative block w-full cursor-pointer focus:outline-none"
                    >
                      <div className="pr-3 pb-3 sm:pr-3.5 sm:pb-3.5 transition-transform duration-300 ease-out group-hover:-translate-y-1">
                        <div
                          className={`relative aspect-[2/3] w-full overflow-hidden rounded-[1px] bg-[#EFE6D5] transition-shadow duration-300 ${
                            isCardSelected
                              ? "sm:ring-2 sm:ring-[#174B3D]"
                              : "group-focus-visible:ring-2 group-focus-visible:ring-[#174B3D]"
                          }`}
                          style={{
                            boxShadow:
                              "3px 5px 8px -1px rgba(24, 18, 12, 0.36), 9px 13px 20px -4px rgba(24, 18, 12, 0.28), 0 3px 10px rgba(24, 18, 12, 0.14)",
                          }}
                        >
                          <Image
                            src={displayImage}
                            alt={`Cuadro canvas personalizado de mascota estilo ${displayName}`}
                            fill
                            quality={76}
                            loading="lazy"
                            unoptimized={isDataImage}
                            sizes={sharedSizes}
                            className={`object-cover object-top transition-all duration-500 ease-out ${
                              hasHoverGallery && manualSlideIdx === null
                                ? "group-hover:opacity-0 group-hover:scale-[1.03]"
                                : "group-hover:scale-[1.03]"
                            }`}
                          />

                          {hasHoverGallery && (
                            <CharacterHoverGalleryOverlay
                              lifestylePreviewUrl={hoverLifestyleImage}
                              variantPreviewUrls={variantPreviewUrls}
                              showcaseImages={showcaseImages}
                              altPrefix={displayName}
                              isHovered={isCardHovered}
                              forcedSlideIndex={manualSlideIdx}
                              isSelected={isCardSelected}
                            />
                          )}

                          {/* Brillo direccional sutil en borde superior-izquierdo */}
                          <div
                            aria-hidden="true"
                            className="absolute inset-0 pointer-events-none shadow-[inset_1px_1px_0_rgba(255,255,255,0.28),inset_-1px_-1px_0_rgba(0,0,0,0.18)]"
                          />

                          {/* Badge de popularidad limpio en los 3 estilos más pedidos */}
                          {isTopPopular && (
                            <span className="absolute top-2.5 left-2 z-10 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#174B3D]/90 text-[#f4dcab] border border-[#e6c88e]/60 text-[10px] font-bold tracking-wide backdrop-blur-xs shadow-xs">
                              <Flame className="w-2.5 h-2.5 text-[#f0d59c] shrink-0" />
                              <span>Más pedido</span>
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Botón Continuar ABAJO: siempre visible en la tarjeta centrada en mobile (y en seleccionada/hover en desktop) */}
                    <div className="mt-1 sm:mt-1.5 pr-3 sm:pr-3.5 min-h-[36px] flex items-center justify-center">
                      <Link
                        href={targetHref}
                        className={`w-full items-center justify-center gap-1.5 bg-[#174B3D] hover:bg-[#0E2F26] active:scale-[0.98] text-white font-bold text-xs sm:text-[13px] px-4 py-2 rounded-full shadow-md border border-[#e6c88e]/50 transition-all duration-200 ${
                          isMobileFocused
                            ? "inline-flex"
                            : "hidden"
                        } ${
                          isCardSelected
                            ? "sm:inline-flex"
                            : "sm:inline-flex sm:opacity-0 sm:group-hover:opacity-100"
                        }`}
                      >
                        <span>Continuar</span>
                        <ArrowRight className="w-3.5 h-3.5 shrink-0 text-[#f0d59c]" />
                      </Link>
                    </div>
                  </div>
                );
              }),
            )}
          </div>
        )}

        {/* Footer de Sección con Enlace al Estudio Completo */}
        <div className="mt-4 sm:mt-6 flex flex-col sm:flex-row items-center justify-center gap-1.5 sm:gap-3 text-center">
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
    </section>
  );
}
