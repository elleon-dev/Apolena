"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Frame,
  Heart,
  Sparkles,
  Star,
  Truck,
} from "lucide-react";
import { CharacterHoverGalleryOverlay } from "@/components/CharacterHoverGalleryOverlay";
import { GalleryPortraitCard } from "@/components/GalleryPortraitCard";
import { useCharacterEngagement } from "@/hooks/useCharacterEngagement";
import type { HomeUnifiedCatalogItem } from "@/lib/home-catalog-mix";
import {
  SESSION_PHOTO_CHANGE_EVENT,
  loadSessionStudioPhoto,
} from "@/lib/studio-photo-cache";
import { useInfiniteHorizontalTrack } from "@/lib/useInfiniteHorizontalTrack";

const HOME_CAROUSEL_AUTOPLAY_MS = 4400;

export interface HomeCollectionTile {
  id: string;
  title: string;
  subtitle: string;
  tag?: string;
  href: string;
  imageSrc: string;
  imageAlt: string;
  imagePosition?: "object-top" | "object-center";
}

function useHasSessionStudioPhoto(): boolean {
  const [hasPhoto, setHasPhoto] = useState(false);

  useEffect(() => {
    const sync = () => {
      setHasPhoto(Boolean(loadSessionStudioPhoto("primary")?.dataUrl));
    };
    sync();
    window.addEventListener(SESSION_PHOTO_CHANGE_EVENT, sync);
    return () => window.removeEventListener(SESSION_PHOTO_CHANGE_EVENT, sync);
  }, []);

  return hasPhoto;
}

export function resolveEngagementSlug(itemId: string): string {
  return String(itemId || "")
    .replace(/^(wall|duo|product|char):/i, "")
    .trim()
    .toLowerCase();
}

export function MinimalShelfPortraitCard({
  item,
  priority,
  deferPaint,
  hasSessionPhoto,
  fallbackDiscountText,
  likesCount,
  liked,
  onToggleLike,
  sizes = "(min-width: 1280px) 290px, (min-width: 768px) 31vw, 46vw",
}: {
  item: HomeUnifiedCatalogItem;
  priority: boolean;
  deferPaint: boolean;
  hasSessionPhoto: boolean;
  fallbackDiscountText?: string | null;
  likesCount: number;
  liked: boolean;
  onToggleLike: () => void;
  sizes?: string;
}) {
  const [isHovered, setIsHovered] = useState(false);
  const extraGalleryCount = item.extraVariantImages.length;
  const hasHoverGallery = extraGalleryCount > 0;
  const isDataImage = item.primaryImage.startsWith("data:");

  const discountPct =
    item.originalFromPricePen && item.originalFromPricePen > item.fromPricePen
      ? Math.round(
          ((item.originalFromPricePen - item.fromPricePen) /
            item.originalFromPricePen) *
            100,
        )
      : 0;
  const discountLabel =
    discountPct > 0
      ? `${discountPct}% de descuento`
      : fallbackDiscountText || null;

  const targetHref =
    hasSessionPhoto &&
    item.kind === "cuadros_personalizados" &&
    item.href.startsWith("/products/cuadros-personalizados")
      ? `${item.href}${item.href.includes("?") ? "&" : "?"}autoGenerate=1`
      : item.href;

  return (
    <Link
      href={targetHref}
      onMouseEnter={() => hasHoverGallery && setIsHovered(true)}
      onMouseLeave={() => hasHoverGallery && setIsHovered(false)}
      className={`group flex flex-col focus:outline-none ${deferPaint ? "cv-card" : ""}`}
    >
      <div className="relative aspect-square w-full overflow-hidden rounded-2xl bg-[#F2F5F3] shadow-[0_6px_20px_-8px_rgba(17,24,22,0.14)] group-hover:shadow-[0_14px_30px_-8px_rgba(18, 46, 35,0.22)] transition-all duration-300">
        <Image
          src={item.primaryImage}
          alt={item.title}
          fill
          quality={85}
          priority={priority}
          loading={priority ? "eager" : "lazy"}
          unoptimized={isDataImage}
          sizes={sizes}
          className={`object-cover ${item.imageObjectPosition} transition-transform duration-500 ease-out group-hover:scale-[1.03]`}
        />
        {hasHoverGallery && (
          <CharacterHoverGalleryOverlay
            lifestylePreviewUrl={null}
            variantPreviewUrls={item.extraVariantImages}
            showcaseImages={null}
            altPrefix={item.title}
            isHovered={isHovered}
            forcedSlideIndex={null}
            isSelected={false}
            includeBaseInHoverCycle={true}
          />
        )}

        {discountLabel && (
          <span className="pointer-events-none absolute top-2.5 right-2.5 z-20 inline-flex items-center px-2.5 py-1 rounded-full bg-primary-600 text-white text-[10.5px] sm:text-[11px] font-semibold tracking-tight shadow-sm">
            {discountLabel}
          </span>
        )}
      </div>

      <div className="mt-2.5 px-0.5 flex items-center justify-between gap-2">
        <h3 className="font-sans font-semibold text-[14.5px] sm:text-[15.5px] text-[#111816] group-hover:text-primary transition-colors truncate leading-snug">
          {item.title}
        </h3>
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onToggleLike();
          }}
          aria-pressed={liked}
          aria-label={
            liked
              ? `Quitar Me gusta a ${item.title}`
              : `Dar Me gusta a ${item.title}`
          }
          className="inline-flex items-center gap-1 shrink-0 py-1 px-1.5 -mr-1.5 rounded-full hover:bg-stone-100 active:scale-90 transition-all cursor-pointer group/like"
        >
          <Heart
            className={`w-[18px] h-[18px] stroke-[1.9] transition-transform duration-200 ${
              liked
                ? "fill-[#FF3040] text-[#FF3040] scale-110"
                : "fill-transparent text-[#111816] group-hover/like:text-[#FF3040] group-hover/like:scale-105"
            }`}
          />
          {likesCount > 0 && (
            <span
              className={`text-xs font-semibold tabular-nums leading-none ${
                liked ? "text-[#111816]" : "text-stone-600"
              }`}
            >
              {likesCount}
            </span>
          )}
        </button>
      </div>
    </Link>
  );
}

/**
 * Estante editorial en carrusel infinito responsive (hasta 10 tarjetas).
 * En móvil muestra una tarjeta protagonista con peek de la siguiente + swipe e indicadores;
 * en desktop muestra ~4 tarjetas visibles con flechas laterales y autoplay suave pausable.
 */
export function HomeCuratedPortraitRow({
  sectionId,
  eyebrow,
  title,
  titleHighlight,
  subtitle,
  items,
  ctaLabel,
  ctaHref,
  surface = "cream",
  variant = "full",
  fallbackDiscountText = null,
}: {
  sectionId: string;
  eyebrow?: string;
  title: string;
  titleHighlight?: string;
  subtitle?: string;
  items: HomeUnifiedCatalogItem[];
  ctaLabel: string;
  ctaHref: string;
  surface?: "cream" | "warm";
  variant?: "full" | "minimal";
  fallbackDiscountText?: string | null;
}) {
  const hasSessionPhoto = useHasSessionStudioPhoto();
  const isMinimal = variant === "minimal";
  const { getCounts, isLiked, toggleLike } = useCharacterEngagement({
    skipFetch: !isMinimal,
  });

  const visibleItems = items.slice(0, 10);
  const itemCount = visibleItems.length;
  const {
    trackRef,
    shouldLoop,
    copies,
    handleInfiniteScroll,
    scrollByDirection,
  } = useInfiniteHorizontalTrack({
    itemCount,
    resetKey: `${sectionId}:${visibleItems.map((i) => i.id).join("|")}`,
  });

  const cardRefs = useRef<Array<HTMLDivElement | null>>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const isPausedRef = useRef(false);
  const resumeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current);
    };
  }, []);

  const pauseTemporarily = useCallback((ms = 6000) => {
    isPausedRef.current = true;
    if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current);
    resumeTimerRef.current = setTimeout(() => {
      isPausedRef.current = false;
    }, ms);
  }, []);

  useEffect(() => {
    if (!shouldLoop) return;
    if (
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    const interval = window.setInterval(() => {
      if (isPausedRef.current || document.hidden) return;
      const isMobile = window.innerWidth < 640;
      scrollByDirection(1, isMobile ? 0.74 : 0.45, isMobile ? 240 : 300);
    }, HOME_CAROUSEL_AUTOPLAY_MS);

    return () => window.clearInterval(interval);
  }, [shouldLoop, scrollByDirection]);

  const handleTrackScroll = () => {
    handleInfiniteScroll();
    const el = trackRef.current;
    if (!el || itemCount === 0) return;

    const isMobile = typeof window !== "undefined" && window.innerWidth < 640;
    const focusPoint = el.scrollLeft + el.clientWidth * (isMobile ? 0.5 : 0.25);
    let closestIdx = 0;
    let minDistance = Number.POSITIVE_INFINITY;

    cardRefs.current.forEach((card, flatIdx) => {
      if (!card) return;
      const cardCenter = card.offsetLeft + card.offsetWidth / 2;
      const dist = Math.abs(focusPoint - cardCenter);
      if (dist < minDistance) {
        minDistance = dist;
        closestIdx = flatIdx;
      }
    });

    setActiveIndex(closestIdx % itemCount);
  };

  const scrollToItem = (idx: number) => {
    pauseTemporarily();
    setActiveIndex(idx);
    const targetFlatIdx = shouldLoop ? itemCount + idx : idx;
    const card = cardRefs.current[targetFlatIdx];
    if (card) {
      const isMobile = typeof window !== "undefined" && window.innerWidth < 640;
      card.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
        inline: isMobile ? "center" : "start",
      });
    }
  };

  const handleArrowClick = (direction: -1 | 1) => {
    pauseTemporarily();
    scrollByDirection(direction, 0.7, 300);
  };

  if (itemCount === 0) return null;

  return (
    <section
      id={sectionId}
      className={`relative py-10 sm:py-16 text-[#111816] scroll-mt-20 overflow-hidden ${
        surface === "warm"
          ? "bg-[#F6F8F7] border-y border-[#E6ECE9]"
          : "bg-white"
      }`}
      onMouseEnter={() => {
        isPausedRef.current = true;
      }}
      onMouseLeave={() => {
        isPausedRef.current = false;
      }}
    >
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8">
        {isMinimal ? (
          <div className="text-center mb-6 sm:mb-9">
            <h2 className="font-serif text-[28px] sm:text-4xl font-bold text-[#111816] tracking-tight leading-tight">
              {title}
              {titleHighlight && (
                <>
                  {" "}
                  <span className="text-primary">{titleHighlight}</span>
                </>
              )}
            </h2>
          </div>
        ) : (
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-5 sm:mb-7">
            <div className="space-y-1">
              {eyebrow && (
                <span className="inline-block text-[10.5px] sm:text-xs font-bold uppercase tracking-[0.16em] text-primary">
                  {eyebrow}
                </span>
              )}
              <h2 className="font-serif text-[26px] sm:text-4xl font-bold text-[#111816] tracking-tight leading-[1.08]">
                {title}{" "}
                {titleHighlight && (
                  <span className="italic text-[#111816]">
                    {titleHighlight}
                  </span>
                )}
              </h2>
              {subtitle && (
                <p className="text-xs sm:text-sm text-stone-500 max-w-xl">
                  {subtitle}
                </p>
              )}
            </div>

            <Link
              href={ctaHref}
              className="hidden sm:inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-primary hover:underline underline-offset-4 shrink-0 transition-colors group"
            >
              <span>{ctaLabel}</span>
              <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
            </Link>
          </div>
        )}

        {/* Carrusel Infinito Responsive */}
        <div className="relative">
          {shouldLoop && (
            <>
              <button
                type="button"
                onClick={() => handleArrowClick(-1)}
                aria-label={`Ver anteriores en ${title}`}
                className="hidden sm:inline-flex absolute left-1.5 top-[42%] -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-white/95 hover:bg-[#111816] text-[#111816] hover:text-white border border-[#E2EAE6] shadow-md items-center justify-center transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => handleArrowClick(1)}
                aria-label={`Ver siguientes en ${title}`}
                className="hidden sm:inline-flex absolute right-1.5 top-[42%] -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-white/95 hover:bg-[#111816] text-[#111816] hover:text-white border border-[#E2EAE6] shadow-md items-center justify-center transition-colors cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </>
          )}

          <div
            ref={trackRef}
            onScroll={handleTrackScroll}
            onTouchStart={() => pauseTemporarily(6500)}
            onPointerDown={() => pauseTemporarily(6500)}
            className="flex items-stretch gap-3.5 sm:gap-5 lg:gap-6 overflow-x-auto snap-x snap-mandatory sm:snap-proximity no-scrollbar -mx-4 px-4 sm:mx-0 sm:px-0 pb-2 pt-1 touch-pan-x"
          >
            {copies.flatMap((copyIdx) =>
              visibleItems.map((item, idx) => {
                const flatIdx = copyIdx * itemCount + idx;
                const isPriorityCard =
                  sectionId === "mas-vendidos" && copyIdx === 1 && idx < 4;
                if (isMinimal) {
                  const slug = resolveEngagementSlug(item.id);
                  const { likes } = getCounts(slug);
                  return (
                    <div
                      key={`${copyIdx}-${item.id}`}
                      ref={(el) => {
                        cardRefs.current[flatIdx] = el;
                      }}
                      className="flex-none snap-center sm:snap-start w-[70vw] max-w-[268px] sm:w-[260px] sm:max-w-none lg:w-[295px] xl:w-[318px]"
                    >
                      <MinimalShelfPortraitCard
                        item={item}
                        priority={isPriorityCard}
                        deferPaint={false}
                        hasSessionPhoto={hasSessionPhoto}
                        fallbackDiscountText={fallbackDiscountText}
                        likesCount={likes}
                        liked={isLiked(slug)}
                        onToggleLike={() => void toggleLike(slug)}
                        sizes="(min-width: 1280px) 320px, (min-width: 640px) 280px, 72vw"
                      />
                    </div>
                  );
                }
                return (
                  <div
                    key={`${copyIdx}-${item.id}`}
                    ref={(el) => {
                      cardRefs.current[flatIdx] = el;
                    }}
                    className="flex-none snap-center sm:snap-start w-[70vw] max-w-[268px] sm:w-[260px] sm:max-w-none lg:w-[295px] xl:w-[318px]"
                  >
                    <GalleryPortraitCard
                      item={item}
                      priority={isPriorityCard}
                      deferPaint={false}
                      hasSessionPhoto={hasSessionPhoto}
                    />
                  </div>
                );
              }),
            )}
          </div>
        </div>

        {/* Indicadores táctiles en móvil */}
        {shouldLoop && (
          <div
            className="flex sm:hidden items-center justify-center gap-1.5 mt-4"
            aria-label={`Indicadores de ${title}`}
          >
            {visibleItems.map((item, idx) => {
              const isCurrent = idx === activeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => scrollToItem(idx)}
                  aria-label={`Ir al diseño ${idx + 1}`}
                  aria-current={isCurrent ? "true" : undefined}
                  className={`h-1.5 rounded-full transition-all cursor-pointer ${
                    isCurrent
                      ? "w-6 bg-primary"
                      : "w-1.5 bg-[#D3DDD8] hover:bg-[#9FB0A8]"
                  }`}
                />
              );
            })}
          </div>
        )}

        <div className="mt-7 sm:mt-10 flex justify-center">
          <Link
            href={ctaHref}
            className="inline-flex items-center justify-center gap-2 px-7 py-3 rounded-full bg-[#111816] hover:bg-primary text-white text-xs sm:text-sm font-bold shadow-xs transition-all group"
          >
            <span>{ctaLabel}</span>
            {!isMinimal && (
              <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
            )}
          </Link>
        </div>
      </div>
    </section>
  );
}

/**
 * Carrusel infinito responsive de Colecciones y Formatos de la Home.
 * En móvil muestra tarjetas verticales 4:5 con peek + swipe + dots;
 * en desktop muestra tarjetas editoriales 16:11 con flechas laterales y autoplay suave.
 */
export function HomeCollectionsGrid({
  tiles,
}: {
  tiles: HomeCollectionTile[];
}) {
  const visibleTiles = tiles.slice(0, 12);
  const itemCount = visibleTiles.length;
  const {
    trackRef,
    shouldLoop,
    copies,
    handleInfiniteScroll,
    scrollByDirection,
  } = useInfiniteHorizontalTrack({
    itemCount,
    resetKey: visibleTiles.map((t) => t.id).join("|"),
  });

  const cardRefs = useRef<Array<HTMLDivElement | null>>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const isPausedRef = useRef(false);
  const resumeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current);
    };
  }, []);

  const pauseTemporarily = useCallback((ms = 6000) => {
    isPausedRef.current = true;
    if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current);
    resumeTimerRef.current = setTimeout(() => {
      isPausedRef.current = false;
    }, ms);
  }, []);

  useEffect(() => {
    if (!shouldLoop) return;
    if (
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    const interval = window.setInterval(() => {
      if (isPausedRef.current || document.hidden) return;
      const isMobile = window.innerWidth < 640;
      scrollByDirection(1, isMobile ? 0.74 : 0.48, isMobile ? 240 : 360);
    }, HOME_CAROUSEL_AUTOPLAY_MS + 400);

    return () => window.clearInterval(interval);
  }, [shouldLoop, scrollByDirection]);

  const handleTrackScroll = () => {
    handleInfiniteScroll();
    const el = trackRef.current;
    if (!el || itemCount === 0) return;

    const isMobile = typeof window !== "undefined" && window.innerWidth < 640;
    const focusPoint = el.scrollLeft + el.clientWidth * (isMobile ? 0.5 : 0.25);
    let closestIdx = 0;
    let minDistance = Number.POSITIVE_INFINITY;

    cardRefs.current.forEach((card, flatIdx) => {
      if (!card) return;
      const cardCenter = card.offsetLeft + card.offsetWidth / 2;
      const dist = Math.abs(focusPoint - cardCenter);
      if (dist < minDistance) {
        minDistance = dist;
        closestIdx = flatIdx;
      }
    });

    setActiveIndex(closestIdx % itemCount);
  };

  const scrollToTile = (idx: number) => {
    pauseTemporarily();
    setActiveIndex(idx);
    const targetFlatIdx = shouldLoop ? itemCount + idx : idx;
    const card = cardRefs.current[targetFlatIdx];
    if (card) {
      const isMobile = typeof window !== "undefined" && window.innerWidth < 640;
      card.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
        inline: isMobile ? "center" : "start",
      });
    }
  };

  const handleArrowClick = (direction: -1 | 1) => {
    pauseTemporarily();
    scrollByDirection(direction, 0.7, 360);
  };

  if (itemCount === 0) return null;

  return (
    <section
      id="colecciones"
      aria-label="Colecciones de cuadros personalizados"
      className="cv-auto py-12 sm:py-18 bg-white text-[#111816] scroll-mt-20 overflow-hidden"
      onMouseEnter={() => {
        isPausedRef.current = true;
      }}
      onMouseLeave={() => {
        isPausedRef.current = false;
      }}
    >
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center mb-7 sm:mb-10 space-y-1.5">
          <h2 className="font-serif text-[28px] sm:text-4xl font-bold text-[#111816] tracking-tight leading-tight">
            Nuestras <span className="text-primary">colecciones</span>
          </h2>
          <p className="text-xs sm:text-sm text-stone-500 max-w-md mx-auto">
            Estilos curados de galería para cada personalidad e historia.
          </p>
        </div>

        <div className="relative">
          {shouldLoop && (
            <>
              <button
                type="button"
                onClick={() => handleArrowClick(-1)}
                aria-label="Ver colecciones anteriores"
                className="hidden sm:inline-flex absolute left-1.5 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-white/95 hover:bg-[#111816] text-[#111816] hover:text-white border border-[#E2EAE6] shadow-md items-center justify-center transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => handleArrowClick(1)}
                aria-label="Ver siguientes colecciones"
                className="hidden sm:inline-flex absolute right-1.5 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-white/95 hover:bg-[#111816] text-[#111816] hover:text-white border border-[#E2EAE6] shadow-md items-center justify-center transition-colors cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </>
          )}

          <div
            ref={trackRef}
            onScroll={handleTrackScroll}
            onTouchStart={() => pauseTemporarily(6500)}
            onPointerDown={() => pauseTemporarily(6500)}
            className="flex items-stretch gap-3.5 sm:gap-5 overflow-x-auto snap-x snap-mandatory sm:snap-proximity no-scrollbar -mx-4 px-4 sm:mx-0 sm:px-0 pb-2 pt-1 touch-pan-x"
          >
            {copies.flatMap((copyIdx) =>
              visibleTiles.map((tile, idx) => {
                const flatIdx = copyIdx * itemCount + idx;
                const isDataImage = tile.imageSrc.startsWith("data:");
                return (
                  <div
                    key={`${copyIdx}-${tile.id}`}
                    ref={(el) => {
                      cardRefs.current[flatIdx] = el;
                    }}
                    className="flex-none snap-center sm:snap-start w-[75vw] max-w-[292px] sm:w-[320px] sm:max-w-none lg:w-[368px] xl:w-[396px]"
                  >
                    <Link
                      href={tile.href}
                      className="group relative block aspect-[4/4.6] sm:aspect-square rounded-2xl overflow-hidden bg-[#111816] ring-1 ring-inset ring-black/10 shadow-[0_12px_30px_-14px_rgba(17,24,22,0.28)] hover:shadow-[0_20px_42px_-14px_rgba(23,70,52,0.34)] transition-all duration-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      <Image
                        src={tile.imageSrc}
                        alt={tile.imageAlt}
                        fill
                        quality={84}
                        loading="lazy"
                        unoptimized={isDataImage}
                        sizes="(min-width: 1280px) 396px, (min-width: 1024px) 368px, (min-width: 640px) 320px, 76vw"
                        className={`object-cover ${tile.imagePosition || "object-top"} transition-transform duration-700 ease-out group-hover:scale-[1.05]`}
                      />

                      {/* Sutil viñeta superior e inferior para profundidad de galería */}
                      <div
                        aria-hidden="true"
                        className="absolute inset-0 bg-gradient-to-t from-[#091811]/70 via-transparent to-black/15 pointer-events-none"
                      />

                      {/* Pill discreto superior derecho con cantidad de estilos */}
                      {tile.tag && (
                        <span className="absolute top-3.5 right-3.5 px-2.5 py-1 rounded-full bg-black/40 backdrop-blur-md border border-white/20 text-[10.5px] font-semibold tracking-wide text-white/95 shadow-xs">
                          {tile.tag}
                        </span>
                      )}

                      {/* Banda editorial inferior estilo cristal ahumado con tinte Apolena */}
                      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#0A1E15]/92 via-[#0A1E15]/78 to-[#0A1E15]/45 backdrop-blur-[5px] border-t border-white/15 px-4 sm:px-5 py-3.5 sm:py-4 flex items-center justify-between gap-3 transition-colors duration-300 group-hover:from-[#123828]/95 group-hover:via-[#123828]/82">
                        <div className="min-w-0">
                          <h3 className="font-serif italic text-[20px] sm:text-[23px] font-bold text-white leading-tight tracking-tight truncate drop-shadow-xs">
                            {tile.title}
                          </h3>
                          {tile.subtitle && (
                            <p className="text-[11.5px] sm:text-xs text-white/85 leading-snug line-clamp-1 mt-0.5">
                              {tile.subtitle}
                            </p>
                          )}
                        </div>

                        <span
                          aria-hidden="true"
                          className="w-9 h-9 rounded-full border border-white/45 bg-white/10 text-white flex items-center justify-center shrink-0 transition-all duration-300 group-hover:bg-white group-hover:text-primary group-hover:border-white group-hover:scale-105"
                        >
                          <ArrowRight className="w-4 h-4 transition-transform duration-300 group-hover:translate-x-0.5" />
                        </span>
                      </div>
                    </Link>
                  </div>
                );
              }),
            )}
          </div>
        </div>

        {/* Indicadores táctiles en móvil */}
        {shouldLoop && (
          <div
            className="flex sm:hidden items-center justify-center gap-1.5 mt-4"
            aria-label="Indicadores de colecciones"
          >
            {visibleTiles.map((tile, idx) => {
              const isCurrent = idx === activeIndex;
              return (
                <button
                  key={tile.id}
                  type="button"
                  onClick={() => scrollToTile(idx)}
                  aria-label={`Ir a colección ${tile.title}`}
                  aria-current={isCurrent ? "true" : undefined}
                  className={`h-1.5 rounded-full transition-all cursor-pointer ${
                    isCurrent
                      ? "w-6 bg-primary"
                      : "w-1.5 bg-[#D3DDD8] hover:bg-[#9FB0A8]"
                  }`}
                />
              );
            })}
          </div>
        )}

        <div className="mt-7 sm:mt-10 flex justify-center">
          <Link
            href="/productos/colecciones"
            className="inline-flex items-center justify-center px-7 py-3 rounded-full bg-[#111816] hover:bg-primary text-white text-xs sm:text-sm font-bold shadow-xs transition-all"
          >
            <span>Ver todas las colecciones</span>
          </Link>
        </div>
      </div>
    </section>
  );
}

/**
 * Bloque emocional 50/50 inspirado en "A gift they won't expect" de Frame & Tail,
 * reforzado con prueba física real de clientes peruanos de Apolena.
 */
export function HomeEmotionalGiftSection({
  fromPricePen = 112,
  originalFromPricePen = null,
}: {
  fromPricePen?: number;
  originalFromPricePen?: number | null;
}) {
  const hasPromo = Boolean(
    originalFromPricePen && originalFromPricePen > fromPricePen,
  );

  return (
    <section
      id="regalo-inolvidable"
      aria-label="El regalo perfecto para amantes de mascotas"
      className="cv-auto py-10 sm:py-16 bg-white text-[#111816]"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="rounded-3xl sm:rounded-[32px] bg-[#F6F8F7] border border-[#E2EAE6] overflow-hidden shadow-[0_18px_48px_-24px_rgba(18, 46, 35,0.16)] grid grid-cols-1 lg:grid-cols-12 items-stretch">
          {/* Columna Izquierda: Narrativa emocional + métricas verificadas */}
          <div className="lg:col-span-6 p-6 sm:p-10 lg:p-12 flex flex-col justify-center space-y-5">
            <div className="space-y-2.5">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFFBEB] text-primary border border-[#FDE68A] text-[10.5px] sm:text-xs font-bold uppercase tracking-[0.14em]">
                <Sparkles className="w-3.5 h-3.5 text-[#D99B26]" />
                <span>El regalo que más emociona</span>
              </span>

              <h2 className="font-serif text-[26px] sm:text-4xl lg:text-[42px] font-bold text-[#111816] leading-[1.08] tracking-tight">
                Un regalo que nunca esperarán{" "}
                <span className="italic text-[#111816]">
                  — y jamás olvidarán.
                </span>
              </h2>

              <p className="text-xs sm:text-[15px] text-stone-600 leading-relaxed">
                Cada retrato se imprime en lienzo Fine Art a 300 DPI, tensado a
                mano sobre bastidor de madera y listo para colgar. Apruebas tu
                vista previa gratis antes de pagar, desde{" "}
                {hasPromo && originalFromPricePen ? (
                  <>
                    <span className="line-through text-stone-400 tabular-nums">
                      S/ {originalFromPricePen}
                    </span>{" "}
                    <strong className="text-primary font-extrabold tabular-nums">
                      S/ {fromPricePen}
                    </strong>
                  </>
                ) : (
                  <strong className="text-primary font-extrabold tabular-nums">
                    S/ {fromPricePen}
                  </strong>
                )}
                .
              </p>
            </div>

            {/* 2 Tarjetas de confianza real (datos verificados de Apolena) */}
            <div className="grid grid-cols-2 gap-3 pt-1">
              <div className="rounded-2xl bg-white border border-[#E6ECE9] p-3.5 sm:p-4 space-y-1">
                <div className="flex items-center gap-1 text-[#D99B26]">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Star
                      key={i}
                      className="w-3.5 h-3.5 fill-[#D99B26] text-[#D99B26]"
                    />
                  ))}
                </div>
                <p className="font-serif text-lg sm:text-xl font-bold text-[#111816] leading-tight">
                  5.0 en Google
                </p>
                <p className="text-[11px] text-stone-500">
                  +100 clientes reales en Perú
                </p>
              </div>

              <div className="rounded-2xl bg-white border border-[#E6ECE9] p-3.5 sm:p-4 space-y-1">
                <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#ECFDF7] text-primary">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                </span>
                <p className="font-serif text-lg sm:text-xl font-bold text-[#111816] leading-tight">
                  100% Gratis
                </p>
                <p className="text-[11px] text-stone-500">
                  Vista previa en ~15 seg sin registro
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                href="/productos"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-full bg-primary hover:bg-primary-600 text-white text-sm font-bold shadow-[0_8px_22px_-6px_rgba(18, 46, 35,0.45)] transition-all active:scale-[0.98] group"
              >
                <Sparkles className="w-4 h-4 text-[#F5C451]" />
                <span>Crear mi retrato gratis</span>
                <ArrowRight className="w-4 h-4 text-[#F5C451] transition-transform group-hover:translate-x-0.5" />
              </Link>

              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-600">
                <Truck className="w-4 h-4 text-primary" />
                <span>Delivery incluido en Lima</span>
              </span>
            </div>
          </div>

          {/* Columna Derecha: Fotografía real de entrega en hogar peruano */}
          <div className="lg:col-span-6 relative min-h-[300px] sm:min-h-[380px] lg:min-h-full bg-primary-600">
            <Image
              src="/gallery/entregas/entrega-4.webp"
              alt="Mascota junto a su cuadro personalizado Apolena en lienzo 300 DPI"
              fill
              quality={82}
              loading="lazy"
              sizes="(min-width: 1024px) 50vw, 100vw"
              className="object-cover object-center"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-transparent"
            />
            <div className="absolute bottom-4 left-4 right-4 sm:bottom-5 sm:left-5 sm:right-auto inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-white/95 backdrop-blur-xs border border-[#E6ECE9] shadow-md text-[11px] sm:text-xs font-bold text-primary">
              <Frame className="w-3.5 h-3.5 text-[#D99B26] shrink-0" />
              <span>Entrega real · Lienzo algodón 300 DPI listo para colgar</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
