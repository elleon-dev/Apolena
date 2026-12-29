"use client";

import React from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowRight } from "lucide-react";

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

interface HomeAudienceCategoryStripProps {
  title?: string;
  subtitle?: string;
  items: AudienceCircleItem[];
  activeId?: string | null;
  onSelect?: (id: string) => void;
  showSeeAllLink?: boolean;
  compact?: boolean;
}

/**
 * Selector visual circular "¿Quién sale en el cuadro?" (inspirado en Frame & Tail).
 * Funciona tanto como tira de navegación en la Home (con `<Link>`) como barra
 * interactiva de filtrado instantáneo en `/products` (con `onSelect`).
 */
export function HomeAudienceCategoryStrip({
  title = "¿Quién sale en el cuadro?",
  subtitle = "Elige el formato o sube tu foto para ver la vista previa gratis en ~15 segundos.",
  items,
  activeId = null,
  onSelect,
  showSeeAllLink = false,
  compact = false,
}: HomeAudienceCategoryStripProps) {
  return (
    <section
      aria-label={title}
      className={
        compact
          ? "bg-[#FFFBF2] border-b border-[#EFE6D6] py-4 sm:py-5"
          : "bg-[#FFFBF2] border-b border-[#EFE6D6] py-6 sm:py-8"
      }
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-3.5 sm:space-y-4">
        <div className="flex items-end justify-between gap-3">
          <div className="space-y-0.5">
            <h2
              className={`font-serif font-bold text-[#174B3D] tracking-tight ${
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
              href="/products"
              className="hidden sm:inline-flex items-center gap-1 text-xs font-bold text-[#9B1C24] hover:underline underline-offset-4 shrink-0"
            >
              <span>Ver todo el catálogo</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          )}
        </div>

        <div className="flex items-start justify-start sm:justify-center gap-3.5 sm:gap-6 lg:gap-8 overflow-x-auto no-scrollbar pb-1 pt-0.5">
          {items.map((item) => {
            const isActive = activeId === item.id;
            const inner = (
              <div className="group flex flex-col items-center gap-1.5 sm:gap-2 w-[78px] sm:w-[96px] shrink-0 text-center">
                <div
                  className={`relative w-[68px] h-[68px] sm:w-[86px] sm:h-[86px] rounded-full p-[3px] transition-all duration-200 ${
                    isActive
                      ? "bg-[#174B3D] shadow-md scale-[1.03]"
                      : "bg-[#E8DEC8] group-hover:bg-[#174B3D]/70"
                  }`}
                >
                  <div className="relative w-full h-full rounded-full overflow-hidden bg-white ring-2 ring-[#FFFBF2]">
                    <Image
                      src={item.imageSrc}
                      alt={item.imageAlt}
                      fill
                      sizes="96px"
                      className={`object-cover ${item.imagePosition || "object-top"} transition-transform duration-300 group-hover:scale-105`}
                    />
                  </div>
                  {item.badge && (
                    <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 whitespace-nowrap px-1.5 py-[1px] rounded-full bg-[#174B3D] text-[#f4dcab] text-[8.5px] sm:text-[9px] font-extrabold tracking-wide shadow-xs border border-white">
                      {item.badge}
                    </span>
                  )}
                </div>

                <div className="space-y-0.5">
                  <span
                    className={`block text-[11.5px] sm:text-xs font-bold leading-tight transition-colors ${
                      isActive
                        ? "text-[#174B3D]"
                        : "text-stone-800 group-hover:text-[#174B3D]"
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

            if (onSelect) {
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelect(item.id)}
                  aria-pressed={isActive}
                  className="cursor-pointer focus:outline-none"
                >
                  {inner}
                </button>
              );
            }

            return (
              <Link
                key={item.id}
                href={item.href || "/products"}
                className="focus:outline-none"
              >
                {inner}
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}
