"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  ArrowRight,
  CheckCircle2,
  Frame,
  Sparkles,
  Star,
  Truck,
} from "lucide-react";
import { GalleryPortraitCard } from "@/components/GalleryPortraitCard";
import type { HomeUnifiedCatalogItem } from "@/lib/home-catalog-mix";
import {
  SESSION_PHOTO_CHANGE_EVENT,
  loadSessionStudioPhoto,
} from "@/lib/studio-photo-cache";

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

/**
 * Estante editorial curado de 4 tarjetas enmarcadas (4 cols desktop · 2 cols móvil).
 * Inspirado en los bloques "Best sellers" / "Just dropped" de Frame & Tail,
 * adaptado al lujo cálido y precios reales de Apolena.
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
}) {
  const hasSessionPhoto = useHasSessionStudioPhoto();

  if (items.length === 0) return null;

  return (
    <section
      id={sectionId}
      className={`relative py-9 sm:py-14 text-[#141414] scroll-mt-20 ${
        surface === "warm"
          ? "bg-[#FAF4E8]/75 border-y border-[#ECE1CE]"
          : "bg-[#FFFBF2]"
      }`}
    >
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-5 sm:mb-7">
          <div className="space-y-1">
            {eyebrow && (
              <span className="inline-block text-[10.5px] sm:text-xs font-bold uppercase tracking-[0.16em] text-[#94713F]">
                {eyebrow}
              </span>
            )}
            <h2 className="font-serif text-[26px] sm:text-4xl font-bold text-[#174B3D] tracking-tight leading-[1.08]">
              {title}{" "}
              {titleHighlight && (
                <span className="italic text-[#9B1C24]">{titleHighlight}</span>
              )}
            </h2>
            {subtitle && (
              <p className="text-xs sm:text-sm text-stone-600 max-w-xl">
                {subtitle}
              </p>
            )}
          </div>

          <Link
            href={ctaHref}
            className="hidden sm:inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-[#174B3D] hover:text-[#9B1C24] border-b border-[#c6a26c] pb-0.5 shrink-0 transition-colors group"
          >
            <span>{ctaLabel}</span>
            <ArrowRight className="w-3.5 h-3.5 text-[#c6a26c] transition-transform group-hover:translate-x-0.5" />
          </Link>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-3.5 gap-y-6 sm:gap-x-5 sm:gap-y-7">
          {items.slice(0, 4).map((item, idx) => (
            <GalleryPortraitCard
              key={item.id}
              item={item}
              priority={sectionId === "mas-vendidos" && idx < 4}
              deferPaint={sectionId !== "mas-vendidos"}
              hasSessionPhoto={hasSessionPhoto}
            />
          ))}
        </div>

        <div className="mt-7 sm:mt-9 flex justify-center">
          <Link
            href={ctaHref}
            className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-full bg-white hover:bg-[#174B3D] text-[#174B3D] hover:text-white border border-[#174B3D]/25 hover:border-[#174B3D] text-xs sm:text-sm font-bold shadow-2xs transition-all group"
          >
            <span>{ctaLabel}</span>
            <ArrowRight className="w-3.5 h-3.5 text-[#c6a26c] group-hover:text-[#f0d59c] transition-transform group-hover:translate-x-0.5" />
          </Link>
        </div>
      </div>
    </section>
  );
}

/**
 * Grilla visual 3×2 de Colecciones y Formatos (estilo editorial Frame & Tail).
 * Combina los formatos exclusivos de Apolena (Cuadros Dúo, Retrato a Lápiz, Fotolienzo)
 * con las colecciones reales del catálogo en BD.
 */
export function HomeCollectionsGrid({
  tiles,
}: {
  tiles: HomeCollectionTile[];
}) {
  if (tiles.length === 0) return null;

  return (
    <section
      id="colecciones"
      aria-label="Colecciones de cuadros personalizados"
      className="cv-auto py-10 sm:py-16 bg-[#FAF4E8]/70 border-y border-[#ECE1CE] text-[#141414] scroll-mt-20"
    >
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-6 sm:mb-8">
          <div className="space-y-1">
            <span className="inline-block text-[10.5px] sm:text-xs font-bold uppercase tracking-[0.16em] text-[#94713F]">
              Formatos y Universos
            </span>
            <h2 className="font-serif text-[26px] sm:text-4xl font-bold text-[#174B3D] tracking-tight leading-[1.08]">
              Explora nuestras <span className="italic text-[#9B1C24]">colecciones</span>
            </h2>
            <p className="text-xs sm:text-sm text-stone-600 max-w-xl">
              Desde retratos reales y épicos hasta dúos de 2 mascotas, dibujo a lápiz y fotolienzo HD.
            </p>
          </div>

          <Link
            href="/products"
            className="hidden sm:inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-[#174B3D] hover:text-[#9B1C24] border-b border-[#c6a26c] pb-0.5 shrink-0 transition-colors group"
          >
            <span>Ver todas las colecciones</span>
            <ArrowRight className="w-3.5 h-3.5 text-[#c6a26c] transition-transform group-hover:translate-x-0.5" />
          </Link>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-5">
          {tiles.slice(0, 6).map((tile) => {
            const isDataImage = tile.imageSrc.startsWith("data:");
            return (
              <Link
                key={tile.id}
                href={tile.href}
                className="group relative block aspect-[4/5] sm:aspect-[16/11] rounded-2xl sm:rounded-3xl overflow-hidden bg-[#173A30] border border-[#E5D7C0]/80 shadow-[0_10px_28px_-12px_rgba(23,75,61,0.28)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#174B3D]"
              >
                <Image
                  src={tile.imageSrc}
                  alt={tile.imageAlt}
                  fill
                  quality={80}
                  loading="lazy"
                  unoptimized={isDataImage}
                  sizes="(min-width: 1024px) 32vw, 48vw"
                  className={`object-cover ${tile.imagePosition || "object-top"} transition-transform duration-500 ease-out group-hover:scale-[1.05]`}
                />

                {/* Velo degradado inferior para contraste editorial perfecto */}
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-t from-[#0D231D]/90 via-[#0D231D]/30 to-transparent transition-opacity duration-300 group-hover:from-[#0D231D]/95"
                />

                {tile.tag && (
                  <span className="absolute top-2.5 left-2.5 sm:top-3.5 sm:left-3.5 px-2.5 py-0.5 rounded-full bg-[#174B3D] text-[#f4dcab] border border-[#e6c88e]/60 text-[9.5px] sm:text-[10.5px] font-extrabold uppercase tracking-wider shadow-sm">
                    {tile.tag}
                  </span>
                )}

                <div className="absolute inset-x-0 bottom-0 p-3 sm:p-5 flex items-end justify-between gap-2.5">
                  <div className="min-w-0 space-y-0.5">
                    <h3 className="font-serif text-[15px] sm:text-xl font-bold text-white leading-tight line-clamp-2">
                      {tile.title}
                    </h3>
                    <p className="text-[11px] sm:text-xs text-white/85 leading-snug line-clamp-2">
                      {tile.subtitle}
                    </p>
                  </div>

                  <span
                    aria-hidden="true"
                    className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-white/95 group-hover:bg-[#f0d59c] text-[#174B3D] flex items-center justify-center shrink-0 shadow-md transition-all duration-300 group-hover:translate-x-0.5"
                  >
                    <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  </span>
                </div>
              </Link>
            );
          })}
        </div>

        <div className="mt-7 sm:mt-9 flex justify-center sm:hidden">
          <Link
            href="/products"
            className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-full bg-white hover:bg-[#174B3D] text-[#174B3D] hover:text-white border border-[#174B3D]/25 text-xs font-bold shadow-2xs transition-all"
          >
            <span>Ver todas las colecciones</span>
            <ArrowRight className="w-3.5 h-3.5 text-[#c6a26c]" />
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
      className="cv-auto py-10 sm:py-16 bg-[#FFFBF2] text-[#141414]"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="rounded-3xl sm:rounded-[32px] bg-[#FAF4E8] border border-[#E6D7BE] overflow-hidden shadow-[0_18px_48px_-24px_rgba(23,75,61,0.22)] grid grid-cols-1 lg:grid-cols-12 items-stretch">
          {/* Columna Izquierda: Narrativa emocional + métricas verificadas */}
          <div className="lg:col-span-6 p-6 sm:p-10 lg:p-12 flex flex-col justify-center space-y-5">
            <div className="space-y-2.5">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#174B3D]/10 text-[#174B3D] text-[10.5px] sm:text-xs font-bold uppercase tracking-[0.14em]">
                <Sparkles className="w-3.5 h-3.5 text-[#94713F]" />
                <span>El regalo que más emociona</span>
              </span>

              <h2 className="font-serif text-[26px] sm:text-4xl lg:text-[42px] font-bold text-[#174B3D] leading-[1.08] tracking-tight">
                Un regalo que nunca esperarán{" "}
                <span className="italic text-[#9B1C24]">
                  — y jamás olvidarán.
                </span>
              </h2>

              <p className="text-xs sm:text-[15px] text-stone-700 leading-relaxed">
                Cada retrato se imprime en lienzo Fine Art a 300 DPI, tensado a
                mano sobre bastidor de madera y listo para colgar. Apruebas tu
                vista previa gratis antes de pagar, desde{" "}
                {hasPromo && originalFromPricePen ? (
                  <>
                    <span className="line-through text-stone-400 tabular-nums">
                      S/ {originalFromPricePen}
                    </span>{" "}
                    <strong className="text-[#9B1C24] font-extrabold tabular-nums">
                      S/ {fromPricePen}
                    </strong>
                  </>
                ) : (
                  <strong className="text-[#174B3D] font-extrabold tabular-nums">
                    S/ {fromPricePen}
                  </strong>
                )}
                .
              </p>
            </div>

            {/* 2 Tarjetas de confianza real (datos verificados de Apolena) */}
            <div className="grid grid-cols-2 gap-3 pt-1">
              <div className="rounded-2xl bg-white border border-[#E8DEC8] p-3.5 sm:p-4 space-y-1">
                <div className="flex items-center gap-1 text-[#FBBC05]">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Star
                      key={i}
                      className="w-3.5 h-3.5 fill-[#FBBC05] text-[#FBBC05]"
                    />
                  ))}
                </div>
                <p className="font-serif text-lg sm:text-xl font-bold text-[#174B3D] leading-tight">
                  5.0 en Google
                </p>
                <p className="text-[11px] text-stone-500">
                  +100 clientes reales en Perú
                </p>
              </div>

              <div className="rounded-2xl bg-white border border-[#E8DEC8] p-3.5 sm:p-4 space-y-1">
                <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#174B3D]/10 text-[#174B3D]">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                </span>
                <p className="font-serif text-lg sm:text-xl font-bold text-[#174B3D] leading-tight">
                  100% Gratis
                </p>
                <p className="text-[11px] text-stone-500">
                  Vista previa en ~15 seg sin registro
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                href="/products/cuadros-personalizados?step=1"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-full bg-[#174B3D] hover:bg-[#0E2F26] text-white text-sm font-bold shadow-md transition-all active:scale-[0.98] group"
              >
                <Sparkles className="w-4 h-4 text-[#f0d59c]" />
                <span>Crear mi retrato gratis</span>
                <ArrowRight className="w-4 h-4 text-[#f0d59c] transition-transform group-hover:translate-x-0.5" />
              </Link>

              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-600">
                <Truck className="w-4 h-4 text-[#174B3D]" />
                <span>Delivery incluido en Lima</span>
              </span>
            </div>
          </div>

          {/* Columna Derecha: Fotografía real de entrega en hogar peruano */}
          <div className="lg:col-span-6 relative min-h-[300px] sm:min-h-[380px] lg:min-h-full bg-[#173A30]">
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
            <div className="absolute bottom-4 left-4 right-4 sm:bottom-5 sm:left-5 sm:right-auto inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-white/95 backdrop-blur-xs border border-[#E8DEC8] shadow-md text-[11px] sm:text-xs font-bold text-[#174B3D]">
              <Frame className="w-3.5 h-3.5 text-[#94713F] shrink-0" />
              <span>Entrega real · Lienzo algodón 300 DPI listo para colgar</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
