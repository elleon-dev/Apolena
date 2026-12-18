"use client";

import React, { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ChevronDown,
  Maximize2,
  X,
  Truck,
  MessageCircle,
  ZoomIn,
} from "lucide-react";

export interface FaqSizePriceItem {
  dimension: string;
  badge: string;
  isFavorite?: boolean;
  description: string;
  pricePen: number;
  originalPricePen?: number | null;
}

interface FaqItem {
  id: number;
  question: string;
  answerIntro?: string;
  hasImages?: boolean;
  isSizesList?: boolean;
  isDeliveryInfo?: boolean;
  isShippingTimes?: boolean;
  textAnswer?: string;
}

const FAQS: FaqItem[] = [
  {
    id: 1,
    question: "¿Puedo ver cómo queda antes de pagar?",
    textAnswer:
      "Sí. Al subir la foto generas 2 propuestas gratis en segundos y apruebas tu favorita antes de comprar o imprimir.",
  },
  {
    id: 2,
    question: "¿Qué tamaños y precios de cuadros ofrecen?",
    answerIntro:
      "Ofrecemos 5 medidas listas para colgar en lienzo canvas 300 DPI (Bastidor 3D incluido; marcos opcionales desde +S/ 45):",
    isSizesList: true,
  },
  {
    id: 3,
    question: "¿Qué pasa si no me gusta el resultado o llega dañado?",
    textAnswer:
      "Nunca pagas a ciegas: primero revisas tus 2 propuestas gratis y solo ordenas si te encanta. Además, si tu cuadro sufriera algún daño durante el transporte, lo reponemos sin costo.",
  },
  {
    id: 4,
    question: "¿El precio incluye delivery?",
    isDeliveryInfo: true,
  },
  {
    id: 5,
    question: "¿Cuánto tarda en llegar mi pedido?",
    isShippingTimes: true,
  },
  {
    id: 6,
    question: "¿Qué métodos de pago aceptan?",
    textAnswer:
      "Aceptamos Yape, Plin y transferencia bancaria (BCP / interbancaria). Siempre ves y apruebas tu diseño gratis antes de pagar.",
  },
  {
    id: 7,
    question: "¿Qué tipo de foto necesito subir?",
    answerIntro:
      "Una foto nítida, con buena luz y donde se vea claramente la carita de tu mascota (sin filtros ni recortes).",
    hasImages: true,
  },
  {
    id: 8,
    question: "¿Solo trabajan con perros y gatos?",
    textAnswer:
      "Hacemos retratos de todo tipo de mascotas: perros, gatos, conejos, cuyes, aves, tortugas, caballos y más.",
  },
];

const DEFAULT_SIZES_DATA: FaqSizePriceItem[] = [
  {
    dimension: "20 × 30 cm",
    badge: "Compacto",
    description: "Ideal para escritorios, repisas o un regalo.",
    pricePen: 160,
  },
  {
    dimension: "30 × 40 cm",
    badge: "Favorito",
    isFavorite: true,
    description: "Perfecto para dormitorios y rincones acogedores.",
    pricePen: 190,
  },
  {
    dimension: "40 × 60 cm",
    badge: "Más elegido",
    description: "Equilibrio ideal para sala o espacio principal.",
    pricePen: 210,
  },
  {
    dimension: "50 × 70 cm",
    badge: "Protagonista",
    description: "Gran presencia para sala o entrada.",
    pricePen: 240,
  },
  {
    dimension: "60 × 90 cm",
    badge: "Gran formato",
    description: "Máximo impacto visual en paredes amplias.",
    pricePen: 275,
  },
];

interface FaqSectionProps {
  sizes?: FaqSizePriceItem[];
  supportWhatsapp?: string | null;
  provinceShippingPen?: number;
}

function formatPenShort(amount: number): string {
  return Number.isInteger(amount) ? String(amount) : amount.toFixed(2);
}

function buildWhatsappHref(phone?: string | null): string | null {
  const digits = (phone || "").replace(/\D/g, "");
  if (!digits) return null;
  const full = digits.length === 9 ? `51${digits}` : digits;
  const msg = encodeURIComponent(
    "Hola Apolena, tengo una consulta antes de hacer mi pedido",
  );
  return `https://wa.me/${full}?text=${msg}`;
}

export default function FaqSection({
  sizes,
  supportWhatsapp = null,
  provinceShippingPen = 20,
}: FaqSectionProps) {
  const [openId, setOpenId] = useState<number | null>(null);
  const [activeModalImage, setActiveModalImage] = useState<{
    src: string;
    alt: string;
    title: string;
  } | null>(null);

  const resolvedSizes =
    sizes && sizes.length > 0 ? sizes : DEFAULT_SIZES_DATA;
  const whatsappHref = buildWhatsappHref(supportWhatsapp);

  const toggleFaq = (id: number) => {
    setOpenId(openId === id ? null : id);
  };

  return (
    <section
      id="faq"
      className="cv-auto w-full py-12 sm:py-16 lg:py-20 bg-[#FFFBF2] text-[#141414] scroll-mt-20"
    >
      <div className="max-w-3xl mx-auto px-4 sm:px-6">
        {/* Header breve y claro */}
        <div className="text-left sm:text-center mb-6 sm:mb-10 space-y-1.5">
          <span className="inline-block px-3 py-1 rounded-full bg-[#174B3D]/10 text-[#174B3D] font-bold text-[10px] sm:text-xs uppercase tracking-widest border border-[#174B3D]/20">
            Resolvemos tus dudas
          </span>
          <h2 className="font-serif text-[26px] sm:text-4xl font-extrabold tracking-tight text-[#174B3D] leading-[1.12]">
            Preguntas frecuentes
          </h2>
        </div>

        {/* Lista de preguntas orientadas a objeciones de compra */}
        <div className="space-y-2.5 sm:space-y-3">
          {FAQS.map((faq) => {
            const isOpen = openId === faq.id;

            return (
              <div
                key={faq.id}
                className="border border-[#E8DEC8] rounded-2xl bg-white overflow-hidden transition-all duration-200 shadow-2xs"
              >
                <button
                  type="button"
                  onClick={() => toggleFaq(faq.id)}
                  aria-expanded={isOpen}
                  className="w-full text-left px-4 py-3.5 sm:px-5 sm:py-4 flex justify-between items-center gap-3 hover:bg-[#FAF7F2] transition-colors cursor-pointer"
                >
                  <span className="font-bold text-sm sm:text-base text-[#174B3D] leading-snug">
                    {faq.question}
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 sm:w-5 sm:h-5 text-[#c6a26c] transition-transform duration-300 shrink-0 ${
                      isOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>

                {isOpen && (
                  <div className="px-4 pb-4 pt-2.5 sm:px-5 sm:pb-5 text-xs sm:text-sm text-stone-700 border-t border-[#F0E7D8] space-y-3">
                    {faq.textAnswer && (
                      <p className="leading-relaxed">{faq.textAnswer}</p>
                    )}

                    {faq.hasImages && (
                      <div className="space-y-3">
                        <p className="leading-relaxed">{faq.answerIntro}</p>
                        <div className="grid grid-cols-2 gap-2.5 sm:gap-4">
                          {[
                            {
                              src: "/faq/guia-foto-mascota.jpg",
                              alt: "Guía rápida para fotografiar a tu mascota",
                              title: "Guía de fotografía",
                            },
                            {
                              src: "/faq/de-foto-a-retrato.jpg",
                              alt: "De una foto a un retrato en cuadro terminado",
                              title: "De foto a cuadro",
                            },
                          ].map((img) => (
                            <button
                              key={img.src}
                              type="button"
                              onClick={() => setActiveModalImage(img)}
                              className="group relative aspect-[3/4] w-full rounded-xl overflow-hidden bg-white border border-[#DECFBE] cursor-pointer"
                            >
                              <Image
                                src={img.src}
                                alt={img.alt}
                                fill
                                quality={78}
                                loading="lazy"
                                sizes="(max-width: 768px) 45vw, 320px"
                                className="object-contain"
                              />
                              <span className="absolute bottom-2 inset-x-2 py-1 px-2 rounded-full bg-white/95 border border-[#DECFBE] text-[#174B3D] text-[10px] font-bold inline-flex items-center justify-center gap-1 shadow-xs">
                                <ZoomIn className="w-3 h-3 text-[#c6a26c]" />
                                <span className="truncate">{img.title}</span>
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {faq.isSizesList && (
                      <div className="space-y-2.5">
                        <p className="leading-relaxed">{faq.answerIntro}</p>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                          {resolvedSizes.map((size) => {
                            const hasDisc = Boolean(
                              size.originalPricePen &&
                                size.originalPricePen > size.pricePen,
                            );
                            return (
                              <div
                                key={size.dimension}
                                className={`p-2.5 sm:p-3 rounded-xl border text-left space-y-1 ${
                                  size.isFavorite
                                    ? "bg-[#FAF0E4] border-[#174B3D]"
                                    : "bg-[#FAF8F5] border-[#E8DEC8]"
                                }`}
                              >
                                <div className="flex items-center justify-between gap-1">
                                  <span className="font-extrabold text-[#174B3D] text-xs sm:text-sm">
                                    {size.dimension}
                                  </span>
                                  <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded-full bg-white text-[#94713F] border border-[#DECFBE]">
                                    {size.badge}
                                  </span>
                                </div>
                                <div className="flex items-baseline gap-1.5">
                                  {hasDisc && size.originalPricePen && (
                                    <span className="text-[10.5px] text-stone-400 line-through tabular-nums">
                                      S/ {formatPenShort(size.originalPricePen)}
                                    </span>
                                  )}
                                  <span
                                    className={`text-xs sm:text-sm font-extrabold tabular-nums ${
                                      hasDisc
                                        ? "text-[#DC2626]"
                                        : "text-[#174B3D]"
                                    }`}
                                  >
                                    S/ {formatPenShort(size.pricePen)}
                                  </span>
                                </div>
                                <p className="text-[11px] text-stone-600 leading-snug">
                                  {size.description}
                                </p>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {faq.isDeliveryInfo && (
                      <div className="space-y-2 leading-relaxed">
                        <p className="font-semibold text-[#174B3D] flex items-center gap-2">
                          <Truck className="w-4 h-4 shrink-0" />
                          <span>
                            Sí, el delivery está incluido en Lima Metropolitana.
                          </span>
                        </p>
                        <p className="text-stone-600">
                          Para provincias el envío tiene un recargo fijo de{" "}
                          <strong>S/ {formatPenShort(provinceShippingPen)}</strong>{" "}
                          vía Olva Courier o Shalom.
                        </p>
                      </div>
                    )}

                    {faq.isShippingTimes && (
                      <div className="space-y-1.5 leading-relaxed">
                        <p>
                          <strong>Lima Metropolitana:</strong> 3 a 5 días
                          hábiles desde tu confirmación.
                        </p>
                        <p>
                          <strong>Provincias:</strong> 5 a 7 días hábiles (Olva
                          Courier o Shalom) con seguimiento en vivo por Tracking
                          ID.
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Cierre asistido dinámico por WhatsApp (desde platform_settings, cero hardcode) */}
        <div className="mt-6 text-center">
          {whatsappHref ? (
            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-white hover:bg-[#FAF0E4] border border-[#E8DEC8] text-[#174B3D] text-xs sm:text-sm font-bold shadow-2xs transition-colors"
            >
              <MessageCircle className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>¿Otra duda? Escríbenos por WhatsApp</span>
            </a>
          ) : (
            <Link
              href="/contacto"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-white hover:bg-[#FAF0E4] border border-[#E8DEC8] text-[#174B3D] text-xs sm:text-sm font-bold shadow-2xs transition-colors"
            >
              <MessageCircle className="w-4 h-4 text-[#174B3D] shrink-0" />
              <span>¿Otra duda? Contáctanos aquí</span>
            </Link>
          )}
        </div>
      </div>

      {/* Lightbox Modal para Ampliar las Imágenes de la Guía */}
      {activeModalImage && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-stone-950/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 animate-in fade-in duration-200"
          onClick={() => setActiveModalImage(null)}
        >
          <div
            className="relative max-w-2xl w-full max-h-[92vh] bg-white rounded-3xl overflow-hidden shadow-2xl flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 bg-[#FAF0E4] border-b border-[#DECFBE] flex items-center justify-between">
              <h3 className="font-serif text-sm sm:text-base font-bold text-[#174B3D] inline-flex items-center gap-2">
                <Maximize2 className="w-4 h-4 text-[#c6a26c]" />
                <span>{activeModalImage.title}</span>
              </h3>
              <button
                type="button"
                onClick={() => setActiveModalImage(null)}
                className="w-8 h-8 rounded-full bg-white hover:bg-stone-200 text-stone-700 flex items-center justify-center transition-colors cursor-pointer"
                aria-label="Cerrar modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="relative flex-1 min-h-[360px] sm:min-h-[500px] max-h-[78vh] bg-[#FFFBF2] p-2 flex items-center justify-center overflow-auto">
              <Image
                src={activeModalImage.src}
                alt={activeModalImage.alt}
                width={800}
                height={1000}
                className="w-auto h-auto max-h-full max-w-full object-contain rounded-xl"
                priority
              />
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
