import Link from "next/link";
import Image from "next/image";
import { ArrowRight, Check, Sparkles } from "lucide-react";

export interface HomeFormatShowcaseItem {
  slug: "cuadros-duo" | "retrato-a-lapiz" | "fotolienzo";
  href: string;
  badge: string;
  badgeTone: "duo" | "new" | "classic";
  title: string;
  tagline: string;
  description: string;
  highlights: [string, string];
  ctaLabel: string;
  imageSrc: string;
  imageAlt: string;
  imageObjectPosition?: string;
  fromPricePen: number;
  originalFromPricePen?: number | null;
  promoBadgeLabel?: string | null;
}

interface HomeFormatsShowcaseSectionProps {
  items: HomeFormatShowcaseItem[];
}

function formatPen(val: number): string {
  const rounded = Number(val.toFixed(2));
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2);
}

export default function HomeFormatsShowcaseSection({
  items,
}: HomeFormatsShowcaseSectionProps) {
  return (
    <section
      id="otros-formatos"
      aria-labelledby="home-formats-showcase-heading"
      className="py-12 sm:py-16 bg-gradient-to-b from-[#FAF4E8] to-[#FFFBF2] border-y border-[#E8DEC8]"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        <div className="text-center max-w-2xl mx-auto space-y-2.5">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-[#E6D7BE] text-[10.5px] font-bold uppercase tracking-[0.14em] text-[#174B3D] shadow-2xs">
            <Sparkles className="w-3.5 h-3.5 text-[#c6a26c]" />
            <span>Apolena Studio · Colección para tu pared</span>
          </span>
          <h2
            id="home-formats-showcase-heading"
            className="font-serif text-2xl sm:text-4xl font-bold text-[#174B3D] tracking-tight leading-tight"
          >
            Más formas de inmortalizar a tus mascotas
          </h2>
          <p className="text-xs sm:text-sm text-stone-600 leading-relaxed">
            Desde 2 mascotas juntas en un mismo lienzo hasta retratos a lápiz
            con dedicatoria o tu fotografía original a 300 DPI.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 lg:gap-6">
          {items.map((item) => (
            <article
              key={item.slug}
              className="group bg-white rounded-[26px] border border-[#E8DEC8] hover:border-[#c6a26c] shadow-soft hover:shadow-[0_18px_40px_rgba(23,75,61,0.1)] transition-all duration-300 overflow-hidden flex flex-col"
            >
              <Link
                href={item.href}
                className="relative aspect-[4/3] w-full overflow-hidden bg-[#F2E9D9] block"
              >
                <Image
                  src={item.imageSrc}
                  alt={item.imageAlt}
                  fill
                  sizes="(min-width: 1024px) 380px, (min-width: 768px) 33vw, 94vw"
                  className={`object-cover ${item.imageObjectPosition || "object-center"} transition-transform duration-700 group-hover:scale-105`}
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/55 via-black/10 to-transparent"
                />
                <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
                  <span
                    className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider backdrop-blur-sm shadow-xs ${
                      item.badgeTone === "new"
                        ? "bg-[#9B1C24] text-white"
                        : item.badgeTone === "duo"
                          ? "bg-[#174B3D] text-[#f4dcab]"
                          : "bg-white/92 text-[#174B3D]"
                    }`}
                  >
                    {item.badge}
                  </span>
                  {item.promoBadgeLabel && (
                    <span className="px-2.5 py-1 rounded-full bg-[#DC2626] text-white text-[10px] font-extrabold shadow-xs">
                      {item.promoBadgeLabel}
                    </span>
                  )}
                </div>

                <div className="absolute bottom-3 left-3 right-3 flex items-end justify-between gap-2">
                  <div className="text-white">
                    <p className="text-[10px] uppercase tracking-wider font-semibold text-[#f4dcab]">
                      {item.tagline}
                    </p>
                    <h3 className="font-serif text-xl font-bold leading-tight drop-shadow-xs">
                      {item.title}
                    </h3>
                  </div>

                  <div className="shrink-0 text-right bg-white/95 backdrop-blur-md rounded-xl px-2.5 py-1 shadow-xs border border-[#E8DEC8]">
                    <span className="block text-[8.5px] font-bold uppercase tracking-wider text-stone-500 leading-none">
                      Desde
                    </span>
                    <div className="flex items-baseline justify-end gap-1 mt-0.5">
                      {item.originalFromPricePen &&
                        item.originalFromPricePen > item.fromPricePen && (
                          <span className="text-[10px] text-stone-400 line-through tabular-nums">
                            S/ {formatPen(item.originalFromPricePen)}
                          </span>
                        )}
                      <span className="text-xs sm:text-sm font-extrabold text-[#174B3D] tabular-nums">
                        S/ {formatPen(item.fromPricePen)}
                      </span>
                    </div>
                  </div>
                </div>
              </Link>

              <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                <div className="space-y-3">
                  <p className="text-xs sm:text-[13px] text-stone-600 leading-relaxed">
                    {item.description}
                  </p>
                  <ul className="space-y-1.5">
                    {item.highlights.map((hl) => (
                      <li
                        key={hl}
                        className="flex items-start gap-2 text-xs text-stone-700 font-medium"
                      >
                        <Check className="w-3.5 h-3.5 text-[#174B3D] shrink-0 mt-0.5" />
                        <span>{hl}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <Link
                  href={item.href}
                  className="w-full py-3 px-4 rounded-full bg-[#174B3D] hover:bg-[#0E2F26] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-xs transition-all"
                >
                  <span>{item.ctaLabel}</span>
                  <ArrowRight className="w-3.5 h-3.5 text-[#f0d59c] transition-transform group-hover:translate-x-0.5" />
                </Link>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
