import React from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Sparkles } from "lucide-react";

interface DeliveryPhotoItem {
  id: number;
  src: string;
  width: number;
  height: number;
  alt: string;
}

const REAL_DELIVERY_PHOTOS: DeliveryPhotoItem[] = [
  {
    id: 1,
    src: "/gallery/entregas/entrega-1.webp",
    width: 900,
    height: 1600,
    alt: "Cliente feliz con su cuadro personalizado de mascota Apolena",
  },
  {
    id: 2,
    src: "/gallery/entregas/entrega-2.webp",
    width: 900,
    height: 1151,
    alt: "Entrega real de cuadro canvas Apolena en Perú",
  },
  {
    id: 3,
    src: "/gallery/entregas/entrega-3.webp",
    width: 900,
    height: 1219,
    alt: "Cliente mostrando su cuadro personalizado recién recibido",
  },
  {
    id: 4,
    src: "/gallery/entregas/entrega-4.webp",
    width: 900,
    height: 1108,
    alt: "Mascota junto a su cuadro Apolena listo para colgar",
  },
  {
    id: 5,
    src: "/gallery/entregas/entrega-5.webp",
    width: 900,
    height: 1200,
    alt: "Cuadro personalizado Apolena recibido en casa",
  },
  {
    id: 6,
    src: "/gallery/entregas/entrega-6.webp",
    width: 900,
    height: 1232,
    alt: "Cliente sosteniendo su cuadro de mascota Apolena",
  },
  {
    id: 7,
    src: "/gallery/entregas/entrega-7.webp",
    width: 864,
    height: 1152,
    alt: "Entrega verificada de cuadro personalizado en lienzo 300 DPI",
  },
  {
    id: 8,
    src: "/gallery/entregas/entrega-8.webp",
    width: 900,
    height: 1599,
    alt: "Cuadro Apolena en el hogar de un cliente en Perú",
  },
  {
    id: 9,
    src: "/gallery/entregas/entrega-9.webp",
    width: 900,
    height: 1599,
    alt: "Cliente feliz recibiendo su retrato en lienzo Apolena",
  },
  {
    id: 10,
    src: "/gallery/entregas/entrega-10.webp",
    width: 898,
    height: 1290,
    alt: "Resultado físico de cuadro personalizado Apolena",
  },
  {
    id: 11,
    src: "/gallery/entregas/entrega-11.webp",
    width: 900,
    height: 1269,
    alt: "Cuadro personalizado de mascota entregado por Apolena",
  },
];

/**
 * Galería editorial de entregas reales ("Ya están en sus hogares.")
 * Server Component puro (0 KB JS cliente) con Masonry respetando la proporción real de cada foto.
 */
export default function RealDeliveriesGallerySection() {
  return (
    <section
      id="entregas-reales"
      aria-label="Clientes reales que ya recibieron su cuadro Apolena"
      className="cv-auto relative w-full py-14 sm:py-20 bg-[#0E2B23] text-[#FFFBF2] border-y border-[#c6a26c]/25 overflow-hidden scroll-mt-20"
    >
      {/* Halo sutil de atelier */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-32 left-1/2 -translate-x-1/2 w-[560px] h-[280px] rounded-full bg-[#c6a26c]/10 blur-3xl"
      />

      <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8 sm:space-y-10">
        {/* Cabecera breve y confiable */}
        <div className="text-center max-w-xl mx-auto space-y-2.5">
          <span className="inline-block text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.22em] text-[#e6c88e]">
            Clientes Reales en Perú
          </span>

          <h2 className="font-serif text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-white leading-[1.08]">
            Ya están en sus <span className="text-[#e6c88e]">hogares.</span>
          </h2>

          <p className="text-xs sm:text-sm text-white/75 leading-relaxed">
            Personas reales que ya recibieron su cuadro Apolena listo para colgar.
          </p>
        </div>

        {/* Muro tipo Masonry con proporción natural de cada fotografía */}
        <div className="columns-2 sm:columns-3 lg:columns-4 gap-3 sm:gap-4 space-y-3 sm:space-y-4">
          {REAL_DELIVERY_PHOTOS.map((photo) => (
            <div
              key={photo.id}
              className="group break-inside-avoid rounded-2xl overflow-hidden bg-[#173A30] border border-white/10 shadow-[0_10px_28px_rgba(0,0,0,0.32)] transition-transform duration-300 hover:-translate-y-0.5"
            >
              <Image
                src={photo.src}
                alt={photo.alt}
                width={photo.width}
                height={photo.height}
                quality={78}
                loading="lazy"
                sizes="(min-width: 1024px) 265px, (min-width: 640px) 31vw, 46vw"
                className="w-full h-auto block object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
              />
            </div>
          ))}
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
