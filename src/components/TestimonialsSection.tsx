"use client";

import React, { useRef } from "react";
import { Swiper, SwiperSlide } from "swiper/react";
import type { Swiper as SwiperInstance } from "swiper";
import "swiper/css";
import { ChevronLeft, ChevronRight } from "lucide-react";

interface TestimonialVideo {
  id: number;
  videoId: string;
}

const TESTIMONIAL_VIDEOS: TestimonialVideo[] = [
  { id: 1, videoId: "7708201146841648391" },
  { id: 2, videoId: "7711815218577345810" },
  { id: 3, videoId: "7713385844450675986" },
  { id: 4, videoId: "7713720362751577362" },
];

// Duplicar los slides para garantizar loop infinito fluido en pantallas anchas con slidesPerView="auto"
const LOOP_VIDEOS = [...TESTIMONIAL_VIDEOS, ...TESTIMONIAL_VIDEOS];

export default function TestimonialsSection() {
  const swiperRef = useRef<SwiperInstance | null>(null);

  return (
    <section className="w-full py-20 bg-[#FFFBF2] text-[#141414] border-b border-[#c6a26c]/25 relative overflow-hidden">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Encabezado y Botones */}
        <div className="flex flex-col md:flex-row md:items-end justify-between mb-10 gap-4 text-center md:text-left">
          <div className="space-y-2 max-w-xl">
            <span className="inline-block px-4 py-1.5 rounded-full bg-[#c6a26c]/20 text-[#174B3D] font-bold text-xs uppercase tracking-widest border border-[#c6a26c]/40">
              Historias Reales
            </span>
            <h2 className="font-serif text-3xl sm:text-4xl font-extrabold tracking-tight text-[#174B3D]">
              Lo que dicen nuestros clientes
            </h2>
            <p className="text-sm sm:text-base text-[#141414]/75">
              Mira las reacciones reales de quienes ya recibieron el retrato personalizado de su mascota.
            </p>
          </div>

          <div className="hidden sm:flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => swiperRef.current?.slidePrev()}
              className="p-3 rounded-full bg-white border border-[#c6a26c]/40 text-[#174B3D] hover:bg-[#174B3D] hover:text-white transition-all shadow-sm active:scale-95 cursor-pointer"
              aria-label="Anterior"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => swiperRef.current?.slideNext()}
              className="p-3 rounded-full bg-white border border-[#c6a26c]/40 text-[#174B3D] hover:bg-[#174B3D] hover:text-white transition-all shadow-sm active:scale-95 cursor-pointer"
              aria-label="Siguiente"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Carrusel Infinito Horizontal (Solo Videos) */}
        <Swiper
          onSwiper={(swiper) => {
            swiperRef.current = swiper;
          }}
          loop
          grabCursor
          speed={550}
          slidesPerView="auto"
          spaceBetween={16}
          breakpoints={{
            640: { spaceBetween: 20 },
          }}
          className="w-full !pb-4 !pt-2"
        >
          {LOOP_VIDEOS.map((item, idx) => (
            <SwiperSlide
              key={`${item.id}-${idx}`}
              className="!w-[270px] sm:!w-[295px]"
            >
              <div className="w-full bg-white rounded-2xl shadow-sm border border-[#c6a26c]/35 p-2.5 hover:shadow-md transition-all duration-300">
                <div className="w-full aspect-[9/16] rounded-xl overflow-hidden bg-[#174B3D] relative shadow-inner">
                  <iframe
                    src={`https://www.tiktok.com/player/v1/${item.videoId}?autoplay=0&music_info=0&description=0&rel=0`}
                    className="w-full h-full border-0"
                    allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                    loading="lazy"
                    title={`Video testimonial Apolena #${item.id}`}
                  ></iframe>
                </div>
              </div>
            </SwiperSlide>
          ))}
        </Swiper>
      </div>
    </section>
  );
}
