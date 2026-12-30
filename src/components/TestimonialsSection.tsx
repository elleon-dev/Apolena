"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Play,
  Sparkles,
  Star,
  Volume2,
  VolumeX,
} from "lucide-react";
import { ENABLE_HOLIDAY_THEME } from "@/lib/seasonal-theme";

interface TestimonialVideoItem {
  id: number;
  src: string;
  poster: string;
  label: string;
}

const TESTIMONIAL_VIDEOS: TestimonialVideoItem[] = [
  {
    id: 7,
    src: "/videos/testimonials/testimonial-7.mp4",
    poster: "/videos/testimonials/poster-7.webp",
    label: "Unboxing real · Entrega Apolena",
  },
  {
    id: 2,
    src: "/videos/testimonials/testimonial-2.mp4",
    poster: "/videos/testimonials/poster-2.webp",
    label: "Entrega en Lima · Bastidor 3D",
  },
  {
    id: 1,
    src: "/videos/testimonials/testimonial-1.mp4",
    poster: "/videos/testimonials/poster-1.webp",
    label: "Reacción real · Regalo sorpresa",
  },
  {
    id: 3,
    src: "/videos/testimonials/testimonial-3.mp4",
    poster: "/videos/testimonials/poster-3.webp",
    label: "Unboxing real · Apolena",
  },
  {
    id: 5,
    src: "/videos/testimonials/testimonial-5.mp4",
    poster: "/videos/testimonials/poster-5.webp",
    label: "Entrega verificada · Perú",
  },
  {
    id: 4,
    src: "/videos/testimonials/testimonial-4.mp4",
    poster: "/videos/testimonials/poster-4.webp",
    label: "Cuadro canvas 300 DPI · Perú",
  },
  {
    id: 6,
    src: "/videos/testimonials/testimonial-6.mp4",
    poster: "/videos/testimonials/poster-6.webp",
    label: "Listo para colgar · Lima",
  },
];

export default function TestimonialsSection() {
  const sectionRef = useRef<HTMLElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<Array<HTMLDivElement | null>>([]);
  const videoRefs = useRef<Record<number, HTMLVideoElement | null>>({});

  const [hasEnteredView, setHasEnteredView] = useState(false);
  const [isSectionVisible, setIsSectionVisible] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [activatedIds, setActivatedIds] = useState<number[]>([]);
  const [unmutedId, setUnmutedId] = useState<number | null>(null);
  const [pausedByUserId, setPausedByUserId] = useState<number | null>(null);

  // Observar entrada y visibilidad real para cero descarga inicial de videos MP4
  useEffect(() => {
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setHasEnteredView(true);
      setIsSectionVisible(true);
      return;
    }

    const preloadObserver = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setHasEnteredView(true);
          preloadObserver.disconnect();
        }
      },
      { rootMargin: "120px 0px" },
    );

    const visibilityObserver = new IntersectionObserver(
      ([entry]) => {
        const visible = entry.isIntersecting;
        setIsSectionVisible(visible);
        if (!visible) {
          setUnmutedId(null);
        }
      },
      { threshold: 0.25 },
    );

    preloadObserver.observe(el);
    visibilityObserver.observe(el);

    return () => {
      preloadObserver.disconnect();
      visibilityObserver.disconnect();
    };
  }, []);

  // Activar únicamente el video enfocado (1 solo stream a la vez para ahorrar datos y CPU móvil)
  useEffect(() => {
    if (!hasEnteredView) return;
    const activeItem = TESTIMONIAL_VIDEOS[activeIndex];
    if (!activeItem) return;
    setActivatedIds((prev) =>
      prev.includes(activeItem.id) ? prev : [...prev, activeItem.id],
    );
  }, [hasEnteredView, activeIndex]);

  const syncPlayback = useCallback(() => {
    if (!hasEnteredView) return;
    const focusedId = unmutedId ?? TESTIMONIAL_VIDEOS[activeIndex]?.id ?? null;

    TESTIMONIAL_VIDEOS.forEach((item) => {
      const video = videoRefs.current[item.id];
      if (!video) return;

      const isSoundOwner = unmutedId === item.id;
      const shouldPlay =
        isSectionVisible &&
        item.id === focusedId &&
        pausedByUserId !== item.id;

      video.muted = !isSoundOwner;

      if (shouldPlay) {
        const playPromise = video.play();
        if (playPromise && typeof playPromise.catch === "function") {
          playPromise.catch(() => {});
        }
      } else if (!video.paused) {
        video.pause();
      }
    });
  }, [hasEnteredView, isSectionVisible, activeIndex, unmutedId, pausedByUserId]);

  useEffect(() => {
    syncPlayback();
  }, [syncPlayback]);

  const activateVideo = (id: number) => {
    setActivatedIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
  };

  const handleToggleSound = (id: number, idx: number) => {
    activateVideo(id);
    setActiveIndex(idx);
    setPausedByUserId((prev) => (prev === id ? null : prev));
    setUnmutedId((prev) => {
      const next = prev === id ? null : id;
      const video = videoRefs.current[id];
      if (video) {
        video.muted = next !== id;
        if (next === id) {
          const p = video.play();
          if (p && typeof p.catch === "function") {
            p.catch(() => {});
          }
        }
      }
      return next;
    });
  };

  const handleCardTap = (id: number, idx: number) => {
    activateVideo(id);
    const video = videoRefs.current[id];

    if (unmutedId !== id) {
      handleToggleSound(id, idx);
      return;
    }

    if (!video) return;
    if (video.paused) {
      setPausedByUserId(null);
      const p = video.play();
      if (p && typeof p.catch === "function") {
        p.catch(() => {});
      }
    } else {
      setPausedByUserId(id);
      video.pause();
    }
  };

  const handleTrackScroll = () => {
    const el = trackRef.current;
    if (!el) return;
    const isMobile = typeof window !== "undefined" && window.innerWidth < 640;
    const focusPoint = el.scrollLeft + el.clientWidth * (isMobile ? 0.5 : 0.35);
    let closestIdx = 0;
    let minDistance = Number.POSITIVE_INFINITY;
    cardRefs.current.forEach((card, idx) => {
      if (!card) return;
      const cardCenter = card.offsetLeft + card.offsetWidth / 2;
      const dist = Math.abs(focusPoint - cardCenter);
      if (dist < minDistance) {
        minDistance = dist;
        closestIdx = idx;
      }
    });
    if (closestIdx !== activeIndex) {
      setActiveIndex(closestIdx);
      setUnmutedId((prev) => {
        if (prev === null) return null;
        return TESTIMONIAL_VIDEOS[closestIdx]?.id === prev ? prev : null;
      });
    }
  };

  const scrollToVideo = (idx: number) => {
    const total = TESTIMONIAL_VIDEOS.length;
    const wrapped = ((idx % total) + total) % total;
    setActiveIndex(wrapped);
    const card = cardRefs.current[wrapped];
    if (card) {
      const isMobile = typeof window !== "undefined" && window.innerWidth < 640;
      card.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
        inline: isMobile ? "center" : "start",
      });
    }
  };

  return (
    <section
      id="reacciones"
      ref={sectionRef}
      className="cv-auto w-full py-12 sm:py-16 lg:py-20 bg-[#F6F8F7] text-[#111816] border-y border-[#E6ECE9] relative overflow-hidden scroll-mt-20"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Encabezado centrado limpio */}
        <div className="relative flex items-center justify-center mb-6 sm:mb-8">
          <h2 className="font-serif text-[28px] sm:text-4xl font-bold tracking-tight text-[#111816] leading-tight text-center sm:px-24">
            Reacciones reales que{" "}
            <span className="text-primary">enamoran</span>
          </h2>

          <div className="hidden sm:flex items-center justify-center gap-2 shrink-0 absolute right-0 top-1/2 -translate-y-1/2">
            <button
              type="button"
              onClick={() => scrollToVideo(activeIndex - 1)}
              className="w-9 h-9 rounded-full bg-white border border-[#D1DBD6] text-[#111816] hover:bg-[#111816] hover:text-white flex items-center justify-center transition-all active:scale-95 cursor-pointer"
              aria-label="Video anterior"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => scrollToVideo(activeIndex + 1)}
              className="w-9 h-9 rounded-full bg-white border border-[#D1DBD6] text-[#111816] hover:bg-[#111816] hover:text-white flex items-center justify-center transition-all active:scale-95 cursor-pointer"
              aria-label="Siguiente video"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Carrusel Nativo CSS Scroll-Snap (0 KB Swiper · 1 stream activo a la vez) */}
        <div
          ref={trackRef}
          onScroll={handleTrackScroll}
          className="flex gap-3 sm:gap-4 lg:gap-5 overflow-x-auto snap-x snap-mandatory scroll-smooth no-scrollbar -mx-4 px-[calc((100vw-min(66vw,260px))/2)] sm:mx-0 sm:px-0 pb-3 pt-1"
        >
          {TESTIMONIAL_VIDEOS.map((item, idx) => {
            const isUnmuted = unmutedId === item.id;
            const isUserPaused = pausedByUserId === item.id;
            const isFocused =
              unmutedId === item.id ||
              (unmutedId === null && idx === activeIndex);
            const shouldMountVideo =
              hasEnteredView &&
              (activatedIds.includes(item.id) || isFocused);

            return (
              <div
                key={item.id}
                ref={(el) => {
                  cardRefs.current[idx] = el;
                }}
                onMouseEnter={() => {
                  if (hasEnteredView && unmutedId === null) {
                    setActiveIndex(idx);
                  }
                }}
                className="flex-none snap-center snap-always sm:snap-start w-[66vw] max-w-[260px] sm:w-[250px] md:w-[268px] lg:w-[278px]"
              >
                <div
                  onClick={() => handleCardTap(item.id, idx)}
                  className="group relative w-full aspect-[9/16] rounded-2xl overflow-hidden bg-primary-600 border border-[#E6ECE9] shadow-md cursor-pointer select-none"
                >
                  {/* Poster WebP ligero siempre instantáneo */}
                  <Image
                    src={item.poster}
                    alt={`Cliente Apolena recibiendo su cuadro personalizado — ${item.label}`}
                    fill
                    quality={76}
                    loading="lazy"
                    sizes="(min-width: 1024px) 278px, (min-width: 640px) 250px, 66vw"
                    className="object-cover"
                  />

                  {/* Video HTML5 montado bajo demanda estricta */}
                  {shouldMountVideo && (
                    <video
                      ref={(el) => {
                        videoRefs.current[item.id] = el;
                      }}
                      src={item.src}
                      poster={item.poster}
                      muted={!isUnmuted}
                      loop
                      playsInline
                      preload={isFocused ? "metadata" : "none"}
                      className="absolute inset-0 w-full h-full object-cover"
                    />
                  )}

                  {/* Gradientes para legibilidad de controles */}
                  <div className="absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-black/45 to-transparent pointer-events-none" />
                  <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/65 via-black/20 to-transparent pointer-events-none" />

                  {/* Botón Sonido ON/OFF */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleToggleSound(item.id, idx);
                    }}
                    aria-label={
                      isUnmuted
                        ? "Silenciar video testimonial"
                        : "Activar sonido del video testimonial"
                    }
                    className={`absolute top-2.5 right-2.5 z-10 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full backdrop-blur-sm border text-[11px] font-bold transition-all cursor-pointer active:scale-95 ${
                      isUnmuted
                        ? "bg-primary/92 text-white border-[#D99B26]/75 shadow-sm"
                        : "bg-black/55 hover:bg-black/75 text-white border-white/25"
                    }`}
                  >
                    {isUnmuted ? (
                      <>
                        <Volume2 className="w-3.5 h-3.5 text-[#F5C451]" />
                        <span>Sonido</span>
                      </>
                    ) : (
                      <>
                        <VolumeX className="w-3.5 h-3.5" />
                        <span>Escuchar</span>
                      </>
                    )}
                  </button>

                  {/* Indicador Play cuando está pausado o aún no enfocado */}
                  {(isUserPaused || !isFocused) && (
                    <div className="absolute inset-0 flex items-center justify-center bg-black/15 pointer-events-none">
                      <span className="w-11 h-11 rounded-full bg-white/90 text-primary flex items-center justify-center shadow-lg">
                        <Play className="w-5 h-5 fill-primary ml-0.5" />
                      </span>
                    </div>
                  )}

                  {/* Sello contextual de entrega real */}
                  <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2 pointer-events-none">
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-black/50 backdrop-blur-xs text-white text-[10px] font-semibold border border-white/15">
                      <Star className="w-3 h-3 fill-[#F5C451] text-[#F5C451] shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Indicadores de progreso compactos en móvil */}
        <div className="flex sm:hidden items-center justify-center gap-1.5 mt-3">
          {TESTIMONIAL_VIDEOS.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              onClick={() => scrollToVideo(idx)}
              aria-label={`Ir al video ${idx + 1} de ${TESTIMONIAL_VIDEOS.length}`}
              className={`h-1.5 rounded-full transition-all cursor-pointer ${
                idx === activeIndex
                  ? "w-5 bg-[#111816]"
                  : "w-1.5 bg-stone-300"
              }`}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
