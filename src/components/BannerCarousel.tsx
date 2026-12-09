"use client";

import React, { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  Palette,
  ArrowRight,
  CheckCircle2,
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

export interface HeroPromoPricing {
  fromPricePen: number;
  originalFromPricePen: number;
  badgeLabel: string;
  campaignLabel?: string | null;
  endsAt?: string | null;
}

interface BannerCarouselProps {
  heroPromo?: HeroPromoPricing | null;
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

export default function BannerCarousel({ heroPromo = null }: BannerCarouselProps) {
  const promoEndLabel = formatShortEndDate(heroPromo?.endsAt);
  const cleanBadgeText = heroPromo?.badgeLabel
    ? heroPromo.badgeLabel.replace(/^-/, "")
    : null;
  const desktopVideoRef = useRef<HTMLVideoElement>(null);
  const mobileVideoRef = useRef<HTMLVideoElement>(null);
  // Monta SOLO el video del viewport activo tras el primer pintado para que LCP y Meta Pixel carguen primero
  const [activeVideoMode, setActiveVideoMode] = useState<
    "none" | "desktop" | "mobile"
  >("none");

  useEffect(() => {
    if (typeof window === "undefined") return;
    const prefersReducedMotion = window.matchMedia?.(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const saveData = Boolean(
      (navigator as Navigator & { connection?: { saveData?: boolean } })
        .connection?.saveData,
    );
    if (prefersReducedMotion || saveData) return;

    const mq = window.matchMedia("(min-width: 1024px)");
    const syncMode = () => {
      setActiveVideoMode(mq.matches ? "desktop" : "mobile");
    };
    const timer = window.setTimeout(syncMode, 350);
    mq.addEventListener?.("change", syncMode);
    return () => {
      window.clearTimeout(timer);
      mq.removeEventListener?.("change", syncMode);
    };
  }, []);

  useEffect(() => {
    const video =
      activeVideoMode === "desktop"
        ? desktopVideoRef.current
        : activeVideoMode === "mobile"
          ? mobileVideoRef.current
          : null;
    if (!video) return;
    video.muted = true;
    video.defaultMuted = true;
    video.volume = 0;
    video.play().catch(() => {});
  }, [activeVideoMode]);

  return (
    <section
      aria-label="Presentación Principal de Apolena"
      className="relative w-full overflow-hidden bg-[#FAF7F2] text-[#141414]"
    >
      {/* ========================================================= */}
      {/* 1. VERSIÓN DESKTOP: Video en bucle infinito como protagonista */}
      {/* ========================================================= */}
      <div className="hidden lg:flex relative w-full overflow-hidden min-h-[580px] xl:min-h-[640px] 2xl:min-h-[700px] items-center">
        {/* Póster de alta fidelidad + Video Hero en bucle sin velos pesados */}
        <div className="absolute inset-0 z-0">
          <Image
            src="/banners/hero-pc.webp"
            alt="Retrato personalizado de mascota en cuadro canvas de tela Apolena montado en sala"
            fill
            priority
            fetchPriority="high"
            className="object-cover object-[right_top] xl:object-[82%_0%]"
            sizes="100vw"
          />
          {activeVideoMode === "desktop" && (
            <video
              ref={desktopVideoRef}
              src="/banners/hero-bg-desktop.mp4"
              poster="/banners/hero-pc.webp"
              autoPlay
              loop
              muted
              playsInline
              preload="metadata"
              aria-hidden="true"
              className="absolute inset-0 w-full h-full object-cover object-[right_top] xl:object-[82%_0%] pointer-events-none"
            />
          )}
          {/* Velo sutil adaptado a la paleta oficial Apolena (#FFFBF2) para legibilidad perfecta */}
          <div className="absolute inset-y-0 left-0 w-[48%] bg-gradient-to-r from-[#FFFBF2]/95 via-[#FFFBF2]/60 to-transparent pointer-events-none" />
        </div>

        {/* Decoración festiva de Navidad y Año Nuevo (adornos finos + nieve dorada suave) */}
        {ENABLE_HOLIDAY_THEME && <HeroHolidayDecor />}

        {/* Contenido Editorial alineado a la izquierda sobre la pared iluminada */}
        <div className="relative z-10 w-full max-w-7xl mx-auto px-6 lg:px-8 py-12 lg:py-16">
          <div className="max-w-lg xl:max-w-xl text-left space-y-4 xl:space-y-5">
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
            <h1 className="font-serif text-4xl lg:text-5xl xl:text-[54px] font-bold text-[#174B3D] leading-[1.12] tracking-tight">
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

            {/* Contenedor de Precio y Delivery */}
            <div className="pt-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="inline-flex items-center gap-2 bg-[#FAF0E4]/95 backdrop-blur-xs border border-[#DECFBE] px-4 py-2 rounded-xl text-[#174B3D] shadow-xs">
                  <span className="font-extrabold text-base lg:text-lg tracking-tight whitespace-nowrap">
                    Desde S/{" "}
                    {(heroPromo ? heroPromo.fromPricePen : 160).toFixed(2)}
                  </span>
                  {heroPromo &&
                    heroPromo.originalFromPricePen > heroPromo.fromPricePen && (
                      <>
                        <span className="text-xs text-stone-400 line-through font-semibold whitespace-nowrap">
                          S/ {heroPromo.originalFromPricePen.toFixed(2)}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-[#DC2626] text-white text-[11px] font-extrabold tracking-wide whitespace-nowrap">
                          {heroPromo.badgeLabel}
                        </span>
                      </>
                    )}
                </div>

                <div className="inline-flex items-center gap-1.5 bg-white/95 backdrop-blur-xs border border-[#DECFBE] px-3.5 py-1.5 rounded-full text-xs font-bold text-[#174B3D] shadow-xs">
                  <Truck className="w-3.5 h-3.5 text-[#174B3D]" />
                  <span>Delivery incluido</span>
                </div>
              </div>

              <p className="text-xs text-stone-700 mt-2 font-medium">
                {heroPromo
                  ? "Descuento aplicado automáticamente · Ves la vista previa gratis antes de pagar."
                  : "Elige tamaño y acabado para ver tu precio final."}
              </p>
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

          {/* Video e Imagen Póster de la composición en sala */}
          <div className="relative w-full aspect-[4/5] sm:aspect-[3/4] rounded-2xl overflow-hidden shadow-xl border border-[#E8DEC8] mb-6 bg-[#FAF7F2]">
            <Image
              src="/banners/hero-movil.webp"
              alt="Retrato personalizado de mascota en cuadro canvas de tela Apolena montado en sala"
              fill
              priority
              fetchPriority="high"
              className="object-cover object-top"
              sizes="(max-width: 768px) 100vw, 600px"
            />
            {activeVideoMode === "mobile" && (
              <video
                ref={mobileVideoRef}
                src="/banners/hero-bg-mobile.mp4"
                poster="/banners/hero-movil.webp"
                autoPlay
                loop
                muted
                playsInline
                preload="metadata"
                aria-hidden="true"
                className="absolute inset-0 w-full h-full object-cover object-[right_center] pointer-events-none"
              />
            )}
          </div>

          {/* Píldora de Precio y Delivery */}
          <div className="flex flex-wrap items-center gap-2 mb-2">
            <div className="inline-flex items-center gap-2 bg-[#FAF0E4] border border-[#DECFBE] px-3.5 py-2 rounded-xl text-[#174B3D]">
              <span className="font-extrabold text-base tracking-tight whitespace-nowrap">
                Desde S/ {(heroPromo ? heroPromo.fromPricePen : 160).toFixed(2)}
              </span>
              {heroPromo &&
                heroPromo.originalFromPricePen > heroPromo.fromPricePen && (
                  <>
                    <span className="text-xs text-stone-400 line-through font-semibold whitespace-nowrap">
                      S/ {heroPromo.originalFromPricePen.toFixed(2)}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-[#DC2626] text-white text-[10px] font-extrabold tracking-wide whitespace-nowrap">
                      {heroPromo.badgeLabel}
                    </span>
                  </>
                )}
            </div>

            <div className="inline-flex items-center gap-1.5 bg-white border border-[#DECFBE] px-3.5 py-1.5 rounded-full text-xs font-bold text-[#174B3D] shadow-xs">
              <Truck className="w-3.5 h-3.5 text-[#174B3D]" />
              <span>Delivery incluido</span>
            </div>
          </div>

          <p className="text-xs text-stone-600 font-medium mb-5">
            {heroPromo
              ? "Descuento aplicado automáticamente · Ves la vista previa gratis antes de pagar."
              : "Elige tamaño y acabado para ver tu precio final."}
          </p>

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
