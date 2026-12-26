import Link from "next/link";
import Image from "next/image";
import { ArrowRight } from "lucide-react";

export interface HomeProductCardData {
  slug:
    | "cuadros-personalizados"
    | "cuadros-duo"
    | "retrato-a-lapiz"
    | "fotolienzo";
  href: string;
  title: string;
  subtitle: string;
  badge: string;
  badgeTone: "featured" | "new" | "duo" | "classic";
  imageSrc: string;
  imageAlt: string;
  imageObjectPosition?: string;
  fromPricePen: number;
  originalFromPricePen?: number | null;
  promoBadgeLabel?: string | null;
}

interface HomeProductsStripSectionProps {
  items: HomeProductCardData[];
}

function formatPen(val: number): string {
  const rounded = Number(val.toFixed(2));
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2);
}

export default function HomeProductsStripSection({
  items,
}: HomeProductsStripSectionProps) {
  return (
    <section
      aria-labelledby="home-formats-strip-heading"
      className="py-7 sm:py-10 bg-[#FFFBF2] border-b border-[#EFE6D6]"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-4 sm:space-y-5">
        <div className="flex items-end justify-between gap-3">
          <div className="space-y-0.5">
            <h2
              id="home-formats-strip-heading"
              className="font-serif text-xl sm:text-2xl font-bold text-[#174B3D] tracking-tight"
            >
              Elige tu formato favorito
            </h2>
            <p className="text-xs sm:text-sm text-stone-600">
              Todos con vista previa gratis antes de pagar y envío incluido en Lima.
            </p>
          </div>
          <Link
            href="/products"
            className="hidden sm:inline-flex items-center gap-1 text-xs font-bold text-[#9B1C24] hover:underline underline-offset-4 shrink-0"
          >
            <span>Ver todos los productos</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5">
          {items.map((item) => (
            <Link
              key={item.slug}
              href={item.href}
              className="group bg-white rounded-2xl border border-[#E8DEC8] hover:border-[#c6a26c] overflow-hidden shadow-2xs hover:shadow-md transition-all duration-300 flex flex-col"
            >
              <div className="relative aspect-[4/3] sm:aspect-[5/4] w-full overflow-hidden bg-[#F5EFE4]">
                <Image
                  src={item.imageSrc}
                  alt={item.imageAlt}
                  fill
                  sizes="(min-width: 1024px) 280px, (min-width: 640px) 46vw, 46vw"
                  className={`object-cover ${item.imageObjectPosition || "object-center"} transition-transform duration-500 group-hover:scale-105`}
                />
                <div className="absolute top-2 left-2 right-2 flex items-center justify-between gap-1.5">
                  <span
                    className={`px-2 py-0.5 rounded-full text-[9.5px] sm:text-[10px] font-extrabold uppercase tracking-wide backdrop-blur-xs shadow-2xs ${
                      item.badgeTone === "new"
                        ? "bg-[#9B1C24] text-white"
                        : item.badgeTone === "duo"
                          ? "bg-[#174B3D] text-[#f4dcab]"
                          : item.badgeTone === "featured"
                            ? "bg-[#174B3D]/90 text-[#f4dcab]"
                            : "bg-white/92 text-[#174B3D] border border-[#E6D7BE]"
                    }`}
                  >
                    {item.badge}
                  </span>
                  {item.promoBadgeLabel && (
                    <span className="px-2 py-0.5 rounded-full bg-[#DC2626] text-white text-[9.5px] font-extrabold shadow-2xs">
                      {item.promoBadgeLabel}
                    </span>
                  )}
                </div>
              </div>

              <div className="p-3 sm:p-4 flex-1 flex flex-col justify-between gap-2">
                <div className="space-y-0.5">
                  <h3 className="font-serif text-sm sm:text-base font-bold text-[#174B3D] group-hover:text-[#9B1C24] transition-colors leading-snug">
                    {item.title}
                  </h3>
                  <p className="text-[11px] sm:text-xs text-stone-500 leading-snug line-clamp-2">
                    {item.subtitle}
                  </p>
                </div>

                <div className="pt-1 flex items-center justify-between gap-2 border-t border-[#F4ECE0]">
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-[11px] sm:text-xs font-extrabold text-[#174B3D] tabular-nums">
                      Desde S/ {formatPen(item.fromPricePen)}
                    </span>
                    {item.originalFromPricePen &&
                      item.originalFromPricePen > item.fromPricePen && (
                        <span className="text-[10px] text-stone-400 line-through tabular-nums">
                          S/ {formatPen(item.originalFromPricePen)}
                        </span>
                      )}
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 text-[#94713F] transition-transform group-hover:translate-x-0.5 shrink-0" />
                </div>
              </div>
            </Link>
          ))}
        </div>

        <div className="sm:hidden text-center pt-1">
          <Link
            href="/products"
            className="inline-flex items-center gap-1 text-xs font-bold text-[#9B1C24]"
          >
            <span>Ver todos los productos</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>
    </section>
  );
}
