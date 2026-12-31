"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import type { CommunityCreationItem } from "@/lib/community-creations";
import { useInfiniteHorizontalTrack } from "@/lib/useInfiniteHorizontalTrack";

const DEFAULT_MIN_REQUIRED = 4; // Más de 3 resultados generados por usuarios
const DEFAULT_MAX_VISIBLE = 10; // Últimos 10 resultados más recientes
const AUTOPLAY_INTERVAL_MS = 3800;

export interface CommunityCreationsSectionProps {
  /** Resultados precargados desde SSR (evita flash en páginas de servidor como `/producto/[slug]`). */
  items?: CommunityCreationItem[];
  /** Slug del diseño/personaje en `generation_jobs.template_id` (para carga automática en cliente). */
  templateId?: string | null;
  /** Tipo de producto en `order_items.product_type` (ej. `"fotolienzo"`, para carga automática en cliente). */
  productType?: string | null;
  /** Nombre legible del producto/diseño para accesibilidad (`alt`). */
  productLabel: string;
  /** Título visible de la sección. */
  title?: string;
  /** Mínimo estricto de resultados reales requeridos para mostrar la sección (por defecto 4, es decir > 3). */
  minRequired?: number;
  /** Cantidad máxima de resultados recientes mostrados en el carrusel (por defecto 10). */
  maxVisible?: number;
  /** Callback opcional al hacer clic en una imagen (si se omite, abre vista ampliada limpia con navegación). */
  onSelectImage?: (imageUrl: string) => void;
  /** Clase opcional para ajustar el fondo o espaciado del contenedor. */
  className?: string;
}

/**
 * Componente genérico reutilizable "Mira lo que hicieron otros".
 *
 * Muestra únicamente las creaciones reales más recientes generadas por usuarios
 * (límite por defecto: 10) en un carrusel infinito responsive con swipe táctil
 * fluido en móvil, flechas discretas en desktop y lightbox navegable.
 * Permanece oculto automáticamente mientras no existan más de 3 resultados válidos (`>= 4`).
 */
export function CommunityCreationsSection({
  items: initialItems,
  templateId = null,
  productType = null,
  productLabel,
  title = "Mira lo que hicieron otros",
  minRequired = DEFAULT_MIN_REQUIRED,
  maxVisible = DEFAULT_MAX_VISIBLE,
  onSelectImage,
  className = "w-full bg-white py-12 sm:py-16",
}: CommunityCreationsSectionProps) {
  const [fetchedItems, setFetchedItems] = useState<CommunityCreationItem[]>(
    () => initialItems ?? [],
  );
  const [brokenIds, setBrokenIds] = useState<Set<string>>(() => new Set());
  const [zoomedIndex, setZoomedIndex] = useState<number | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [mounted, setMounted] = useState(false);

  const cardRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const isPausedRef = useRef(false);
  const resumeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const touchStartXRef = useRef<number | null>(null);

  useEffect(() => {
    setMounted(true);
    return () => {
      if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current);
    };
  }, []);

  // Sincronizar si el padre pasa nuevos items SSR (al cambiar de diseño)
  useEffect(() => {
    if (initialItems !== undefined) {
      setFetchedItems(initialItems);
      setBrokenIds(new Set());
      setActiveIndex(0);
    }
  }, [initialItems]);

  // Carga automática en cliente cuando no se inyectan items por SSR
  useEffect(() => {
    if (initialItems !== undefined) return;
    const cleanTemplate = (templateId || "").trim();
    const cleanProduct = (productType || "").trim();
    if (!cleanTemplate && !cleanProduct) {
      setFetchedItems([]);
      return;
    }

    let cancelled = false;
    const effectiveLimit = Math.min(
      DEFAULT_MAX_VISIBLE,
      Math.max(minRequired, maxVisible),
    );
    const qs = new URLSearchParams();
    if (cleanTemplate) qs.set("templateId", cleanTemplate);
    else if (cleanProduct) qs.set("productType", cleanProduct);
    if (productLabel.trim()) qs.set("label", productLabel.trim());
    qs.set("limit", String(effectiveLimit));

    fetch(`/api/community-creations?${qs.toString()}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled) return;
        const list = Array.isArray(data?.items)
          ? (data.items as CommunityCreationItem[])
          : [];
        setFetchedItems(list);
        setBrokenIds(new Set());
        setActiveIndex(0);
      })
      .catch(() => {
        if (!cancelled) setFetchedItems([]);
      });

    return () => {
      cancelled = true;
    };
  }, [initialItems, templateId, productType, productLabel, minRequired, maxVisible]);

  const effectiveMax = Math.min(
    DEFAULT_MAX_VISIBLE,
    Math.max(minRequired, maxVisible),
  );

  const visibleItems = useMemo(
    () =>
      fetchedItems
        .filter((item) => !brokenIds.has(item.id))
        .slice(0, effectiveMax),
    [fetchedItems, brokenIds, effectiveMax],
  );

  const isVisible = visibleItems.length >= minRequired;
  const itemCount = visibleItems.length;
  const resetKey = visibleItems.map((i) => i.id).join("|");

  const {
    trackRef,
    shouldLoop,
    copies,
    handleInfiniteScroll,
    scrollByDirection,
  } = useInfiniteHorizontalTrack({
    itemCount: isVisible ? itemCount : 0,
    resetKey,
  });

  const pauseTemporarily = useCallback((ms = 5500) => {
    isPausedRef.current = true;
    if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current);
    resumeTimerRef.current = setTimeout(() => {
      isPausedRef.current = false;
    }, ms);
  }, []);

  // Autoplay suave en bucle infinito (respetando reduced-motion e interacción del usuario)
  useEffect(() => {
    if (!isVisible || !shouldLoop || zoomedIndex !== null) return;
    if (
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    const interval = window.setInterval(() => {
      if (isPausedRef.current || document.hidden) return;
      const el = trackRef.current;
      if (!el) return;
      const isMobile = window.innerWidth < 640;
      scrollByDirection(1, isMobile ? 0.72 : 0.42, isMobile ? 210 : 230);
    }, AUTOPLAY_INTERVAL_MS);

    return () => window.clearInterval(interval);
  }, [isVisible, shouldLoop, zoomedIndex, scrollByDirection, trackRef]);

  // Teclado y bloqueo de scroll cuando el lightbox está abierto
  useEffect(() => {
    if (zoomedIndex === null || itemCount === 0) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setZoomedIndex(null);
      } else if (e.key === "ArrowRight") {
        setZoomedIndex((prev) =>
          prev === null ? null : (prev + 1) % itemCount,
        );
      } else if (e.key === "ArrowLeft") {
        setZoomedIndex((prev) =>
          prev === null ? null : (prev - 1 + itemCount) % itemCount,
        );
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [zoomedIndex, itemCount]);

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
    const isMobile = typeof window !== "undefined" && window.innerWidth < 640;
    scrollByDirection(direction, isMobile ? 0.72 : 0.65, isMobile ? 210 : 240);
  };

  // Regla estricta: solo mostrar cuando haya más de 3 resultados reales (>= 4)
  if (!isVisible) {
    return null;
  }

  const zoomedItem =
    zoomedIndex !== null ? visibleItems[zoomedIndex] ?? null : null;

  return (
    <section
      aria-label={title}
      className={`${className} overflow-hidden`}
      onMouseEnter={() => {
        isPausedRef.current = true;
      }}
      onMouseLeave={() => {
        isPausedRef.current = false;
      }}
    >
      <div className="max-w-[1160px] mx-auto px-4 sm:px-6 lg:px-8">
        {/* Cabecera limpia con controles en desktop */}
        <div className="flex items-end justify-between gap-4 mb-5 sm:mb-7">
          <h2 className="font-serif italic text-2xl sm:text-[32px] font-bold text-[#111816] text-left leading-tight">
            {title}
          </h2>

          {shouldLoop && (
            <div className="hidden sm:flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleArrowClick(-1)}
                aria-label="Ver creaciones anteriores"
                className="w-9 h-9 rounded-full bg-white border border-[#D8E2DD] text-[#111816] hover:bg-[#111816] hover:text-white hover:border-[#111816] flex items-center justify-center transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => handleArrowClick(1)}
                aria-label="Ver siguientes creaciones"
                className="w-9 h-9 rounded-full bg-white border border-[#D8E2DD] text-[#111816] hover:bg-[#111816] hover:text-white hover:border-[#111816] flex items-center justify-center transition-colors cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        {/* Carrusel Infinito Responsive */}
        <div className="relative">
          <div
            ref={trackRef}
            onScroll={handleTrackScroll}
            onTouchStart={() => pauseTemporarily(6500)}
            onPointerDown={() => pauseTemporarily(6500)}
            className="flex gap-3 sm:gap-4 overflow-x-auto snap-x snap-mandatory sm:snap-proximity no-scrollbar -mx-4 px-4 sm:mx-0 sm:px-0 pb-2 touch-manipulation"
          >
            {copies.flatMap((copyIdx) =>
              visibleItems.map((item, idx) => {
                const flatIdx = copyIdx * itemCount + idx;
                return (
                  <button
                    key={`${copyIdx}-${item.id}`}
                    ref={(el) => {
                      cardRefs.current[flatIdx] = el;
                    }}
                    type="button"
                    onClick={() => {
                      if (onSelectImage) {
                        onSelectImage(item.imageUrl);
                      } else {
                        setZoomedIndex(idx);
                      }
                    }}
                    aria-label={`Ver resultado ${idx + 1} de ${productLabel}`}
                    className="group relative shrink-0 snap-center sm:snap-start w-[66vw] max-w-[248px] sm:w-[210px] sm:max-w-none lg:w-[212px] aspect-[4/5] rounded-2xl overflow-hidden bg-[#F6F8F7] border border-[#E6ECE9] hover:border-primary/40 transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={item.imageUrl}
                      alt={
                        item.alt ||
                        `Resultado real ${idx + 1} de ${productLabel}`
                      }
                      loading={copyIdx === 1 && idx < 5 ? "eager" : "lazy"}
                      decoding="async"
                      draggable={false}
                      onContextMenu={(e) => e.preventDefault()}
                      onError={() => {
                        setBrokenIds((prev) => {
                          if (prev.has(item.id)) return prev;
                          const next = new Set(prev);
                          next.add(item.id);
                          return next;
                        });
                      }}
                      className="w-full h-full object-cover object-top group-hover:scale-[1.03] transition-transform duration-300 select-none"
                    />
                  </button>
                );
              }),
            )}
          </div>
        </div>

        {/* Indicadores táctiles en mobile */}
        {shouldLoop && (
          <div
            className="flex sm:hidden items-center justify-center gap-1.5 mt-4"
            aria-label="Indicadores del carrusel"
          >
            {visibleItems.map((item, idx) => {
              const isCurrent = idx === activeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => scrollToItem(idx)}
                  aria-label={`Ir al resultado ${idx + 1}`}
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
      </div>

      {/* Lightbox navegable (tap/swipe en mobile + teclado en desktop) */}
      {zoomedItem &&
        zoomedIndex !== null &&
        mounted &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Resultado ${zoomedIndex + 1} de ${itemCount} de ${productLabel}`}
            onClick={() => setZoomedIndex(null)}
            className="fixed inset-0 z-[140] flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm animate-in fade-in duration-150"
          >
            <button
              type="button"
              onClick={() => setZoomedIndex(null)}
              aria-label="Cerrar imagen"
              className="absolute top-4 right-4 z-20 w-10 h-10 rounded-full bg-white/95 text-[#111816] shadow-lg flex items-center justify-center cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            {itemCount > 1 && (
              <>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setZoomedIndex((zoomedIndex - 1 + itemCount) % itemCount);
                  }}
                  aria-label="Imagen anterior"
                  className="hidden sm:flex absolute left-4 top-1/2 -translate-y-1/2 z-20 w-11 h-11 rounded-full bg-white/95 hover:bg-white text-[#111816] shadow-lg items-center justify-center cursor-pointer transition-transform active:scale-95"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setZoomedIndex((zoomedIndex + 1) % itemCount);
                  }}
                  aria-label="Imagen siguiente"
                  className="hidden sm:flex absolute right-4 top-1/2 -translate-y-1/2 z-20 w-11 h-11 rounded-full bg-white/95 hover:bg-white text-[#111816] shadow-lg items-center justify-center cursor-pointer transition-transform active:scale-95"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </>
            )}

            <div
              onClick={(e) => e.stopPropagation()}
              onTouchStart={(e) => {
                touchStartXRef.current = e.touches[0]?.clientX ?? null;
              }}
              onTouchEnd={(e) => {
                const startX = touchStartXRef.current;
                touchStartXRef.current = null;
                if (startX === null || itemCount <= 1) return;
                const endX = e.changedTouches[0]?.clientX ?? startX;
                const delta = endX - startX;
                if (Math.abs(delta) < 40) return;
                if (delta < 0) {
                  setZoomedIndex((zoomedIndex + 1) % itemCount);
                } else {
                  setZoomedIndex((zoomedIndex - 1 + itemCount) % itemCount);
                }
              }}
              className="max-w-lg w-full space-y-3"
            >
              <div className="rounded-2xl overflow-hidden bg-[#111816] shadow-2xl">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={zoomedItem.imageUrl}
                  alt={zoomedItem.alt}
                  draggable={false}
                  onContextMenu={(e) => e.preventDefault()}
                  className="w-full max-h-[78vh] object-contain bg-stone-950 select-none"
                />
              </div>

              {itemCount > 1 && (
                <div className="flex items-center justify-between px-1 text-white/90 text-xs">
                  <button
                    type="button"
                    onClick={() =>
                      setZoomedIndex((zoomedIndex - 1 + itemCount) % itemCount)
                    }
                    className="sm:hidden inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white/15 active:bg-white/25 font-semibold"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    <span>Anterior</span>
                  </button>
                  <span className="mx-auto font-medium tabular-nums">
                    {zoomedIndex + 1} / {itemCount}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setZoomedIndex((zoomedIndex + 1) % itemCount)
                    }
                    className="sm:hidden inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white/15 active:bg-white/25 font-semibold"
                  >
                    <span>Siguiente</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          </div>,
          document.body,
        )}
    </section>
  );
}
