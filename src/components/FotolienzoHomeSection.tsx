"use client";

import React from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  Frame,
  Image as ImageIcon,
  Maximize2,
  PenTool,
  Sparkles,
  Truck,
} from "lucide-react";

const HIGHLIGHTS = [
  {
    icon: Maximize2,
    title: "Vertical, horizontal o cuadrado",
  },
  {
    icon: Sparkles,
    title: "Lienzo canvas 300 DPI",
  },
  {
    icon: Frame,
    title: "Bastidor 3D o con marco",
  },
  {
    icon: PenTool,
    title: "Nombre opcional gratis",
  },
];

interface FotolienzoHomeSectionProps {
  fromPricePen?: number;
  originalFromPricePen?: number | null;
  promoBadgeLabel?: string | null;
  promoCampaignLabel?: string | null;
}

function formatPenShort(amount: number): string {
  return Number.isInteger(amount) ? String(amount) : amount.toFixed(2);
}

export default function FotolienzoHomeSection({
  fromPricePen = 160,
  originalFromPricePen = null,
  promoBadgeLabel = null,
  promoCampaignLabel = null,
}: FotolienzoHomeSectionProps) {
  const hasPromo = Boolean(
    originalFromPricePen && originalFromPricePen > fromPricePen,
  );
  const fullPromoPill =
    promoCampaignLabel && promoBadgeLabel
      ? `${promoCampaignLabel} · ${promoBadgeLabel}`
      : promoCampaignLabel || promoBadgeLabel;

  return (
    <section
      id="fotolienzo"
      className="cv-auto relative py-12 sm:py-16 lg:py-20 bg-[#FAF5EB] text-[#141414] border-y border-[#E8DEC8]/70 overflow-hidden scroll-mt-20"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-10 lg:gap-14 items-center">
          {/* Encabezado visible primero en móvil para contexto inmediato */}
          <div className="lg:hidden space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#174B3D]/8 border border-[#c6a26c]/45 text-[#174B3D] text-[10px] font-bold tracking-wider uppercase">
                <ImageIcon className="w-3 h-3 text-[#c6a26c]" />
                <span>¿Prefieres imprimir tu foto original?</span>
              </div>
              {fullPromoPill && (
                <span className="px-2.5 py-0.5 rounded-full bg-[#DC2626] text-white text-[10px] font-extrabold uppercase tracking-wider">
                  {fullPromoPill}
                </span>
              )}
            </div>

            <h2 className="font-serif text-[26px] sm:text-4xl font-bold text-[#174B3D] tracking-tight leading-[1.12]">
              Tu foto real{" "}
              <span className="text-[#94713F]">hecha Fotolienzo</span>
            </h2>

            <p className="text-stone-600 text-[13px] leading-snug">
              Ideal para fotos abrazando a tu mascota, en familia o como
              homenaje eterno. Impresa tal cual en lienzo de algodón.
            </p>
          </div>

          {/* Columna Izquierda: Fotografía realista protagonista */}
          <div className="lg:col-span-5">
            <div className="relative rounded-2xl sm:rounded-3xl overflow-hidden bg-white border border-[#E8DEC8] shadow-lg">
              <div className="relative aspect-[4/5] w-full overflow-hidden bg-[#EFE6D5]">
                <Image
                  src="/images/fotolienzo/fotolienzo-home.webp"
                  alt="Fotolienzo personalizado de dueño abrazando a su mascota en cuadro listo para decorar"
                  fill
                  quality={78}
                  loading="lazy"
                  sizes="(min-width: 1024px) 460px, calc(100vw - 32px)"
                  className="object-cover object-center"
                />
              </div>
            </div>
          </div>

          {/* Columna Derecha: Encabezado Desktop + 4 puntos claros + Precio + CTA */}
          <div className="lg:col-span-7 space-y-4 sm:space-y-6">
            <div className="hidden lg:block space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#174B3D]/8 border border-[#c6a26c]/45 text-[#174B3D] text-xs font-bold tracking-wider uppercase">
                  <ImageIcon className="w-3.5 h-3.5 text-[#c6a26c]" />
                  <span>¿Prefieres imprimir tu foto original?</span>
                </div>
                {fullPromoPill && (
                  <span className="px-2.5 py-1 rounded-full bg-[#DC2626] text-white text-[11px] font-extrabold uppercase tracking-wider">
                    {fullPromoPill}
                  </span>
                )}
              </div>

              <h2 className="font-serif text-4xl xl:text-5xl font-bold text-[#174B3D] tracking-tight leading-[1.1]">
                Tu foto real{" "}
                <span className="text-[#94713F]">hecha Fotolienzo</span>
              </h2>

              <p className="text-stone-600 text-base leading-relaxed max-w-xl">
                Ideal para fotos abrazando a tu mascota, en familia o como
                homenaje eterno. Imprimimos tu fotografía original tal cual
                sobre lienzo de algodón de galería, lista para colgar.
              </p>
            </div>

            {/* 4 puntos clave en 2x2 ultra limpios */}
            <div className="grid grid-cols-2 gap-2 sm:gap-3">
              {HIGHLIGHTS.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="px-3 py-2.5 sm:p-3.5 rounded-xl bg-white border border-[#E8DEC8]/90 shadow-2xs flex items-center gap-2 text-[#174B3D]"
                  >
                    <span className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-[#174B3D]/8 flex items-center justify-center shrink-0">
                      <Icon className="w-3.5 h-3.5 text-[#94713F]" />
                    </span>
                    <span className="text-[11.5px] sm:text-sm font-bold leading-tight">
                      {item.title}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Ancla de precio transparente */}
            <div className="inline-flex flex-wrap items-baseline gap-2 text-xs sm:text-sm font-semibold text-stone-700">
              <span>Fotolienzos desde</span>
              {hasPromo && originalFromPricePen ? (
                <>
                  <span className="line-through text-stone-400 tabular-nums">
                    S/ {formatPenShort(originalFromPricePen)}
                  </span>
                  <strong className="text-[#DC2626] font-extrabold text-base sm:text-lg tabular-nums">
                    S/ {formatPenShort(fromPricePen)}
                  </strong>
                </>
              ) : (
                <strong className="text-[#174B3D] font-extrabold text-base sm:text-lg tabular-nums">
                  S/ {formatPenShort(fromPricePen)}
                </strong>
              )}
              <span className="text-stone-400">·</span>
              <span className="text-[#174B3D]">Tu foto original tal cual</span>
            </div>

            {/* CTA único + delivery */}
            <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-1">
              <Link
                href="/products/fotolienzo"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-full bg-[#174B3D] hover:bg-[#11392E] active:scale-[0.98] text-white text-sm font-bold shadow-md transition-all group"
              >
                <span>Subir mi foto y crear Fotolienzo</span>
                <ArrowRight className="w-4 h-4 text-[#c6a26c] transition-transform group-hover:translate-x-1" />
              </Link>

              <div className="inline-flex items-center justify-center sm:justify-start gap-1.5 text-xs text-stone-600 font-medium">
                <Truck className="w-4 h-4 text-[#94713F] shrink-0" />
                <span>Delivery incluido · 3 a 5 días en Lima</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
