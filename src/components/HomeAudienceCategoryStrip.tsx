"use client";

import React from "react";
import Link from "next/link";
import { CatalogImage } from "@/components/ui/CatalogImage";
import { ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";
import { useInfiniteHorizontalTrack } from "@/lib/useInfiniteHorizontalTrack";

export interface AudienceCircleItem {
  id: string;
  label: string;
  sublabel?: string;
  imageSrc: string;
  imageAlt: string;
  imagePosition?: string;
  href?: string;
  badge?: string;
}

interface AudienceCategoryCarouselTrackProps {
  items: AudienceCircleItem[];
  activeId?: string | null;
  onSelect?: (id: string) => void;
  size?: "md" | "lg";
  fadeFromClass?: string;
  activeRingStyle?: "emerald" | "dark";
}

/**
 * Carrusel infinito horizontal (0 KB librerías externas) para categorías circulares.
 * Reutilizado tanto en la Home ("Elegir por categoría") como en `/productos`
 * ("¿Quién sale en tu cuadro?"), con swipe táctil infinito + flechas discretas en desktop.
 */
export function AudienceCategoryCarouselTrack({
  items,
  activeId = null,
  onSelect,
  size = "lg",
  fadeFromClass = "from-[#F6F8F7]",
  activeRingStyle = "emerald",
}: AudienceCategoryCarouselTrackProps) {
  const { trackRef, copies, handleInfiniteScroll, scrollByDirection } =
    useInfiniteHorizontalTrack({
      itemCount: items.length,
    });

  if (items.length === 0) return null;

  const isLarge = size === "lg";

  return (
    <div className="relative group/carousel">
      {/* Flecha izquierda (Desktop) */}
      <button
        type="button"
        onClick={() => scrollByDirection(-1, 0.55, 220)}
        aria-label="Ver categorías anteriores"
        className="hidden sm:inline-flex absolute left-1 top-[42%] -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-white/95 hover:bg-[#111816] text-[#111816] hover:text-white border border-[#E2EAE6] shadow-md items-center justify-center transition-all opacity-90 hover:opacity-100 cursor-pointer"
      >
        <ChevronLeft className="w-4 h-4" />
      </button>

      {/* Flecha derecha (Desktop) */}
      <button
        type="button"
        onClick={() => scrollByDirection(1, 0.55, 220)}
        aria-label="Ver siguientes categorías"
        className="hidden sm:inline-flex absolute right-1 top-[42%] -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-white/95 hover:bg-[#111816] text-[#111816] hover:text-white border border-[#E2EAE6] shadow-md items-center justify-center transition-all opacity-90 hover:opacity-100 cursor-pointer"
      >
        <ChevronRight className="w-4 h-4" />
      </button>

      {/* Track infinito sin `scroll-smooth` para salto imperceptible */}
      <div
        ref={trackRef}
        onScroll={handleInfiniteScroll}
        className={`flex items-start overflow-x-auto no-scrollbar pb-1 pt-1 sm:px-10 ${
          isLarge
            ? "gap-5 sm:gap-7 lg:gap-9"
            : "gap-4 sm:gap-6 lg:gap-8"
        }`}
      >
        {copies.flatMap((copyIdx) =>
          items.map((item) => {
            const isActive = activeId === item.id;
            const ringClass = isActive
              ? activeRingStyle === "dark"
                ? "bg-[#111816] shadow-md scale-[1.03]"
                : "bg-primary shadow-md scale-[1.03]"
              : "bg-transparent group-hover:bg-[#D99B26] group-hover:scale-[1.03]";

            const inner = (
              <div
                className={`group flex flex-col items-center shrink-0 text-center ${
                  isLarge
                    ? "gap-3 sm:gap-3.5 w-[118px] sm:w-[148px] lg:w-[164px]"
                    : "gap-2.5 w-[96px] sm:w-[124px] lg:w-[136px]"
                }`}
              >
                <div
                  className={`relative rounded-full transition-all duration-200 p-[3px] ${
                    isLarge
                      ? "w-[110px] h-[110px] sm:w-[140px] sm:h-[140px] lg:w-[156px] lg:h-[156px]"
                      : "w-[88px] h-[88px] sm:w-[116px] sm:h-[116px] lg:w-[128px] lg:h-[128px]"
                  } ${ringClass}`}
                >
                  <div className="relative w-full h-full rounded-full overflow-hidden bg-[#EBEEF0] ring-2 ring-white shadow-xs">
                    <CatalogImage
                      src={item.imageSrc}
                      alt={item.imageAlt}
                      fill
                      sizes={isLarge ? "160px" : "132px"}
                      className={`object-cover ${item.imagePosition || "object-top"} transition-transform duration-300 group-hover:scale-105`}
                    />
                  </div>
                  {item.badge && (
                    <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 whitespace-nowrap px-1.5 py-[1px] rounded-full bg-primary text-[#F5C451] text-[8.5px] sm:text-[9px] font-extrabold tracking-wide shadow-xs border border-white">
                      {item.badge}
                    </span>
                  )}
                </div>

                <div className="space-y-0.5">
                  <span
                    className={`block leading-tight transition-colors ${
                      isLarge
                        ? "text-[12.5px] sm:text-sm"
                        : "text-[12px] sm:text-[13px]"
                    } ${
                      isActive
                        ? activeRingStyle === "dark"
                          ? "text-[#111816] font-bold"
                          : "text-primary font-bold"
                        : "text-[#111816] font-semibold group-hover:text-primary"
                    }`}
                  >
                    {item.label}
                  </span>
                  {item.sublabel && (
                    <span className="block text-[10px] font-semibold text-stone-500 leading-tight tabular-nums">
                      {item.sublabel}
                    </span>
                  )}
                </div>
              </div>
            );

            const key = `${copyIdx}-${item.id}`;

            if (onSelect) {
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => onSelect(item.id)}
                  aria-pressed={isActive}
                  className="cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-2xl shrink-0"
                >
                  {inner}
                </button>
              );
            }

            return (
              <Link
                key={key}
                href={item.href || "/productos"}
                className="focus:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-2xl shrink-0"
              >
                {inner}
              </Link>
            );
          }),
        )}
      </div>
    </div>
  );
}

interface HomeAudienceCategoryStripProps {
  title?: string;
  subtitle?: string;
  items: AudienceCircleItem[];
  activeId?: string | null;
  onSelect?: (id: string) => void;
  showSeeAllLink?: boolean;
  compact?: boolean;
  centered?: boolean;
}

/**
 * Sección completa "Elegir por categoría":
 * - Modo `centered` (Home): grilla limpia de 3 columnas en móvil (3×2) y fila centrada
 *   simétrica en desktop estilo Frame & Tail, sin recortes laterales.
 * - Modo strip (`!centered`): carrusel horizontal compacto.
 */
export function HomeAudienceCategoryStrip({
  title = "Elegir por categoría",
  subtitle = "Elige el formato o sube tu foto para ver la vista previa gratis en ~15 segundos.",
  items,
  activeId = null,
  onSelect,
  showSeeAllLink = false,
  compact = false,
  centered = false,
}: HomeAudienceCategoryStripProps) {
  return (
    <section
      aria-label={title}
      className={
        centered
          ? "bg-[#F1F3F2] border-y border-[#E6ECE9] py-12 sm:py-16 lg:py-20"
          : compact
            ? "bg-white border-b border-[#E6ECE9] py-4 sm:py-5"
            : "bg-white border-b border-[#E6ECE9] py-6 sm:py-8"
      }
    >
      <div
        className={`max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 ${
          centered ? "space-y-8 sm:space-y-11" : "space-y-3.5 sm:space-y-4"
        }`}
      >
        {centered ? (
          <div className="text-center space-y-1">
            <h2 className="font-serif font-bold text-[#111816] text-[28px] sm:text-4xl tracking-tight leading-tight">
              {title === "Elegir por categoría" ? (
                <>
                  Elegir por <span className="text-primary">categoría</span>
                </>
              ) : (
                title
              )}
            </h2>
          </div>
        ) : (
          <div className="flex items-end justify-between gap-3">
            <div className="space-y-0.5">
              <h2
                className={`font-serif font-bold text-[#111816] tracking-tight ${
                  compact ? "text-lg sm:text-xl" : "text-xl sm:text-2xl"
                }`}
              >
                {title}
              </h2>
              {subtitle && !compact && (
                <p className="text-xs sm:text-sm text-stone-600">{subtitle}</p>
              )}
            </div>
            {showSeeAllLink && (
              <Link
                href="/productos"
                className="hidden sm:inline-flex items-center gap-1 text-xs font-bold text-primary hover:text-[#B87D14] hover:underline underline-offset-4 shrink-0"
              >
                <span>Ver todo el catálogo</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            )}
          </div>
        )}

        {centered ? (
          <div className="grid grid-cols-3 gap-x-4 gap-y-6 max-w-[460px] mx-auto md:max-w-7xl md:flex md:flex-nowrap md:items-start md:justify-center md:gap-x-5 lg:gap-x-8 xl:gap-x-10">
            {items.map((item) => {
              const isActive = activeId === item.id;
              const inner = (
                <div className="group flex flex-col items-center text-center gap-2.5 sm:gap-3">
                  <div
                    className={`relative rounded-full transition-all duration-200 p-[3px] w-[92px] h-[92px] sm:w-[114px] sm:h-[114px] md:w-[122px] md:h-[122px] lg:w-[138px] lg:h-[138px] ${
                      isActive
                        ? "bg-primary shadow-md scale-[1.03]"
                        : "bg-transparent group-hover:bg-[#D99B26] group-hover:scale-[1.03]"
                    }`}
                  >
                    <div className="relative w-full h-full rounded-full overflow-hidden bg-[#EBEEF0] shadow-xs">
                      <CatalogImage
                        src={item.imageSrc}
                        alt={item.imageAlt}
                        fill
                        sizes="(max-width: 640px) 96px, (max-width: 1024px) 124px, 140px"
                        className={`object-cover ${item.imagePosition || "object-top"} transition-transform duration-300 group-hover:scale-105`}
                      />
                    </div>
                    {item.badge && (
                      <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 whitespace-nowrap px-1.5 py-[1px] rounded-full bg-primary text-[#F5C451] text-[8.5px] sm:text-[9px] font-extrabold tracking-wide shadow-xs border border-white">
                        {item.badge}
                      </span>
                    )}
                  </div>

                  <span
                    className={`block max-w-[104px] sm:max-w-[128px] lg:max-w-[144px] text-[12.5px] sm:text-[13.5px] leading-snug transition-colors ${
                      isActive
                        ? "text-primary font-bold"
                        : "text-[#111816] font-bold group-hover:text-primary"
                    }`}
                  >
                    {item.label}
                  </span>
                </div>
              );

              if (onSelect) {
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelect(item.id)}
                    aria-pressed={isActive}
                    className="flex justify-center cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-2xl"
                  >
                    {inner}
                  </button>
                );
              }

              return (
                <Link
                  key={item.id}
                  href={item.href || "/productos"}
                  className="flex justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-2xl"
                >
                  {inner}
                </Link>
              );
            })}
          </div>
        ) : (
          <AudienceCategoryCarouselTrack
            items={items}
            activeId={activeId}
            onSelect={onSelect}
            size="md"
            fadeFromClass="from-white"
            activeRingStyle="emerald"
          />
        )}
      </div>
    </section>
  );
}
