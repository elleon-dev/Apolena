"use client";

import React, { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Clock, Sparkles } from "lucide-react";
import { parseDiscountEndTimestamp } from "@/lib/pricing-discounts";

export interface HomeActivePromoProduct {
  slug: "cuadros-personalizados" | "fotolienzo";
  href: string;
  title: string;
  shortTitle: string;
  subtitle: string;
  badgeLabel: string;
  discountType: "percentage" | "fixed";
  discountValue: number;
  campaignLabel: string | null;
  scopeLabel: string;
  allSizesDiscounted: boolean;
  fromPricePen: number;
  originalFromPricePen: number;
  endsAt: string | null;
}

interface HomePromoBannerSectionProps {
  promos: HomeActivePromoProduct[];
}

interface CountdownParts {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  expired: boolean;
}

function computeCountdown(targetMs: number, nowMs: number): CountdownParts {
  const diff = targetMs - nowMs;
  if (diff <= 0) {
    return { days: 0, hours: 0, minutes: 0, seconds: 0, expired: true };
  }
  const totalSeconds = Math.floor(diff / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return { days, hours, minutes, seconds, expired: false };
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function formatPeruEndDate(endsAt: string): string {
  const ms = parseDiscountEndTimestamp(endsAt);
  if (ms === null) return "";
  return new Date(ms).toLocaleDateString("es-PE", {
    day: "2-digit",
    month: "short",
    timeZone: "America/Lima",
  });
}

function formatBigValue(val: number): string {
  return Number.isInteger(val) ? String(val) : val.toFixed(1);
}

export default function HomePromoBannerSection({
  promos,
}: HomePromoBannerSectionProps) {
  const earliestEndMs = promos.reduce<number | null>((min, p) => {
    const ms = parseDiscountEndTimestamp(p.endsAt);
    if (ms === null) return min;
    return min === null ? ms : Math.min(min, ms);
  }, null);

  const earliestEndRaw =
    promos.find((p) => parseDiscountEndTimestamp(p.endsAt) === earliestEndMs)
      ?.endsAt || null;

  const [countdown, setCountdown] = useState<CountdownParts | null>(null);

  useEffect(() => {
    if (earliestEndMs === null) return;
    const tick = () => {
      setCountdown(computeCountdown(earliestEndMs, Date.now()));
    };
    tick();
    const interval = window.setInterval(tick, 1000);
    return () => window.clearInterval(interval);
  }, [earliestEndMs]);

  if (!promos || promos.length === 0) return null;

  const nowMs = countdown ? Date.now() : null;
  const visiblePromos =
    nowMs === null
      ? promos
      : promos.filter((p) => {
          const endMs = parseDiscountEndTimestamp(p.endsAt);
          return endMs === null || nowMs <= endMs;
        });

  if (visiblePromos.length === 0) return null;

  // Destacar el mayor descuento activo entre los productos (priorizando porcentaje si existe)
  const percentagePromos = visiblePromos.filter(
    (p) => p.discountType === "percentage",
  );
  const headlinePromo =
    percentagePromos.length > 0
      ? percentagePromos.reduce((max, p) =>
          p.discountValue > max.discountValue ? p : max,
        )
      : visiblePromos.reduce((max, p) =>
          p.discountValue > max.discountValue ? p : max,
        );

  const campaignTitle = (
    visiblePromos.find((p) => p.campaignLabel)?.campaignLabel ||
    "PROMO APOLENA"
  ).toUpperCase();

  const hasMixedValues =
    visiblePromos.length > 1 &&
    visiblePromos.some(
      (p) =>
        p.discountValue !== headlinePromo.discountValue ||
        p.discountType !== headlinePromo.discountType,
    );
  const showHastaPrefix =
    hasMixedValues || visiblePromos.some((p) => !p.allSizesDiscounted);

  const scopeSummary =
    visiblePromos.length === 2
      ? "Estilos Personalizados y Fotolienzos"
      : `${visiblePromos[0].title} · ${visiblePromos[0].scopeLabel}`;

  return (
    <section
      aria-label="Promoción activa de descuento Apolena"
      className="w-full py-6 sm:py-9 px-4 sm:px-6 lg:px-8 bg-[#FFFBF2]"
    >
      <div className="max-w-5xl mx-auto">
        <div className="overflow-hidden rounded-3xl border border-[#E8DEC8] shadow-card bg-white">
          {/* Franja superior de marca + Countdown destacado */}
          <div className="bg-[#174B3D] text-[#FFFBF2] px-5 sm:px-8 py-5 sm:py-6 flex flex-col items-center text-center gap-3.5">
            <div className="inline-flex items-center justify-center gap-2.5">
              <Sparkles className="w-4 h-4 text-[#c6a26c] shrink-0" />
              <h2 className="font-serif text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-[0.06em] text-white leading-none">
                {campaignTitle}
              </h2>
              <Sparkles className="w-4 h-4 text-[#c6a26c] shrink-0" />
            </div>

            {earliestEndMs !== null && countdown && !countdown.expired ? (
              <div
                role="timer"
                aria-live="off"
                className="flex flex-col sm:flex-row items-center justify-center gap-2.5 sm:gap-4"
              >
                <span className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-bold uppercase tracking-[0.12em] text-[#E8D2A6]">
                  <Clock className="w-3.5 h-3.5 text-[#c6a26c]" />
                  <span>
                    {earliestEndRaw
                      ? `Termina el ${formatPeruEndDate(earliestEndRaw)}`
                      : "Termina en"}
                  </span>
                </span>

                <div className="flex items-center gap-1.5 sm:gap-2">
                  {[
                    { value: countdown.days, label: "Días" },
                    { value: countdown.hours, label: "Hrs" },
                    { value: countdown.minutes, label: "Min" },
                    { value: countdown.seconds, label: "Seg" },
                  ].map((unit, idx) => (
                    <React.Fragment key={unit.label}>
                      <div className="min-w-[54px] sm:min-w-[62px] px-2.5 py-2 rounded-xl bg-[#FFFBF2] text-[#174B3D] border-2 border-[#c6a26c] shadow-sm text-center">
                        <span className="block font-mono text-xl sm:text-2xl font-black leading-none tabular-nums">
                          {pad2(unit.value)}
                        </span>
                        <span className="block text-[9px] font-extrabold uppercase tracking-wider text-[#94713F] mt-1 leading-none">
                          {unit.label}
                        </span>
                      </div>
                      {idx < 3 && (
                        <span className="text-[#c6a26c] font-black text-lg select-none">
                          :
                        </span>
                      )}
                    </React.Fragment>
                  ))}
                </div>
              </div>
            ) : (
              <p className="text-xs sm:text-sm font-medium text-[#E8D2A6]">
                Descuento aplicado automáticamente al elegir tu medida · Por tiempo limitado
              </p>
            )}
          </div>

          {/* Cuerpo blanco limpio: % Gigante llamativo a la izquierda + Mascotas felices grandes a la derecha */}
          <div className="grid grid-cols-1 md:grid-cols-12 items-center bg-white">
            {/* Bloque Izquierdo: Número gigante + alcance + botones */}
            <div className="md:col-span-6 px-6 sm:px-9 py-6 sm:py-8 flex flex-col items-center md:items-start text-center md:text-left space-y-4">
              {/* Bloque tipográfico del descuento estilo campaña */}
              <div className="inline-flex flex-col items-center md:items-start">
                <span className="text-xs sm:text-sm font-extrabold uppercase tracking-[0.14em] text-[#DC2626] mb-0.5">
                  {showHastaPrefix ? "Hasta" : "Descuento de"}
                </span>

                <div className="flex items-center gap-2 sm:gap-3 leading-none">
                  {headlinePromo.discountType === "fixed" && (
                    <span className="text-3xl sm:text-5xl font-black text-[#DC2626] self-start mt-2 sm:mt-3 tracking-tight">
                      S/
                    </span>
                  )}
                  <span className="text-7xl sm:text-8xl lg:text-[104px] font-black text-[#DC2626] tracking-tighter leading-[0.88] tabular-nums">
                    {formatBigValue(headlinePromo.discountValue)}
                  </span>
                  <div className="flex flex-col items-start justify-center leading-none">
                    {headlinePromo.discountType === "percentage" && (
                      <span className="text-4xl sm:text-5xl lg:text-6xl font-black text-[#DC2626] leading-[0.85]">
                        %
                      </span>
                    )}
                    <span className="text-2xl sm:text-3xl lg:text-4xl font-black text-[#DC2626] tracking-tight mt-0.5">
                      DTO.
                    </span>
                  </div>
                </div>

                {/* Línea divisoria + subtítulo de alcance + propuesta de conversión */}
                <div className="w-full h-[2px] bg-[#174B3D]/15 my-3 rounded-full" />
                <p className="text-sm sm:text-base font-bold text-[#174B3D] leading-snug">
                  {scopeSummary}
                </p>
                <p className="text-xs text-stone-600 mt-1 max-w-md leading-relaxed">
                  Inmortaliza a tu mascota en lienzo canvas 300 DPI listo para colgar. Ves el resultado antes de imprimir.
                </p>
              </div>

              {/* Botones CTA hacia los productos en promoción */}
              <div className="flex flex-wrap items-center justify-center md:justify-start gap-2.5 w-full pt-1">
                {visiblePromos.map((promo, idx) => (
                  <Link
                    key={promo.slug}
                    href={promo.href}
                    className={`group inline-flex items-center gap-2 px-5 py-3 rounded-full text-xs sm:text-sm font-bold transition-all shadow-soft ${
                      idx === 0
                        ? "bg-[#DC2626] hover:bg-[#B91C1C] text-white shadow-md hover:shadow-lg hover:-translate-y-0.5"
                        : "bg-[#174B3D] hover:bg-[#10382D] text-white"
                    }`}
                  >
                    <span>
                      Aprovechar {promo.shortTitle} · Desde S/{" "}
                      {promo.fromPricePen.toFixed(0)}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                  </Link>
                ))}
              </div>

              {/* Micro-garantías de cierre */}
              <div className="flex flex-wrap items-center justify-center md:justify-start gap-x-4 gap-y-1 text-[11px] font-semibold text-stone-600">
                <span className="inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#174B3D]" />
                  <span>Vista previa gratis</span>
                </span>
                <span className="inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#174B3D]" />
                  <span>Delivery incluido en Lima</span>
                </span>
                <span className="inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#174B3D]" />
                  <span>Todas las especies</span>
                </span>
              </div>
            </div>

            {/* Bloque Derecho: Imagen protagonista grande de perrito, gatito, conejo, hámster y periquito */}
            <div className="md:col-span-6 relative w-full h-64 sm:h-72 md:h-full md:min-h-[340px] flex items-end justify-center overflow-hidden bg-white px-3 pb-2 md:pr-5 md:py-4">
              <Image
                src="/banners/promo-pets.webp?v=3"
                alt="Perro, gato, conejo, hámster y periquito felices celebrando la promoción de cuadros personalizados Apolena"
                fill
                sizes="(max-width: 768px) 100vw, 540px"
                className="object-contain object-bottom md:object-center scale-105"
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
