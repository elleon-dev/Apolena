"use client";

import React, { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { X, Sparkles } from "lucide-react";
import { ENABLE_HOLIDAY_THEME } from "@/lib/seasonal-theme";

const DISMISS_STORAGE_KEY = "apolena_holiday_peeker_dismissed_v1";

export default function HolidayGrinchWidget() {
  const [visible, setVisible] = useState(false);
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    if (!ENABLE_HOLIDAY_THEME || typeof window === "undefined") return;
    // Jamás montar ni descargar su PNG de 84 KB en móviles (< 1024px)
    if (!window.matchMedia("(min-width: 1024px)").matches) return;
    try {
      if (sessionStorage.getItem(DISMISS_STORAGE_KEY) === "1") {
        return;
      }
    } catch {
      // Ignorar si sessionStorage no está disponible
    }
    setDismissed(false);
    const timer = setTimeout(() => setVisible(true), 1200);
    return () => clearTimeout(timer);
  }, []);

  if (!ENABLE_HOLIDAY_THEME || dismissed) return null;

  const handleDismiss = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setVisible(false);
    setTimeout(() => setDismissed(true), 250);
    try {
      sessionStorage.setItem(DISMISS_STORAGE_KEY, "1");
    } catch {
      // Ignorar
    }
  };

  return (
    <div
      className={`fixed bottom-0 right-2 sm:right-5 z-40 pointer-events-none transition-all duration-500 ease-out ${
        visible ? "translate-y-0 opacity-100" : "translate-y-12 opacity-0"
      }`}
    >
      <div className="relative pointer-events-auto group flex flex-col items-end">
        {/* Burbuja editorial flotante con CTA sutil */}
        <Link
          href="/products/cuadros-personalizados?step=1"
          className="mb-1 mr-10 sm:mr-12 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#FFFBF2]/95 backdrop-blur-md border border-[#c6a26c]/75 shadow-[0_6px_20px_rgba(23,75,61,0.18)] text-[11px] sm:text-xs font-bold text-[#174B3D] hover:bg-[#174B3D] hover:text-[#FFFBF2] transition-colors whitespace-nowrap"
        >
          <Sparkles className="w-3 h-3 text-[#9B1C24] group-hover:text-[#f0d59c] shrink-0" />
          <span>¿Aún sin regalo? Crea su retrato</span>
        </Link>

        {/* Botón de cierre verde corporativo (estilo Falabella) */}
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Cerrar personaje navideño"
          className="absolute top-7 sm:top-8 right-1 sm:right-1.5 z-20 w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-[#174B3D] hover:bg-[#9B1C24] text-white border-2 border-[#FFFBF2] shadow-md flex items-center justify-center transition-colors cursor-pointer"
        >
          <X className="w-3.5 h-3.5 sm:w-4 sm:h-4 stroke-[2.5]" />
        </button>

        {/* Personaje navideño en alta calidad asomándose desde el borde inferior */}
        <Link
          href="/products/cuadros-personalizados?step=1"
          aria-label="Explorar regalos navideños Apolena"
          className="relative block w-[132px] sm:w-[178px] lg:w-[210px] aspect-[480/357] transition-transform duration-300 ease-out hover:-translate-y-1 focus:outline-none"
        >
          <Image
            src="/banners/grinch-corner.png?v=2"
            alt="Personaje navideño Apolena invitándote a crear el regalo perfecto"
            fill
            sizes="(max-width: 640px) 132px, (max-width: 1024px) 178px, 210px"
            className="object-contain object-bottom drop-shadow-[0_10px_22px_rgba(0,0,0,0.28)] select-none"
          />
        </Link>
      </div>
    </div>
  );
}
