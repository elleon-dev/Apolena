"use client";

import React, { useState } from "react";
import { Frame, Home, Maximize2, RefreshCw, X } from "lucide-react";
import type { FrameOption, PrintPreset } from "@/lib/print-export";
import {
  type CanvasOrientation,
  formatOrientedDimensions,
  getRoomFrameCoordsForSize,
  getVisualFramePresentation,
} from "@/lib/canvas-visuals";

interface CanvasStagePreviewProps {
  imageUrl: string;
  alt: string;
  orientation: CanvasOrientation;
  selectedSize: PrintPreset;
  allSizes: PrintPreset[];
  onSelectSize: (preset: PrintPreset) => void;
  selectedFrame: FrameOption;
  petInscription?: { enabled: boolean; petName: string };
  onChangePhoto?: () => void;
}

export function CanvasStagePreview({
  imageUrl,
  alt,
  orientation,
  selectedSize,
  allSizes,
  onSelectSize,
  selectedFrame,
  petInscription,
  onChangePhoto,
}: CanvasStagePreviewProps) {
  const [viewMode, setViewMode] = useState<"canvas" | "room">("canvas");
  const [isZoomOpen, setIsZoomOpen] = useState(false);

  const frameVisual = getVisualFramePresentation(selectedFrame);
  const oriented = formatOrientedDimensions(selectedSize, orientation);
  const roomCoords = getRoomFrameCoordsForSize(selectedSize, orientation);
  const showPetName = Boolean(
    petInscription?.enabled && petInscription.petName.trim(),
  );

  // Proporción física exacta de la medida elegida adaptada automáticamente a la orientación de la foto
  const stageAspectStyle: React.CSSProperties = {
    aspectRatio:
      orientation === "square"
        ? "1 / 1"
        : `${oriented.widthCm} / ${oriented.heightCm}`,
  };

  return (
    <>
      <div className="bg-white border border-cream-200 rounded-3xl p-4 sm:p-6 shadow-soft space-y-4">
        {/* Barra Superior de Modos + Acciones */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center p-1 rounded-full bg-cream-100 border border-cream-200">
            <button
              type="button"
              onClick={() => setViewMode("canvas")}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer ${
                viewMode === "canvas"
                  ? "bg-[#174B3D] text-white shadow-xs"
                  : "text-stone-600 hover:text-stone-900"
              }`}
            >
              <Frame className="w-3.5 h-3.5" />
              <span>Vista Cuadro</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode("room")}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer ${
                viewMode === "room"
                  ? "bg-[#174B3D] text-white shadow-xs"
                  : "text-stone-600 hover:text-stone-900"
              }`}
            >
              <Home className="w-3.5 h-3.5" />
              <span>Vista en Sala</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsZoomOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-cream-50 hover:bg-cream-100 border border-cream-200 text-xs font-semibold text-stone-700 transition-colors cursor-pointer"
            >
              <Maximize2 className="w-3.5 h-3.5 text-[#174B3D]" />
              <span>Ampliar</span>
            </button>
            {onChangePhoto && (
              <button
                type="button"
                onClick={onChangePhoto}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white hover:bg-[#FAF0E4] border border-[#D9C7AE] text-xs font-semibold text-[#174B3D] transition-colors cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5 text-[#94713F]" />
                <span>Cambiar foto</span>
              </button>
            )}
          </div>
        </div>

        {/* Escenario Principal */}
        {viewMode === "canvas" ? (
          <div className="relative rounded-2xl bg-cream-100 border border-cream-200 p-5 sm:p-8 flex items-center justify-center min-h-[340px] sm:min-h-[480px] overflow-hidden select-none">
            {/* Simulación visual limpia del lienzo acomodado exactamente a la medida y orientación automática */}
            <div
              onClick={() => setIsZoomOpen(true)}
              style={{
                ...frameVisual.outerStyle,
                ...stageAspectStyle,
              }}
              className={`relative transition-all duration-300 cursor-zoom-in select-none ${
                orientation === "landscape"
                  ? "w-full max-w-[520px]"
                  : orientation === "square"
                    ? "w-full max-w-[400px]"
                    : "w-full max-w-[360px]"
              }`}
            >
              {/* Uniones de inglete (45°) exactas al grosor de la moldura (11px) */}
              {frameVisual.isFramed && (
                <>
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute top-0 left-0 w-[11px] h-[11px] z-20"
                    style={{
                      background: `linear-gradient(45deg, transparent 47%, ${frameVisual.cornerColor} 49%, ${frameVisual.cornerColor} 51%, transparent 53%)`,
                    }}
                  />
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute top-0 right-0 w-[11px] h-[11px] z-20"
                    style={{
                      background: `linear-gradient(135deg, transparent 47%, ${frameVisual.cornerColor} 49%, ${frameVisual.cornerColor} 51%, transparent 53%)`,
                    }}
                  />
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute bottom-0 left-0 w-[11px] h-[11px] z-20"
                    style={{
                      background: `linear-gradient(135deg, transparent 47%, ${frameVisual.cornerColor} 49%, ${frameVisual.cornerColor} 51%, transparent 53%)`,
                    }}
                  />
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute bottom-0 right-0 w-[11px] h-[11px] z-20"
                    style={{
                      background: `linear-gradient(45deg, transparent 47%, ${frameVisual.cornerColor} 49%, ${frameVisual.cornerColor} 51%, transparent 53%)`,
                    }}
                  />
                </>
              )}

              <div
                style={frameVisual.innerStyle}
                className="relative w-full h-full overflow-hidden bg-stone-900 transition-all duration-300"
              >
                <img
                  src={imageUrl}
                  alt={alt}
                  className="block w-full h-full object-cover select-none"
                />

                {/* Textura sutil de borde 3D si no lleva marco externo */}
                {!frameVisual.isFramed && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 ring-1 ring-inset ring-white/25"
                  />
                )}

                {/* Inscripción opcional del nombre de la mascota (tipografía oficial .font-brush Kaushan Script) */}
                {showPetName && (
                  <div className="pointer-events-none select-none absolute bottom-10 right-8 sm:bottom-14 sm:right-11 z-20 max-w-[75%] sm:max-w-[70%] text-right transform -rotate-[6deg] sm:-rotate-[7deg] origin-bottom-right">
                    <span
                      style={{
                        textShadow: "0 2px 6px rgba(0,0,0,0.82)",
                      }}
                      className={`font-brush ${
                        petInscription!.petName.trim().length > 16
                          ? "text-base sm:text-xl md:text-2xl"
                          : petInscription!.petName.trim().length > 11
                            ? "text-xl sm:text-2xl md:text-3xl"
                            : petInscription!.petName.trim().length > 6
                              ? "text-2xl sm:text-3xl md:text-4xl"
                              : "text-3xl sm:text-4xl md:text-5xl"
                      } text-white tracking-wide font-normal leading-none select-none whitespace-nowrap block`}
                    >
                      {petInscription!.petName.trim()}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="relative w-fit max-w-full rounded-2xl overflow-hidden border border-cream-200 bg-[#EFEFEF] shadow-card select-none animate-in fade-in duration-200 mx-auto">
            <img
              src="/images/room-sizes-reference-2.png"
              alt="Escala de tamaños de fotolienzo en sala"
              draggable={false}
              className="block w-auto max-w-full max-h-[60vh] sm:max-h-[64vh] object-contain pointer-events-none select-none mx-auto"
            />

            {/* Cuadro dinámico posicionado sobre la pared */}
            <div
              onClick={() => setIsZoomOpen(true)}
              style={{
                left: "50%",
                transform: "translateX(-50%)",
                bottom: `${roomCoords.bottom}%`,
                width: `${roomCoords.width}%`,
                height: `${roomCoords.height}%`,
              }}
              className="absolute transition-all duration-500 ease-out z-10 pointer-events-auto cursor-zoom-in"
              title={`${oriented.cmDimensions} - ${selectedSize.tier}`}
            >
              <div
                style={frameVisual.roomOuterStyle}
                className="relative w-full h-full rounded-xs shadow-[0_14px_36px_rgba(0,0,0,0.5),0_4px_12px_rgba(0,0,0,0.35)] ring-1 ring-black/20 overflow-hidden bg-stone-900"
              >
                <img
                  src={imageUrl}
                  alt={alt}
                  draggable={false}
                  className="w-full h-full object-cover pointer-events-none select-none"
                />
                {showPetName && (
                  <div className="absolute bottom-1 right-2.5 sm:bottom-2 sm:right-3.5 z-20 pointer-events-none select-none max-w-[75%] text-right transform -rotate-[6deg] origin-bottom-right">
                    <span
                      style={{
                        textShadow: "0 1px 3px rgba(0,0,0,0.8)",
                      }}
                      className="font-brush text-white tracking-wide font-normal leading-none whitespace-nowrap block drop-shadow-md text-[8px] sm:text-xs md:text-sm"
                    >
                      {petInscription!.petName.trim()}
                    </span>
                  </div>
                )}
                <div className="absolute top-1 left-1 bg-stone-900/85 backdrop-blur-xs text-white text-[7px] sm:text-[9px] font-semibold px-1.5 py-0.5 rounded-xs shadow-xs border border-white/20 whitespace-nowrap pointer-events-none">
                  {oriented.cmDimensions}
                </div>
              </div>
            </div>

            {/* Selector rápido de escala en sala */}
            <div className="absolute bottom-3 left-3 right-3 z-20 bg-stone-900/90 backdrop-blur-md p-2 rounded-2xl border border-stone-800 shadow-xl flex items-center gap-1.5 overflow-x-auto scrollbar-none">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-amber-400 px-2 shrink-0">
                Escala:
              </span>
              {allSizes
                .filter((s) => s.isAvailable !== false)
                .map((preset) => {
                  const isCurrent = selectedSize.id === preset.id;
                  const dims = formatOrientedDimensions(preset, orientation);
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => onSelectSize(preset)}
                      className={`px-3 py-1.5 rounded-xl text-[11px] font-bold whitespace-nowrap transition-all cursor-pointer ${
                        isCurrent
                          ? "bg-[#c6a26c] text-[#174B3D]"
                          : "bg-white/10 text-white hover:bg-white/20"
                      }`}
                    >
                      {dims.cmDimensions}
                    </button>
                  );
                })}
            </div>
          </div>
        )}
      </div>

      {/* Lightbox de Zoom Completo */}
      {isZoomOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Vista ampliada de tu Fotolienzo"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/85 backdrop-blur-sm animate-in fade-in duration-150"
          onClick={() => setIsZoomOpen(false)}
        >
          <button
            type="button"
            onClick={() => setIsZoomOpen(false)}
            aria-label="Cerrar zoom"
            className="absolute top-4 right-4 z-30 w-10 h-10 rounded-full bg-white text-stone-900 shadow-lg flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>

          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              ...frameVisual.outerStyle,
              ...stageAspectStyle,
            }}
            className={`relative max-h-[82vh] ${
              orientation === "landscape"
                ? "w-full max-w-3xl"
                : orientation === "square"
                  ? "w-full max-w-lg"
                  : "w-full max-w-md"
            }`}
          >
            <div
              style={frameVisual.innerStyle}
              className="relative w-full h-full overflow-hidden bg-stone-900"
            >
              <img
                src={imageUrl}
                alt={alt}
                className="block w-full h-full object-cover"
              />
              {showPetName && (
                <div className="pointer-events-none select-none absolute bottom-10 right-8 sm:bottom-14 sm:right-12 z-20 max-w-[75%] text-right transform -rotate-[6deg] origin-bottom-right">
                  <span
                    style={{
                      textShadow: "0 2px 6px rgba(0,0,0,0.82)",
                    }}
                    className="font-brush text-white tracking-wide font-normal leading-none whitespace-nowrap block text-3xl sm:text-5xl drop-shadow-md"
                  >
                    {petInscription!.petName.trim()}
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
