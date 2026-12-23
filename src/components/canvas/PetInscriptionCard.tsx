"use client";

import React from "react";
import { Check, PenTool, X } from "lucide-react";
import {
  PET_INSCRIPTION_COLORS,
  resolvePetInscriptionColor,
  type PetInscriptionColorId,
} from "@/lib/pet-inscription";

export interface PetInscriptionCardProps {
  enabled: boolean;
  name: string;
  color?: PetInscriptionColorId | string | null;
  onToggle: (enabled: boolean) => void;
  onChangeName: (value: string) => void;
  onChangeColor: (color: PetInscriptionColorId) => void;
  maxLength?: number;
  placeholder?: string;
}

/**
 * Componente genérico y minimalista para grabar el nombre de la mascota en el lienzo.
 * Compartido entre Estilos Personalizados, Fotolienzo y futuros productos de pared.
 * Escribir activa automáticamente la inscripción; borrar o tocar × la desactiva.
 */
export function PetInscriptionCard({
  enabled,
  name,
  color = "white",
  onToggle,
  onChangeName,
  onChangeColor,
  maxLength = 24,
  placeholder = "Escribe su nombre aquí (opcional)...",
}: PetInscriptionCardProps) {
  const trimmed = name.trim();
  const isActive = enabled && trimmed.length > 0;
  const activeColor = resolvePetInscriptionColor(color);

  const handleInputChange = (val: string) => {
    onChangeName(val);
    const hasText = val.trim().length > 0;
    if (hasText && !enabled) {
      onToggle(true);
    } else if (!hasText && enabled) {
      onToggle(false);
    }
  };

  const handleClear = () => {
    onChangeName("");
    onToggle(false);
  };

  return (
    <div className="bg-white border border-cream-200 rounded-3xl p-4 sm:p-5 shadow-soft space-y-2.5">
      {/* Encabezado compacto alineado al flujo 1. Medida · 2. Marco · 3. Nombre */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-7 h-7 rounded-lg bg-[#FAF5EB] border border-[#E8DEC8] text-[#94713F] flex items-center justify-center shrink-0">
            <PenTool className="w-3.5 h-3.5" />
          </span>
          <span className="text-sm font-bold text-stone-900 truncate">
            3. Nombre en el lienzo
          </span>
          <span className="text-[11px] font-medium text-stone-400">
            Opcional
          </span>
        </div>

        <span
          className={`shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-full border ${
            isActive
              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
              : "bg-cream-50 text-stone-500 border-cream-200"
          }`}
        >
          {isActive ? "Incluido ✓" : "Gratis"}
        </span>
      </div>

      {/* Input directo a ancho completo sin clics extra */}
      <div className="relative">
        <input
          type="text"
          value={name}
          onChange={(e) => handleInputChange(e.target.value)}
          placeholder={placeholder}
          maxLength={maxLength}
          aria-label="Nombre de tu mascota en el lienzo"
          className={`w-full px-3.5 py-2.5 pr-9 rounded-xl text-xs font-medium text-stone-900 placeholder:text-stone-400 border transition-colors focus:outline-none ${
            isActive
              ? "bg-[#FAF6EE]/60 border-[#174B3D] focus:ring-1 focus:ring-[#174B3D]/25"
              : "bg-cream-50/70 border-cream-200 focus:bg-white focus:border-[#174B3D]"
          }`}
        />
        {name.length > 0 && (
          <button
            type="button"
            onClick={handleClear}
            aria-label="Quitar nombre del lienzo"
            title="Quitar nombre"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-stone-200/80 hover:bg-stone-300 text-stone-600 flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-3 h-3" />
          </button>
        )}
      </div>

      {/* Selector de 4 colores integrado (solo visible cuando hay nombre escrito) */}
      {isActive && (
        <div className="pt-2 border-t border-cream-100 flex flex-wrap items-center justify-between gap-2 animate-in fade-in duration-150">
          <span className="text-[11px] font-medium text-stone-500">
            Color:{" "}
            <strong className="text-stone-800">{activeColor.label}</strong>
          </span>

          <div
            role="group"
            aria-label="Color del nombre en el cuadro"
            className="flex items-center gap-1.5"
          >
            {PET_INSCRIPTION_COLORS.map((preset) => {
              const isSelected = activeColor.id === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onChangeColor(preset.id)}
                  aria-label={`Color ${preset.label}`}
                  aria-pressed={isSelected}
                  title={preset.label}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-semibold transition-all cursor-pointer ${
                    isSelected
                      ? "border-[#174B3D] bg-[#174B3D]/8 text-[#174B3D] ring-1 ring-[#174B3D]/20"
                      : "border-cream-200 bg-white hover:border-stone-300 text-stone-700"
                  }`}
                >
                  <span
                    className="w-3 h-3 rounded-full border flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: preset.swatchHex,
                      borderColor: preset.swatchBorderHex,
                    }}
                  >
                    {isSelected && (
                      <Check
                        className={`w-2 h-2 stroke-[3.2] ${
                          preset.id === "dark" || preset.id === "green"
                            ? "text-white"
                            : "text-[#174B3D]"
                        }`}
                      />
                    )}
                  </span>
                  <span>{preset.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
