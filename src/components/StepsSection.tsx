"use client";

import React, { useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Sparkles } from "lucide-react";

interface StepItem {
  number: string;
  shortLabel: string;
  badgeText: string;
  title: string;
  description: string;
  imageSrc: string;
  imageAlt: string;
}

const STEPS: StepItem[] = [
  {
    number: "01",
    shortLabel: "1. Foto",
    badgeText: "Paso 1",
    title: "Elige un estilo y sube su foto",
    description: "Solo necesitas una foto clara desde tu celular.",
    imageSrc: "/images/steps/img1.jpg",
    imageAlt: "Elegir estilo y subir foto de tu mascota desde el celular",
  },
  {
    number: "02",
    shortLabel: "2. Gratis",
    badgeText: "Paso 2 · Gratis",
    title: "Mira tu vista previa al instante",
    description: "La apruebas gratis en ~15 seg antes de pagar o imprimir.",
    imageSrc: "/images/steps/img2.jpg",
    imageAlt: "Visualizar y aprobar el retrato personalizado de tu mascota",
  },
  {
    number: "03",
    shortLabel: "3. Envío",
    badgeText: "Paso 3 · Delivery",
    title: "Recíbelo listo para colgar",
    description: "Cuadro en lienzo canvas directo hasta tu puerta.",
    imageSrc: "/images/steps/img3.jpg",
    imageAlt: "Cuadro terminado en lienzo canvas listo para colgar",
  },
];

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
      className="cv-auto w-full py-12 sm:py-16 lg:py-20 bg-[#FFFBF2] text-[#141414] border-y border-[#c6a26c]/25 relative overflow-hidden scroll-mt-20"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        {/* Encabezado limpio y directo */}
        <div className="text-left sm:text-center max-w-2xl sm:mx-auto mb-5 sm:mb-12 space-y-1.5 sm:space-y-2.5">
          <span className="inline-block px-3 py-1 rounded-full bg-[#174B3D]/10 text-[#174B3D] font-bold text-[10px] sm:text-xs uppercase tracking-widest border border-[#174B3D]/20">
            Así de simple
          </span>
          <h2 className="font-serif text-[26px] sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-[#174B3D] leading-[1.12]">
            Cómo funciona en 3 pasos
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
                    ? "bg-[#174B3D] text-white border-[#174B3D] shadow-xs"
                    : "bg-white text-stone-600 border-[#E8DEC8]"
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
              className="relative w-[78vw] max-w-[295px] md:w-auto md:max-w-none shrink-0 snap-center flex flex-col items-center text-center p-5 sm:p-6 lg:p-7 rounded-3xl bg-white border border-[#E8DEC8] shadow-soft hover:shadow-lg transition-all duration-300 group md:hover:-translate-y-1"
            >
              {/* Etiqueta superior del paso */}
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#174B3D] text-white text-[11px] font-bold tracking-wide">
                <span className="text-[#f0d59c]">{step.number}</span>
                <span>·</span>
                <span>{step.badgeText}</span>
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
                <h3 className="font-serif font-bold text-lg sm:text-xl text-[#174B3D] leading-snug">
                  {step.title}
                </h3>
                <p className="text-xs sm:text-sm text-stone-600 leading-relaxed max-w-[240px] mx-auto">
                  {step.description}
                </p>
              </div>

              {/* Flecha de conexión en Desktop */}
              {index < 2 && (
                <div className="hidden md:flex absolute -right-5 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-[#FFFBF2] border border-[#c6a26c]/50 items-center justify-center text-[#174B3D] shadow-sm">
                  <ArrowRight className="w-4 h-4 text-[#c6a26c]" />
                </div>
              )}
            </div>
          ))}
        </div>

        {/* CTA principal directo */}
        <div className="mt-6 sm:mt-10 flex justify-center">
          <Link
            href="/products/cuadros-personalizados?step=1"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-full bg-[#174B3D] hover:bg-[#0E2F26] active:scale-[0.98] text-white text-sm font-bold shadow-md transition-all"
          >
            <Sparkles className="w-4 h-4 text-[#f0d59c] shrink-0" />
            <span>Empezar gratis ahora</span>
            <ArrowRight className="w-4 h-4 shrink-0" />
          </Link>
        </div>
      </div>
    </section>
  );
}
