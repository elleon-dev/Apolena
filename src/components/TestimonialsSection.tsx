"use client";

import React, { useEffect, useRef, useState } from "react";
import { Swiper, SwiperSlide } from "swiper/react";
import type { Swiper as SwiperInstance } from "swiper";
import "swiper/css";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { ENABLE_HOLIDAY_THEME } from "@/lib/seasonal-theme";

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

export default function TestimonialsSection() {
  const swiperRef = useRef<SwiperInstance | null>(null);
  const sectionRef = useRef<HTMLElement | null>(null);
  const iframeRefs = useRef<Record<number, HTMLIFrameElement | null>>({});
  const [hasEnteredView, setHasEnteredView] = useState(false);
  const [isSectionVisible, setIsSectionVisible] = useState(false);
  const [mountedCount, setMountedCount] = useState(0);

  // Observar continuamente si la sección está visible en el viewport
  useEffect(() => {
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setHasEnteredView(true);
      setIsSectionVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        const visible = entry.isIntersecting;
        setIsSectionVisible(visible);
        if (visible) {
          setHasEnteredView(true);
        }
      },
      { threshold: 0.15 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Escalonar la carga de cada iframe (220ms) solo al entrar en el viewport para evitar rate-limit
  useEffect(() => {
    if (!hasEnteredView || mountedCount >= TESTIMONIAL_VIDEOS.length) return;
    const timer = setTimeout(
      () => setMountedCount((c) => Math.min(TESTIMONIAL_VIDEOS.length, c + 1)),
      mountedCount === 0 ? 0 : 220,
    );
    return () => clearTimeout(timer);
  }, [hasEnteredView, mountedCount]);

  // Reproducir sin audio al estar visible y pausar automáticamente al salir del viewport
  useEffect(() => {
    if (!hasEnteredView) return;
    Object.values(iframeRefs.current).forEach((iframe) => {
      if (!iframe?.contentWindow) return;
      try {
        if (isSectionVisible) {
          iframe.contentWindow.postMessage(
            { "x-tiktok-player": true, type: "mute" },
            "https://www.tiktok.com",
          );
          iframe.contentWindow.postMessage(
            { "x-tiktok-player": true, type: "play" },
            "https://www.tiktok.com",
          );
        } else {
          iframe.contentWindow.postMessage(
            { "x-tiktok-player": true, type: "pause" },
            "https://www.tiktok.com",
          );
        }
      } catch {}
    });
  }, [isSectionVisible, hasEnteredView]);

  return (
    <section
      ref={sectionRef}
      className="w-full py-20 bg-[#FFFBF2] text-[#141414] border-b border-[#c6a26c]/25 relative overflow-hidden"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Encabezado y Botones */}
        <div className="flex flex-col md:flex-row md:items-end justify-between mb-10 gap-4 text-center md:text-left">
          <div className="space-y-2 max-w-xl">
            <span
              className={`inline-block px-4 py-1.5 rounded-full font-bold text-xs uppercase tracking-widest border ${
                ENABLE_HOLIDAY_THEME
                  ? "bg-[#9B1C24]/10 text-[#9B1C24] border-[#c6a26c]/55"
                  : "bg-[#c6a26c]/20 text-[#174B3D] border-[#c6a26c]/40"
              }`}
            >
              {ENABLE_HOLIDAY_THEME
                ? "Historias Reales · Navidad Apolena"
                : "Historias Reales"}
            </span>
            <h2 className="font-serif text-3xl sm:text-4xl font-extrabold tracking-tight text-[#174B3D]">
              {ENABLE_HOLIDAY_THEME ? (
                <>
                  Reacciones que{" "}
                  <span className="text-[#9B1C24]">enamoran</span>
                </>
              ) : (
                "Lo que dicen nuestros clientes"
              )}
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

        {/* Carrusel Infinito Horizontal (4 videos únicos, autoplay silencioso solo en viewport) */}
        <Swiper
          onSwiper={(swiper) => {
            swiperRef.current = swiper;
          }}
          loop
          grabCursor
          speed={550}
          spaceBetween={16}
          slidesPerView={1.25}
          breakpoints={{
            640: { slidesPerView: 2.2, spaceBetween: 20 },
            1024: { slidesPerView: 3.2, spaceBetween: 20 },
            1280: { slidesPerView: 3.5, spaceBetween: 22 },
          }}
          className="w-full !pb-4 !pt-2"
        >
          {TESTIMONIAL_VIDEOS.map((item, idx) => (
            <SwiperSlide key={item.id}>
              <div className="w-full bg-white rounded-2xl shadow-sm border border-[#c6a26c]/35 p-2.5 hover:shadow-md transition-all duration-300">
                <div className="w-full aspect-[9/16] rounded-xl overflow-hidden bg-[#174B3D] relative shadow-inner">
                  {idx < mountedCount ? (
                    <iframe
                      ref={(el) => {
                        iframeRefs.current[item.id] = el;
                      }}
                      src={`https://www.tiktok.com/player/v1/${item.videoId}?embed_from=oembed&autoplay=1&muted=1&loop=1&music_info=0&description=0&rel=0`}
                      className="w-full h-full border-0"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; fullscreen; gyroscope; picture-in-picture; web-share"
                      allowFullScreen
                      loading="lazy"
                      title={`Video testimonial Apolena #${item.id}`}
                    ></iframe>
                  ) : (
                    <div className="w-full h-full bg-[#174B3D]/90 animate-pulse" />
                  )}
                </div>
              </div>
            </SwiperSlide>
          ))}
        </Swiper>
      </div>
    </section>
  );
}
