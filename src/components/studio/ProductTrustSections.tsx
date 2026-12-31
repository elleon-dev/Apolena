"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Frame,
  Gift,
  Minus,
  Plus,
  ShieldCheck,
  Sparkles,
  Star,
  Truck,
} from "lucide-react";
import {
  FOTOLIENZO_HOW_IT_WORKS_STEPS,
  FOTOLIENZO_QUICK_FAQS,
  HOME_GOOGLE_REVIEWS,
  HOME_HOW_IT_WORKS_STEPS,
  PORTRAIT_QUICK_FAQS,
} from "@/data/home-social-proof";
import { useInfiniteHorizontalTrack } from "@/lib/useInfiniteHorizontalTrack";

type HowItWorksStepItem = (typeof HOME_HOW_IT_WORKS_STEPS)[number];

const REVIEWS_AUTOPLAY_MS = 4200;
const STEPS_MOBILE_AUTOPLAY_MS = 4600;

export interface ProductTrustSectionsProps {
  /** `"portrait"` usa exactamente el contenido de la Home; `"fotolienzo"` adapta los textos de pasos/FAQ a foto directa HD. */
  variant?: "portrait" | "fotolienzo";
  /** ID del ancla para el enlace de reseñas del Hero. */
  reviewsSectionId?: string;
}

function GoogleLogoIcon({ className = "w-4 h-4" }: { className?: string }) {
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

const PORTRAIT_COVERED_BENEFITS = [
  {
    icon: ShieldCheck,
    title: "Vista previa antes de pagar",
    description: "Solo ordenas tu cuadro cuando amas el resultado final.",
  },
  {
    icon: Sparkles,
    title: "Calidad Fine Art 300 DPI",
    description: "Lienzo canvas de algodón tensado a mano sobre bastidor 3D.",
  },
  {
    icon: Gift,
    title: "Reposición sin costo",
    description:
      "Si tu cuadro sufriera algún daño en el envío, lo reponemos gratis.",
  },
  {
    icon: Truck,
    title: "Envíos a todo el Perú",
    description: "Delivery incluido en Lima Metropolitana y envíos a provincias.",
  },
] as const;

const FOTOLIENZO_COVERED_BENEFITS = [
  {
    icon: ShieldCheck,
    title: "Fiel a tu foto original",
    description: "Impresión directa sin filtros ni alteraciones sobre tu imagen.",
  },
  {
    icon: Sparkles,
    title: "Calidad Fine Art 300 DPI",
    description: "Lienzo canvas de algodón tensado a mano sobre bastidor 3D.",
  },
  {
    icon: Frame,
    title: "Orientación automática",
    description: "Se adapta a fotos verticales, horizontales o cuadradas.",
  },
  {
    icon: Truck,
    title: "Envíos a todo el Perú",
    description: "Delivery incluido en Lima Metropolitana y envíos a provincias.",
  },
] as const;

function ProductReviewsCarousel({
  reviewsSectionId,
}: {
  reviewsSectionId: string;
}) {
  const itemCount = HOME_GOOGLE_REVIEWS.length;
  const {
    trackRef,
    shouldLoop,
    copies,
    handleInfiniteScroll,
    scrollByDirection,
  } = useInfiniteHorizontalTrack({ itemCount });

  const cardRefs = useRef<Array<HTMLElement | null>>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const isPausedRef = useRef(false);
  const resumeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current);
    };
  }, []);

  const pauseTemporarily = useCallback((ms = 6000) => {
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
      const isMobile = window.innerWidth < 640;
      scrollByDirection(1, isMobile ? 0.8 : 0.45, isMobile ? 260 : 340);
    }, REVIEWS_AUTOPLAY_MS);

    return () => window.clearInterval(interval);
  }, [shouldLoop, scrollByDirection]);

  const handleTrackScroll = () => {
    handleInfiniteScroll();
    const el = trackRef.current;
    if (!el || itemCount === 0) return;

    const isMobile = typeof window !== "undefined" && window.innerWidth < 640;
    const focusPoint = el.scrollLeft + el.clientWidth * (isMobile ? 0.5 : 0.3);
    let closestIdx = 0;
    let minDistance = Number.POSITIVE_INFINITY;

    cardRefs.current.forEach((card, flatIdx) => {
      if (!card) return;
      const cardCenter = card.offsetLeft + card.offsetWidth / 2;
      const dist = Math.abs(focusPoint - cardCenter);
      if (dist < minDistance) {
        minDistance = dist;
        closestIdx = flatIdx;
      }
    });

    setActiveIndex(closestIdx % itemCount);
  };

  const scrollToReview = (idx: number) => {
    pauseTemporarily();
    setActiveIndex(idx);
    const targetFlatIdx = shouldLoop ? itemCount + idx : idx;
    const card = cardRefs.current[targetFlatIdx];
    if (card) {
      const isMobile = typeof window !== "undefined" && window.innerWidth < 640;
      card.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
        inline: isMobile ? "center" : "start",
      });
    }
  };

  const handleArrowClick = (direction: -1 | 1) => {
    pauseTemporarily();
    scrollByDirection(direction, 0.72, 340);
  };

  return (
    <section
      id={reviewsSectionId}
      aria-label="Lo que opinan nuestros clientes"
      className="w-full bg-[#F2F4F3] border-y border-stone-200/70 py-12 sm:py-16 scroll-mt-20 overflow-hidden"
      onMouseEnter={() => {
        isPausedRef.current = true;
      }}
      onMouseLeave={() => {
        isPausedRef.current = false;
      }}
    >
      <div className="max-w-[1160px] mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6 sm:mb-8">
          <div className="text-center sm:text-left space-y-1.5">
            <h2 className="font-serif italic text-2xl sm:text-[32px] font-bold text-[#111816] leading-tight">
              Lo que opinan nuestros clientes
            </h2>
            <div className="inline-flex items-center justify-center sm:justify-start gap-2 text-xs font-semibold text-stone-600">
              <GoogleLogoIcon className="w-4 h-4 shrink-0" />
              <span className="font-bold text-[#111816] tabular-nums">5.0</span>
              <span className="inline-flex items-center gap-0.5 text-[#D99B26]">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Star
                    key={i}
                    className="w-3.5 h-3.5 fill-[#D99B26] text-[#D99B26]"
                  />
                ))}
              </span>
              <span>Reseñas en Google</span>
            </div>
          </div>

          {shouldLoop && (
            <div className="hidden sm:flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleArrowClick(-1)}
                aria-label="Reseña anterior"
                className="w-9 h-9 rounded-full bg-white border border-[#D8E2DD] text-[#111816] hover:bg-[#111816] hover:text-white hover:border-[#111816] flex items-center justify-center transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => handleArrowClick(1)}
                aria-label="Siguiente reseña"
                className="w-9 h-9 rounded-full bg-white border border-[#D8E2DD] text-[#111816] hover:bg-[#111816] hover:text-white hover:border-[#111816] flex items-center justify-center transition-colors cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        <div className="relative">
          <div
            ref={trackRef}
            onScroll={handleTrackScroll}
            onTouchStart={() => pauseTemporarily(6500)}
            onPointerDown={() => pauseTemporarily(6500)}
            className="flex items-stretch gap-3 sm:gap-4 overflow-x-auto snap-x snap-mandatory sm:snap-proximity no-scrollbar -mx-4 px-4 sm:mx-0 sm:px-0 pb-2 touch-manipulation"
          >
            {copies.flatMap((copyIdx) =>
              HOME_GOOGLE_REVIEWS.map((rev, idx) => {
                const flatIdx = copyIdx * itemCount + idx;
                return (
                  <article
                    key={`${copyIdx}-${rev.id}`}
                    ref={(el) => {
                      cardRefs.current[flatIdx] = el;
                    }}
                    className="flex-none snap-center sm:snap-start w-[84vw] max-w-[340px] sm:w-[375px] sm:max-w-none lg:w-[410px] rounded-2xl bg-white border border-stone-200/80 p-4 flex items-stretch gap-3.5 shadow-[0_2px_10px_-6px_rgba(17,24,22,0.06)]"
                  >
                    {rev.photoUrl && (
                      <div className="w-20 sm:w-24 aspect-square rounded-xl overflow-hidden bg-stone-100 shrink-0 self-start">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={rev.photoUrl}
                          alt={
                            rev.photoAlt || `Cuadro entregado a ${rev.author}`
                          }
                          loading="lazy"
                          decoding="async"
                          draggable={false}
                          className="w-full h-full object-cover select-none"
                        />
                      </div>
                    )}

                    <div className="min-w-0 flex-1 flex flex-col justify-between py-0.5">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            {!rev.photoUrl && (
                              <span
                                className={`w-8 h-8 rounded-full font-bold text-xs flex items-center justify-center shrink-0 ${rev.avatarBg}`}
                              >
                                {rev.initials}
                              </span>
                            )}
                            <div className="min-w-0">
                              <p className="text-sm font-bold text-[#111816] truncate leading-tight">
                                {rev.author}
                              </p>
                              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-primary mt-0.5">
                                <ShieldCheck className="w-3 h-3 shrink-0" />
                                <span>Cliente verificado</span>
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0 pt-0.5">
                            <span className="inline-flex items-center gap-0.5 text-[#D99B26]">
                              {Array.from({ length: rev.rating }).map((_, i) => (
                                <Star
                                  key={i}
                                  className="w-3 h-3 fill-[#D99B26] text-[#D99B26]"
                                />
                              ))}
                            </span>
                            <GoogleLogoIcon className="w-3.5 h-3.5 opacity-90" />
                          </div>
                        </div>

                        <p className="mt-2 text-xs sm:text-[13px] leading-relaxed text-stone-600">
                          &ldquo;{rev.text}&rdquo;
                        </p>
                      </div>
                    </div>
                  </article>
                );
              }),
            )}
          </div>
        </div>

        {/* Indicadores en móvil */}
        {shouldLoop && (
          <div
            className="flex sm:hidden items-center justify-center gap-1.5 mt-4"
            aria-label="Indicadores de reseñas"
          >
            {HOME_GOOGLE_REVIEWS.map((rev, idx) => {
              const isCurrent = idx === activeIndex;
              return (
                <button
                  key={rev.id}
                  type="button"
                  onClick={() => scrollToReview(idx)}
                  aria-label={`Ir a reseña ${idx + 1}`}
                  aria-current={isCurrent ? "true" : undefined}
                  className={`h-1.5 rounded-full transition-all cursor-pointer ${
                    isCurrent
                      ? "w-6 bg-primary"
                      : "w-1.5 bg-[#CBD5D0] hover:bg-[#9FB0A8]"
                  }`}
                />
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}

function ProductStepsCarousel({
  steps,
}: {
  steps: ReadonlyArray<HowItWorksStepItem>;
}) {
  const itemCount = steps.length;
  const {
    trackRef,
    shouldLoop,
    copies,
    handleInfiniteScroll,
    scrollByDirection,
  } = useInfiniteHorizontalTrack({
    itemCount,
    resetKey: steps.map((s) => s.title).join("|"),
  });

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

  // Autoplay suave en bucle infinito para el carrusel móvil (< 768px)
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

    const center = el.scrollLeft + el.clientWidth * 0.5;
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

  const renderStepCard = (st: HowItWorksStepItem, extraClass = "") => (
    <div
      className={`rounded-2xl bg-[#F6F8F7] border border-[#E6ECE9] overflow-hidden flex flex-col ${extraClass}`}
    >
      <div className="relative aspect-[4/3] w-full bg-white border-b border-[#E6ECE9] overflow-hidden flex items-center justify-center p-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={st.imageSrc}
          alt={st.imageAlt}
          loading="lazy"
          decoding="async"
          draggable={false}
          className="w-full h-full object-contain select-none"
        />
        <span className="absolute top-3 left-3 w-7 h-7 rounded-full bg-[#111816] text-white text-xs font-bold flex items-center justify-center shadow-sm">
          {st.stepIndex}
        </span>
      </div>
      <div className="p-4 sm:p-5 space-y-1 flex-1">
        <h3 className="font-sans text-sm font-bold text-[#111816]">
          {st.title}
        </h3>
        <p className="text-xs leading-relaxed text-stone-600">
          {st.description}
        </p>
      </div>
    </div>
  );

  return (
    <section
      aria-label="Cómo funciona en 3 pasos"
      className="w-full bg-white py-12 sm:py-16 overflow-hidden"
    >
      <div className="max-w-[1040px] mx-auto px-4 sm:px-6 lg:px-8">
        <h2 className="font-serif italic text-2xl sm:text-[32px] font-bold text-[#111816] text-center">
          Cómo funciona en 3 pasos
        </h2>

        {/* Mobile (< md): Selector rápido + carrusel infinito fluido */}
        <div className="md:hidden mt-6">
          <div
            role="tablist"
            aria-label="Pasos del proceso"
            className="flex items-center gap-2 mb-4"
          >
            {steps.map((st, idx) => {
              const isCurrent = idx === activeIndex;
              return (
                <button
                  key={st.number}
                  type="button"
                  role="tab"
                  aria-selected={isCurrent}
                  onClick={() => scrollToStep(idx)}
                  className={`flex-1 py-1.5 px-2.5 rounded-full text-xs font-semibold transition-colors cursor-pointer border ${
                    isCurrent
                      ? "bg-primary text-white border-primary"
                      : "bg-[#F6F8F7] text-[#52605B] border-[#E6ECE9]"
                  }`}
                >
                  {st.shortLabel}
                </button>
              );
            })}
          </div>

          <div
            ref={trackRef}
            onScroll={handleTrackScroll}
            onTouchStart={() => pauseTemporarily(6500)}
            onPointerDown={() => pauseTemporarily(6500)}
            className="flex items-stretch gap-3 overflow-x-auto snap-x snap-mandatory no-scrollbar -mx-4 px-4 pb-2 touch-manipulation"
          >
            {copies.flatMap((copyIdx) =>
              steps.map((st, idx) => {
                const flatIdx = copyIdx * itemCount + idx;
                return (
                  <div
                    key={`${copyIdx}-${st.number}`}
                    ref={(el) => {
                      cardRefs.current[flatIdx] = el;
                    }}
                    className="flex-none snap-center w-[78vw] max-w-[295px] flex"
                  >
                    {renderStepCard(st, "w-full")}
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
              {steps.map((st, idx) => {
                const isCurrent = idx === activeIndex;
                return (
                  <button
                    key={st.number}
                    type="button"
                    onClick={() => scrollToStep(idx)}
                    aria-label={`Ir al paso ${st.stepIndex}`}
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

        {/* Desktop (md+): 3 columnas equilibradas */}
        <div className="hidden md:grid md:grid-cols-3 gap-5 mt-8">
          {steps.map((st) => (
            <React.Fragment key={st.number}>{renderStepCard(st)}</React.Fragment>
          ))}
        </div>
      </div>
    </section>
  );
}

/**
 * Bloque inferior reutilizable de confianza para páginas de producto:
 * 1) Lo que opinan nuestros clientes (carrusel infinito responsive con reseñas reales de Google)
 * 2) Cómo funciona en 3 pasos (carrusel infinito táctil en móvil + 3 columnas en desktop)
 * 3) Te tenemos cubierto (4 garantías)
 * 4) Preguntas frecuentes (acordeón minimalista alineado con la Home)
 */
export function ProductTrustSections({
  variant = "portrait",
  reviewsSectionId = "resenas-producto",
}: ProductTrustSectionsProps) {
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);

  const steps =
    variant === "fotolienzo"
      ? FOTOLIENZO_HOW_IT_WORKS_STEPS
      : HOME_HOW_IT_WORKS_STEPS;
  const benefits =
    variant === "fotolienzo"
      ? FOTOLIENZO_COVERED_BENEFITS
      : PORTRAIT_COVERED_BENEFITS;
  const faqs =
    variant === "fotolienzo" ? FOTOLIENZO_QUICK_FAQS : PORTRAIT_QUICK_FAQS;

  return (
    <>
      <ProductReviewsCarousel reviewsSectionId={reviewsSectionId} />

      <ProductStepsCarousel steps={steps} />

      {/* ================================================================= */}
      {/* 3. TE TENEMOS CUBIERTO                                            */}
      {/* ================================================================= */}
      <section className="w-full bg-white py-10 sm:py-12 border-t border-stone-100">
        <div className="max-w-[1040px] mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h2 className="font-serif italic text-2xl sm:text-[30px] font-bold text-[#111816]">
            Te tenemos cubierto
          </h2>

          <div className="mt-8 grid grid-cols-2 lg:grid-cols-4 gap-6">
            {benefits.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="flex flex-col items-center text-center px-2"
                >
                  <span className="w-10 h-10 rounded-full bg-[#F2F8F5] text-primary flex items-center justify-center mb-3">
                    <Icon className="w-5 h-5 stroke-[1.75]" />
                  </span>
                  <h3 className="font-sans text-xs sm:text-sm font-bold text-[#111816]">
                    {item.title}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-stone-500">
                    {item.description}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ================================================================= */}
      {/* 4. PREGUNTAS FRECUENTES                                           */}
      {/* ================================================================= */}
      <section className="w-full bg-white py-12 sm:py-16 border-t border-stone-100">
        <div className="max-w-[920px] mx-auto px-4 sm:px-6">
          <h2 className="font-serif italic text-2xl sm:text-[30px] font-bold text-[#111816] mb-6">
            Preguntas frecuentes
          </h2>

          <div className="divide-y divide-stone-200 border-y border-stone-200">
            {faqs.map((faq, idx) => {
              const isOpen = openFaqIndex === idx;
              return (
                <div key={faq.q}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                    className="w-full py-4 flex items-center justify-between gap-4 text-left cursor-pointer"
                  >
                    <span className="text-sm sm:text-[15px] font-semibold text-[#111816]">
                      {faq.q}
                    </span>
                    <span className="text-stone-500 shrink-0">
                      {isOpen ? (
                        <Minus className="w-4 h-4" />
                      ) : (
                        <Plus className="w-4 h-4" />
                      )}
                    </span>
                  </button>
                  {isOpen && (
                    <p className="pb-4 text-xs sm:text-sm leading-relaxed text-stone-600 pr-6">
                      {faq.a}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </>
  );
}
