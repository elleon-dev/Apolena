"use client";

import React from "react";
import { PenTool, Sparkles, X } from "lucide-react";
import {
  MAX_DEDICATION_QUOTE_LENGTH,
  PENCIL_DEDICATION_PRESETS,
} from "@/lib/pencil-portrait";

interface PencilDedicationCardProps {
  petName: string;
  onChangePetName: (value: string) => void;
  dedicationQuote: string;
  onChangeDedicationQuote: (value: string) => void;
  stepNumber?: number;
}

/**
 * Tarjeta minimalista de Nombre + Dedicatoria opcional para Retrato a Lápiz.
 * Se imprime en tinta negra nítida a 300 DPI centrada debajo del dibujo.
 */
export function PencilDedicationCard({
  petName,
  onChangePetName,
  dedicationQuote,
  onChangeDedicationQuote,
  stepNumber = 3,
}: PencilDedicationCardProps) {
  return (
    <div className="bg-white border border-[#E8DEC8] rounded-3xl p-4 sm:p-5 shadow-2xs space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="w-6 h-6 rounded-full bg-[#174B3D]/10 text-[#174B3D] text-xs font-extrabold flex items-center justify-center shrink-0">
            {stepNumber}
          </span>
          <h3 className="text-sm font-bold text-stone-900">
            Nombre y dedicatoria
          </h3>
        </div>
        <span className="text-[10.5px] font-semibold text-stone-500 px-2 py-0.5 rounded-full bg-[#FAF5EB] border border-[#E8DEC8]">
          Opcional · Gratis
        </span>
      </div>

      {/* Campo Nombre */}
      <div className="space-y-1">
        <div className="flex items-center justify-between">
          <label
            htmlFor="pencil-pet-name"
            className="text-[11px] font-semibold text-stone-600 flex items-center gap-1"
          >
            <PenTool className="w-3 h-3 text-[#174B3D]" />
            <span>Nombre de tu mascota</span>
          </label>
          <span className="text-[10px] text-stone-400 tabular-nums">
            {petName.length}/24
          </span>
        </div>
        <div className="relative">
          <input
            id="pencil-pet-name"
            type="text"
            maxLength={24}
            value={petName}
            onChange={(e) => onChangePetName(e.target.value)}
            placeholder="Ej. Morita, Thiago, Luna..."
            className="w-full px-3.5 py-2.5 pr-8 rounded-xl bg-[#FAF8F4] border border-[#E8DEC8] focus:border-[#174B3D] focus:bg-white focus:outline-none text-sm font-medium text-stone-900 placeholder:text-stone-400 transition-colors"
          />
          {petName && (
            <button
              type="button"
              onClick={() => onChangePetName("")}
              aria-label="Borrar nombre"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full text-stone-400 hover:text-stone-700 flex items-center justify-center cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Campo Dedicatoria */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <label
            htmlFor="pencil-dedication-quote"
            className="text-[11px] font-semibold text-stone-600"
          >
            Frase o dedicatoria debajo del nombre
          </label>
          <span className="text-[10px] text-stone-400 tabular-nums">
            {dedicationQuote.length}/{MAX_DEDICATION_QUOTE_LENGTH}
          </span>
        </div>
        <div className="relative">
          <textarea
            id="pencil-dedication-quote"
            rows={2}
            maxLength={MAX_DEDICATION_QUOTE_LENGTH}
            value={dedicationQuote}
            onChange={(e) => onChangeDedicationQuote(e.target.value)}
            placeholder="Ej. “Gracias por tantos años de amor, siempre estarás en nuestro corazón”"
            className="w-full px-3.5 py-2 pr-8 rounded-xl bg-[#FAF8F4] border border-[#E8DEC8] focus:border-[#174B3D] focus:bg-white focus:outline-none text-xs leading-relaxed text-stone-800 placeholder:text-stone-400 resize-none transition-colors"
          />
          {dedicationQuote && (
            <button
              type="button"
              onClick={() => onChangeDedicationQuote("")}
              aria-label="Borrar dedicatoria"
              className="absolute right-2.5 top-2.5 w-5 h-5 rounded-full text-stone-400 hover:text-stone-700 flex items-center justify-center cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Frases sugeridas de 1 clic */}
        <div className="space-y-1 pt-0.5">
          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-stone-500">
            <Sparkles className="w-3 h-3 text-[#c6a26c]" />
            <span>Frases listas (1 clic):</span>
          </span>
          <div className="flex flex-wrap gap-1.5">
            {PENCIL_DEDICATION_PRESETS.map((preset) => {
              const isSelected = dedicationQuote.trim() === preset.quote;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() =>
                    onChangeDedicationQuote(isSelected ? "" : preset.quote)
                  }
                  className={`px-2.5 py-1 rounded-full text-[10.5px] font-semibold border transition-all cursor-pointer ${
                    isSelected
                      ? "bg-[#174B3D] text-white border-[#174B3D]"
                      : "bg-[#FAF5EB] text-stone-700 border-[#E8DEC8] hover:border-[#174B3D]/50"
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
