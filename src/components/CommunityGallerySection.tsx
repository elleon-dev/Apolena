import React from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Sparkles } from "lucide-react";
import type { FlattenedShowcaseItem } from "@/lib/character-showcase";

interface CommunityGallerySectionProps {
  items: FlattenedShowcaseItem[];
}

const ASPECT_RHYTHM = [
  "aspect-[3/4]",
  "aspect-[4/5]",
  "aspect-[2/3]",
  "aspect-[4/5]",
  "aspect-[3/4]",
];

/**
 * Galería editorial "Hechos en Apolena" con creaciones reales curadas de clientes (máx. 16).
 * Server Component puro (0 KB JS cliente) con imágenes lazy optimizadas por Next.js.
 */
export default function CommunityGallerySection({
  items,
}: CommunityGallerySectionProps) {
  if (!items || items.length === 0) return null;

  const visibleItems = items.slice(0, 16);

  return (
    <section
      id="galeria-clientes"
      aria-label="Creaciones reales hechas en Apolena"
      className="cv-auto relative w-full py-14 sm:py-20 bg-[#0E2B23] text-[#FFFBF2] border-y border-[#c6a26c]/25 overflow-hidden scroll-mt-20"
    >
      {/* Halo sutil de atelier */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-32 left-1/2 -translate-x-1/2 w-[560px] h-[280px] rounded-full bg-[#c6a26c]/10 blur-3xl"
      />

      <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8 sm:space-y-10">
        {/* Cabecera breve y elegante */}
        <div className="text-center max-w-xl mx-auto space-y-2.5">
          <span className="inline-block text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.22em] text-[#e6c88e]">
            Galería Real
          </span>

          <h2 className="font-serif text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-white leading-[1.08]">
            Hechos en <span className="text-[#e6c88e]">Apolena.</span>
          </h2>

          <p className="text-xs sm:text-sm text-white/75 leading-relaxed">
            Retratos reales creados por dueños de mascotas en todo el Perú.
          </p>
        </div>

        {/* Muro tipo Masonry (hasta 16 creaciones) */}
        <div className="columns-2 sm:columns-3 lg:columns-4 gap-3 sm:gap-4 space-y-3 sm:space-y-4">
          {visibleItems.map((item, idx) => {
            const aspectCls = ASPECT_RHYTHM[idx % ASPECT_RHYTHM.length];
            const cleanPetName = item.petName?.trim() || null;
            const styleHref = item.characterSlug
              ? `/products/cuadros-personalizados?character=${encodeURIComponent(item.characterSlug)}&step=2`
              : "/products/cuadros-personalizados?step=1";

            return (
              <Link
                key={`${item.id}-${idx}`}
                href={styleHref}
                className="group block break-inside-avoid focus:outline-none"
              >
                <div
                  className={`relative ${aspectCls} w-full rounded-2xl overflow-hidden bg-[#173A30] border border-white/10 shadow-[0_10px_28px_rgba(0,0,0,0.32)] transition-transform duration-300 group-hover:-translate-y-0.5`}
                >
                  <Image
                    src={item.imageUrl}
                    alt={
                      cleanPetName
                        ? `Retrato personalizado de ${cleanPetName} en Apolena`
                        : `Retrato personalizado de mascota${item.themeName ? ` estilo ${item.themeName}` : ""} en Apolena`
                    }
                    fill
                    quality={76}
                    loading="lazy"
                    unoptimized={item.imageUrl.startsWith("data:")}
                    sizes="(min-width: 1024px) 260px, (min-width: 640px) 30vw, 46vw"
                    className="object-cover object-center transition-transform duration-500 ease-out group-hover:scale-[1.04]"
                  />
                </div>

                {/* Mostrar nombre de la mascota solo si tiene */}
                {cleanPetName && (
                  <div className="mt-1.5 px-1 flex items-center gap-1.5 text-[11px] font-medium text-white/75 group-hover:text-[#f4dcab] transition-colors">
                    <span
                      aria-hidden="true"
                      className="w-1.5 h-1.5 rounded-full bg-[#e6c88e] shrink-0"
                    />
                    <span className="truncate">{cleanPetName}</span>
                  </div>
                )}
              </Link>
            );
          })}
        </div>

        {/* Call to Action final */}
        <div className="pt-2 flex flex-col items-center gap-2 text-center">
          <Link
            href="/products/cuadros-personalizados?step=1"
            className="group inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-full bg-[#e6c88e] hover:bg-[#f0d59c] active:scale-[0.98] text-[#0E2B23] text-sm font-extrabold shadow-[0_10px_30px_rgba(230,200,142,0.28)] transition-all"
          >
            <Sparkles className="w-4 h-4 shrink-0" />
            <span>Crear el cuadro de mi mascota gratis</span>
            <ArrowRight className="w-4 h-4 shrink-0 transition-transform group-hover:translate-x-0.5" />
          </Link>
          <span className="text-[11px] font-medium text-white/60">
            Sin tarjeta · Sin registro · Ves el resultado antes de pagar
          </span>
        </div>
      </div>
    </section>
  );
}
