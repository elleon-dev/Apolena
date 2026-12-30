"use client";

import React from "react";
import Link from "next/link";

interface StorefrontPromoBarProps {
  title: string;
  subtitle?: string | null;
  href?: string | null;
}

/**
 * Franja promocional compacta compartida entre la Home (`BannerCarousel`)
 * y el catálogo (`/productos` y `/productos/...`), con animación suave de
 * nieve cayendo en CSS puro (0 KB JS).
 */
export function StorefrontPromoBar({
  title,
  subtitle,
  href = "/productos",
}: StorefrontPromoBarProps) {
  const content = (
    <>
      {/* Capa 1: copos protagonistas nítidos */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 ap-promo-snow-layer-1"
      />
      {/* Capa 2: nevada media con deriva suave contraria */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 ap-promo-snow-layer-2"
      />
      {/* Capa 3: brisa fina de copos lejanos */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 ap-promo-snow-layer-3"
      />

      <div className="relative z-10 max-w-7xl mx-auto flex flex-col sm:flex-row sm:flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-center drop-shadow-[0_1px_6px_rgba(8,24,18,0.85)]">
        <span className="font-sans italic font-bold uppercase tracking-[0.04em] text-[22px] sm:text-[19px] lg:text-[20px] leading-[1.12] text-white">
          {title}
        </span>
        {subtitle && (
          <>
            <span
              aria-hidden="true"
              className="hidden sm:inline text-white/80 font-bold text-base"
            >
              ·
            </span>
            <span className="font-sans font-medium text-[14px] sm:text-[16px] lg:text-[17px] leading-snug text-white">
              {subtitle}
            </span>
          </>
        )}
      </div>
    </>
  );

  const sharedClassName =
    "relative block w-full overflow-hidden bg-[#122E23] text-[#FDFCF8] py-3.5 sm:py-3 px-4 border-b border-white/10 transition-colors hover:bg-[#174634]";

  if (href) {
    return (
      <Link href={href} className={sharedClassName}>
        {content}
      </Link>
    );
  }

  return <div className={sharedClassName}>{content}</div>;
}
