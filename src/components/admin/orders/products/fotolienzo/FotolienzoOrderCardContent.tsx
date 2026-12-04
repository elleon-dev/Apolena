"use client";

import React from "react";
import { ORIENTATION_LABELS, type OrderCardContentProps } from "../../types";

/**
 * Bloque de resumen específico de "Fotolienzo" dentro de la tarjeta de orden.
 */
export function FotolienzoOrderCardContent({ item }: OrderCardContentProps) {
  const custom = item?.customizations as Record<string, unknown> | undefined;
  const sizeLabel = (custom?.size_label as string) || "Fotolienzo HD";
  const frameName = custom?.frame_name as string | undefined;
  const rawOrientation = custom?.orientation as string | undefined;
  const orientationLabel = rawOrientation
    ? ORIENTATION_LABELS[rawOrientation] || rawOrientation
    : undefined;

  return (
    <div className="space-y-0.5 min-w-0">
      <span className="text-[10px] uppercase tracking-wider text-stone-400 font-semibold block">
        Fotolienzo / Medida
      </span>
      <p className="font-semibold text-stone-800 truncate" title={sizeLabel}>
        {sizeLabel}
      </p>
      {(orientationLabel || frameName) && (
        <p className="text-[10px] text-stone-500 truncate">
          {[orientationLabel, frameName].filter(Boolean).join(" · ")}
        </p>
      )}
    </div>
  );
}
