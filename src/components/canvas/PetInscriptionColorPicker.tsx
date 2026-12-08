"use client";

import React from "react";
import { Check } from "lucide-react";
import {
  PET_INSCRIPTION_COLORS,
  resolvePetInscriptionColor,
  type PetInscriptionColorId,
} from "@/lib/pet-inscription";

interface PetInscriptionColorPickerProps {
  value?: PetInscriptionColorId | string | null;
  onChange: (color: PetInscriptionColorId) => void;
  compact?: boolean;
}

export function PetInscriptionColorPicker({
  value,
  onChange,
  compact = false,
}: PetInscriptionColorPickerProps) {
  const active = resolvePetInscriptionColor(value);

  return (
    <div
      className={`flex items-center justify-between gap-2 ${
        compact ? "pt-1.5" : "pt-2"
      }`}
    >
      <span className="text-[11px] font-semibold text-stone-600">
        Color del nombre:{" "}
        <strong className="text-stone-900">{active.label}</strong>
      </span>

      <div
        role="group"
        aria-label="Color del nombre en el cuadro"
        className="flex items-center gap-1.5"
      >
        {PET_INSCRIPTION_COLORS.map((preset) => {
          const isSelected = active.id === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => onChange(preset.id)}
              aria-label={`Color ${preset.label}`}
              aria-pressed={isSelected}
              title={preset.label}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-semibold transition-all cursor-pointer ${
                isSelected
                  ? "border-[#174B3D] bg-[#174B3D]/8 text-[#174B3D] ring-1 ring-[#174B3D]/25"
                  : "border-cream-300 bg-white hover:border-stone-400 text-stone-700"
              }`}
            >
              <span
                className="w-3.5 h-3.5 rounded-full border flex items-center justify-center shrink-0 shadow-2xs"
                style={{
                  backgroundColor: preset.swatchHex,
                  borderColor: preset.swatchBorderHex,
                }}
              >
                {isSelected && (
                  <Check
                    className={`w-2.5 h-2.5 stroke-[3] ${
                      preset.id === "dark" || preset.id === "green"
                        ? "text-white"
                        : "text-[#174B3D]"
                    }`}
                  />
                )}
              </span>
              {!compact && <span>{preset.label}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}
