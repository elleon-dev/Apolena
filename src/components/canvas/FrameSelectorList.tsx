"use client";

import React from "react";
import { CheckCircle2, Frame, Palette, ZoomIn } from "lucide-react";
import type { FrameOption } from "@/lib/print-export";

interface FrameSelectorListProps {
  frames: FrameOption[];
  selectedFrame: FrameOption;
  onSelect: (frame: FrameOption) => void;
  onPreviewFrame: (frame: FrameOption) => void;
  variant?: "cards" | "detailed";
}

function getShortFrameName(frame: FrameOption): string {
  const n = frame.name.toLowerCase();
  if (n.includes("canvas") || n.includes("bastidor") || n.includes("3d")) {
    return "Canvas 3D";
  }
  if (n.includes("negro")) return "Negro";
  if (n.includes("blanco")) return "Blanco";
  if (n.includes("gold") || n.includes("dorado") || n.includes("oro")) {
    return "Gold";
  }
  if (n.includes("natural") || n.includes("madera")) return "Natural";
  return frame.name;
}

export function FrameSelectorList({
  frames,
  selectedFrame,
  onSelect,
  onPreviewFrame,
  variant = "cards",
}: FrameSelectorListProps) {
  const availableFrames = frames.filter((frame) => frame.isAvailable !== false);

  if (variant === "detailed") {
    return (
      <div className="pt-4 border-t border-cream-200 space-y-3">
        <div>
          <h4 className="font-serif text-sm font-bold text-stone-900 flex items-center gap-1.5">
            <Palette className="w-4 h-4 text-[#c6a26c]" />
            <span>Presentación y Marco del Cuadro</span>
          </h4>
          <p className="text-[11px] text-stone-500">
            Elige entre lienzo en bastidor estilo 3D o marco con moldura listo
            para colgar.
          </p>
        </div>

        <div className="space-y-2.5">
          {availableFrames.map((frame) => {
            const isFrameSelected = selectedFrame.id === frame.id;
            const allFrameImages =
              Array.isArray(frame.images) && frame.images.length > 0
                ? frame.images.filter(Boolean)
                : frame.imageUrl
                  ? [frame.imageUrl]
                  : [];
            const frameImg = allFrameImages[0] || null;

            return (
              <div
                key={frame.id}
                role="button"
                tabIndex={0}
                onClick={() => onSelect(frame)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelect(frame);
                  }
                }}
                className={`p-3 rounded-2xl border text-left transition-all flex items-center gap-3.5 cursor-pointer group ${
                  isFrameSelected
                    ? "border-[#174B3D] bg-[#174B3D]/5 ring-1 ring-[#174B3D]/25 shadow-xs"
                    : "border-cream-200 bg-cream-50/50 hover:border-stone-300 hover:bg-white"
                }`}
              >
                {frameImg && (
                  <button
                    type="button"
                    title={`Ver detalle de ${frame.name}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onPreviewFrame(frame);
                    }}
                    className="relative w-16 h-16 sm:w-24 sm:h-20 rounded-xl overflow-hidden border border-cream-200 bg-cream-100 shrink-0 cursor-zoom-in group/thumb"
                  >
                    <img
                      src={frameImg}
                      alt={frame.name}
                      className="w-full h-full object-cover transition-transform duration-300 group-hover/thumb:scale-105"
                    />
                    <span className="absolute bottom-1 right-1 w-5 h-5 sm:w-6 sm:h-6 rounded-lg bg-stone-900/75 text-white flex items-center justify-center shadow-xs backdrop-blur-xs group-hover/thumb:bg-[#174B3D] transition-colors">
                      <ZoomIn className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                    </span>
                    {allFrameImages.length > 1 && (
                      <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded-md bg-stone-900/75 text-white text-[9px] font-bold backdrop-blur-xs">
                        +{allFrameImages.length}
                      </span>
                    )}
                  </button>
                )}

                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-3.5 h-3.5 rounded-full border border-stone-300 shrink-0 shadow-2xs"
                        style={{ backgroundColor: frame.colorHex }}
                      />
                      <span className="text-xs sm:text-[13px] font-bold text-stone-900 leading-snug">
                        {frame.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span
                        className={`text-[11px] font-bold px-2 py-0.5 rounded-full border whitespace-nowrap ${
                          frame.priceModifierPen === 0
                            ? "bg-sage-50 text-[#174B3D] border-sage-200"
                            : "bg-white text-[#174B3D] border-[#c6a26c]/40"
                        }`}
                      >
                        {frame.priceModifierPen === 0
                          ? "Incluido"
                          : `+ S/ ${frame.priceModifierPen.toFixed(2)}`}
                      </span>
                      {isFrameSelected && (
                        <CheckCircle2 className="w-4 h-4 text-[#174B3D] shrink-0" />
                      )}
                    </div>
                  </div>

                  <p className="text-[11px] text-stone-600 leading-relaxed">
                    {frame.description}
                  </p>

                  {frameImg && (
                    <div className="pt-0.5">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onPreviewFrame(frame);
                        }}
                        className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#174B3D] hover:text-[#c6a26c] transition-colors cursor-pointer"
                      >
                        <ZoomIn className="w-3 h-3" />
                        <span>
                          Ver foto
                          {allFrameImages.length > 1
                            ? `s (${allFrameImages.length})`
                            : ""}{" "}
                          en detalle
                        </span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-2xl border border-cream-200 p-5 shadow-soft space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-bold text-stone-900 truncate">
          2. Marco{" "}
          <span className="font-normal text-stone-500">
            · {getShortFrameName(selectedFrame)}
          </span>
        </p>
        <button
          type="button"
          onClick={() => onPreviewFrame(selectedFrame)}
          className="text-xs font-semibold text-[#174B3D] underline underline-offset-2 hover:text-[#123B30] shrink-0 cursor-pointer"
        >
          Ver detalles
        </button>
      </div>

      <div className="flex flex-wrap justify-center gap-2.5">
        {availableFrames.map((frame) => {
          const isSelected = selectedFrame.id === frame.id;
          const allFrameImages =
            Array.isArray(frame.images) && frame.images.length > 0
              ? frame.images.filter(Boolean)
              : frame.imageUrl
                ? [frame.imageUrl]
                : [];
          const frameImg = allFrameImages[0] || null;
          const isCanvas3D = frame.priceModifierPen === 0;
          const shortName = getShortFrameName(frame);
          const isPopularFrame =
            frame.id === "frame-minimalist-black" ||
            shortName.toLowerCase() === "negro";

          return (
            <div
              key={frame.id}
              role="button"
              tabIndex={0}
              onClick={() => onSelect(frame)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelect(frame);
                }
              }}
              className={`w-[calc(33.333%-7px)] group flex flex-col items-center rounded-xl p-1.5 pb-2.5 text-center transition-all cursor-pointer ${
                isSelected
                  ? "border-2 border-[#174B3D] bg-[#174B3D]/[0.04] shadow-2xs"
                  : "border border-cream-200 bg-white hover:border-stone-300"
              }`}
            >
              <div className="relative w-full aspect-square rounded-lg overflow-hidden bg-cream-100">
                {frameImg ? (
                  <img
                    src={frameImg}
                    alt={frame.name}
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                ) : (
                  <span
                    className="w-full h-full flex items-center justify-center"
                    style={{ backgroundColor: frame.colorHex || "#174B3D" }}
                  >
                    <Frame className="w-6 h-6 text-white/80" />
                  </span>
                )}

                <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded-full bg-white/95 text-[#174B3D] text-[10px] font-extrabold shadow-xs leading-none">
                  {isCanvas3D
                    ? "Incluido"
                    : `+S/ ${frame.priceModifierPen.toFixed(0)}`}
                </span>

                {isPopularFrame && (
                  <span className="absolute bottom-1.5 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-full bg-[#174B3D] text-white text-[8px] font-extrabold uppercase tracking-wider whitespace-nowrap shadow-xs">
                    Más pedido
                  </span>
                )}

                {frameImg && (
                  <button
                    type="button"
                    title={`Ampliar fotos de ${frame.name}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onPreviewFrame(frame);
                    }}
                    className="absolute top-1.5 left-1.5 w-6 h-6 rounded-full bg-stone-900/70 hover:bg-[#174B3D] text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-zoom-in"
                  >
                    <ZoomIn className="w-3 h-3" />
                  </button>
                )}
              </div>

              <p
                className={`text-xs font-bold leading-tight mt-2 ${
                  isSelected ? "text-[#174B3D]" : "text-stone-900"
                }`}
              >
                {shortName}
              </p>
              <p className="text-[10px] text-stone-500 leading-tight mt-0.5">
                {isCanvas3D ? "Sin marco · 3D" : "Marco madera"}
              </p>
            </div>
          );
        })}
      </div>

      <p className="text-[11px] text-stone-500 leading-snug pt-0.5">
        Impresión HD en lienzo canvas 300 DPI. Llega tensado y listo para colgar.
      </p>
    </div>
  );
}
