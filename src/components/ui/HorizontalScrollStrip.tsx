"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

interface HorizontalScrollStripProps {
  children: React.ReactNode;
  ariaLabel?: string;
  role?: React.AriaRole;
  /** Si es true, en tablet/desktop (`sm:`) los ítems se envuelven en varias filas centradas y solo hacen scroll horizontal en móvil. */
  wrapOnDesktop?: boolean;
  /** Clase de color de inicio para el degradado lateral de indicación de scroll (debe coincidir con el fondo contenedor). */
  fadeFromClass?: string;
  /** Clase opcional para el contenedor flex scrollable. */
  listClassName?: string;
  /** Si es true, sangra de borde a borde en móvil (`-mx-4 px-4 sm:mx-0 sm:px-0`). */
  edgeBleedMobile?: boolean;
}

/**
 * Tira de desplazamiento horizontal optimizada para móvil y desktop:
 * - Móvil: scroll táctil nativo con inercia (`touch-pan-x`, `overscroll-x-contain`),
 *   sangrado borde a borde e indicadores de degradado cuando hay contenido fuera de pantalla.
 * - Desktop: flechas discretas izquierda/derecha que aparecen automáticamente solo si existe desbordamiento
 *   horizontal (o envoltura centrada cuando `wrapOnDesktop` está activo).
 */
export function HorizontalScrollStrip({
  children,
  ariaLabel,
  role,
  wrapOnDesktop = false,
  fadeFromClass = "from-[#FFFBF2]",
  listClassName = "",
  edgeBleedMobile = true,
}: HorizontalScrollStripProps) {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const updateScrollState = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    if (maxScroll <= 4) {
      setCanScrollLeft(false);
      setCanScrollRight(false);
      return;
    }
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(el.scrollLeft < maxScroll - 4);
  }, []);

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;

    updateScrollState();
    const handleScroll = () => updateScrollState();
    el.addEventListener("scroll", handleScroll, { passive: true });
    window.addEventListener("resize", updateScrollState);

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(() => updateScrollState());
      ro.observe(el);
    }

    return () => {
      el.removeEventListener("scroll", handleScroll);
      window.removeEventListener("resize", updateScrollState);
      ro?.disconnect();
    };
  }, [updateScrollState]);

  useEffect(() => {
    updateScrollState();
  }, [updateScrollState, children]);

  const scrollByStep = (direction: -1 | 1) => {
    const el = scrollerRef.current;
    if (!el) return;
    const step = Math.max(180, Math.round(el.clientWidth * 0.65));
    el.scrollBy({ left: direction * step, behavior: "smooth" });
  };

  return (
    <div className="relative min-w-0">
      <div
        ref={scrollerRef}
        role={role}
        aria-label={ariaLabel}
        className={`flex items-center gap-2 overflow-x-auto no-scrollbar overscroll-x-contain scroll-smooth pb-1 ${
          edgeBleedMobile ? "-mx-4 px-4 sm:mx-0 sm:px-0" : ""
        } ${
          wrapOnDesktop
            ? "sm:flex-wrap sm:justify-center sm:overflow-visible"
            : ""
        } ${listClassName}`}
      >
        {children}
      </div>

      {/* Indicador de degradado izquierdo */}
      {canScrollLeft && (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-y-0 left-0 w-8 sm:w-11 bg-gradient-to-r ${fadeFromClass} via-[#FFFBF2]/75 to-transparent ${
            edgeBleedMobile ? "-ml-4 sm:ml-0" : ""
          } ${wrapOnDesktop ? "sm:hidden" : ""}`}
        />
      )}

      {/* Indicador de degradado derecho */}
      {canScrollRight && (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-y-0 right-0 w-9 sm:w-12 bg-gradient-to-l ${fadeFromClass} via-[#FFFBF2]/75 to-transparent ${
            edgeBleedMobile ? "-mr-4 sm:mr-0" : ""
          } ${wrapOnDesktop ? "sm:hidden" : ""}`}
        />
      )}

      {/* Flechas discretas para usuarios con mouse en desktop (solo cuando no envuelve y hay overflow) */}
      {!wrapOnDesktop && canScrollLeft && (
        <button
          type="button"
          onClick={() => scrollByStep(-1)}
          aria-label="Desplazar filtros hacia la izquierda"
          className="hidden sm:flex absolute left-0 top-1/2 -translate-y-1/2 z-10 w-7 h-7 rounded-full bg-white/95 hover:bg-white border border-[#D9C7AE] text-[#174B3D] shadow-sm items-center justify-center cursor-pointer transition-transform active:scale-95"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
      )}
      {!wrapOnDesktop && canScrollRight && (
        <button
          type="button"
          onClick={() => scrollByStep(1)}
          aria-label="Desplazar filtros hacia la derecha"
          className="hidden sm:flex absolute right-0 top-1/2 -translate-y-1/2 z-10 w-7 h-7 rounded-full bg-white/95 hover:bg-white border border-[#D9C7AE] text-[#174B3D] shadow-sm items-center justify-center cursor-pointer transition-transform active:scale-95"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      )}
    </div>
  );
}
