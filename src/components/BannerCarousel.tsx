"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { getImageProps } from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Truck,
  Frame,
  Loader2,
  ShieldCheck,
  Gift,
  Sparkles,
  Star,
  Upload,
} from "lucide-react";
import { ENABLE_HOLIDAY_THEME } from "@/lib/seasonal-theme";
import { HeroHolidayDecor } from "@/components/HeroHolidayDecor";
import {
  compressUploadedPhotoForStudio,
  saveSessionStudioPhoto,
} from "@/lib/studio-photo-cache";

interface HeroSlide {
  desktopSrc: string;
  mobileSrc: string;
  alt: string;
  desktopPosition: string;
}

const HERO_SLIDES: HeroSlide[] = [
  {
    desktopSrc: "/banners/hero-real-1.webp",
    mobileSrc: "/banners/hero-real-1-mobile.webp",
    alt: "Cliente real con su cuadro personalizado de mascota Apolena en lienzo 300 DPI",
    desktopPosition: "lg:object-right",
  },
  {
    desktopSrc: "/banners/hero-real-2-v2.webp",
    mobileSrc: "/banners/hero-real-2-v2-mobile.webp",
    alt: "Cuadro personalizado de mascota Apolena entregado a cliente real en Perú",
    desktopPosition: "lg:object-right",
  },
  {
    desktopSrc: "/banners/hero-real-3.webp",
    mobileSrc: "/banners/hero-real-3-mobile.webp",
    alt: "Cliente feliz sosteniendo su retrato personalizado de mascota Apolena",
    desktopPosition: "lg:object-right",
  },
  {
    desktopSrc: "/banners/hero-real-4.webp",
    mobileSrc: "/banners/hero-real-4-mobile.webp",
    alt: "Resultado físico real de cuadro canvas Apolena junto a su dueño y mascota",
    desktopPosition: "lg:object-right",
  },
];

const HERO_AUTOPLAY_MS = 5200;

export interface HeroPromoPricing {
  fromPricePen: number;
  originalFromPricePen: number;
  badgeLabel: string;
  campaignLabel?: string | null;
  endsAt?: string | null;
}

interface BannerCarouselProps {
  heroPromo?: HeroPromoPricing | null;
  baseFromPricePen?: number;
  lowestFromPricePen?: number;
  lowestOriginalFromPricePen?: number | null;
}

function formatHeroPrice(val: number): string {
  const rounded = Number(val.toFixed(2));
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2);
}

function ResponsiveHeroPicture({
  slide,
  isFirst,
  zoomClassName,
}: {
  slide: HeroSlide;
  isFirst: boolean;
  zoomClassName: string;
}) {
  const {
    props: { srcSet: desktopSrcSet },
  } = getImageProps({
    src: slide.desktopSrc,
    alt: slide.alt,
    width: 1964,
    height: 801,
    quality: 80,
    sizes: "100vw",
  });

  const { props: mobileProps } = getImageProps({
    src: slide.mobileSrc,
    alt: slide.alt,
    width: 960,
    height: 768,
    quality: 78,
    sizes: "100vw",
  });

  return (
    <picture className="block w-full h-full">
      <source
        media="(min-width: 1024px)"
        srcSet={desktopSrcSet}
        sizes="100vw"
      />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        {...mobileProps}
        alt={slide.alt}
        loading={isFirst ? "eager" : "lazy"}
        decoding={isFirst ? "sync" : "async"}
        fetchPriority={isFirst ? "high" : "auto"}
        className={`w-full h-full object-cover object-center ${slide.desktopPosition} origin-center lg:origin-[68%_45%] ${zoomClassName}`}
      />
    </picture>
  );
}

export default function BannerCarousel({
  heroPromo = null,
  baseFromPricePen,
  lowestFromPricePen,
  lowestOriginalFromPricePen = null,
}: BannerCarouselProps) {
  const cleanBadgeText = heroPromo?.badgeLabel
    ? heroPromo.badgeLabel.replace(/^-/, "")
    : null;
  const resolvedFromPrice =
    lowestFromPricePen ?? heroPromo?.fromPricePen ?? baseFromPricePen ?? null;
  const resolvedOriginalFromPrice =
    lowestOriginalFromPricePen ??
    (heroPromo &&
    heroPromo.originalFromPricePen > heroPromo.fromPricePen &&
    lowestFromPricePen === undefined
      ? heroPromo.originalFromPricePen
      : null);

  const router = useRouter();
  const heroUploadInputRef = useRef<HTMLInputElement | null>(null);
  const [isPreparingUpload, setIsPreparingUpload] = useState(false);

  const [activeSlide, setActiveSlide] = useState(0);
  const [loadedSlides, setLoadedSlides] = useState<number[]>([0]);
  const [autoplayResetKey, setAutoplayResetKey] = useState(0);
  const touchStartXRef = useRef<number | null>(null);

  const handleHeroDirectUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setIsPreparingUpload(true);
    try {
      const dataUrl = await compressUploadedPhotoForStudio(file, 1080, 0.88);
      saveSessionStudioPhoto({ dataUrl, fileName: file.name });
      router.push("/products/cuadros-personalizados?step=1&fromUpload=1");
    } catch {
      router.push("/products/cuadros-personalizados?step=1");
    } finally {
      setIsPreparingUpload(false);
    }
  };

  const ensureSlideLoaded = useCallback((idx: number) => {
    setLoadedSlides((prev) => (prev.includes(idx) ? prev : [...prev, idx]));
  }, []);

  const goToSlide = useCallback(
    (idx: number) => {
      ensureSlideLoaded(idx);
      setActiveSlide(idx);
      setAutoplayResetKey((k) => k + 1);
    },
    [ensureSlideLoaded],
  );

  const advanceNextAuto = useCallback(() => {
    setActiveSlide((prev) => {
      const next = (prev + 1) % HERO_SLIDES.length;
      ensureSlideLoaded(next);
      return next;
    });
  }, [ensureSlideLoaded]);

  const goToNext = useCallback(() => {
    advanceNextAuto();
    setAutoplayResetKey((k) => k + 1);
  }, [advanceNextAuto]);

  const goToPrev = useCallback(() => {
    setActiveSlide((prev) => {
      const next = (prev - 1 + HERO_SLIDES.length) % HERO_SLIDES.length;
      ensureSlideLoaded(next);
      return next;
    });
    setAutoplayResetKey((k) => k + 1);
  }, [ensureSlideLoaded]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const prefersReducedMotion = window.matchMedia?.(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    if (prefersReducedMotion) return;

    const timer = window.setInterval(advanceNextAuto, HERO_AUTOPLAY_MS);
    return () => window.clearInterval(timer);
  }, [advanceNextAuto, autoplayResetKey]);

  // Precargar la siguiente diapositiva después del primer pintado sin competir con el LCP
  useEffect(() => {
    const nextIdx = (activeSlide + 1) % HERO_SLIDES.length;
    if (loadedSlides.includes(nextIdx)) return;
    const preloadTimer = window.setTimeout(() => {
      ensureSlideLoaded(nextIdx);
    }, 2400);
    return () => window.clearTimeout(preloadTimer);
  }, [activeSlide, loadedSlides, ensureSlideLoaded]);

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartXRef.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartXRef.current === null) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartXRef.current;
    const delta = endX - touchStartXRef.current;
    touchStartXRef.current = null;
    if (Math.abs(delta) < 35) return;
    if (delta < 0) {
      goToNext();
    } else {
      goToPrev();
    }
  };

  return (
    <section
      aria-label="Presentación Principal de Apolena"
      className="relative w-full overflow-hidden bg-[#FAF7F2] text-[#141414]"
    >
      {/* ========================================================= */}
      {/* 1. HERO UNIFICADO (1 solo <h1> + 1 solo <picture> LCP)    */}
      {/* ========================================================= */}
      <div className="relative w-full overflow-hidden lg:min-h-[590px] xl:min-h-[650px] 2xl:min-h-[680px] lg:flex lg:items-center">
        {/* Decoración festiva ligera solo en desktop */}
        {ENABLE_HOLIDAY_THEME && <HeroHolidayDecor />}

        <div className="w-full max-w-lg lg:max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-3.5 pb-5 sm:py-8 lg:py-14">
          <div className="flex flex-col lg:max-w-[420px] xl:max-w-[455px]">
            {/* BLOQUE EDITORIAL SUPERIOR: Rating 5.0 + Promo + H1 único */}
            <div className="relative z-10 text-center lg:text-left space-y-2 lg:space-y-4">
              {/* Fila compacta de Prueba Social 5.0 Google + Promo */}
              <div className="flex flex-wrap items-center justify-center lg:justify-start gap-1.5 sm:gap-2">
                <a
                  href="#resenas-google"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/95 border border-[#E8DEC8] shadow-2xs text-[10.5px] sm:text-[11px] font-bold text-[#174B3D] hover:border-[#c6a26c] transition-colors"
                >
                  <span className="inline-flex items-center gap-0.5 text-[#FBBC05]">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <Star
                        key={i}
                        className="w-2.5 h-2.5 sm:w-3 sm:h-3 fill-[#FBBC05] text-[#FBBC05]"
                      />
                    ))}
                  </span>
                  <span className="tabular-nums ml-0.5">5.0</span>
                  <span className="text-stone-500 font-semibold">
                    · +100 clientes felices
                  </span>
                </a>

                {heroPromo ? (
                  <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#DC2626] text-white border border-white/25 shadow-xs text-[10px] sm:text-[11px] font-extrabold tracking-[0.06em] uppercase">
                    <Sparkles className="w-3 h-3 text-[#FDE68A] shrink-0" />
                    <span>
                      {heroPromo.campaignLabel || "OFERTA"} · {cleanBadgeText}
                    </span>
                  </div>
                ) : ENABLE_HOLIDAY_THEME ? (
                  <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#9B1C24] text-[#FFFBF2] border border-[#e2c287]/70 shadow-xs text-[10px] sm:text-[11px] font-bold tracking-[0.08em] uppercase">
                    <Gift className="w-3 h-3 text-[#f0d59c] shrink-0" />
                    <span>Promo de Lanzamiento</span>
                  </div>
                ) : null}
              </div>

              {/* Único H1 semántico del documento */}
              <h1 className="font-serif text-[25px] sm:text-3xl lg:text-[35px] xl:text-[40px] font-bold text-[#174B3D] leading-[1.08] tracking-tight">
                {ENABLE_HOLIDAY_THEME ? (
                  <>
                    Cuadros personalizados para quien siempre te habla de{" "}
                    <span className="text-[#9B1C24]">su mascota.</span>
                  </>
                ) : (
                  "Cuadros personalizados para quien siempre te habla de su mascota."
                )}
              </h1>

              {/* Subtítulo en desktop (en móvil va justo debajo del banner protagonista) */}
              <p className="hidden lg:block text-stone-700 text-[15px] xl:text-base font-normal leading-relaxed">
                Elige el estilo que más le va, sube su foto y mira la vista
                previa gratis antes de pagar.
              </p>
            </div>

            {/* IMAGEN PROTAGONISTA FULL-BLEED EN MÓVIL (< lg) y fondo full-bleed en desktop (>= lg) */}
            <div
              className="relative w-[calc(100%+2rem)] -mx-4 sm:w-[calc(100%+3rem)] sm:-mx-6 aspect-[5/4] overflow-hidden border-y border-[#E8DEC8] mt-3.5 mb-3 bg-[#FAF7F2] touch-pan-y lg:w-auto lg:mx-0 lg:absolute lg:inset-0 lg:z-0 lg:aspect-auto lg:rounded-none lg:border-0 lg:shadow-none lg:my-0"
              onTouchStart={handleTouchStart}
              onTouchEnd={handleTouchEnd}
            >
              {HERO_SLIDES.map((slide, idx) => {
                const isActive = idx === activeSlide;
                if (!loadedSlides.includes(idx)) return null;
                const zoomClassName =
                  idx % 2 === 0 ? "ap-hero-zoom-in" : "ap-hero-zoom-out";
                return (
                  <div
                    key={slide.desktopSrc}
                    aria-hidden={!isActive}
                    className={`absolute inset-0 overflow-hidden transition-opacity duration-1000 ease-in-out ${
                      isActive ? "opacity-100" : "opacity-0 pointer-events-none"
                    }`}
                  >
                    <ResponsiveHeroPicture
                      slide={slide}
                      isFirst={idx === 0}
                      zoomClassName={zoomClassName}
                    />
                  </div>
                );
              })}

              {/* Velo editorial en desktop para máxima legibilidad sobre la pared izquierda */}
              <div
                aria-hidden="true"
                className="hidden lg:block absolute inset-y-0 left-0 w-[48%] bg-gradient-to-r from-[#FAF7F2] via-[#FAF7F2]/88 to-transparent pointer-events-none"
              />

              {/* Controles laterales en tablet (sm..lg) */}
              <button
                type="button"
                onClick={goToPrev}
                aria-label="Imagen anterior"
                className="hidden sm:flex lg:hidden absolute left-2.5 top-1/2 -translate-y-1/2 z-10 w-8 h-8 rounded-full bg-[#FFFBF2]/90 backdrop-blur-xs border border-[#E8DEC8] text-[#174B3D] items-center justify-center shadow-sm active:scale-95 transition-transform cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={goToNext}
                aria-label="Siguiente imagen"
                className="hidden sm:flex lg:hidden absolute right-2.5 top-1/2 -translate-y-1/2 z-10 w-8 h-8 rounded-full bg-[#FFFBF2]/90 backdrop-blur-xs border border-[#E8DEC8] text-[#174B3D] items-center justify-center shadow-sm active:scale-95 transition-transform cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>

              {/* Indicadores de carrusel (móvil centrados abajo; desktop desplazados del botón flotante de WhatsApp) */}
              <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 lg:left-auto lg:translate-x-0 lg:bottom-5 lg:right-24 xl:right-24 z-20 flex items-center gap-1.5 lg:gap-2 bg-[#FFFBF2]/95 backdrop-blur-xs border border-[#E8DEC8] rounded-full px-2.5 py-1 lg:py-1.5 shadow-xs">
                <button
                  type="button"
                  onClick={goToPrev}
                  aria-label="Imagen anterior"
                  className="hidden lg:flex w-7 h-7 rounded-full items-center justify-center text-[#174B3D] hover:bg-[#174B3D]/10 transition-colors cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <div className="flex items-center gap-1.5 lg:px-1">
                  {HERO_SLIDES.map((slide, idx) => (
                    <button
                      key={slide.desktopSrc}
                      type="button"
                      onClick={() => goToSlide(idx)}
                      aria-label={`Ver imagen ${idx + 1} de ${HERO_SLIDES.length}`}
                      aria-current={idx === activeSlide ? "true" : undefined}
                      className={`h-1.5 lg:h-2 rounded-full transition-all cursor-pointer ${
                        idx === activeSlide
                          ? "w-5 lg:w-6 bg-[#174B3D]"
                          : "w-1.5 lg:w-2 bg-[#174B3D]/30 hover:bg-[#174B3D]/55"
                      }`}
                    />
                  ))}
                </div>
                <button
                  type="button"
                  onClick={goToNext}
                  aria-label="Siguiente imagen"
                  className="hidden lg:flex w-7 h-7 rounded-full items-center justify-center text-[#174B3D] hover:bg-[#174B3D]/10 transition-colors cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Subtítulo centrado debajo del banner en móvil (estilo editorial protagónico) */}
            <p className="lg:hidden text-center text-stone-700 text-[13.5px] sm:text-[15px] font-medium leading-snug mb-3">
              Elige el estilo que más le va, sube su foto y mira gratis cómo
              quedaría su cuadro personalizado.
            </p>

            {/* BLOQUE CTA PRINCIPAL UPLOAD-FIRST (ESTILO FRAME & TAIL) + MICRO-CONFIANZA */}
            <div className="relative z-10 lg:pt-5 flex flex-col items-stretch lg:items-start gap-2">
              <input
                ref={heroUploadInputRef}
                type="file"
                accept="image/*"
                onChange={handleHeroDirectUpload}
                className="hidden"
                aria-label="Sube la foto de tu mascota para ver tu vista previa gratis"
              />

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full lg:w-auto">
                <button
                  type="button"
                  disabled={isPreparingUpload}
                  onClick={() => heroUploadInputRef.current?.click()}
                  className={`relative overflow-hidden w-full sm:w-auto min-h-[50px] inline-flex items-center justify-center gap-2.5 bg-[#174B3D] hover:bg-[#0E2F26] disabled:opacity-70 text-white px-6 lg:px-7 py-3.5 rounded-full font-bold text-[15px] lg:text-base transition-all active:scale-[0.98] group cursor-pointer ${
                    ENABLE_HOLIDAY_THEME
                      ? "border border-[#d9b574]/80 shadow-[0_6px_20px_rgba(23,75,61,0.32),0_0_0_2px_rgba(198,162,108,0.18)]"
                      : "shadow-md hover:shadow-lg"
                  }`}
                >
                  {ENABLE_HOLIDAY_THEME && (
                    <span
                      aria-hidden="true"
                      className="ap-shimmer-sweep pointer-events-none absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/25 to-transparent"
                    />
                  )}
                  {isPreparingUpload ? (
                    <Loader2 className="w-4 h-4 text-[#f0d59c] animate-spin shrink-0" />
                  ) : (
                    <Upload className="w-4 h-4 text-[#f0d59c] shrink-0" />
                  )}
                  <span>
                    {isPreparingUpload
                      ? "Preparando tu foto..."
                      : "Sube tu foto ahora"}
                  </span>
                  {!isPreparingUpload && (
                    <ArrowRight className="w-4 h-4 shrink-0 transition-transform group-hover:translate-x-1" />
                  )}
                </button>

                <Link
                  href="/products"
                  className="inline-flex items-center justify-center gap-1.5 min-h-[46px] px-5 py-2.5 rounded-full bg-white/95 hover:bg-white border border-[#E8DEC8] hover:border-[#174B3D]/40 text-[#174B3D] font-bold text-xs sm:text-sm shadow-2xs transition-colors"
                >
                  <span>Explorar estilos</span>
                </Link>
              </div>

              <div className="flex flex-wrap items-center justify-center lg:justify-start gap-x-2 gap-y-1 text-[11.5px] sm:text-xs font-semibold text-stone-600 lg:text-stone-700">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#174B3D] shrink-0" />
                  <span>Vista previa gratis · Sin registro · ~15 seg</span>
                </span>
                {resolvedFromPrice !== null && (
                  <span className="inline-flex items-baseline gap-1 px-2 py-0.5 rounded-full bg-white/95 border border-[#E8DEC8] text-[#174B3D] font-bold">
                    <span className="text-stone-500 font-semibold">Desde</span>
                    {resolvedOriginalFromPrice &&
                      resolvedOriginalFromPrice > resolvedFromPrice && (
                        <span className="line-through text-stone-400 text-[10.5px] tabular-nums">
                          S/ {formatHeroPrice(resolvedOriginalFromPrice)}
                        </span>
                      )}
                    <span className="text-[#9B1C24] font-extrabold tabular-nums">
                      S/ {formatHeroPrice(resolvedFromPrice)}
                    </span>
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ========================================================= */}
      {/* 2. FRANJA DE CONFIANZA: Destructores de objeciones Perú   */}
      {/* ========================================================= */}
      <div className="w-full bg-[#FAF7F2] border-y border-[#E8DEC8] py-3.5 sm:py-4 md:py-5 px-4">
        {/* Mobile: 3 iconos circulares limpios (estilo protagónico sin sobrecarga) */}
        <div className="max-w-lg mx-auto grid grid-cols-3 gap-2 md:hidden text-center">
          <div className="flex flex-col items-center gap-1.5">
            <span className="w-10 h-10 rounded-full bg-[#174B3D] text-[#f4dcab] flex items-center justify-center shadow-xs">
              <CheckCircle2 className="w-5 h-5" />
            </span>
            <span className="text-[11px] font-bold text-[#174B3D] leading-tight">
              Apruebas gratis
            </span>
          </div>

          <div className="flex flex-col items-center gap-1.5">
            <span className="w-10 h-10 rounded-full bg-[#174B3D] text-[#f4dcab] flex items-center justify-center shadow-xs">
              <Frame className="w-5 h-5" />
            </span>
            <span className="text-[11px] font-bold text-[#174B3D] leading-tight">
              Lienzo 300 DPI
            </span>
          </div>

          <div className="flex flex-col items-center gap-1.5">
            <span className="w-10 h-10 rounded-full bg-[#174B3D] text-[#f4dcab] flex items-center justify-center shadow-xs">
              <Truck className="w-5 h-5" />
            </span>
            <span className="text-[11px] font-bold text-[#174B3D] leading-tight">
              Delivery Lima
            </span>
          </div>
        </div>

        {/* Desktop: 4 pilares en línea */}
        <div className="hidden md:grid max-w-7xl mx-auto grid-cols-4 divide-x divide-[#E8DEC8]">
          <div className="flex items-center justify-center gap-2 py-1 px-4 text-[#174B3D] font-bold text-[15px]">
            <CheckCircle2 className="w-5 h-5 text-[#174B3D] shrink-0" />
            <span className="leading-tight">Apruebas el diseño gratis</span>
          </div>

          <div className="flex items-center justify-center gap-2 py-1 px-4 text-[#174B3D] font-bold text-[15px]">
            <Frame className="w-5 h-5 text-[#174B3D] shrink-0" />
            <span className="leading-tight">Lienzo 300 DPI listo</span>
          </div>

          <div className="flex items-center justify-center gap-2 py-1 px-4 text-[#174B3D] font-bold text-[15px]">
            <Truck className="w-5 h-5 text-[#174B3D] shrink-0" />
            <span className="leading-tight">Delivery incluido Lima</span>
          </div>

          <div className="flex items-center justify-center gap-2 py-1 px-4 text-[#174B3D] font-bold text-[15px]">
            <ShieldCheck className="w-5 h-5 text-[#174B3D] shrink-0" />
            <span className="leading-tight">Tarjetas y Yape seguros</span>
          </div>
        </div>
      </div>
    </section>
  );
}
