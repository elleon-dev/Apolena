"use client";

import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useModalBackNavigation } from "@/lib/useModalBackNavigation";
import {
  Check,
  Frame,
  Home,
  Maximize2,
  Move,
  RefreshCw,
  RotateCcw,
  Ruler,
  X,
} from "lucide-react";
import type { FrameOption, PrintPreset } from "@/lib/print-export";
import {
  getPetInscriptionCssStyle,
  resolvePetInscriptionColor,
  type PetInscriptionColorId,
} from "@/lib/pet-inscription";
import {
  type CanvasOrientation,
  type CropPosition,
  DEFAULT_CROP_POSITION,
  clamp01,
  computeCropOverflowInfo,
  formatCropObjectPosition,
  formatOrientedDimensions,
  getResponsiveInscriptionFontSize,
  getRoomFrameCoordsForSize,
  getVisualFramePresentation,
  normalizeCropPosition,
} from "@/lib/canvas-visuals";

interface CanvasStagePreviewProps {
  imageUrl: string;
  alt: string;
  orientation: CanvasOrientation;
  photoDimensions?: { width: number; height: number } | null;
  selectedSize: PrintPreset;
  allSizes: PrintPreset[];
  onSelectSize: (preset: PrintPreset) => void;
  selectedFrame: FrameOption;
  petInscription?: {
    enabled: boolean;
    petName: string;
    color?: PetInscriptionColorId;
    dedicationQuote?: string;
    layout?: "corner-diagonal" | "bottom-centered";
  };
  cropPosition?: CropPosition;
  onChangeCropPosition?: (next: CropPosition) => void;
  onChangePhoto?: () => void;
  belowStageSlot?: React.ReactNode;
}

export function CanvasStagePreview({
  imageUrl,
  alt,
  orientation,
  photoDimensions,
  selectedSize,
  allSizes,
  onSelectSize,
  selectedFrame,
  petInscription,
  cropPosition,
  onChangeCropPosition,
  onChangePhoto,
  belowStageSlot,
}: CanvasStagePreviewProps) {
  const [viewMode, setViewMode] = useState<"canvas" | "room">("canvas");
  const [isZoomOpen, setIsZoomOpen] = useState(false);
  const [isDraggingCrop, setIsDraggingCrop] = useState(false);

  useModalBackNavigation(isZoomOpen, () => setIsZoomOpen(false));

  useEffect(() => {
    if (!isZoomOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsZoomOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [isZoomOpen]);
  const faceRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    startX: number;
    startY: number;
    didDrag: boolean;
  } | null>(null);

  const frameVisual = getVisualFramePresentation(selectedFrame);
  const oriented = formatOrientedDimensions(selectedSize, orientation);
  const roomCoords = getRoomFrameCoordsForSize(selectedSize, orientation);
  const showPetName = Boolean(
    petInscription?.enabled && petInscription.petName.trim(),
  );
  const isCenteredDedication = petInscription?.layout === "bottom-centered";
  const dedicationQuoteTrimmed = (petInscription?.dedicationQuote || "")
    .trim()
    .replace(/^[“”"']+|[“”"']+$/g, "")
    .trim();
  const showCenteredDedication =
    isCenteredDedication &&
    (Boolean(petInscription?.petName?.trim()) || Boolean(dedicationQuoteTrimmed));

  const normalizedCrop = normalizeCropPosition(cropPosition);
  const cropObjectPosition = formatCropObjectPosition(normalizedCrop);
  const overflow = computeCropOverflowInfo(
    photoDimensions,
    oriented.widthCm,
    oriented.heightCm,
  );
  const canInteractivePan = Boolean(overflow.canPan && onChangeCropPosition);
  const isMovedFromCenter =
    Math.abs(normalizedCrop.x - DEFAULT_CROP_POSITION.x) > 0.015 ||
    Math.abs(normalizedCrop.y - DEFAULT_CROP_POSITION.y) > 0.015;

  const aspectRatioValue = oriented.widthCm / Math.max(1, oriented.heightCm);
  const framePadPx = frameVisual.isFramed ? 22 : 0;
  const roomFramePadPx = frameVisual.isFramed
    ? Math.max(1.5, Math.min(4.5, Number((roomCoords.width * 0.11).toFixed(1))))
    : 0;
  const petNameTrimmed = petInscription?.petName?.trim() || "";

  const handleFacePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!canInteractivePan) return;
    if (e.button !== 0 && e.pointerType === "mouse") return;
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
    dragRef.current = {
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startX: normalizedCrop.x,
      startY: normalizedCrop.y,
      didDrag: false,
    };
    setIsDraggingCrop(true);
  };

  const handleFacePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (
      !drag ||
      drag.pointerId !== e.pointerId ||
      !faceRef.current ||
      !onChangeCropPosition
    ) {
      return;
    }
    const dx = e.clientX - drag.startClientX;
    const dy = e.clientY - drag.startClientY;
    if (!drag.didDrag && Math.hypot(dx, dy) > 4) {
      drag.didDrag = true;
    }
    const rect = faceRef.current.getBoundingClientRect();
    const boxW = Math.max(1, rect.width);
    const boxH = Math.max(1, rect.height);
    const renderedW = overflow.canPanX ? boxH * overflow.photoAspect : boxW;
    const renderedH = overflow.canPanY ? boxW / overflow.photoAspect : boxH;
    const overflowX = Math.max(0, renderedW - boxW);
    const overflowY = Math.max(0, renderedH - boxH);

    const nextX =
      overflowX > 1 ? clamp01(drag.startX - dx / overflowX) : normalizedCrop.x;
    const nextY =
      overflowY > 1 ? clamp01(drag.startY - dy / overflowY) : normalizedCrop.y;

    onChangeCropPosition({
      x: Number(nextX.toFixed(4)),
      y: Number(nextY.toFixed(4)),
    });
  };

  const finishPointerDrag = (
    e: React.PointerEvent<HTMLDivElement>,
    allowOpenZoom: boolean,
  ) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {}
    const wasDrag = drag.didDrag;
    dragRef.current = null;
    setIsDraggingCrop(false);
    if (allowOpenZoom && !wasDrag) {
      setIsZoomOpen(true);
    }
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
          <div className="space-y-3">
            <div className="relative rounded-2xl bg-cream-100 border border-cream-200 p-5 sm:p-8 flex items-center justify-center min-h-[360px] sm:min-h-[500px] overflow-hidden select-none">
              {/* Marco con proporción física exacta de la medida elegida (WYSIWYG) */}
              <div
                style={{
                  ...frameVisual.outerStyle,
                  width: `min(100%, calc(460px * ${aspectRatioValue.toFixed(6)} + ${framePadPx}px))`,
                }}
                className="relative transition-[width,padding,box-shadow] duration-300 select-none"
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
                  ref={faceRef}
                  onPointerDown={handleFacePointerDown}
                  onPointerMove={handleFacePointerMove}
                  onPointerUp={(e) => finishPointerDrag(e, true)}
                  onPointerCancel={(e) => finishPointerDrag(e, false)}
                  onClick={() => {
                    if (!canInteractivePan) setIsZoomOpen(true);
                  }}
                  style={{
                    ...frameVisual.innerStyle,
                    aspectRatio: `${oriented.widthCm} / ${oriented.heightCm}`,
                    containerType: "inline-size",
                  }}
                  className={`relative w-full overflow-hidden bg-stone-900 transition-[aspect-ratio] duration-300 ${
                    canInteractivePan
                      ? isDraggingCrop
                        ? "cursor-grabbing touch-none"
                        : "cursor-grab touch-none"
                      : "cursor-zoom-in"
                  }`}
                  title={
                    canInteractivePan
                      ? "Arrastra para ajustar el encuadre exacto de impresión"
                      : "Clic para ampliar"
                  }
                >
                  <img
                    src={imageUrl}
                    alt={alt}
                    draggable={false}
                    style={{ objectPosition: cropObjectPosition }}
                    className="block w-full h-full object-cover select-none pointer-events-none"
                  />

                  {/* Guías de tercios sutiles mientras se encuadra */}
                  {isDraggingCrop && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 z-30"
                    >
                      <div className="absolute inset-x-0 top-1/3 border-t border-white/45" />
                      <div className="absolute inset-x-0 top-2/3 border-t border-white/45" />
                      <div className="absolute inset-y-0 left-1/3 border-l border-white/45" />
                      <div className="absolute inset-y-0 left-2/3 border-l border-white/45" />
                    </div>
                  )}

                  {/* Textura sutil de borde 3D si no lleva marco externo */}
                  {!frameVisual.isFramed && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 ring-1 ring-inset ring-white/25"
                    />
                  )}

                  {/* Inscripción opcional del nombre de la mascota (escala proporcional cqw = imprenta) */}
                  {showCenteredDedication ? (
                    <div
                      className="pointer-events-none select-none absolute inset-x-0 bottom-0 z-20 flex flex-col items-center text-center px-[7%] pb-[5%] pt-[12%]"
                      style={{
                        background:
                          "linear-gradient(to top, rgba(255,255,255,0.92) 0%, rgba(255,255,255,0.72) 55%, rgba(255,255,255,0) 100%)",
                      }}
                    >
                      {petNameTrimmed && (
                        <span
                          className="block leading-[1.05] text-[#1C1917] tracking-normal"
                          style={{
                            fontFamily: "var(--font-kaushan), cursive",
                            fontSize: "clamp(16px, 9.2cqw, 44px)",
                          }}
                        >
                          {petNameTrimmed}
                        </span>
                      )}
                      {dedicationQuoteTrimmed && (
                        <span
                          className="block mt-1 italic font-serif text-[#292524] leading-[1.3] max-w-[92%]"
                          style={{
                            fontSize: "clamp(10px, 3.6cqw, 16px)",
                          }}
                        >
                          &ldquo;{dedicationQuoteTrimmed}&rdquo;
                        </span>
                      )}
                    </div>
                  ) : (
                    showPetName && (
                      <div
                        style={{ bottom: "8%", right: "8%" }}
                        className="pointer-events-none select-none absolute z-20 max-w-[78%] text-right transform -rotate-[6deg] origin-bottom-right"
                      >
                        <span
                          style={getPetInscriptionCssStyle(
                            petInscription?.color,
                            {
                              fontSize: getResponsiveInscriptionFontSize(
                                petNameTrimmed,
                                { minPx: 14, maxPx: 48 },
                              ),
                            },
                          )}
                          className="font-brush tracking-wide font-normal leading-none select-none whitespace-nowrap block"
                        >
                          {petNameTrimmed}
                        </span>
                      </div>
                    )
                  )}
                </div>
              </div>
            </div>

            {/* Barra de Proporción Real y Control de Encuadre */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs">
              <div className="inline-flex items-center gap-1.5 text-stone-600 font-medium">
                <Ruler className="w-3.5 h-3.5 text-[#174B3D]" />
                <span>
                  Proporción real:{" "}
                  <strong className="text-stone-900">
                    {oriented.cmDimensions}
                  </strong>
                </span>
              </div>

              {canInteractivePan ? (
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#174B3D] bg-[#174B3D]/8 border border-[#174B3D]/15 px-2.5 py-1 rounded-full">
                    <Move className="w-3 h-3 text-[#94713F]" />
                    <span>
                      {overflow.canPanY
                        ? "Arrastra arriba o abajo para encuadrar"
                        : "Arrastra a los lados para encuadrar"}
                    </span>
                  </span>
                  {isMovedFromCenter && onChangeCropPosition && (
                    <button
                      type="button"
                      onClick={() =>
                        onChangeCropPosition({ ...DEFAULT_CROP_POSITION })
                      }
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-stone-600 hover:text-[#174B3D] px-2.5 py-1 rounded-full bg-cream-100 hover:bg-cream-200 border border-cream-200 transition-colors cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Centrar</span>
                    </button>
                  )}
                </div>
              ) : photoDimensions ? (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                  <Check className="w-3.5 h-3.5" />
                  <span>Encaje exacto sin recorte</span>
                </span>
              ) : null}
            </div>
          </div>
        ) : (
          <div
            onClick={() => setIsZoomOpen(true)}
            className="relative w-fit max-w-full rounded-2xl overflow-hidden border border-cream-200 bg-[#EFEFEF] shadow-card select-none animate-in fade-in duration-200 mx-auto cursor-zoom-in"
          >
            <img
              src="/images/room-sizes-reference-2.png"
              alt="Escala de tamaños de fotolienzo en sala"
              draggable={false}
              className="block w-auto max-w-full max-h-[60vh] sm:max-h-[64vh] object-contain pointer-events-none select-none mx-auto"
            />

            {/* Cuadro dinámico posicionado sobre la pared */}
            <div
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
              {/* Etiqueta flotante centrada sobre el marco para no tapar la foto ni cortarse en medidas pequeñas */}
              <div className="pointer-events-none absolute -top-5 sm:-top-6 left-1/2 -translate-x-1/2 bg-stone-900/85 backdrop-blur-xs text-white text-[9px] sm:text-[10px] font-semibold px-2 py-0.5 rounded-full shadow-xs border border-white/15 whitespace-nowrap">
                {oriented.cmDimensions}
              </div>

              <div
                style={{
                  ...frameVisual.roomOuterStyle,
                  padding: frameVisual.isFramed ? `${roomFramePadPx}px` : 0,
                }}
                className="relative w-full h-full rounded-xs shadow-[0_14px_36px_rgba(0,0,0,0.5),0_4px_12px_rgba(0,0,0,0.35)] ring-1 ring-black/20 overflow-hidden bg-stone-900"
              >
                <div
                  style={{ containerType: "inline-size" }}
                  className="relative w-full h-full overflow-hidden"
                >
                  <img
                    src={imageUrl}
                    alt={alt}
                    draggable={false}
                    style={{ objectPosition: cropObjectPosition }}
                    className="w-full h-full object-cover pointer-events-none select-none"
                  />
                  {showCenteredDedication ? (
                    <div className="pointer-events-none select-none absolute inset-x-0 bottom-[4%] z-20 flex flex-col items-center text-center px-[6%]">
                      {petNameTrimmed && (
                        <span
                          className="block leading-none text-[#1C1917] truncate max-w-full"
                          style={{
                            fontFamily: "var(--font-kaushan), cursive",
                            fontSize: "clamp(4px, 9cqw, 16px)",
                          }}
                        >
                          {petNameTrimmed}
                        </span>
                      )}
                    </div>
                  ) : (
                    showPetName && (
                      <div
                        style={{ bottom: "8%", right: "8%" }}
                        className="absolute z-20 pointer-events-none select-none max-w-[82%] text-right transform -rotate-[6deg] origin-bottom-right"
                      >
                        <span
                          style={getPetInscriptionCssStyle(
                            petInscription?.color,
                            {
                              fontSize: getResponsiveInscriptionFontSize(
                                petNameTrimmed,
                                { minPx: 3, maxPx: 22 },
                              ),
                              WebkitTextStroke: `0.3px ${resolvePetInscriptionColor(petInscription?.color).strokeRgba}`,
                            },
                          )}
                          className="font-brush tracking-wide font-normal leading-none whitespace-nowrap block"
                        >
                          {petNameTrimmed}
                        </span>
                      </div>
                    )
                  )}
                </div>
              </div>
            </div>

            {/* Selector rápido de escala en sala */}
            <div
              onClick={(e) => e.stopPropagation()}
              className="absolute bottom-3 left-3 right-3 z-20 bg-stone-900/90 backdrop-blur-md p-2 rounded-2xl border border-stone-800 shadow-xl flex items-center gap-1.5 overflow-x-auto sm:overflow-visible sm:flex-wrap sm:justify-center scrollbar-none cursor-default"
            >
              <span className="text-[10px] font-semibold uppercase tracking-wider text-amber-400 px-1.5 shrink-0">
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
                      className={`px-2.5 py-1 rounded-xl text-[11px] font-bold whitespace-nowrap transition-all shrink-0 cursor-pointer ${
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

        {belowStageSlot}
      </div>

      {/* Lightbox de Zoom Completo (portaled a document.body para evitar sobreposición con Header/Sidebar) */}
      {isZoomOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Vista ampliada de tu Fotolienzo"
            className="fixed inset-0 z-[120] flex items-center justify-center p-4 sm:p-8 bg-stone-950/90 backdrop-blur-sm animate-in fade-in duration-150"
            onClick={() => setIsZoomOpen(false)}
          >
            <button
              type="button"
              onClick={() => setIsZoomOpen(false)}
              aria-label="Cerrar zoom"
              className="fixed top-4 right-4 sm:top-6 sm:right-6 z-30 w-10 h-10 rounded-full bg-white hover:bg-cream-100 text-stone-900 shadow-xl flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div
              onClick={(e) => e.stopPropagation()}
              style={{
                ...frameVisual.outerStyle,
                width: `min(88vw, calc(82vh * ${aspectRatioValue.toFixed(6)} + ${framePadPx}px))`,
              }}
              className="relative"
            >
              <div
                style={{
                  ...frameVisual.innerStyle,
                  aspectRatio: `${oriented.widthCm} / ${oriented.heightCm}`,
                  containerType: "inline-size",
                }}
                className="relative w-full overflow-hidden bg-stone-900"
              >
                <img
                  src={imageUrl}
                  alt={alt}
                  style={{ objectPosition: cropObjectPosition }}
                  className="block w-full h-full object-cover"
                />
                {showCenteredDedication ? (
                  <div
                    className="pointer-events-none select-none absolute inset-x-0 bottom-0 z-20 flex flex-col items-center text-center px-[7%] pb-[5%] pt-[12%]"
                    style={{
                      background:
                        "linear-gradient(to top, rgba(255,255,255,0.92) 0%, rgba(255,255,255,0.72) 55%, rgba(255,255,255,0) 100%)",
                    }}
                  >
                    {petNameTrimmed && (
                      <span
                        className="block leading-[1.05] text-[#1C1917] tracking-normal"
                        style={{
                          fontFamily: "var(--font-kaushan), cursive",
                          fontSize: "clamp(20px, 9.2cqw, 54px)",
                        }}
                      >
                        {petNameTrimmed}
                      </span>
                    )}
                    {dedicationQuoteTrimmed && (
                      <span
                        className="block mt-1.5 italic font-serif text-[#292524] leading-[1.3] max-w-[92%]"
                        style={{
                          fontSize: "clamp(12px, 3.6cqw, 20px)",
                        }}
                      >
                        &ldquo;{dedicationQuoteTrimmed}&rdquo;
                      </span>
                    )}
                  </div>
                ) : (
                  showPetName && (
                    <div
                      style={{ bottom: "8%", right: "8%" }}
                      className="pointer-events-none select-none absolute z-20 max-w-[78%] text-right transform -rotate-[6deg] origin-bottom-right"
                    >
                      <span
                        style={getPetInscriptionCssStyle(
                          petInscription?.color,
                          {
                            fontSize: getResponsiveInscriptionFontSize(
                              petNameTrimmed,
                              { minPx: 18, maxPx: 56 },
                            ),
                          },
                        )}
                        className="font-brush tracking-wide font-normal leading-none whitespace-nowrap block"
                      >
                        {petNameTrimmed}
                      </span>
                    </div>
                  )
                )}
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
