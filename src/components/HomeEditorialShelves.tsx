"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  ArrowRight,
  CheckCircle2,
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
 * Estante editorial curado de 4 tarjetas (4 cols desktop · 2 cols móvil).
 * Soporta modo `minimal` (estilo limpio Frame & Tail: título centrado, imagen,
 * badge de descuento, nombre y rating) y modo `full` (con precio y botón).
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

  if (items.length === 0) return null;

  return (
    <section
      id={sectionId}
      className={`relative py-10 sm:py-16 text-[#111816] scroll-mt-20 ${
        surface === "warm"
          ? "bg-[#F6F8F7] border-y border-[#E6ECE9]"
          : "bg-white"
      }`}
    >
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8">
        {isMinimal ? (
          <div className="text-center mb-7 sm:mb-9">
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
              className="hidden sm:inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-primary hover:text-[#B87D14] border-b border-[#D99B26]/60 pb-0.5 shrink-0 transition-colors group"
            >
              <span>{ctaLabel}</span>
              <ArrowRight className="w-3.5 h-3.5 text-[#D99B26] transition-transform group-hover:translate-x-0.5" />
            </Link>
          </div>
        )}

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-4 gap-y-7 sm:gap-x-6 sm:gap-y-8">
          {items.slice(0, 4).map((item, idx) => {
            if (isMinimal) {
              const slug = resolveEngagementSlug(item.id);
              const { likes } = getCounts(slug);
              return (
                <MinimalShelfPortraitCard
                  key={item.id}
                  item={item}
                  priority={sectionId === "mas-vendidos" && idx < 4}
                  deferPaint={sectionId !== "mas-vendidos"}
                  hasSessionPhoto={hasSessionPhoto}
                  fallbackDiscountText={fallbackDiscountText}
                  likesCount={likes}
                  liked={isLiked(slug)}
                  onToggleLike={() => void toggleLike(slug)}
                />
              );
            }
            return (
              <GalleryPortraitCard
                key={item.id}
                item={item}
                priority={sectionId === "mas-vendidos" && idx < 4}
                deferPaint={sectionId !== "mas-vendidos"}
                hasSessionPhoto={hasSessionPhoto}
              />
            );
          })}
        </div>

        <div className="mt-8 sm:mt-10 flex justify-center">
          <Link
            href={ctaHref}
            className="inline-flex items-center justify-center gap-2 px-7 py-3 rounded-full bg-[#111816] hover:bg-primary text-white text-xs sm:text-sm font-bold shadow-xs transition-all group"
          >
            <span>{ctaLabel}</span>
            {!isMinimal && (
              <ArrowRight className="w-3.5 h-3.5 text-[#F5C451] transition-transform group-hover:translate-x-0.5" />
            )}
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
      className="cv-auto py-10 sm:py-16 bg-[#F6F8F7] border-y border-[#E6ECE9] text-[#111816] scroll-mt-20"
    >
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center mb-7 sm:mb-9">
          <h2 className="font-serif text-[28px] sm:text-4xl font-bold text-[#111816] tracking-tight leading-tight">
            Nuestras <span className="text-primary">colecciones</span>
          </h2>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-5">
          {tiles.slice(0, 6).map((tile) => {
            const isDataImage = tile.imageSrc.startsWith("data:");
            return (
              <Link
                key={tile.id}
                href={tile.href}
                className="group relative block aspect-[4/5] sm:aspect-[16/11] rounded-2xl overflow-hidden bg-[#111816] shadow-[0_8px_24px_-10px_rgba(17,24,22,0.18)] hover:shadow-[0_14px_32px_-10px_rgba(18, 46, 35,0.24)] transition-all duration-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <Image
                  src={tile.imageSrc}
                  alt={tile.imageAlt}
                  fill
                  quality={82}
                  loading="lazy"
                  unoptimized={isDataImage}
                  sizes="(min-width: 1024px) 32vw, 48vw"
                  className={`object-cover ${tile.imagePosition || "object-top"} transition-transform duration-500 ease-out group-hover:scale-[1.04]`}
                />

                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-t from-black/65 via-black/15 to-transparent transition-opacity duration-300 group-hover:from-black/75"
                />

                <div className="absolute inset-x-0 bottom-0 p-3.5 sm:p-5">
                  <h3 className="font-sans text-base sm:text-xl font-bold text-white leading-tight drop-shadow-xs">
                    {tile.title}
                  </h3>
                </div>
              </Link>
            );
          })}
        </div>

        <div className="mt-8 sm:mt-10 flex justify-center">
          <Link
            href="/productos"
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
