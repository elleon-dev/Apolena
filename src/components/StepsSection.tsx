"use client";

import React, { useRef, useState } from "react";
import Image from "next/image";
import { HOME_HOW_IT_WORKS_STEPS as STEPS } from "@/data/home-social-proof";

export default function StepsSection() {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<Array<HTMLDivElement | null>>([]);
  const [activeIndex, setActiveIndex] = useState(0);

  const handleTrackScroll = () => {
    const el = trackRef.current;
    if (!el) return;
    const center = el.scrollLeft + el.clientWidth / 2;
    let closestIdx = 0;
    let minDistance = Number.POSITIVE_INFINITY;
    cardRefs.current.forEach((card, idx) => {
      if (!card) return;
      const cardCenter = card.offsetLeft + card.offsetWidth / 2;
      const dist = Math.abs(center - cardCenter);
      if (dist < minDistance) {
        minDistance = dist;
        closestIdx = idx;
      }
    });
    setActiveIndex(closestIdx);
  };

  const scrollToStep = (idx: number) => {
    setActiveIndex(idx);
    const card = cardRefs.current[idx];
    if (card) {
      card.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
        inline: "center",
      });
    }
  };

  return (
    <section
      id="como-funciona"
      className="cv-auto w-full py-12 sm:py-16 lg:py-20 bg-white text-[#111816] border-y border-[#E6ECE9] relative overflow-hidden scroll-mt-20"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        {/* Encabezado limpio */}
        <div className="text-center max-w-2xl mx-auto mb-7 sm:mb-10">
          <h2 className="font-serif text-[28px] sm:text-4xl font-bold tracking-tight text-[#111816] leading-tight">
            Cómo funciona en <span className="text-primary">3 pasos</span>
          </h2>
        </div>

        {/* Selector rápido de pasos solo en móvil (sincronizado con el swipe) */}
        <div
          role="tablist"
          aria-label="Pasos del proceso"
          className="flex md:hidden items-center gap-2 mb-4"
        >
          {STEPS.map((step, idx) => {
            const isActive = activeIndex === idx;
            return (
              <button
                key={step.number}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => scrollToStep(idx)}
                className={`flex-1 py-1.5 px-2.5 rounded-full text-xs font-bold transition-all cursor-pointer border ${
                  isActive
                    ? "bg-primary text-white border-primary shadow-xs"
                    : "bg-white text-stone-600 border-[#E6ECE9]"
                }`}
              >
                {step.shortLabel}
              </button>
            );
          })}
        </div>

        {/* Mobile: carrusel horizontal con ilustraciones protagonistas · Desktop: 3 columnas */}
        <div
          ref={trackRef}
          onScroll={handleTrackScroll}
          className="flex md:grid md:grid-cols-3 gap-3.5 md:gap-7 overflow-x-auto md:overflow-visible snap-x snap-mandatory -mx-4 px-4 md:mx-0 md:px-0 pb-2 md:pb-0 no-scrollbar relative"
        >
          {STEPS.map((step, index) => (
            <div
              key={step.number}
              ref={(el) => {
                cardRefs.current[index] = el;
              }}
              className="relative w-[78vw] max-w-[295px] md:w-auto md:max-w-none shrink-0 snap-center flex flex-col items-center text-center p-5 sm:p-6 rounded-2xl bg-white border border-[#E6ECE9] transition-all duration-300 group"
            >
              {/* Número discreto del paso */}
              <span className="text-xs font-bold tracking-[0.16em] uppercase text-primary">
                Paso {step.number}
              </span>

              {/* Ilustración protagonista limpia sobre fondo blanco sin recuadro */}
              <div className="relative w-full max-w-[215px] sm:max-w-[230px] aspect-square my-3 sm:my-4">
                <Image
                  src={step.imageSrc}
                  alt={step.imageAlt}
                  fill
                  quality={82}
                  loading="lazy"
                  sizes="(min-width: 768px) 240px, 220px"
                  className="object-contain transition-transform duration-500 group-hover:scale-105"
                />
              </div>

              {/* Texto breve y cristalino */}
              <div className="space-y-1.5 mt-auto">
                <h3 className="font-serif font-bold text-lg sm:text-xl text-[#111816] leading-snug">
                  {step.title}
                </h3>
                <p className="text-xs sm:text-sm text-stone-600 leading-relaxed max-w-[240px] mx-auto">
                  {step.description}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
