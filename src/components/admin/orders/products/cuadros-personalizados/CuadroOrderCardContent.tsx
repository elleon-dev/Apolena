"use client";

import React from "react";
import type { OrderCardContentProps } from "../../types";

/**
 * Bloque de resumen específico de "Cuadros Personalizados" dentro de la tarjeta de orden.
 */
export function CuadroOrderCardContent({ item }: OrderCardContentProps) {
  const themeName = item?.customizations?.theme_name;
  const sizeLabel = item?.customizations?.size_label || "Retrato Artístico";
  const frameName = item?.customizations?.frame_name;

  return (
    <div className="space-y-0.5 min-w-0">
      <span className="text-[10px] uppercase tracking-wider text-stone-400 font-semibold block">
        Retrato / Medida
      </span>
      <p className="font-semibold text-stone-800 truncate" title={sizeLabel}>
        {sizeLabel}
      </p>
      {(themeName || frameName) && (
        <p className="text-[10px] text-stone-500 truncate">
          {[themeName, frameName].filter(Boolean).join(" · ")}
        </p>
      )}
    </div>
  );
}
