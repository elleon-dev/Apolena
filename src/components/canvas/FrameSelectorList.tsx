"use client";

import React from "react";
import { CheckCircle2, Palette, ZoomIn } from "lucide-react";
import type { FrameOption } from "@/lib/print-export";

interface FrameSelectorListProps {
  frames: FrameOption[];
  selectedFrame: FrameOption;
  onSelect: (frame: FrameOption) => void;
  onPreviewFrame: (frame: FrameOption) => void;
}

export function FrameSelectorList({
  frames,
  selectedFrame,
  onSelect,
  onPreviewFrame,
}: FrameSelectorListProps) {
  const availableFrames = frames.filter((frame) => frame.isAvailable !== false);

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
              {/* Miniatura del Marco con acceso directo al Preview ampliado */}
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

              {/* Información Completa del Marco */}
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

      <div className="p-3 rounded-2xl border border-cream-200 bg-cream-50/60 space-y-1.5 text-xs">
        <p className="flex items-center gap-2 text-[11px] font-medium text-stone-700">
          <span className="w-1.5 h-1.5 rounded-full bg-[#174B3D] shrink-0" />
          <span>
            Los cuadros son elaborados en lienzo de tela canvas de alta
            resistencia con acabado de galería.
          </span>
        </p>
        <p className="flex items-center gap-2 text-[11px] font-medium text-stone-700">
          <span className="w-1.5 h-1.5 rounded-full bg-[#174B3D] shrink-0" />
          <span>Canvas montado a mano · Acabados cuidados al detalle</span>
        </p>
      </div>
    </div>
  );
}
