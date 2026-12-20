"use client";

import React, { useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  Star,
} from "lucide-react";
import { useInfiniteHorizontalTrack } from "@/lib/useInfiniteHorizontalTrack";

interface GoogleReviewItem {
  id: string;
  author: string;
  initials: string;
  avatarBg: string;
  rating: number;
  text: string;
  photoUrl?: string;
  photoAlt?: string;
}

const GOOGLE_REVIEWS: GoogleReviewItem[] = [
  {
    id: "yoced",
    author: "Yoced Cespedes Cebrian",
    initials: "YC",
    avatarBg: "bg-[#174B3D] text-white",
    rating: 5,
    text: "Nos encantó, buenos acabados y excelente material, súper recomendado para nuestros engreídos de la casa.",
    photoUrl: "/images/reviews/google-review-yoced.webp",
    photoAlt: "Gatito negro sentado frente a su cuadro Inca Apolena",
  },
  {
    id: "ruth",
    author: "Ruth Ortiz Guillén",
    initials: "RO",
    avatarBg: "bg-[#9B1C24] text-white",
    rating: 5,
    text: "¡Me encantó mi cuadro! Recibí mi retrato personalizado de mi gatito y quedé muy contenta con el resultado. La calidad es muy buena, tanto en la impresión como en la tela canvas.",
  },
  {
    id: "noel",
    author: "Noel Moriano Quispe",
    initials: "NM",
    avatarBg: "bg-[#94713F] text-white",
    rating: 5,
    text: "Excelente producto, me encantó la calidad de impresión.",
    photoUrl: "/images/reviews/google-review-noel.webp",
    photoAlt: "Cuadro canvas de gatito naranja en traje elegante Apolena",
  },
  {
    id: "alberto",
    author: "Alberto Ticlla",
    initials: "AT",
    avatarBg: "bg-[#1E4D5C] text-white",
    rating: 5,
    text: "Excelente trabajo, me encanta porque es muy original... seguro y recomendado, gracias al equipo de Apolena.",
  },
  {
    id: "denisse",
    author: "Denisse Ticlla",
    initials: "DT",
    avatarBg: "bg-[#2C5E4F] text-white",
    rating: 5,
    text: "Productos de excelente calidad.",
  },
];

function GoogleLogoIcon({ className = "w-5 h-5" }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      aria-hidden="true"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
        fill="#4285F4"
      />
      <path
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
        fill="#34A853"
      />
      <path
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
        fill="#FBBC05"
      />
      <path
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
        fill="#EA4335"
      />
    </svg>
  );
}

export default function GoogleReviewsSection() {
  const {
    trackRef,
    shouldLoop,
    copies,
    handleInfiniteScroll,
    scrollByDirection,
  } = useInfiniteHorizontalTrack({
    itemCount: GOOGLE_REVIEWS.length,
  });
  const cardRefs = useRef<Array<HTMLElement | null>>([]);
  const [activeIndex, setActiveIndex] = useState(0);

  const handleTrackScroll = () => {
    handleInfiniteScroll();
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
    setActiveIndex(closestIdx % GOOGLE_REVIEWS.length);
  };

  const scrollTrackBy = (direction: -1 | 1) => {
    scrollByDirection(direction, 0.72, 280);
  };

  const scrollToReview = (idx: number) => {
    setActiveIndex(idx);
    const targetRefIdx = shouldLoop ? GOOGLE_REVIEWS.length + idx : idx;
    const card = cardRefs.current[targetRefIdx];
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
      id="resenas-google"
      aria-label="Reseñas de Apolena Studio en Google"
      className="cv-auto w-full py-10 sm:py-14 bg-[#FFFBF2] text-[#141414] border-b border-[#c6a26c]/25 overflow-hidden scroll-mt-20"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Cabecera limpia con calificación 5.0 en Google */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-5 sm:mb-8">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white border border-[#E8DEC8] shadow-2xs">
              <GoogleLogoIcon className="w-4 h-4 shrink-0" />
              <span className="text-xs font-extrabold text-stone-900 tabular-nums">
                5.0
              </span>
              <span
                className="inline-flex items-center gap-0.5"
                aria-label="5 de 5 estrellas en Google"
              >
                {Array.from({ length: 5 }).map((_, i) => (
                  <Star
                    key={i}
                    className="w-3.5 h-3.5 fill-[#FBBC05] text-[#FBBC05]"
                  />
                ))}
              </span>
              <span className="text-[11px] font-semibold text-stone-500">
                Reseñas en Google · +100 clientes felices
              </span>
            </div>

            <h2 className="font-serif text-[26px] sm:text-4xl font-extrabold tracking-tight text-[#174B3D] leading-[1.12]">
              Lo que opinan nuestros clientes
            </h2>
          </div>

          <div className="hidden sm:flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => scrollTrackBy(-1)}
              aria-label="Reseña anterior"
              className="w-10 h-10 rounded-full bg-white border border-[#D9C7AE] text-[#174B3D] hover:bg-[#174B3D] hover:text-white flex items-center justify-center transition-all shadow-xs cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => scrollTrackBy(1)}
              aria-label="Siguiente reseña"
              className="w-10 h-10 rounded-full bg-white border border-[#D9C7AE] text-[#174B3D] hover:bg-[#174B3D] hover:text-white flex items-center justify-center transition-all shadow-xs cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Carrusel Infinito CSS Scroll-Snap (0 KB Swiper · 0 CLS) */}
        <div
          ref={trackRef}
          onScroll={handleTrackScroll}
          className="flex gap-3 sm:gap-4 overflow-x-auto snap-x snap-mandatory no-scrollbar -mx-4 px-[calc((100vw-min(82vw,320px))/2)] sm:mx-0 sm:px-0 pb-3 pt-1"
        >
          {copies.flatMap((copyIdx) =>
            GOOGLE_REVIEWS.map((review, idx) => {
              const flatIdx = copyIdx * GOOGLE_REVIEWS.length + idx;
              return (
                <article
                  key={`${copyIdx}-${review.id}`}
                  ref={(el) => {
                    cardRefs.current[flatIdx] = el;
                  }}
                  className="flex-none snap-center snap-always sm:snap-start w-[82vw] max-w-[320px] sm:w-[300px] lg:w-[310px] rounded-2xl bg-white border border-[#E8DEC8] shadow-soft p-4 sm:p-5 flex flex-col justify-between gap-3.5"
                >
              <div className="space-y-3">
                {/* Autor + sello Google */}
                <div className="flex items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`w-9 h-9 rounded-full font-bold text-xs flex items-center justify-center shrink-0 ${review.avatarBg}`}
                    >
                      {review.initials}
                    </span>
                    <div className="min-w-0">
                      <h3 className="text-xs sm:text-sm font-bold text-stone-900 truncate leading-tight">
                        {review.author}
                      </h3>
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700">
                        <ShieldCheck className="w-3 h-3 shrink-0" />
                        <span>Cliente verificado</span>
                      </span>
                    </div>
                  </div>
                  <GoogleLogoIcon className="w-4 h-4 shrink-0 opacity-90" />
                </div>

                {/* 5 Estrellas */}
                <div
                  className="flex items-center gap-0.5"
                  aria-label={`${review.rating} de 5 estrellas`}
                >
                  {Array.from({ length: review.rating }).map((_, i) => (
                    <Star
                      key={i}
                      className="w-3.5 h-3.5 fill-[#FBBC05] text-[#FBBC05]"
                    />
                  ))}
                </div>

                {/* Comentario real */}
                <p className="text-xs sm:text-[13px] text-stone-700 leading-relaxed">
                  &ldquo;{review.text}&rdquo;
                </p>
              </div>

              {/* Foto real subida por el cliente en Google */}
              {review.photoUrl && (
                <div className="relative w-full aspect-[16/10] rounded-xl overflow-hidden border border-[#E8DEC8] bg-[#FAF0E4] mt-1">
                  <Image
                    src={review.photoUrl}
                    alt={
                      review.photoAlt || `Cuadro recibido por ${review.author}`
                    }
                    fill
                    quality={80}
                    loading="lazy"
                    sizes="(min-width: 1024px) 280px, 82vw"
                    className="object-cover object-center"
                  />
                </div>
              )}
            </article>
              );
            }),
          )}
        </div>

        {/* Indicadores compactos en móvil */}
        <div className="flex sm:hidden items-center justify-center gap-1.5 mt-2">
          {GOOGLE_REVIEWS.map((review, idx) => (
            <button
              key={review.id}
              type="button"
              onClick={() => scrollToReview(idx)}
              aria-label={`Ir a reseña ${idx + 1} de ${GOOGLE_REVIEWS.length}`}
              className={`h-1.5 rounded-full transition-all cursor-pointer ${
                idx === activeIndex
                  ? "w-5 bg-[#174B3D]"
                  : "w-1.5 bg-[#174B3D]/25"
              }`}
            />
          ))}
        </div>

        {/* Puente discreto de conversión sin cortar el ritmo */}
        <div className="mt-5 sm:mt-7 flex flex-col sm:flex-row items-center justify-center gap-2 sm:gap-3 text-center">
          <span className="text-xs sm:text-sm font-medium text-stone-600">
            Compruébalo tú mismo sin compromiso: ves el retrato antes de pagar.
          </span>
          <Link
            href="/products/cuadros-personalizados?step=1"
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-[#174B3D] hover:text-[#0E2F26] border-b-2 border-[#c6a26c] pb-0.5 transition-all group"
          >
            <span>Probar gratis ahora</span>
            <ArrowRight className="w-3.5 h-3.5 text-[#c6a26c] transition-transform group-hover:translate-x-0.5" />
          </Link>
        </div>
      </div>
    </section>
  );
}
