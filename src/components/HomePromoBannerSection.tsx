"use client";

import React, { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Clock, Sparkles } from "lucide-react";
import { parseDiscountEndTimestamp } from "@/lib/pricing-discounts";

export interface HomeActivePromoProduct {
  slug:
    | "cuadros-personalizados"
    | "cuadros-duo"
    | "retrato-a-lapiz"
    | "fotolienzo";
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

  const primaryPromo =
    visiblePromos.find((p) => p.slug === "cuadros-personalizados") ||
    visiblePromos[0];
  const cheapestPromo = visiblePromos.reduce((min, p) =>
    p.fromPricePen < min.fromPricePen ? p : min,
  );
  const secondaryPromo = visiblePromos.find(
    (p) => p.slug !== primaryPromo.slug,
  );
  const hasMultiplePromos = visiblePromos.length >= 3;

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

  return (
    <section
      aria-label="Promoción activa de descuento Apolena"
      className="cv-auto w-full py-10 sm:py-14 px-4 sm:px-6 lg:px-8 bg-[#FFFBF2]"
    >
      <div className="max-w-5xl mx-auto">
        <div className="overflow-hidden rounded-3xl border border-[#E8DEC8] shadow-card bg-white">
          {/* Franja superior compacta con cuenta regresiva */}
          <div className="bg-[#174B3D] text-[#FFFBF2] px-4 sm:px-8 py-3.5 sm:py-4 flex flex-col sm:flex-row items-center justify-between gap-2.5">
            <div className="inline-flex items-center gap-2">
              <Sparkles className="w-3.5 h-3.5 text-[#f0d59c] shrink-0" />
              <h2 className="font-serif text-lg sm:text-2xl font-extrabold tracking-[0.05em] text-white leading-none">
                {campaignTitle}
              </h2>
            </div>

            {earliestEndMs !== null && countdown && !countdown.expired ? (
              <div
                role="timer"
                aria-live="off"
                className="flex items-center gap-2"
              >
                <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-[#E8D2A6]">
                  <Clock className="w-3.5 h-3.5 text-[#c6a26c]" />
                  <span>
                    {earliestEndRaw
                      ? `Hasta el ${formatPeruEndDate(earliestEndRaw)}`
                      : "Termina en"}
                  </span>
                </span>

                <div className="flex items-center gap-1">
                  {[
                    { value: countdown.days, label: "d" },
                    { value: countdown.hours, label: "h" },
                    { value: countdown.minutes, label: "m" },
                    { value: countdown.seconds, label: "s" },
                  ].map((unit, idx) => (
                    <React.Fragment key={unit.label}>
                      <span className="inline-flex items-baseline gap-0.5 px-2 py-1 rounded-lg bg-[#FFFBF2] text-[#174B3D] border border-[#c6a26c] font-mono text-xs sm:text-sm font-black tabular-nums">
                        {pad2(unit.value)}
                        <span className="text-[9px] font-bold text-[#94713F] uppercase">
                          {unit.label}
                        </span>
                      </span>
                      {idx < 3 && (
                        <span className="text-[#c6a26c] font-bold text-xs select-none">
                          :
                        </span>
                      )}
                    </React.Fragment>
                  ))}
                </div>
              </div>
            ) : (
              <span className="text-[11px] font-semibold text-[#E8D2A6]">
                Descuento automático por tiempo limitado
              </span>
            )}
          </div>

          {/* Cuerpo editorial: Foto realista protagonista + Oferta clara sin relleno */}
          <div className="grid grid-cols-1 md:grid-cols-12 items-stretch bg-white">
            {/* Fotografía realista estilo editorial (arriba en móvil, derecha en desktop) */}
            <div className="md:col-span-6 md:order-2 relative w-full aspect-[16/10] md:aspect-auto md:min-h-[300px] bg-[#EFE6D5] overflow-hidden">
              <Image
                src="/banners/promo-lifestyle.webp"
                alt="Cuadro canvas personalizado de perrito en sala cálida junto a la mascota real"
                fill
                quality={78}
                loading="lazy"
                sizes="(max-width: 768px) 100vw, 520px"
                className="object-cover object-center"
              />
            </div>

            {/* Bloque de oferta conciso */}
            <div className="md:col-span-6 md:order-1 px-5 sm:px-8 py-6 sm:py-8 flex flex-col justify-center items-center md:items-start text-center md:text-left space-y-4">
              <div className="inline-flex flex-col items-center md:items-start">
                <span className="text-[11px] sm:text-xs font-extrabold uppercase tracking-[0.14em] text-[#DC2626] mb-0.5">
                  {showHastaPrefix ? "Hasta" : "Ahorra"}
                </span>

                <div className="flex items-center gap-1.5 sm:gap-2 leading-none">
                  {headlinePromo.discountType === "fixed" && (
                    <span className="text-2xl sm:text-4xl font-black text-[#DC2626] self-start mt-1.5">
                      S/
                    </span>
                  )}
                  <span className="text-6xl sm:text-7xl lg:text-8xl font-black text-[#DC2626] tracking-tighter leading-[0.88] tabular-nums">
                    {formatBigValue(headlinePromo.discountValue)}
                  </span>
                  <div className="flex flex-col items-start justify-center leading-none">
                    {headlinePromo.discountType === "percentage" && (
                      <span className="text-3xl sm:text-4xl lg:text-5xl font-black text-[#DC2626] leading-[0.85]">
                        %
                      </span>
                    )}
                    <span className="text-lg sm:text-2xl font-black text-[#DC2626] tracking-tight mt-0.5">
                      DTO.
                    </span>
                  </div>
                </div>

                {cheapestPromo.originalFromPricePen >
                  cheapestPromo.fromPricePen && (
                  <div className="mt-3 inline-flex items-baseline gap-2 px-3 py-1 rounded-full bg-[#FAF5EB] border border-[#E8DEC8] text-xs sm:text-sm font-bold text-[#174B3D]">
                    <span className="text-stone-500 font-semibold">Desde</span>
                    <span className="line-through text-stone-400 tabular-nums">
                      S/ {formatBigValue(cheapestPromo.originalFromPricePen)}
                    </span>
                    <span className="text-[#DC2626] font-extrabold text-sm sm:text-base tabular-nums">
                      S/ {formatBigValue(cheapestPromo.fromPricePen)}
                    </span>
                  </div>
                )}

                <p className="text-xs sm:text-sm font-medium text-stone-600 mt-2.5 max-w-xs leading-snug">
                  {hasMultiplePromos
                    ? `Descuento automático en nuestros ${visiblePromos.length} formatos. Vista previa gratis y delivery incluido en Lima.`
                    : `${primaryPromo.scopeLabel}. Vista previa gratis y delivery incluido en Lima.`}
                </p>
              </div>

              {/* 1 solo CTA protagonista + enlace secundario discreto */}
              <div className="w-full flex flex-col items-center md:items-start gap-2.5">
                <Link
                  href={primaryPromo.href}
                  className="group w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-full bg-[#DC2626] hover:bg-[#B91C1C] active:scale-[0.98] text-white text-sm font-bold shadow-md transition-all"
                >
                  <span>
                    Probar {primaryPromo.shortTitle} ({primaryPromo.badgeLabel})
                  </span>
                  <ArrowRight className="w-4 h-4 shrink-0 transition-transform group-hover:translate-x-0.5" />
                </Link>

                {hasMultiplePromos ? (
                  <Link
                    href="/products?promo=1"
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-[#174B3D] hover:underline underline-offset-4 decoration-[#c6a26c]"
                  >
                    <span>
                      Ver los {visiblePromos.length} formatos en promoción (
                      {headlinePromo.badgeLabel})
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-[#c6a26c]" />
                  </Link>
                ) : secondaryPromo ? (
                  <Link
                    href={secondaryPromo.href}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-[#174B3D] hover:underline underline-offset-4 decoration-[#c6a26c]"
                  >
                    <span>
                      También en {secondaryPromo.shortTitle} (
                      {secondaryPromo.campaignLabel &&
                      secondaryPromo.campaignLabel.toLowerCase() !==
                        (primaryPromo.campaignLabel || "").toLowerCase()
                        ? `${secondaryPromo.campaignLabel} · ${secondaryPromo.badgeLabel}`
                        : secondaryPromo.badgeLabel}
                      )
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-[#c6a26c]" />
                  </Link>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
