"use client";

import React, { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  Maximize2,
  Minus,
  Plus,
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
      "Sí. Al subir la foto revelas tu vista previa gratis en ~15 segundos (y puedes pedir más variaciones en 1 clic) antes de comprar o imprimir.",
  },
  {
    id: 2,
    question: "¿Qué tamaños y precios de cuadros ofrecen?",
    isSizesList: true,
  },
  {
    id: 3,
    question: "¿Qué pasa si no me gusta el resultado o llega dañado?",
    textAnswer:
      "Nunca pagas a ciegas: primero revisas tu vista previa gratis y solo ordenas si te encanta. Además, si tu cuadro sufriera algún daño durante el transporte, lo reponemos sin costo.",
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
      "Aceptamos tarjetas de crédito y débito (Visa, Mastercard, Amex y Diners, incluso en cuotas) y Yape al instante vía Culqi. Si prefieres pagar con Plin o transferencia bancaria (BCP / interbancaria), escríbenos por WhatsApp y coordinamos tu pedido con tu diseño listo.",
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
      className="cv-auto w-full py-12 sm:py-16 lg:py-20 bg-white text-[#111816] scroll-mt-20"
    >
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header minimalista estilo Frame & Tail */}
        <div className="mb-6 sm:mb-8">
          <h2 className="font-serif text-[28px] sm:text-4xl font-bold tracking-tight text-[#111816] leading-tight">
            Preguntas frecuentes
          </h2>
        </div>

        {/* Lista minimalista con líneas divisorias finas y signo + / - */}
        <div className="divide-y divide-[#E6ECE9] border-y border-[#E6ECE9]">
          {FAQS.map((faq) => {
            const isOpen = openId === faq.id;

            return (
              <div key={faq.id}>
                <button
                  type="button"
                  onClick={() => toggleFaq(faq.id)}
                  aria-expanded={isOpen}
                  className="w-full text-left py-4 sm:py-5 flex justify-between items-center gap-4 group cursor-pointer"
                >
                  <span className="font-medium text-[15px] sm:text-[17px] text-[#111816] group-hover:text-primary transition-colors leading-snug">
                    {faq.question}
                  </span>
                  {isOpen ? (
                    <Minus className="w-4 h-4 text-[#111816] shrink-0" />
                  ) : (
                    <Plus className="w-4 h-4 text-stone-500 group-hover:text-[#111816] transition-colors shrink-0" />
                  )}
                </button>

                {isOpen && (
                  <div className="pb-5 pr-8 text-xs sm:text-sm text-stone-600 space-y-3">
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
                              className="group relative aspect-[3/4] w-full rounded-xl overflow-hidden bg-white border border-[#E6ECE9] cursor-pointer"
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
                              <span className="absolute bottom-2 inset-x-2 py-1 px-2 rounded-full bg-white/95 border border-[#E6ECE9] text-primary text-[10px] font-bold inline-flex items-center justify-center gap-1 shadow-xs">
                                <ZoomIn className="w-3 h-3 text-[#D99B26]" />
                                <span className="truncate">{img.title}</span>
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {faq.isSizesList && (
                      <div className="space-y-2.5">
                        <p className="leading-relaxed">
                          Ofrecemos {resolvedSizes.length}{" "}
                          {resolvedSizes.length === 1
                            ? "medida lista"
                            : "medidas listas"}{" "}
                          para colgar en lienzo canvas 300 DPI (Bastidor 3D
                          incluido; marco opcional desde +S/ 45):
                        </p>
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
                                    ? "bg-[#ECFDF7] border-primary"
                                    : "bg-[#F6F8F7] border-[#E6ECE9]"
                                }`}
                              >
                                <div className="flex items-center justify-between gap-1">
                                  <span className="font-extrabold text-primary text-xs sm:text-sm">
                                    {size.dimension}
                                  </span>
                                  <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded-full bg-white text-[#B87D14] border border-[#E6ECE9]">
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
                                        : "text-primary"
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
                        <p className="font-semibold text-primary flex items-center gap-2">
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
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-white hover:bg-[#ECFDF7] border border-[#D1DBD6] text-primary text-xs sm:text-sm font-bold shadow-2xs transition-colors"
            >
              <span className="w-5 h-5 rounded-full bg-[#25D366] text-white inline-flex items-center justify-center shrink-0">
                <svg
                  viewBox="0 0 32 32"
                  fill="currentColor"
                  aria-hidden="true"
                  className="w-3.5 h-3.5"
                >
                  <path d="M16.002 3.2c-7.058 0-12.8 5.742-12.8 12.8 0 2.255.59 4.455 1.71 6.394L3.1 28.9l6.678-1.752a12.75 12.75 0 0 0 6.224 1.618h.005c7.057 0 12.798-5.742 12.798-12.8 0-3.42-1.332-6.635-3.751-9.054A12.72 12.72 0 0 0 16.002 3.2Zm0 23.404h-.004a10.6 10.6 0 0 1-5.404-1.48l-.388-.23-3.963 1.04 1.058-3.863-.253-.402a10.576 10.576 0 0 1-1.622-5.669c0-5.85 4.76-10.61 10.614-10.61 2.834 0 5.498 1.104 7.5 3.109a10.54 10.54 0 0 1 3.104 7.503c0 5.851-4.76 10.602-10.642 10.602Zm5.82-7.943c-.319-.16-1.886-.93-2.179-1.037-.292-.106-.505-.16-.718.16-.212.319-.824 1.037-1.01 1.25-.186.213-.372.24-.691.08-.319-.16-1.347-.497-2.565-1.583-.948-.846-1.588-1.89-1.774-2.209-.186-.319-.02-.491.14-.65.143-.143.319-.372.478-.558.16-.186.213-.319.319-.532.106-.213.053-.399-.027-.558-.08-.16-.718-1.729-.984-2.368-.259-.622-.522-.538-.718-.548-.186-.01-.399-.01-.611-.01-.213 0-.558.08-.851.399-.292.319-1.116 1.09-1.116 2.66 0 1.569 1.143 3.085 1.302 3.298.16.213 2.25 3.436 5.45 4.818.761.329 1.355.525 1.819.672.764.243 1.46.209 2.01.127.613-.092 1.886-.771 2.152-1.516.266-.745.266-1.383.186-1.516-.08-.133-.292-.213-.611-.372Z" />
                </svg>
              </span>
              <span>¿Otra duda? Escríbenos por WhatsApp</span>
            </a>
          ) : (
            <Link
              href="/contacto"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-white hover:bg-[#ECFDF7] border border-[#D1DBD6] text-primary text-xs sm:text-sm font-bold shadow-2xs transition-colors"
            >
              <MessageCircle className="w-4 h-4 text-primary shrink-0" />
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
            <div className="px-5 py-3.5 bg-[#F6F8F7] border-b border-[#E6ECE9] flex items-center justify-between">
              <h3 className="font-serif text-sm sm:text-base font-bold text-[#111816] inline-flex items-center gap-2">
                <Maximize2 className="w-4 h-4 text-[#D99B26]" />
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

            <div className="relative flex-1 min-h-[360px] sm:min-h-[500px] max-h-[78vh] bg-white p-2 flex items-center justify-center overflow-auto">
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
