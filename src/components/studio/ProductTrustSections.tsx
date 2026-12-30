"use client";

import React, { useState } from "react";
import {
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

/**
 * Bloque inferior reutilizable de confianza para páginas de producto:
 * 1) Lo que opinan nuestros clientes (mismas reseñas reales de Google que en la Home)
 * 2) Cómo funciona en 3 pasos (mismas ilustraciones y pasos que en la Home)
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
      {/* ================================================================= */}
      {/* 1. LO QUE OPINAN NUESTROS CLIENTES (MISMO CONTENIDO QUE HOME)     */}
      {/* ================================================================= */}
      <section
        id={reviewsSectionId}
        className="w-full bg-[#F2F4F3] border-y border-stone-200/70 py-14 sm:py-16 scroll-mt-20"
      >
        <div className="max-w-[1040px] mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center space-y-2">
            <h2 className="font-serif italic text-2xl sm:text-[32px] font-bold text-[#111816]">
              Lo que opinan nuestros clientes
            </h2>
            <div className="inline-flex items-center justify-center gap-2 text-xs font-semibold text-stone-600">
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

          <div className="mt-8 grid grid-cols-1 md:grid-cols-2 gap-4">
            {HOME_GOOGLE_REVIEWS.map((rev, idx) => {
              const isLastOdd =
                HOME_GOOGLE_REVIEWS.length % 2 === 1 &&
                idx === HOME_GOOGLE_REVIEWS.length - 1;
              return (
                <article
                  key={rev.id}
                  className={`rounded-2xl bg-white border border-stone-200/80 p-4 flex items-stretch gap-3.5 shadow-[0_2px_10px_-6px_rgba(17,24,22,0.06)] ${
                    isLastOdd ? "md:col-span-2 md:max-w-[500px] md:mx-auto md:w-full" : ""
                  }`}
                >
                  {rev.photoUrl && (
                    <div className="w-24 sm:w-28 aspect-square rounded-xl overflow-hidden bg-stone-100 shrink-0">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={rev.photoUrl}
                        alt={rev.photoAlt || `Cuadro entregado a ${rev.author}`}
                        loading="lazy"
                        className="w-full h-full object-cover"
                      />
                    </div>
                  )}

                  <div className="min-w-0 flex-1 flex flex-col justify-between py-0.5">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          {!rev.photoUrl && (
                            <span
                              className={`w-9 h-9 rounded-full font-bold text-xs flex items-center justify-center shrink-0 ${rev.avatarBg}`}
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

                        <div className="flex items-center gap-1.5 shrink-0 pt-0.5">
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

                      <p className="mt-2.5 text-xs sm:text-[13px] leading-relaxed text-stone-600">
                        &ldquo;{rev.text}&rdquo;
                      </p>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* ================================================================= */}
      {/* 2. CÓMO FUNCIONA EN 3 PASOS (MISMAS ILUSTRACIONES QUE HOME)       */}
      {/* ================================================================= */}
      <section className="w-full bg-white py-14 sm:py-16">
        <div className="max-w-[1040px] mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="font-serif italic text-2xl sm:text-[32px] font-bold text-[#111816] text-center">
            Cómo funciona en 3 pasos
          </h2>

          <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-5">
            {steps.map((st) => (
              <div
                key={st.number}
                className="rounded-2xl bg-[#F6F8F7] border border-[#E6ECE9] overflow-hidden flex flex-col"
              >
                <div className="relative aspect-[4/3] w-full bg-white border-b border-[#E6ECE9] overflow-hidden flex items-center justify-center p-4">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={st.imageSrc}
                    alt={st.imageAlt}
                    loading="lazy"
                    className="w-full h-full object-contain"
                  />
                  <span className="absolute top-3 left-3 w-7 h-7 rounded-full bg-[#111816] text-white text-xs font-bold flex items-center justify-center shadow-sm">
                    {st.stepIndex}
                  </span>
                </div>
                <div className="p-4 sm:p-5 space-y-1">
                  <h3 className="font-sans text-sm font-bold text-[#111816]">
                    {st.title}
                  </h3>
                  <p className="text-xs leading-relaxed text-stone-600">
                    {st.description}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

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
