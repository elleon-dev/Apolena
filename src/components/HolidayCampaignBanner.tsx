"use client";

import React from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Gift, Sparkles, Truck, CheckCircle2 } from "lucide-react";
import { ENABLE_HOLIDAY_THEME } from "@/lib/seasonal-theme";

export default function HolidayCampaignBanner() {
  if (!ENABLE_HOLIDAY_THEME) return null;

  return (
    <section
      aria-label="Campaña Especial de Navidad y Año Nuevo Apolena"
      className="cv-auto relative w-full py-8 sm:py-12 bg-[#FFFBF2]"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="relative overflow-hidden rounded-[28px] border border-[#c6a26c]/55 shadow-[0_18px_50px_rgba(23,75,61,0.14)] bg-[#8F1920]">
          {/* Filete dorado interior sutil */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-2 sm:inset-3 rounded-[22px] border border-[#e6c88a]/30 z-20"
          />

          <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
            {/* Panel Editorial Izquierdo (Crimson Profundo + Dorado Champagne) */}
            <div className="lg:col-span-5 relative z-10 flex flex-col justify-center px-6 py-8 sm:px-10 sm:py-12 bg-gradient-to-br from-[#9B1C24] via-[#84161D] to-[#5E1015] text-[#FFFBF2]">
              {/* Halo dorado sutil de fondo */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-20 -left-16 w-64 h-64 rounded-full bg-[#e2c287]/15 blur-3xl"
              />

              <div className="relative space-y-4 sm:space-y-5">
                <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 border border-[#e6c88a]/50 backdrop-blur-xs text-[11px] font-bold tracking-[0.14em] uppercase text-[#f4dcab]">
                  <Gift className="w-3.5 h-3.5 text-[#f4dcab] shrink-0" />
                  <span>Campaña Navidad &amp; Año Nuevo</span>
                </div>

                <h2 className="font-serif text-3xl sm:text-4xl xl:text-[42px] font-bold leading-[1.12] tracking-tight text-[#FFFBF2]">
                  La celebración perfecta{" "}
                  <span className="text-[#f0d59c] italic font-semibold">
                    empieza con su retrato
                  </span>
                </h2>

                <p className="text-sm sm:text-base text-[#FFFBF2]/85 leading-relaxed">
                  Sorprende a quienes más amas con un cuadro en canvas pintado a
                  medida de su engreído. Arte atemporal, listo para colgar y
                  emocionar bajo el árbol.
                </p>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-1 text-xs font-semibold text-[#f4dcab]">
                  <span className="inline-flex items-center gap-1.5">
                    <Truck className="w-3.5 h-3.5 shrink-0" />
                    Delivery incluido
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    Apruebas el diseño antes de imprimir
                  </span>
                </div>

                <div className="pt-2 flex flex-wrap items-center gap-3">
                  <Link
                    href="/products/cuadros-personalizados?step=1"
                    className="group relative overflow-hidden inline-flex items-center justify-center gap-2.5 bg-[#FFFBF2] hover:bg-[#f7edd8] text-[#174B3D] px-7 py-3.5 rounded-full font-bold text-sm sm:text-base shadow-[0_8px_24px_rgba(0,0,0,0.22)] border border-[#e6c88a] transition-all active:scale-95"
                  >
                    <Sparkles className="w-4 h-4 text-[#9B1C24] shrink-0" />
                    <span>Crear regalo navideño</span>
                    <ArrowRight className="w-4 h-4 text-[#174B3D] transition-transform group-hover:translate-x-1" />
                  </Link>
                </div>
              </div>
            </div>

            {/* Panel Fotográfico Derecho (Escena Navideña Apolena con Mascotas) */}
            <div className="lg:col-span-7 relative min-h-[260px] sm:min-h-[360px] lg:min-h-[430px] bg-[#174B3D]">
              <Image
                src="/banners/navidad-apolena-banner.jpg"
                alt="Retrato personalizado de mascota Apolena junto a árbol de Navidad y mascotas felices"
                fill
                sizes="(max-width: 1024px) 100vw, 58vw"
                className="object-cover object-center"
              />
              {/* Difuminado lateral elegante solo en desktop para unir ambos paneles */}
              <div
                aria-hidden="true"
                className="hidden lg:block pointer-events-none absolute inset-y-0 left-0 w-24 bg-gradient-to-r from-[#5E1015]/85 via-[#5E1015]/25 to-transparent"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/45 to-transparent"
              />

              {/* Sello flotante de colección */}
              <div className="absolute bottom-4 right-4 sm:bottom-6 sm:right-6 z-10 inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#174B3D]/90 backdrop-blur-md border border-[#e6c88a]/65 text-[#FFFBF2] shadow-lg text-xs font-bold tracking-wide">
                <Sparkles className="w-3.5 h-3.5 text-[#f0d59c]" />
                <span>Edición Especial · Desde S/ 160.00</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
