"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import { HOME_HOW_IT_WORKS_STEPS as STEPS } from "@/data/home-social-proof";
import { useInfiniteHorizontalTrack } from "@/lib/useInfiniteHorizontalTrack";

const STEPS_MOBILE_AUTOPLAY_MS = 4600;

export default function StepsSection() {
  const itemCount = STEPS.length;
  const {
    trackRef,
    shouldLoop,
    copies,
    handleInfiniteScroll,
    scrollByDirection,
  } = useInfiniteHorizontalTrack({ itemCount });

  const cardRefs = useRef<Array<HTMLDivElement | null>>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const isPausedRef = useRef(false);
  const resumeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current);
    };
  }, []);

  const pauseTemporarily = useCallback((ms = 6500) => {
    isPausedRef.current = true;
    if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current);
    resumeTimerRef.current = setTimeout(() => {
      isPausedRef.current = false;
    }, ms);
  }, []);

  useEffect(() => {
    if (!shouldLoop) return;
    if (
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    const interval = window.setInterval(() => {
      if (isPausedRef.current || document.hidden) return;
      if (window.innerWidth >= 768) return;
      scrollByDirection(1, 0.78, 250);
    }, STEPS_MOBILE_AUTOPLAY_MS);

    return () => window.clearInterval(interval);
  }, [shouldLoop, scrollByDirection]);

  const handleTrackScroll = () => {
    handleInfiniteScroll();
    const el = trackRef.current;
    if (!el || itemCount === 0) return;

    const center = el.scrollLeft + el.clientWidth / 2;
    let closestIdx = 0;
    let minDistance = Number.POSITIVE_INFINITY;
    cardRefs.current.forEach((card, flatIdx) => {
      if (!card) return;
      const cardCenter = card.offsetLeft + card.offsetWidth / 2;
      const dist = Math.abs(center - cardCenter);
      if (dist < minDistance) {
        minDistance = dist;
        closestIdx = flatIdx;
      }
    });
    setActiveIndex(closestIdx % itemCount);
  };

  const scrollToStep = (idx: number) => {
    pauseTemporarily();
    setActiveIndex(idx);
    const targetFlatIdx = shouldLoop ? itemCount + idx : idx;
    const card = cardRefs.current[targetFlatIdx];
    if (card) {
      card.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
        inline: "center",
      });
    }
  };

  const renderStepCard = (step: (typeof STEPS)[number], extraClass = "") => (
    <div
      className={`relative flex flex-col items-center text-center p-5 sm:p-6 rounded-2xl bg-white border border-[#E6ECE9] transition-all duration-300 group ${extraClass}`}
    >
      <span className="text-xs font-bold tracking-[0.16em] uppercase text-primary">
        Paso {step.number}
      </span>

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

      <div className="space-y-1.5 mt-auto">
        <h3 className="font-serif font-bold text-lg sm:text-xl text-[#111816] leading-snug">
          {step.title}
        </h3>
        <p className="text-xs sm:text-sm text-stone-600 leading-relaxed max-w-[240px] mx-auto">
          {step.description}
        </p>
      </div>
    </div>
  );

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

        {/* Mobile (< md): Tabs rápidos + carrusel infinito fluido */}
        <div className="md:hidden">
          <div
            role="tablist"
            aria-label="Pasos del proceso"
            className="flex items-center gap-2 mb-4"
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

          <div
            ref={trackRef}
            onScroll={handleTrackScroll}
            onTouchStart={() => pauseTemporarily(6500)}
            onPointerDown={() => pauseTemporarily(6500)}
            className="flex items-stretch gap-3.5 overflow-x-auto snap-x snap-mandatory -mx-4 px-4 pb-2 no-scrollbar touch-manipulation"
          >
            {copies.flatMap((copyIdx) =>
              STEPS.map((step, idx) => {
                const flatIdx = copyIdx * itemCount + idx;
                return (
                  <div
                    key={`${copyIdx}-${step.number}`}
                    ref={(el) => {
                      cardRefs.current[flatIdx] = el;
                    }}
                    className="flex-none snap-center w-[78vw] max-w-[295px] flex"
                  >
                    {renderStepCard(step, "w-full")}
                  </div>
                );
              }),
            )}
          </div>

          {shouldLoop && (
            <div
              className="flex items-center justify-center gap-1.5 mt-3.5"
              aria-label="Indicadores de pasos"
            >
              {STEPS.map((step, idx) => {
                const isCurrent = idx === activeIndex;
                return (
                  <button
                    key={step.number}
                    type="button"
                    onClick={() => scrollToStep(idx)}
                    aria-label={`Ir al paso ${step.stepIndex}`}
                    aria-current={isCurrent ? "true" : undefined}
                    className={`h-1.5 rounded-full transition-all cursor-pointer ${
                      isCurrent
                        ? "w-6 bg-primary"
                        : "w-1.5 bg-[#D3DDD8] hover:bg-[#9FB0A8]"
                    }`}
                  />
                );
              })}
            </div>
          )}
        </div>

        {/* Desktop (md+): 3 columnas limpias */}
        <div className="hidden md:grid md:grid-cols-3 gap-7">
          {STEPS.map((step) => (
            <React.Fragment key={step.number}>
              {renderStepCard(step)}
            </React.Fragment>
          ))}
        </div>
      </div>
    </section>
  );
}
