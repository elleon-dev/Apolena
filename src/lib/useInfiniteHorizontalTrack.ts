"use client";

import { useCallback, useEffect, useRef } from "react";

interface UseInfiniteHorizontalTrackOptions {
  itemCount: number;
  resetKey?: string | number;
}

/**
 * Hook ligero (0 KB dependencias) para convertir cualquier track horizontal
 * CSS scroll-snap en un carrusel infinito real (tanto por swipe como por flechas).
 *
 * Renderiza 3 copias del array (`copies = itemCount > 1 ? [0, 1, 2] : [0]`)
 * y posiciona el scroll en la copia central. Al acercarse a los extremos de la
 * copia 0 o 2, reajusta `scrollLeft` instantáneamente (±1 ancho de bloque)
 * de forma imperceptible.
 *
 * Importante: el contenedor NO debe llevar la clase `scroll-smooth` para que
 * el reajuste de `scrollLeft` sea instantáneo; las flechas usan `behavior: "smooth"`.
 */
export function useInfiniteHorizontalTrack({
  itemCount,
  resetKey,
}: UseInfiniteHorizontalTrackOptions) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const isAdjustingRef = useRef(false);
  const shouldLoop = itemCount > 1;

  const getSetWidth = useCallback((el: HTMLDivElement): number => {
    if (!shouldLoop) return 0;
    return el.scrollWidth / 3;
  }, [shouldLoop]);

  const recenterToMiddle = useCallback(() => {
    const el = trackRef.current;
    if (!el || !shouldLoop) return;
    const setWidth = getSetWidth(el);
    if (setWidth <= 0) return;
    isAdjustingRef.current = true;
    el.scrollLeft = setWidth;
    requestAnimationFrame(() => {
      isAdjustingRef.current = false;
    });
  }, [shouldLoop, getSetWidth]);

  useEffect(() => {
    if (!shouldLoop) {
      if (trackRef.current) trackRef.current.scrollLeft = 0;
      return;
    }
    const raf = requestAnimationFrame(() => {
      recenterToMiddle();
    });
    return () => cancelAnimationFrame(raf);
  }, [shouldLoop, itemCount, resetKey, recenterToMiddle]);

  const handleInfiniteScroll = useCallback(() => {
    const el = trackRef.current;
    if (!el || !shouldLoop || isAdjustingRef.current) return;
    const setWidth = getSetWidth(el);
    if (setWidth <= 0) return;

    if (el.scrollLeft < setWidth * 0.25) {
      isAdjustingRef.current = true;
      el.scrollLeft += setWidth;
      requestAnimationFrame(() => {
        isAdjustingRef.current = false;
      });
    } else if (el.scrollLeft > setWidth * 1.75) {
      isAdjustingRef.current = true;
      el.scrollLeft -= setWidth;
      requestAnimationFrame(() => {
        isAdjustingRef.current = false;
      });
    }
  }, [shouldLoop, getSetWidth]);

  const scrollByDirection = useCallback(
    (direction: -1 | 1, ratio = 0.72, minStep = 260) => {
      const el = trackRef.current;
      if (!el) return;
      if (shouldLoop) {
        const setWidth = getSetWidth(el);
        if (setWidth > 0) {
          if (direction < 0 && el.scrollLeft < setWidth * 0.4) {
            el.scrollLeft += setWidth;
          } else if (direction > 0 && el.scrollLeft > setWidth * 1.6) {
            el.scrollLeft -= setWidth;
          }
        }
      }
      const step = Math.max(minStep, Math.floor(el.clientWidth * ratio));
      el.scrollBy({ left: direction * step, behavior: "smooth" });
    },
    [shouldLoop, getSetWidth],
  );

  return {
    trackRef,
    shouldLoop,
    copies: shouldLoop ? ([0, 1, 2] as const) : ([0] as const),
    handleInfiniteScroll,
    scrollByDirection,
  };
}
