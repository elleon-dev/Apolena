"use client";

import React, { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import { parseCharacterVariantUrls } from "@/lib/character-variants";

interface CharacterHoverGalleryOverlayProps {
  lifestylePreviewUrl?: string | null;
  variantPreviewUrls?: string[] | null;
  showcaseImages?: string[] | null;
  altPrefix: string;
  isHovered: boolean;
  /**
   * Modo interactivo por clic/tap (mobile y desktop):
   * - `null` / `undefined`: rotación automática solo al hacer hover.
   * - `0`: muestra la imagen base original (manteniendo barritas si está seleccionado).
   * - `1..N`: muestra directamente la foto extra correspondiente (`slides[forcedSlideIndex - 1]`).
   */
  forcedSlideIndex?: number | null;
  isSelected?: boolean;
  /**
   * Cuando es `true` (ej. carrusel de la Home page), las barritas y el ciclo en hover
   * representan la galería completa ordenada ascendentemente: `#1 (base) -> #2 -> #3 -> ... -> #1`.
   */
  includeBaseInHoverCycle?: boolean;
}

interface HoverSlide {
  url: string;
  kind: "lifestyle" | "customer";
}

/**
 * Superposición de galería en hover y clic/tap estilo Stories para tarjetas de estilos.
 * - 0 KB de red en carga inicial: las imágenes solo se montan al hacer hover o tocar la tarjeta.
 * - Respeta el orden ascendente exacto de `variantPreviewUrls` (y `showcaseImages` cuando aplica).
 */
export function CharacterHoverGalleryOverlay({
  lifestylePreviewUrl = null,
  variantPreviewUrls = null,
  showcaseImages = null,
  altPrefix,
  isHovered,
  forcedSlideIndex = null,
  isSelected = false,
  includeBaseInHoverCycle = false,
}: CharacterHoverGalleryOverlayProps) {
  const slides = useMemo<HoverSlide[]>(() => {
    const out: HoverSlide[] = [];
    const seen = new Set<string>();
    const variants = parseCharacterVariantUrls(
      lifestylePreviewUrl,
      variantPreviewUrls,
    );
    for (const variantUrl of variants) {
      if (seen.has(variantUrl)) continue;
      seen.add(variantUrl);
      out.push({ url: variantUrl, kind: "lifestyle" });
    }
    if (Array.isArray(showcaseImages)) {
      for (const raw of showcaseImages) {
        const clean = (raw || "").trim();
        if (!clean || seen.has(clean)) continue;
        seen.add(clean);
        out.push({ url: clean, kind: "customer" });
      }
    }
    return out;
  }, [lifestylePreviewUrl, variantPreviewUrls, showcaseImages]);

  const [hasActivated, setHasActivated] = useState(false);
  // En modo normal: índice 0..slides.length-1 sobre `slides`.
  // En `includeBaseInHoverCycle`: índice 0 = base (#1 Principal), 1..slides.length = `slides[i - 1]`.
  const [hoverSlideIdx, setHoverSlideIdx] = useState(
    includeBaseInHoverCycle ? 1 : 0,
  );

  const isManualMode = forcedSlideIndex !== null && forcedSlideIndex !== undefined;
  const shouldShowManualExtra = isManualMode && forcedSlideIndex > 0;
  const shouldShowHoverExtra =
    !isManualMode &&
    isHovered &&
    (!includeBaseInHoverCycle || hoverSlideIdx > 0);
  const shouldShowOverlayImage = shouldShowManualExtra || shouldShowHoverExtra;

  useEffect(() => {
    if ((isHovered || shouldShowManualExtra) && !hasActivated) {
      setHasActivated(true);
    }
  }, [isHovered, shouldShowManualExtra, hasActivated]);

  useEffect(() => {
    if (isManualMode) return;
    if (!isHovered) {
      setHoverSlideIdx(includeBaseInHoverCycle ? 1 : 0);
      return;
    }

    if (includeBaseInHoverCycle) {
      // Con 2 imágenes totales (#1 base + #2 extra), el hover se queda en #2 y al salir vuelve a #1
      if (slides.length <= 1) {
        setHoverSlideIdx(1);
        return;
      }
      const totalCycle = slides.length + 1;
      setHoverSlideIdx(1);
      const timer = window.setInterval(() => {
        setHoverSlideIdx((prev) => (prev + 1) % totalCycle);
      }, 1600);
      return () => window.clearInterval(timer);
    }

    if (slides.length <= 1) return;

    const timer = window.setInterval(() => {
      setHoverSlideIdx((prev) => (prev + 1) % slides.length);
    }, 1600);

    return () => window.clearInterval(timer);
  }, [isHovered, isManualMode, slides.length, includeBaseInHoverCycle]);

  if (slides.length === 0) {
    return null;
  }

  const activeExtraIdx = shouldShowManualExtra
    ? Math.min(slides.length - 1, forcedSlideIndex - 1)
    : includeBaseInHoverCycle
      ? Math.min(slides.length - 1, Math.max(0, hoverSlideIdx - 1))
      : Math.min(slides.length - 1, Math.max(0, hoverSlideIdx));
  const currentSlide = slides[activeExtraIdx] || slides[0];

  // Total de barritas (en modo manual/seleccionado o Home ascendente incluye la foto base #1 como barra 0)
  const totalBars =
    isManualMode || isSelected || includeBaseInHoverCycle
      ? slides.length + 1
      : slides.length;
  const activeBarIdx = isManualMode
    ? Math.min(totalBars - 1, Math.max(0, forcedSlideIndex))
    : includeBaseInHoverCycle
      ? isHovered
        ? Math.min(totalBars - 1, Math.max(0, hoverSlideIdx))
        : 0
      : isSelected && !isHovered
        ? 0
        : isSelected
          ? activeExtraIdx + 1
          : activeExtraIdx;
  const showBars =
    ((shouldShowOverlayImage || (includeBaseInHoverCycle && isHovered)) &&
      totalBars > 1) ||
    (isSelected && slides.length > 0);

  return (
    <>
      {hasActivated && (
        <div
          aria-hidden={!shouldShowOverlayImage}
          className={`pointer-events-none absolute inset-0 z-[5] bg-[#F2F5F3] transition-opacity duration-400 ease-out ${
            shouldShowOverlayImage ? "opacity-100" : "opacity-0"
          }`}
        >
          {slides.map((slide, idx) => {
            const isCurrent = idx === activeExtraIdx;
            return (
              <Image
                key={`${slide.url}-${idx}`}
                src={slide.url}
                alt={
                  slide.kind === "lifestyle"
                    ? `Resultado en pared de ${altPrefix}`
                    : `Retrato real de cliente estilo ${altPrefix}`
                }
                fill
                quality={84}
                loading="eager"
                unoptimized={slide.url.startsWith("data:")}
                sizes="(min-width: 1024px) 340px, (min-width: 640px) 48vw, 50vw"
                className={`object-cover object-top transition-all duration-400 ease-out ${
                  isCurrent ? "opacity-100 scale-100" : "opacity-0 scale-[1.03]"
                }`}
              />
            );
          })}

          {shouldShowOverlayImage && currentSlide.kind === "customer" && (
            <span className="absolute top-4 right-2 z-20 px-2 py-0.5 rounded-full bg-black/55 backdrop-blur-xs text-white text-[9.5px] font-bold tracking-wide border border-white/20">
              Cliente real
            </span>
          )}
        </div>
      )}

      {/* Micro-barritas superiores estilo Stories (visible en hover y al tocar en mobile/desktop) */}
      {showBars && (
        <div className="pointer-events-none absolute top-1.5 inset-x-2 z-20 flex items-center gap-1">
          {Array.from({ length: totalBars }).map((_, idx) => (
            <span
              key={idx}
              className="flex-1 h-[3px] rounded-full bg-black/25 overflow-hidden shadow-2xs"
            >
              <span
                className={`block h-full rounded-full transition-all duration-300 ${
                  idx === activeBarIdx
                    ? "w-full bg-white"
                    : idx < activeBarIdx
                      ? "w-full bg-white/75"
                      : "w-0 bg-white"
                }`}
              />
            </span>
          ))}
        </div>
      )}
    </>
  );
}
