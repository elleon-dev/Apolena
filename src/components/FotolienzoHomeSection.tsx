"use client";

import React, { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  Frame,
  Image as ImageIcon,
  Maximize2,
  PenTool,
  Sparkles,
  Truck,
} from "lucide-react";

const FINISH_PREVIEWS = [
  {
    id: "bastidor-3d",
    label: "Canvas Estilo 3D",
    swatch: "bg-[#D9C7AE]",
    imageUrl: "/images/fotolienzo/bastidor-3d.jpg",
    alt: "Fotolienzo personalizado de mascota en bastidor 3D sobre pared cálida",
  },
  {
    id: "marco-gold",
    label: "Marco Gold",
    swatch: "bg-[#C8A559]",
    imageUrl: "/images/fotolienzo/marco-gold.jpg",
    alt: "Fotolienzo personalizado en marco dorado cepillado de galería",
  },
  {
    id: "marco-natural",
    label: "Marco Natural",
    swatch: "bg-[#C7A072]",
    imageUrl: "/images/fotolienzo/marco-natural.jpg",
    alt: "Fotolienzo personalizado en marco madera natural",
  },
  {
    id: "marco-negro",
    label: "Marco Negro",
    swatch: "bg-[#1C1917]",
    imageUrl: "/images/fotolienzo/marco-negro.jpg",
    alt: "Fotolienzo personalizado en marco negro minimalista",
  },
] as const;

const HIGHLIGHTS = [
  {
    icon: Maximize2,
    title: "Orientación automática",
    description:
      "Se adapta a tu foto vertical, horizontal o cuadrada respetando su encuadre original.",
  },
  {
    icon: Sparkles,
    title: "Impresión Fine Art 300 DPI",
    description:
      "Lienzo 100% algodón tensado en bastidor de madera, listo para colgar.",
  },
  {
    icon: Frame,
    title: "Bastidor 3D o marcos de galería",
    description:
      "Elige entre acabado sin marco o molduras Gold, Natural, Negro y Blanco.",
  },
  {
    icon: PenTool,
    title: "Nombre opcional sin costo",
    description:
      "Si deseas, añade el nombre de tu mascota en tipografía pincel blanca.",
  },
];

export default function FotolienzoHomeSection() {
  const [activeIndex, setActiveIndex] = useState(0);
  const currentPreview = FINISH_PREVIEWS[activeIndex];

  return (
    <section
      id="fotolienzo"
      className="relative py-16 sm:py-24 bg-[#FAF5EB] text-[#141414] border-y border-[#E8DEC8]/70 overflow-hidden scroll-mt-24"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
          {/* Columna Izquierda: Fotografía fiel de ejemplo */}
          <div className="lg:col-span-5 space-y-4">
            <div className="relative rounded-3xl overflow-hidden bg-white border border-[#E8DEC8] shadow-xl">
              <div className="relative aspect-[4/5] w-full overflow-hidden bg-[#EFE6D5]">
                <Image
                  key={currentPreview.id}
                  src={currentPreview.imageUrl}
                  alt={currentPreview.alt}
                  fill
                  unoptimized
                  sizes="(min-width: 1024px) 460px, 100vw"
                  className="object-cover object-center transition-opacity duration-300"
                />
                <div className="absolute bottom-3.5 left-3.5 right-3.5 flex items-center justify-between gap-2 pointer-events-none">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/95 backdrop-blur-sm border border-[#E8DEC8] shadow-sm text-[11px] font-bold text-[#174B3D]">
                    <span
                      className={`w-2.5 h-2.5 rounded-full ${currentPreview.swatch} ring-1 ring-black/10`}
                    />
                    <span>{currentPreview.label}</span>
                  </span>
                  <span className="inline-flex items-center px-3 py-1.5 rounded-full bg-[#174B3D]/90 backdrop-blur-sm text-[11px] font-semibold text-[#FFFBF2] shadow-sm">
                    Lienzo 300 DPI
                  </span>
                </div>
              </div>
            </div>

            {/* Selector sutil de acabados reales */}
            <div className="flex flex-wrap items-center justify-center lg:justify-start gap-2">
              {FINISH_PREVIEWS.map((item, idx) => {
                const isSelected = idx === activeIndex;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveIndex(idx)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer border ${
                      isSelected
                        ? "bg-[#174B3D] text-white border-[#174B3D] shadow-xs"
                        : "bg-white text-stone-700 border-[#E8DEC8] hover:border-[#c6a26c]"
                    }`}
                  >
                    <span
                      className={`w-2.5 h-2.5 rounded-full ${item.swatch} ring-1 ring-black/15`}
                    />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Columna Derecha: Texto, beneficios y CTA */}
          <div className="lg:col-span-7 space-y-6">
            <div className="space-y-3">
              <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-[#174B3D]/8 border border-[#c6a26c]/45 text-[#174B3D] text-xs font-bold tracking-wider uppercase">
                <ImageIcon className="w-3.5 h-3.5 text-[#c6a26c]" />
                <span>Fotolienzo Personalizado · Tu Foto Real</span>
              </div>

              <h2 className="font-serif text-3xl sm:text-4xl lg:text-5xl font-bold text-[#174B3D] tracking-tight leading-[1.12]">
                Tu foto favorita{" "}
                <span className="text-[#94713F]">hecha Fotolienzo</span>
              </h2>

              <p className="text-stone-600 text-sm sm:text-base leading-relaxed max-w-2xl">
                ¿Ya tienes esa fotografía perfecta de tu mascota? Imprímela tal
                cual, conservando tu foto original intacta en lienzo de algodón de calidad galería.
                Solo sube tu foto, elige la medida y el marco que mejor combine
                con tu espacio.
              </p>
            </div>

            {/* Grilla de beneficios clave */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {HIGHLIGHTS.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="p-4 rounded-2xl bg-white border border-[#E8DEC8]/90 shadow-xs space-y-1.5"
                  >
                    <div className="flex items-center gap-2 text-[#174B3D]">
                      <span className="w-7 h-7 rounded-lg bg-[#174B3D]/8 flex items-center justify-center shrink-0">
                        <Icon className="w-3.5 h-3.5 text-[#94713F]" />
                      </span>
                      <h3 className="text-xs sm:text-sm font-bold text-[#174B3D]">
                        {item.title}
                      </h3>
                    </div>
                    <p className="text-xs text-stone-600 leading-relaxed">
                      {item.description}
                    </p>
                  </div>
                );
              })}
            </div>

            {/* CTA principal + nota de despacho */}
            <div className="flex flex-col sm:flex-row sm:items-center gap-4 pt-1">
              <Link
                href="/products/fotolienzo"
                className="inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-full bg-[#174B3D] hover:bg-[#11392E] text-white text-sm font-bold shadow-md hover:shadow-lg transition-all group"
              >
                <span>Subir mi foto y crear Fotolienzo</span>
                <ArrowRight className="w-4 h-4 text-[#c6a26c] transition-transform group-hover:translate-x-1" />
              </Link>

              <div className="inline-flex items-center gap-2 text-xs text-stone-600 font-medium">
                <Truck className="w-4 h-4 text-[#94713F] shrink-0" />
                <span>Envío incluido · Entrega 3 a 5 días hábiles en Lima</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
