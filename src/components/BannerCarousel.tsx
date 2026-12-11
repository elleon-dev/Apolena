"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  Palette,
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Truck,
  MessageCircle,
  Frame,
  Hand,
  Gift,
  Sparkles,
} from "lucide-react";
import { ENABLE_HOLIDAY_THEME } from "@/lib/seasonal-theme";
import { HeroHolidayDecor } from "@/components/HeroHolidayDecor";

import { parseDiscountEndTimestamp } from "@/lib/pricing-discounts";

interface HeroSlide {
  src: string;
  alt: string;
  desktopPosition: string;
  mobilePosition: string;
}

const HERO_SLIDES: HeroSlide[] = [
  {
    src: "/banners/hero-slide-1.webp",
    alt: "Retrato personalizado de gato estilo Papá Noel en cuadro canvas Apolena montado en sala",
    desktopPosition: "object-right",
    mobilePosition: "object-[86%_center]",
  },
  {
    src: "/banners/hero-slide-2.webp",
    alt: "Retrato personalizado de gato estilo Navidad Andina en cuadro canvas Apolena junto a su dueña",
    desktopPosition: "object-right",
    mobilePosition: "object-[88%_center]",
  },
  {
    src: "/banners/hero-slide-3.webp",
    alt: "Retrato personalizado de perro estilo Duende Navideño en cuadro canvas Apolena junto a su dueña",
    desktopPosition: "object-right",
    mobilePosition: "object-[88%_center]",
  },
];

const HERO_AUTOPLAY_MS = 5000;

export interface HeroPromoPricing {
  fromPricePen: number;
  originalFromPricePen: number;
  badgeLabel: string;
  campaignLabel?: string | null;
  endsAt?: string | null;
}

export interface HeroProductOffer {
  slug: string;
  label: string;
  hint?: string;
  href: string;
  fromPricePen: number;
  originalFromPricePen: number;
  badgeLabel?: string | null;
}

interface BannerCarouselProps {
  heroPromo?: HeroPromoPricing | null;
  productOffers?: HeroProductOffer[];
}

function formatShortEndDate(endsAt?: string | null): string | null {
  if (!endsAt) return null;
  const ms = parseDiscountEndTimestamp(endsAt);
  if (ms === null) return null;
  return new Date(ms).toLocaleDateString("es-PE", {
    day: "2-digit",
    month: "short",
    timeZone: "America/Lima",
  });
}

export default function BannerCarousel({
  heroPromo = null,
  productOffers = [],
}: BannerCarouselProps) {
  const promoEndLabel = formatShortEndDate(heroPromo?.endsAt);
  const cleanBadgeText = heroPromo?.badgeLabel
    ? heroPromo.badgeLabel.replace(/^-/, "")
    : null;

  const resolvedOffers: HeroProductOffer[] =
    productOffers.length > 0
      ? productOffers
      : [
          {
            slug: "cuadros-personalizados",
            label: "Estilos Personalizados",
            hint: "Con IA · 20+ estilos",
            href: "/products/cuadros-personalizados?step=1",
            fromPricePen: heroPromo ? heroPromo.fromPricePen : 160,
            originalFromPricePen: heroPromo
              ? heroPromo.originalFromPricePen
              : 160,
            badgeLabel: heroPromo?.badgeLabel || null,
          },
        ];

  const renderOfferCards = (isMobile: boolean) => (
    <div
      className={`grid gap-2 ${
        resolvedOffers.length >= 2 ? "grid-cols-2" : "grid-cols-1"
      }`}
    >
      {resolvedOffers.map((offer) => {
        const hasDiscount = offer.originalFromPricePen > offer.fromPricePen;
        return (
          <Link
            key={offer.slug}
            href={offer.href}
            className={`group flex flex-col justify-between rounded-xl border border-[#DECFBE] bg-[#FAF0E4]/95 hover:bg-[#F5E6D3] hover:border-[#174B3D]/45 transition-all shadow-xs active:scale-[0.99] ${
              isMobile ? "px-3 py-2.5" : "px-3.5 py-2.5 backdrop-blur-xs"
            }`}
          >
            <div className="flex items-start justify-between gap-1">
              <span className="text-[11px] font-bold text-[#174B3D] leading-tight">
                {offer.label}
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-[#174B3D]/70 group-hover:text-[#174B3D] group-hover:translate-x-0.5 transition-all shrink-0 mt-0.5" />
            </div>

            {offer.hint && (
              <span className="text-[10px] text-stone-500 font-medium mt-0.5 leading-tight">
                {offer.hint}
              </span>
            )}

            <div className="mt-1.5 flex items-baseline gap-1 flex-wrap">
              <span className="text-[10px] font-semibold text-stone-600">
                Desde
              </span>
              <span
                className={`font-extrabold text-[#174B3D] tracking-tight whitespace-nowrap ${
                  isMobile ? "text-[15px]" : "text-base"
                }`}
              >
                S/ {offer.fromPricePen.toFixed(2)}
              </span>
            </div>

            {hasDiscount && (
              <div className="mt-1 flex items-center gap-1.5 flex-wrap">
                <span className="text-[11px] text-stone-400 line-through font-semibold whitespace-nowrap">
                  S/ {offer.originalFromPricePen.toFixed(2)}
                </span>
                {offer.badgeLabel && (
                  <span className="px-1.5 py-0.5 rounded-full bg-[#DC2626] text-white text-[10px] font-extrabold leading-none tracking-wide whitespace-nowrap">
                    {offer.badgeLabel}
                  </span>
                )}
              </div>
            )}
          </Link>
        );
      })}
    </div>
  );

  const [activeSlide, setActiveSlide] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const touchStartXRef = useRef<number | null>(null);

  const goToNext = useCallback(() => {
    setActiveSlide((prev) => (prev + 1) % HERO_SLIDES.length);
  }, []);

  const goToPrev = useCallback(() => {
    setActiveSlide(
      (prev) => (prev - 1 + HERO_SLIDES.length) % HERO_SLIDES.length,
    );
  }, []);

  useEffect(() => {
    if (typeof window === "undefined" || isPaused) return;
    const prefersReducedMotion = window.matchMedia?.(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    if (prefersReducedMotion) return;

    const timer = window.setInterval(goToNext, HERO_AUTOPLAY_MS);
    return () => window.clearInterval(timer);
  }, [isPaused, goToNext]);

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
      {/* 1. VERSIÓN DESKTOP: Carrusel Hero de alta nitidez         */}
      {/* ========================================================= */}
      <div
        className="hidden lg:flex relative w-full overflow-hidden min-h-[580px] xl:min-h-[640px] 2xl:min-h-[680px] items-center"
        onMouseEnter={() => setIsPaused(true)}
        onMouseLeave={() => setIsPaused(false)}
      >
        {/* Carrusel de imágenes con transición suave */}
        <div className="absolute inset-0 z-0">
          {HERO_SLIDES.map((slide, idx) => {
            const isActive = idx === activeSlide;
            return (
              <div
                key={slide.src}
                aria-hidden={!isActive}
                className={`absolute inset-0 transition-opacity duration-700 ease-in-out ${
                  isActive ? "opacity-100" : "opacity-0 pointer-events-none"
                }`}
              >
                <Image
                  src={slide.src}
                  alt={slide.alt}
                  fill
                  quality={92}
                  priority={idx === 0}
                  fetchPriority={idx === 0 ? "high" : "auto"}
                  className={`object-cover ${slide.desktopPosition}`}
                  sizes="100vw"
                />
              </div>
            );
          })}
          {/* Velo sutil adaptado a la paleta oficial Apolena (#FFFBF2) para legibilidad perfecta */}
          <div className="absolute inset-y-0 left-0 w-[42%] bg-gradient-to-r from-[#FFFBF2]/92 via-[#FFFBF2]/55 to-transparent pointer-events-none" />
        </div>

        {/* Decoración festiva de Navidad y Año Nuevo (adornos finos + nieve dorada suave) */}
        {ENABLE_HOLIDAY_THEME && <HeroHolidayDecor />}

        {/* Contenido Editorial alineado a la izquierda sobre la pared iluminada */}
        <div className="relative z-10 w-full max-w-7xl mx-auto px-6 lg:px-8 py-12 lg:py-16">
          <div className="max-w-[395px] xl:max-w-[450px] text-left space-y-4 xl:space-y-5">
            {/* Tag / Kicker Superior orientado a conversión */}
            {heroPromo ? (
              <div className="inline-flex flex-wrap items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#DC2626] text-white border border-white/25 shadow-sm text-[11px] sm:text-xs font-extrabold tracking-[0.08em] uppercase">
                <Sparkles className="w-3.5 h-3.5 text-[#FDE68A] shrink-0" />
                <span>
                  {heroPromo.campaignLabel || "OFERTA ESPECIAL"} ·{" "}
                  {cleanBadgeText} DTO.
                  {promoEndLabel ? ` HASTA EL ${promoEndLabel.toUpperCase()}` : ""}
                </span>
              </div>
            ) : ENABLE_HOLIDAY_THEME ? (
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#9B1C24] text-[#FFFBF2] border border-[#e2c287]/70 shadow-sm text-[11px] sm:text-xs font-bold tracking-[0.1em] uppercase">
                <Gift className="w-3.5 h-3.5 text-[#f0d59c] shrink-0" />
                <span>Especial Navidad &amp; Año Nuevo · El regalo perfecto</span>
              </div>
            ) : (
              <div className="inline-block">
                <span className="text-xs sm:text-sm font-bold tracking-[0.14em] text-[#174B3D] uppercase">
                  Retratos personalizados de mascotas
                </span>
              </div>
            )}

            {/* Titular Serif Principal */}
            <h1 className="font-serif text-4xl lg:text-[40px] xl:text-[46px] font-bold text-[#174B3D] leading-[1.12] tracking-tight">
              {ENABLE_HOLIDAY_THEME ? (
                <>
                  Tu mascota, el{" "}
                  <span className="text-[#9B1C24]">mejor regalo</span> de esta
                  Navidad.
                </>
              ) : (
                "Tu mascota, la protagonista de tu hogar."
              )}
            </h1>

            {/* Subtítulo Descriptivo */}
            <p className="text-stone-700 text-base lg:text-lg font-normal leading-relaxed max-w-lg">
              Transformamos su foto en un cuadro único en canvas, listo para colgar.
            </p>

            {/* Contenedor de Precios por Producto y Delivery */}
            <div className="pt-1 space-y-2.5">
              {renderOfferCards(false)}

              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center gap-1.5 bg-white/95 backdrop-blur-xs border border-[#DECFBE] px-3 py-1 rounded-full text-xs font-bold text-[#174B3D] shadow-xs">
                  <Truck className="w-3.5 h-3.5 text-[#174B3D]" />
                  <span>Delivery incluido</span>
                </div>
                <p className="text-xs text-stone-700 font-medium">
                  {heroPromo
                    ? "Descuento automático · Vista previa gratis antes de pagar."
                    : "Elige producto, tamaño y acabado."}
                </p>
              </div>
            </div>

            {/* CTAs y Enlaces de Confianza */}
            <div className="pt-2 xl:pt-4 flex flex-col items-start gap-3.5">
              <div className="flex flex-wrap items-center gap-3">
                <Link
                  href="/products/cuadros-personalizados?step=1"
                  className={`relative overflow-hidden inline-flex items-center justify-center gap-2.5 bg-[#174B3D] hover:bg-[#0E2F26] text-white px-8 py-3.5 rounded-full font-bold text-sm lg:text-base transition-all active:scale-95 group ${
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
                  <Sparkles className="w-4 h-4 text-[#f0d59c] shrink-0" />
                  <span>
                    {heroPromo && cleanBadgeText
                      ? `Crear mi cuadro con ${cleanBadgeText} DTO.`
                      : "Elegir mi estilo"}
                  </span>
                  <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                </Link>
              </div>

              {/* Enlace WhatsApp */}
              <a
                href="https://wa.me/51993920853?text=Hola%20Apolena%2C%20tengo%20una%20consulta%20sobre%20los%20cuadros%20personalizados"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#174B3D] hover:text-[#0E2F26] underline underline-offset-4 decoration-[#c6a26c] transition-colors"
              >
                <MessageCircle className="w-3.5 h-3.5 text-emerald-700" />
                <span>¿Dudas? Escríbenos por WhatsApp</span>
              </a>

              <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-stone-700 pt-1">
                <CheckCircle2 className="w-4 h-4 text-[#174B3D] shrink-0" />
                <span>Apruebas el diseño antes de imprimir</span>
              </div>
            </div>
          </div>
        </div>

        {/* Controles discretos del carrusel Desktop */}
        <div className="absolute bottom-5 right-6 xl:right-10 z-20 flex items-center gap-2 bg-[#FFFBF2]/90 backdrop-blur-sm border border-[#E8DEC8] rounded-full px-2.5 py-1.5 shadow-sm">
          <button
            type="button"
            onClick={goToPrev}
            aria-label="Imagen anterior"
            className="w-7 h-7 rounded-full flex items-center justify-center text-[#174B3D] hover:bg-[#174B3D]/10 transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <div className="flex items-center gap-1.5 px-1">
            {HERO_SLIDES.map((slide, idx) => (
              <button
                key={slide.src}
                type="button"
                onClick={() => setActiveSlide(idx)}
                aria-label={`Ver imagen ${idx + 1} de ${HERO_SLIDES.length}`}
                aria-current={idx === activeSlide ? "true" : undefined}
                className={`h-2 rounded-full transition-all cursor-pointer ${
                  idx === activeSlide
                    ? "w-6 bg-[#174B3D]"
                    : "w-2 bg-[#174B3D]/30 hover:bg-[#174B3D]/55"
                }`}
              />
            ))}
          </div>
          <button
            type="button"
            onClick={goToNext}
            aria-label="Siguiente imagen"
            className="w-7 h-7 rounded-full flex items-center justify-center text-[#174B3D] hover:bg-[#174B3D]/10 transition-colors cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* ========================================================= */}
      {/* 2. VERSIÓN MÓVIL / TABLET: Fiel a la maqueta original    */}
      {/* ========================================================= */}
      <div className="block lg:hidden relative px-4 sm:px-6 py-8 sm:py-10 bg-[#FAF7F2] overflow-hidden">
        {ENABLE_HOLIDAY_THEME && <HeroHolidayDecor />}
        <div className="relative z-10 max-w-lg mx-auto text-left">
          {/* Tag / Kicker Superior móvil */}
          {heroPromo ? (
            <div className="inline-flex flex-wrap items-center gap-1.5 px-3 py-1 rounded-full bg-[#DC2626] text-white border border-white/25 shadow-xs text-[10px] font-extrabold tracking-[0.08em] uppercase mb-2.5">
              <Sparkles className="w-3 h-3 text-[#FDE68A] shrink-0" />
              <span>
                {heroPromo.campaignLabel || "OFERTA"} · {cleanBadgeText} DTO.
                {promoEndLabel ? ` HASTA EL ${promoEndLabel.toUpperCase()}` : ""}
              </span>
            </div>
          ) : ENABLE_HOLIDAY_THEME ? (
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#9B1C24] text-[#FFFBF2] border border-[#e2c287]/70 shadow-xs text-[10px] font-bold tracking-[0.09em] uppercase mb-2.5">
              <Gift className="w-3 h-3 text-[#f0d59c] shrink-0" />
              <span>Especial Navidad &amp; Año Nuevo</span>
            </div>
          ) : (
            <span className="text-xs font-bold tracking-[0.14em] text-[#174B3D] uppercase block mb-2">
              Retratos personalizados de mascotas
            </span>
          )}

          {/* Titular */}
          <h1 className="font-serif text-3xl sm:text-4xl font-bold text-[#174B3D] leading-tight tracking-tight mb-3">
            {ENABLE_HOLIDAY_THEME ? (
              <>
                Tu mascota, el{" "}
                <span className="text-[#9B1C24]">mejor regalo</span> de esta
                Navidad.
              </>
            ) : (
              "Tu mascota, la protagonista de tu hogar."
            )}
          </h1>

          {/* Subtítulo */}
          <p className="text-stone-600 text-sm sm:text-base font-normal leading-relaxed mb-6">
            Transformamos su foto en un cuadro único en canvas, listo para colgar.
          </p>

          {/* Carrusel de imágenes en sala (móvil / tablet) */}
          <div
            className="relative w-full aspect-[16/10] sm:aspect-[16/9] rounded-2xl overflow-hidden shadow-xl border border-[#E8DEC8] mb-6 bg-[#FAF7F2] touch-pan-y"
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
          >
            {HERO_SLIDES.map((slide, idx) => {
              const isActive = idx === activeSlide;
              return (
                <div
                  key={slide.src}
                  aria-hidden={!isActive}
                  className={`absolute inset-0 transition-opacity duration-700 ease-in-out ${
                    isActive ? "opacity-100" : "opacity-0 pointer-events-none"
                  }`}
                >
                  <Image
                    src={slide.src}
                    alt={slide.alt}
                    fill
                    quality={92}
                    priority={idx === 0}
                    fetchPriority={idx === 0 ? "high" : "auto"}
                    className={`object-cover ${slide.mobilePosition}`}
                    sizes="(max-width: 768px) 100vw, 640px"
                  />
                </div>
              );
            })}

            {/* Controles del carrusel Mobile */}
            <button
              type="button"
              onClick={goToPrev}
              aria-label="Imagen anterior"
              className="absolute left-2.5 top-1/2 -translate-y-1/2 z-10 w-8 h-8 rounded-full bg-[#FFFBF2]/90 backdrop-blur-xs border border-[#E8DEC8] text-[#174B3D] flex items-center justify-center shadow-sm active:scale-95 transition-transform cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={goToNext}
              aria-label="Siguiente imagen"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 z-10 w-8 h-8 rounded-full bg-[#FFFBF2]/90 backdrop-blur-xs border border-[#E8DEC8] text-[#174B3D] flex items-center justify-center shadow-sm active:scale-95 transition-transform cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>

            <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 z-10 flex items-center gap-1.5 bg-[#FFFBF2]/90 backdrop-blur-xs border border-[#E8DEC8] rounded-full px-2.5 py-1 shadow-xs">
              {HERO_SLIDES.map((slide, idx) => (
                <button
                  key={slide.src}
                  type="button"
                  onClick={() => setActiveSlide(idx)}
                  aria-label={`Ver imagen ${idx + 1} de ${HERO_SLIDES.length}`}
                  aria-current={idx === activeSlide ? "true" : undefined}
                  className={`h-1.5 rounded-full transition-all cursor-pointer ${
                    idx === activeSlide
                      ? "w-5 bg-[#174B3D]"
                      : "w-1.5 bg-[#174B3D]/30"
                  }`}
                />
              ))}
            </div>
          </div>

          {/* Tarjetas de Precio por Producto y Delivery */}
          <div className="space-y-2.5 mb-5">
            {renderOfferCards(true)}

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-1.5 bg-white border border-[#DECFBE] px-3 py-1 rounded-full text-xs font-bold text-[#174B3D] shadow-xs">
                <Truck className="w-3.5 h-3.5 text-[#174B3D]" />
                <span>Delivery incluido</span>
              </div>
              <p className="text-xs text-stone-600 font-medium">
                {heroPromo
                  ? "Descuento automático · Vista previa gratis antes de pagar."
                  : "Elige producto, tamaño y acabado."}
              </p>
            </div>
          </div>

          {/* Botón CTA Principal */}
          <Link
            href="/products/cuadros-personalizados?step=1"
            className={`relative overflow-hidden w-full inline-flex items-center justify-center gap-2.5 bg-[#174B3D] hover:bg-[#0E2F26] text-white py-3.5 rounded-full font-bold text-sm active:scale-95 transition-all mb-3.5 ${
              ENABLE_HOLIDAY_THEME
                ? "border border-[#d9b574]/80 shadow-[0_6px_18px_rgba(23,75,61,0.3)]"
                : "shadow-md"
            }`}
          >
            <Sparkles className="w-4 h-4 text-[#f0d59c] shrink-0" />
            <span>
              {heroPromo && cleanBadgeText
                ? `Crear mi cuadro con ${cleanBadgeText} DTO.`
                : "Elegir mi estilo"}
            </span>
            <ArrowRight className="w-4 h-4" />
          </Link>

          {/* Enlace WhatsApp */}
          <div className="mb-3">
            <a
              href="https://wa.me/51993920853?text=Hola%20Apolena%2C%20tengo%20una%20consulta%20sobre%20los%20cuadros%20personalizados"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#174B3D] hover:text-[#0E2F26] underline underline-offset-4 decoration-[#c6a26c]"
            >
              <MessageCircle className="w-3.5 h-3.5 text-emerald-700" />
              <span>¿Dudas? Escríbenos por WhatsApp</span>
            </a>
          </div>

          {/* Garantía */}
          <div className="flex items-center gap-2 text-xs font-semibold text-stone-700">
            <CheckCircle2 className="w-4 h-4 text-[#174B3D] shrink-0" />
            <span>Apruebas el diseño antes de imprimir</span>
          </div>
        </div>
      </div>

      {/* ========================================================= */}
      {/* 3. FRANJA DE VALOR: 4 Columnas sin emojis                 */}
      {/* ========================================================= */}
      <div className="w-full bg-[#FAF7F2] border-y border-[#E8DEC8] py-4 sm:py-5 px-4">
        <div className="max-w-7xl mx-auto grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 md:gap-0 md:divide-x divide-[#E8DEC8] text-center">
          <div className="flex items-center justify-center gap-2.5 py-1 px-4 text-[#174B3D] font-bold text-sm sm:text-base">
            <Palette className="w-5 h-5 text-[#174B3D] shrink-0" />
            <span>Diseño personalizado</span>
          </div>

          <div className="flex items-center justify-center gap-2.5 py-1 px-4 text-[#174B3D] font-bold text-sm sm:text-base">
            <Frame className="w-5 h-5 text-[#174B3D] shrink-0" />
            <span>Canvas listo para colgar</span>
          </div>

          <div className="flex items-center justify-center gap-2.5 py-1 px-4 text-[#174B3D] font-bold text-sm sm:text-base">
            <Truck className="w-5 h-5 text-[#174B3D] shrink-0" />
            <span>Delivery incluido</span>
          </div>

          <div className="flex items-center justify-center gap-2.5 py-1 px-4 text-[#174B3D] font-bold text-sm sm:text-base">
            <Hand className="w-5 h-5 text-[#174B3D] shrink-0" />
            <span>Montado a mano</span>
          </div>
        </div>
      </div>
    </section>
  );
}
