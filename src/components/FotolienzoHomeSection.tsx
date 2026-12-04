"use client";

import React, { useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import { Swiper, SwiperSlide } from "swiper/react";
import { Autoplay } from "swiper/modules";
import type { Swiper as SwiperInstance } from "swiper";
import "swiper/css";
import {
  ChevronLeft,
  ChevronRight,
  Image as ImageIcon,
  ArrowRight,
  Sparkles,
} from "lucide-react";
import { ENABLE_HOLIDAY_THEME } from "@/lib/seasonal-theme";

interface FotolienzoShowcaseItem {
  id: string;
  label: string;
  tag: string;
  imageUrl: string;
  alt: string;
}

const FOTOLIENZO_SHOWCASE_ITEMS: FotolienzoShowcaseItem[] = [
  {
    id: "bastidor-3d",
    label: "Canvas Estilo 3D",
    tag: "Sin marco · Bordes continuos",
    imageUrl: "/images/fotolienzo/bastidor-3d.jpg",
    alt: "Fotolienzo personalizado de Golden Retriever en bastidor de madera 3D",
  },
  {
    id: "marco-gold",
    label: "Marco Madera Gold",
    tag: "Dorado cepillado de galería",
    imageUrl: "/images/fotolienzo/marco-gold.jpg",
    alt: "Fotolienzo personalizado de gato en marco dorado cepillado de galería",
  },
  {
    id: "marco-natural",
    label: "Marco Natural",
    tag: "Madera natural minimalista",
    imageUrl: "/images/fotolienzo/marco-natural.jpg",
    alt: "Fotolienzo personalizado de cachorro en marco madera natural",
  },
  {
    id: "marco-negro",
    label: "Marco Negro",
    tag: "Perfil mate contemporáneo",
    imageUrl: "/images/fotolienzo/marco-negro.jpg",
    alt: "Fotolienzo personalizado de Border Collie en marco negro minimalista",
  },
  {
    id: "marco-blanco",
    label: "Marco Blanco",
    tag: "Acabado mate luminoso",
    imageUrl: "/images/fotolienzo/marco-blanco.jpg",
    alt: "Fotolienzo personalizado de perro blanco en marco blanco minimalista",
  },
  {
    id: "tu-foto-hd",
    label: "Tu Foto en Lienzo",
    tag: "Vertical, horizontal o cuadrado",
    imageUrl: "/images/services/fotolienzo.jpg",
    alt: "Fotolienzo personalizado con fotografía real de mascota",
  },
];

export default function FotolienzoHomeSection() {
  const swiperRef = useRef<SwiperInstance | null>(null);
  const carouselItems = [
    ...FOTOLIENZO_SHOWCASE_ITEMS,
    ...FOTOLIENZO_SHOWCASE_ITEMS,
  ];

  return (
    <section
      id="fotolienzo"
      className="relative py-14 sm:py-20 bg-[#FAF5EB] text-[#141414] border-y border-[#E8DEC8]/70 overflow-hidden scroll-mt-24"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Cabecera de Sección (mismo lenguaje editorial que Estilos Personalizados) */}
        <div className="text-center max-w-2xl mx-auto mb-8 sm:mb-10">
          <div
            className={`inline-flex items-center gap-2 px-3.5 py-1 rounded-full text-xs font-bold tracking-wider uppercase mb-3 ${
              ENABLE_HOLIDAY_THEME
                ? "bg-gradient-to-r from-[#174B3D]/10 via-[#c6a26c]/20 to-[#174B3D]/10 border border-[#c6a26c]/55 text-[#174B3D] shadow-xs"
                : "bg-[#174B3D]/8 text-[#174B3D]"
            }`}
          >
            <ImageIcon className="w-3.5 h-3.5 text-[#c6a26c]" />
            <span>Fotolienzo Personalizado · Sin Fusión IA</span>
          </div>

          <h2 className="font-serif text-3xl sm:text-4xl lg:text-5xl font-bold text-[#174B3D] tracking-tight">
            Tu foto favorita{" "}
            <span className="text-[#94713F]">hecha Fotolienzo</span>
          </h2>

          <p className="mt-3 text-stone-600 text-sm sm:text-base font-normal">
            Imprime la fotografía real de tu mascota en lienzo de algodón 300 DPI con adaptación automática vertical, horizontal o cuadrada y el marco que elijas.
          </p>
        </div>

        {/* Controles de Navegación del Carrusel Infinito en Desktop */}
        <div className="hidden sm:flex items-center justify-end gap-2 mb-4">
          <button
            type="button"
            onClick={() => swiperRef.current?.slidePrev()}
            aria-label="Ver acabados anteriores de Fotolienzo"
            className="w-10 h-10 rounded-full border border-[#D9C7AE] bg-white text-[#174B3D] hover:bg-[#FAF0E4] flex items-center justify-center transition-all shadow-xs cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => swiperRef.current?.slideNext()}
            aria-label="Ver siguientes acabados de Fotolienzo"
            className="w-10 h-10 rounded-full border border-[#D9C7AE] bg-white text-[#174B3D] hover:bg-[#FAF0E4] flex items-center justify-center transition-all shadow-xs cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {/* Carrusel Infinito de Fotolienzos (aspect-[2/3], idéntico ritmo a Estilos Personalizados) */}
        <Swiper
          modules={[Autoplay]}
          onSwiper={(swiper) => {
            swiperRef.current = swiper;
          }}
          loop
          grabCursor
          speed={650}
          slidesPerView="auto"
          spaceBetween={14}
          autoplay={{
            delay: 3400,
            disableOnInteraction: false,
            pauseOnMouseEnter: true,
          }}
          breakpoints={{
            640: { spaceBetween: 18 },
            1024: { spaceBetween: 20 },
          }}
          className="w-full !pb-4 !pt-1"
        >
          {carouselItems.map((item, idx) => (
            <SwiperSlide
              key={`${item.id}-${idx}`}
              className="!w-[228px] sm:!w-[244px] md:!w-[260px] lg:!w-[276px]"
            >
              <Link
                href="/products/fotolienzo"
                className="group relative block w-full rounded-2xl sm:rounded-3xl overflow-hidden bg-white border border-[#E8DEC8]/90 shadow-md hover:shadow-xl transition-all duration-300 focus:outline-none focus:ring-2 focus:ring-[#174B3D] focus:ring-offset-2"
              >
                <div className="relative aspect-[2/3] w-full overflow-hidden bg-[#EFE6D5]">
                  <Image
                    src={item.imageUrl}
                    alt={item.alt}
                    fill
                    unoptimized
                    sizes="(min-width: 1024px) 276px, (min-width: 640px) 244px, 228px"
                    className="object-cover object-center group-hover:scale-105 transition-transform duration-500 ease-out"
                  />

                  {/* Sombra degradada inferior para legibilidad */}
                  <div className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-black/70 via-black/20 to-transparent pointer-events-none opacity-85 group-hover:opacity-65 transition-opacity" />

                  {/* Píldora superior sutil con acabado */}
                  <div className="absolute top-3 left-3 z-10">
                    <span className="inline-block px-2.5 py-1 rounded-full bg-white/90 backdrop-blur-xs text-[#174B3D] text-[10px] font-bold tracking-tight shadow-xs border border-[#E8DEC8]/80">
                      {item.tag}
                    </span>
                  </div>

                  {/* Badge / Píldora de Nombre de Presentación */}
                  <div className="absolute bottom-3.5 inset-x-3 z-10 flex justify-center">
                    <div className="max-w-full bg-white/95 backdrop-blur-xs text-[#174B3D] group-hover:bg-[#174B3D] group-hover:text-white font-extrabold text-xs sm:text-sm px-4 py-2 rounded-full shadow-md border border-stone-200/60 transition-all duration-300 flex items-center gap-1.5">
                      <span className="truncate">{item.label}</span>
                      <ArrowRight className="w-3.5 h-3.5 shrink-0 opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-300" />
                    </div>
                  </div>
                </div>
              </Link>
            </SwiperSlide>
          ))}
        </Swiper>

        {/* Footer de la Sección con Enlace Directo a Fotolienzo */}
        <div className="text-center mt-8">
          <Link
            href="/products/fotolienzo"
            className="inline-flex items-center gap-2 text-sm font-bold text-[#174B3D] hover:text-[#0E2F26] border-b-2 border-[#c6a26c] pb-0.5 transition-all group"
          >
            <span>Subir mi fotografía y personalizar mi Fotolienzo</span>
            <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1 text-[#c6a26c]" />
          </Link>
        </div>

        {/* Sello Editorial */}
        <div className="mt-8 sm:mt-10 flex items-center justify-center gap-3 sm:gap-6 text-center">
          <div className="hidden sm:block h-px w-12 lg:w-20 bg-gradient-to-r from-transparent to-[#c6a26c]/60" />
          <div className="inline-flex items-center gap-2.5 px-6 py-2.5 rounded-full bg-white/95 border border-[#E8DEC8] shadow-xs">
            <Sparkles className="w-4 h-4 text-[#c6a26c] shrink-0" />
            <span className="font-serif text-sm sm:text-base lg:text-lg font-bold text-[#174B3D] tracking-tight">
              Impresión Fine Art 300 DPI lista para colgar
            </span>
          </div>
          <div className="hidden sm:block h-px w-12 lg:w-20 bg-gradient-to-l from-transparent to-[#c6a26c]/60" />
        </div>
      </div>
    </section>
  );
}
