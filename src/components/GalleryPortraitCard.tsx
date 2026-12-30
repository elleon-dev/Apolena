"use client";

import React, { memo, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  ArrowRight,
  Camera,
  Check,
  Flame,
  Images,
  Pencil,
  Sparkles,
  Users,
} from "lucide-react";
import { CharacterHoverGalleryOverlay } from "@/components/CharacterHoverGalleryOverlay";
import type { HomeUnifiedCatalogItem } from "@/lib/home-catalog-mix";

function formatPenShort(amount: number): string {
  const rounded = Number(amount.toFixed(2));
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2);
}

/**
 * Contenedor visual limpio 1:1 (full-bleed redondeado con sombra editorial)
 * compartido entre Home, `/products` y Paso 1 de los estudios.
 */
export function GalleryFrameThumbnail({
  children,
  aspectClassName = "aspect-square",
  isSelected = false,
  topLeftSlot,
  topRightSlot,
  bottomRightSlot,
  className = "",
}: {
  children: React.ReactNode;
  aspectClassName?: string;
  isSelected?: boolean;
  topLeftSlot?: React.ReactNode;
  topRightSlot?: React.ReactNode;
  bottomRightSlot?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`relative ${aspectClassName} w-full overflow-hidden rounded-2xl bg-[#F2F5F3] shadow-[0_6px_20px_-8px_rgba(17,24,22,0.14)] group-hover:shadow-[0_14px_30px_-8px_rgba(18, 46, 35,0.22)] transition-all duration-300 ${
        isSelected
          ? "ring-2 ring-primary ring-offset-2 ring-offset-white"
          : "group-focus-visible:ring-2 group-focus-visible:ring-primary"
      } ${className}`}
    >
      {children}

      {topLeftSlot && (
        <div className="pointer-events-none absolute top-2.5 left-2.5 z-20">
          {topLeftSlot}
        </div>
      )}

      {topRightSlot && (
        <div className="pointer-events-none absolute top-2.5 right-2.5 z-20">
          {topRightSlot}
        </div>
      )}

      {bottomRightSlot && (
        <div className="pointer-events-none absolute bottom-2.5 right-2.5 z-20">
          {bottomRightSlot}
        </div>
      )}
    </div>
  );
}

function renderCatalogBadge(item: HomeUnifiedCatalogItem) {
  if (!item.badgeText) return null;
  if (item.badgeTone === "duo") {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-primary text-white border border-white/25 text-[10px] font-bold tracking-wide shadow-xs">
        <Users className="w-3 h-3 text-[#F5C451] shrink-0" />
        <span>{item.badgeText}</span>
      </span>
    );
  }
  if (item.badgeTone === "new") {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#D99B26] text-white border border-white/25 text-[10px] font-bold tracking-wide shadow-xs">
        {item.kind === "retrato_lapiz" ? (
          <Pencil className="w-2.5 h-2.5 shrink-0" />
        ) : (
          <Sparkles className="w-2.5 h-2.5 shrink-0" />
        )}
        <span>{item.badgeText}</span>
      </span>
    );
  }
  if (item.badgeTone === "classic") {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#111816] text-white border border-white/20 text-[10px] font-bold tracking-wide shadow-xs">
        <Camera className="w-2.5 h-2.5 shrink-0" />
        <span>{item.badgeText}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-primary text-white border border-white/25 text-[10px] font-bold tracking-wide shadow-xs">
      <Flame className="w-3 h-3 text-[#FCD34D] shrink-0" />
      <span>{item.badgeText}</span>
    </span>
  );
}

export interface GalleryPortraitCardProps {
  item: HomeUnifiedCatalogItem;
  priority?: boolean;
  deferPaint?: boolean;
  hasSessionPhoto?: boolean;
  sizes?: string;
}

/**
 * Tarjeta editorial de catálogo Apolena (memorizada para grillas grandes).
 * Mantiene la fotografía protagonista limpia 1:1 con galería interactiva en hover/tap,
 * ahorro destacado debajo y salto directo en 1 clic (`autoGenerate=1`) cuando el
 * cliente ya subió la foto de su mascota en la sesión.
 */
export const GalleryPortraitCard = memo(function GalleryPortraitCard({
  item,
  priority = false,
  deferPaint = false,
  hasSessionPhoto = false,
  sizes = "(min-width: 1280px) 280px, (min-width: 768px) 31vw, 46vw",
}: GalleryPortraitCardProps) {
  const [isHovered, setIsHovered] = useState(false);
  const [manualSlideIdx, setManualSlideIdx] = useState<number | null>(null);

  const extraGalleryCount = item.extraVariantImages.length;
  const totalSlides = extraGalleryCount + 1;
  const hasHoverGallery = extraGalleryCount > 0;
  const isDataImage = item.primaryImage.startsWith("data:");

  const itemHasDiscount = Boolean(
    item.originalFromPricePen && item.originalFromPricePen > item.fromPricePen,
  );
  const savingsPen =
    itemHasDiscount && item.originalFromPricePen
      ? Math.round(item.originalFromPricePen - item.fromPricePen)
      : 0;

  const targetHref =
    hasSessionPhoto &&
    item.kind === "cuadros_personalizados" &&
    item.href.startsWith("/products/cuadros-personalizados")
      ? `${item.href}${item.href.includes("?") ? "&" : "?"}autoGenerate=1`
      : item.href;

  const handleThumbnailClick = () => {
    if (!hasHoverGallery) return;
    setManualSlideIdx((prev) => ((prev ?? 0) + 1) % totalSlides);
  };

  const slideCounterPill = hasHoverGallery ? (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-black/75 text-white text-[10px] font-bold tracking-tight tabular-nums">
      <Images className="w-3 h-3 text-[#F5C451]" />
      <span>
        {manualSlideIdx !== null
          ? `${manualSlideIdx + 1} / ${totalSlides}`
          : `${totalSlides} fotos`}
      </span>
    </span>
  ) : null;

  const artworkInner = (
    <>
      <Image
        src={item.primaryImage}
        alt={`${item.title} · ${item.subtitle}`}
        fill
        quality={84}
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
          forcedSlideIndex={manualSlideIdx}
          isSelected={manualSlideIdx !== null}
          includeBaseInHoverCycle={true}
        />
      )}
    </>
  );

  return (
    <article
      onMouseEnter={() => hasHoverGallery && setIsHovered(true)}
      onMouseLeave={() => hasHoverGallery && setIsHovered(false)}
      className={`group flex flex-col ${deferPaint ? "cv-card" : ""}`}
    >
      {hasHoverGallery ? (
        <div
          role="button"
          tabIndex={0}
          onClick={handleThumbnailClick}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              handleThumbnailClick();
            }
          }}
          aria-label={`Ver ejemplos de ${item.title}`}
          className="cursor-pointer focus:outline-none"
        >
          <GalleryFrameThumbnail
            isSelected={manualSlideIdx !== null}
            topLeftSlot={renderCatalogBadge(item)}
            bottomRightSlot={slideCounterPill}
          >
            {artworkInner}
          </GalleryFrameThumbnail>
        </div>
      ) : (
        <Link
          href={targetHref}
          aria-label={`Crear ${item.title}`}
          className="block focus:outline-none"
        >
          <GalleryFrameThumbnail topLeftSlot={renderCatalogBadge(item)}>
            {artworkInner}
          </GalleryFrameThumbnail>
        </Link>
      )}

      {/* Pie editorial: Título + Subtítulo + Ahorro + Precio + CTA */}
      <div className="mt-2.5 sm:mt-3 flex flex-col gap-1 px-0.5">
        <Link
          href={targetHref}
          className="min-w-0 group/meta focus:outline-none"
        >
          <h3 className="font-serif font-bold text-[14.5px] sm:text-base text-[#111816] group-hover:text-[#111816] transition-colors truncate leading-snug">
            {item.title}
          </h3>
          <p className="text-[11px] sm:text-xs text-stone-500 mt-0.5 truncate">
            {item.subtitle}
          </p>
        </Link>

        {itemHasDiscount && item.originalFromPricePen && (
          <div className="flex items-center gap-1.5 pt-0.5">
            <span className="text-[11px] text-stone-400 line-through tabular-nums">
              S/ {formatPenShort(item.originalFromPricePen)}
            </span>
            {savingsPen > 0 && (
              <span className="px-1.5 py-0.5 rounded bg-[#E11D48]/10 text-[#E11D48] text-[10px] font-extrabold leading-none tabular-nums">
                Ahorras S/ {savingsPen}
              </span>
            )}
          </div>
        )}

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pt-0.5">
          <span className="text-[13px] sm:text-[13.5px] font-extrabold text-[#111816] tabular-nums whitespace-nowrap">
            Desde S/ {formatPenShort(item.fromPricePen)}
          </span>

          <Link
            href={targetHref}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-1 px-3.5 py-2 sm:py-1.5 rounded-full bg-primary hover:bg-primary-600 active:scale-[0.98] text-white font-bold text-xs shadow-xs shrink-0 transition-all"
          >
            {hasSessionPhoto && item.kind === "cuadros_personalizados" ? (
              <>
                <Sparkles className="w-3 h-3 text-[#F5C451] shrink-0" />
                <span>Probar ahora</span>
              </>
            ) : (
              <>
                <span>Crear</span>
                <ArrowRight className="w-3 h-3 text-[#F5C451] transition-transform group-hover:translate-x-0.5 shrink-0" />
              </>
            )}
          </Link>
        </div>
      </div>
    </article>
  );
});

export function GalleryCardSelectedBadge() {
  return (
    <span className="inline-flex w-6 h-6 rounded-full bg-primary text-white items-center justify-center shadow-md border border-white">
      <Check className="w-3.5 h-3.5 stroke-[2.5]" />
    </span>
  );
}
