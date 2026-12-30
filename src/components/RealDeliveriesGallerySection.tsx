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
      className="cv-auto relative w-full py-12 sm:py-16 bg-[#F6F8F7] text-[#111816] border-y border-[#E6ECE9] overflow-hidden scroll-mt-20"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-7 sm:space-y-9">
        <div className="text-center max-w-xl mx-auto">
          <h2 className="font-serif text-[28px] sm:text-4xl font-bold tracking-tight text-[#111816] leading-tight">
            Ya están en sus <span className="text-primary">hogares.</span>
          </h2>
        </div>

        {/* Muro tipo Masonry con proporción natural de cada fotografía */}
        <div className="columns-2 sm:columns-3 lg:columns-4 gap-3 sm:gap-4 space-y-3 sm:space-y-4">
          {REAL_DELIVERY_PHOTOS.map((photo) => (
            <div
              key={photo.id}
              className="group break-inside-avoid rounded-2xl overflow-hidden bg-white shadow-[0_6px_20px_-8px_rgba(17,24,22,0.12)] transition-transform duration-300"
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
      </div>
    </section>
  );
}
