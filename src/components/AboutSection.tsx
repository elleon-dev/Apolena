"use client";

import React from "react";
import Link from "next/link";
import Image from "next/image";
import {
  ShieldCheck,
  Truck,
  ArrowRight,
  Palette,
  Frame,
} from "lucide-react";

const PILLARS = [
  {
    icon: Palette,
    title: "Fiel a tu mascota",
    description: "Respetamos sus ojos, pelaje y expresión real.",
  },
  {
    icon: Frame,
    title: "Lienzo listo para colgar",
    description: "Tela canvas 300 DPI tensada a mano en madera.",
  },
  {
    icon: ShieldCheck,
    title: "Pago verificado",
    description: "Tarjetas, Yape al instante o coordinación por WhatsApp.",
  },
  {
    icon: Truck,
    title: "Envíos a todo el Perú",
    description: "Delivery incluido en Lima y envíos a provincia.",
  },
];

export default function AboutSection() {
  return (
    <section
      id="quienes-somos"
      className="w-full py-12 sm:py-16 lg:py-20 bg-[#174B3D] text-white border-b border-[#c6a26c]/30 scroll-mt-20"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 lg:gap-12 items-center">
          {/* Foto realista protagonista de cuadros colgados en sala */}
          <div className="lg:col-span-5">
            <div className="relative rounded-2xl sm:rounded-3xl overflow-hidden shadow-2xl border border-[#c6a26c]/45 bg-[#0F3229] aspect-[16/11] lg:aspect-[4/5] max-w-lg mx-auto">
              <Image
                src="/banners/canvas-living-room.jpg"
                alt="Cuadros en lienzo canvas Apolena montados en una sala moderna"
                fill
                quality={84}
                loading="lazy"
                className="object-cover"
                sizes="(max-width: 1024px) 100vw, 440px"
              />
            </div>
          </div>

          {/* Historia breve (sin repeticiones) + 4 garantías claras */}
          <div className="lg:col-span-7 space-y-5 text-left">
            <div className="space-y-2">
              <span className="inline-block px-3 py-1 rounded-full bg-white/10 border border-[#c6a26c]/40 text-[#e8cf9b] text-[10px] sm:text-xs font-bold tracking-widest uppercase">
                Apolena Studio · Perú
              </span>

              <h2 className="font-serif text-[26px] sm:text-4xl font-extrabold text-white leading-[1.12]">
                Calidad de galería hecha para durar
              </h2>

              <p className="text-white/80 text-[13px] sm:text-base leading-relaxed max-w-xl">
                Convertimos la foto de tu mascota en un cuadro real de lienzo canvas, tensado a mano sobre bastidor de madera.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:gap-3.5">
              {PILLARS.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="p-3 sm:p-4 rounded-xl sm:rounded-2xl bg-[#123B30] border border-[#c6a26c]/25 flex flex-col sm:flex-row items-start gap-2 sm:gap-3"
                  >
                    <div className="w-8 h-8 rounded-lg bg-[#c6a26c]/20 text-[#c6a26c] flex items-center justify-center shrink-0">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="font-bold text-white text-xs sm:text-sm leading-tight">
                        {item.title}
                      </h3>
                      <p className="text-[11px] sm:text-xs text-white/75 leading-snug mt-0.5">
                        {item.description}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="pt-1">
              <Link
                href="/products/cuadros-personalizados?step=1"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-full bg-[#c6a26c] hover:bg-[#b58f56] text-[#174B3D] font-extrabold text-xs sm:text-sm uppercase tracking-wider shadow-md transition-all active:scale-[0.98]"
              >
                <span>Probar GRATIS con su foto</span>
                <ArrowRight className="w-4 h-4 text-[#174B3D]" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
