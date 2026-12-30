"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  Download,
  Frame,
  Home,
  Move,
  RotateCcw,
  ShoppingBag,
  Star,
  X,
  ZoomIn,
} from "lucide-react";
import type { FrameOption } from "@/lib/print-export";
import type { ResolvedPrintPreset } from "@/lib/pricing-discounts";
import {
  computeCropOverflowInfo,
  DEFAULT_CROP_POSITION,
  formatCropObjectPosition,
  formatOrientedDimensions,
  getResponsiveInscriptionFontSize,
  getRoomFrameCoordsForSize,
  getVisualFramePresentation,
  type CanvasOrientation,
  type CropPosition,
} from "@/lib/canvas-visuals";
import {
  getPetInscriptionCssStyle,
  resolvePetInscriptionColor,
  type PetInscriptionColorId,
} from "@/lib/pet-inscription";

export interface CustomizeStepViewProps {
  imageUrl: string;
  designName: string;
  isPencilStyle: boolean;
  sizes: ResolvedPrintPreset[];
  selectedSize: ResolvedPrintPreset;
  onSelectSize: (size: ResolvedPrintPreset) => void;
  frames: FrameOption[];
  selectedFrame: FrameOption;
  onSelectFrame: (frame: FrameOption) => void;
  onPreviewFrame: (frame: FrameOption) => void;
  includePetInscription: boolean;
  onTogglePetInscription: (enabled: boolean) => void;
  petInscriptionName: string;
  onChangePetInscriptionName: (value: string) => void;
  petInscriptionColor: PetInscriptionColorId;
  onChangePetInscriptionColor: (color: PetInscriptionColorId) => void;
  dedicationNote: string;
  onChangeDedicationNote: (value: string) => void;
  cropPosition: CropPosition;
  onChangeCropPosition?: (next: CropPosition) => void;
  orientation?: CanvasOrientation;
  photoDimensions?: { width: number; height: number } | null;
  showDigitalDownloadCard?: boolean;
  allowContextMenu?: boolean;
  ctaLabel?: string;
  unitPricePen: number;
  originalUnitPricePen: number | null;
  onAddToCart: (goToCheckout: boolean) => void;
}

function formatPen(amount: number): string {
  const rounded = Number(amount.toFixed(2));
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2);
}

function getShortFrameLabel(frame: FrameOption): string {
  const n = frame.name.toLowerCase();
  if (n.includes("canvas") || n.includes("bastidor") || n.includes("3d")) {
    return "Lienzo 3D";
  }
  if (n.includes("negro")) return "Negro";
  if (n.includes("blanco")) return "Blanco";
  if (n.includes("gold") || n.includes("dorado") || n.includes("oro")) {
    return "Dorado";
  }
  if (n.includes("natural") || n.includes("madera")) return "Natural";
  return frame.name;
}

function getFrameImage(frame: FrameOption): string | null {
  if (Array.isArray(frame.images) && frame.images.length > 0) {
    const first = frame.images.find(Boolean);
    if (first) return first;
  }
  return frame.imageUrl || null;
}

function isPopularSize(size: ResolvedPrintPreset, idx: number, total: number): boolean {
  const dim = size.cmDimensions.replace(/\s+/g, "").toLowerCase();
  if (dim.includes("40x60") || dim.includes("40×60")) return true;
  if (total <= 3 && idx === 1) return true;
  return false;
}

export function CustomizeStepView({
  imageUrl,
  designName,
  isPencilStyle,
  sizes,
  selectedSize,
  onSelectSize,
  frames,
  selectedFrame,
  onSelectFrame,
  onPreviewFrame,
  includePetInscription,
  onTogglePetInscription,
  petInscriptionName,
  onChangePetInscriptionName,
  petInscriptionColor,
  onChangePetInscriptionColor,
  dedicationNote,
  onChangeDedicationNote,
  cropPosition,
  onChangeCropPosition,
  orientation = "portrait",
  photoDimensions = null,
  showDigitalDownloadCard = true,
  allowContextMenu = false,
  ctaLabel = "Añadir al carrito",
  unitPricePen,
  originalUnitPricePen,
  onAddToCart,
}: CustomizeStepViewProps) {
  const [viewMode, setViewMode] = useState<"canvas" | "room">("canvas");
  const [unitSystem, setUnitSystem] = useState<"cm" | "in">("cm");
  const [isZoomOpen, setIsZoomOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [isDraggingCrop, setIsDraggingCrop] = useState(false);
  const dragStartRef = React.useRef<{
    clientX: number;
    clientY: number;
    startX: number;
    startY: number;
    moved: boolean;
    width: number;
    height: number;
  } | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!isZoomOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsZoomOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [isZoomOpen]);

  const oriented = formatOrientedDimensions(selectedSize, orientation);
  const aspectRatioValue = oriented.widthCm / oriented.heightCm;
  const frameVisual = getVisualFramePresentation(selectedFrame);
  const framePadPx = frameVisual.isFramed ? 22 : 0;
  const roomCoords = getRoomFrameCoordsForSize(selectedSize, orientation);
  const roomFramePadPx =
    oriented.widthCm <= 25 ? 3 : oriented.widthCm <= 45 ? 4 : 5;
  const cropObjectPosition = formatCropObjectPosition(cropPosition);

  const cropOverflow = photoDimensions
    ? computeCropOverflowInfo(
        photoDimensions,
        oriented.widthCm,
        oriented.heightCm,
      )
    : null;
  const canInteractiveCrop = Boolean(
    onChangeCropPosition &&
      cropOverflow &&
      (cropOverflow.canPanX || cropOverflow.canPanY),
  );
  const isCropOffCenter =
    Math.abs(cropPosition.x - 0.5) > 0.01 ||
    Math.abs(cropPosition.y - 0.5) > 0.01;

  const handleCropPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!canInteractiveCrop || !onChangeCropPosition) return;
    const rect = e.currentTarget.getBoundingClientRect();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStartRef.current = {
      clientX: e.clientX,
      clientY: e.clientY,
      startX: cropPosition.x,
      startY: cropPosition.y,
      moved: false,
      width: Math.max(1, rect.width),
      height: Math.max(1, rect.height),
    };
    setIsDraggingCrop(true);
  };

  const handleCropPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = dragStartRef.current;
    if (!start || !canInteractiveCrop || !onChangeCropPosition || !cropOverflow) {
      return;
    }
    const dx = e.clientX - start.clientX;
    const dy = e.clientY - start.clientY;
    if (Math.hypot(dx, dy) > 4) {
      start.moved = true;
    }
    const nextX = cropOverflow.canPanX
      ? Math.min(1, Math.max(0, start.startX - dx / start.width))
      : 0.5;
    const nextY = cropOverflow.canPanY
      ? Math.min(1, Math.max(0, start.startY - dy / start.height))
      : 0.5;
    onChangeCropPosition({ x: nextX, y: nextY });
  };

  const handleCropPointerUp = () => {
    const wasMoved = dragStartRef.current?.moved ?? false;
    dragStartRef.current = null;
    setIsDraggingCrop(false);
    if (!wasMoved) {
      setIsZoomOpen(true);
    }
  };

  const petNameTrimmed = petInscriptionName.trim();
  const dedicationTrimmed = dedicationNote.trim();
  const showPetName = includePetInscription && Boolean(petNameTrimmed);
  const showCenteredDedication =
    isPencilStyle && (showPetName || Boolean(dedicationTrimmed));
  const activeColor: PetInscriptionColorId = isPencilStyle ? "dark" : "white";

  useEffect(() => {
    if (!isPencilStyle && petInscriptionColor !== "white") {
      onChangePetInscriptionColor("white");
    }
  }, [isPencilStyle, petInscriptionColor, onChangePetInscriptionColor]);

  const shortFrameSummary = frameVisual.isFramed
    ? `Lienzo · ${selectedFrame.name}`
    : "Lienzo · Estilo 3D (sin marco)";

  const displayedSizeDim =
    unitSystem === "cm" ? oriented.cmDimensions : oriented.inchDimensions;

  return (
    <div className="flex flex-col flex-1 bg-[#F4F5F4] border-t border-stone-200/70">
      {/* ================================================================= */}
      {/* ZONA PRINCIPAL 2 COLUMNAS (ESTILO FRAME & TAIL)                    */}
      {/* ================================================================= */}
      <section className="w-full max-w-[1160px] mx-auto px-4 sm:px-6 lg:px-8 pt-3.5 pb-24 sm:py-8 lg:pb-10 flex-1">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-7 lg:gap-11 items-start">
          {/* IZQUIERDA: VISTA CUADRO / VISTA EN SALA */}
          <div className="lg:col-span-6 lg:sticky lg:top-24 space-y-2.5 sm:space-y-3">
            {/* Selector compacto Vista Cuadro | Vista en Sala */}
            <div className="flex items-center justify-center lg:justify-start">
              <div className="inline-flex items-center rounded-full bg-white p-0.5 sm:p-1 border border-stone-200/80 shadow-2xs">
                <button
                  type="button"
                  onClick={() => setViewMode("canvas")}
                  className={`inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-1 sm:py-1.5 rounded-full text-[11.5px] sm:text-[13px] font-semibold transition-all cursor-pointer ${
                    viewMode === "canvas"
                      ? "bg-[#111816] text-white shadow-2xs"
                      : "text-stone-600 hover:text-[#111816]"
                  }`}
                >
                  <Frame className="w-3.5 h-3.5" />
                  <span>Vista Cuadro</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("room")}
                  className={`inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-1 sm:py-1.5 rounded-full text-[11.5px] sm:text-[13px] font-semibold transition-all cursor-pointer ${
                    viewMode === "room"
                      ? "bg-[#111816] text-white shadow-2xs"
                      : "text-stone-600 hover:text-[#111816]"
                  }`}
                >
                  <Home className="w-3.5 h-3.5" />
                  <span>Vista en Sala</span>
                </button>
              </div>
            </div>

            {/* Escenario limpio */}
            {viewMode === "canvas" ? (
              <div className="relative rounded-2xl bg-[#FAFAFA] sm:bg-white border border-stone-200/70 shadow-[0_8px_28px_-16px_rgba(17,24,22,0.14)] p-3.5 sm:p-8 min-h-[360px] sm:min-h-[510px] flex items-center justify-center overflow-hidden select-none [--ap-canvas-h:355px] sm:[--ap-canvas-h:460px]">
                {/* Botón flotante de zoom arriba a la derecha */}
                <button
                  type="button"
                  onClick={() => setIsZoomOpen(true)}
                  aria-label="Ampliar vista previa"
                  className="absolute top-3 right-3 sm:top-4 sm:right-4 z-20 w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-white/95 hover:bg-stone-50 border border-stone-200/80 text-stone-700 shadow-xs flex items-center justify-center transition-colors cursor-pointer"
                >
                  <ZoomIn className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                </button>

                {/* Cuadro con proporción física exacta y marco real */}
                <div
                  style={{
                    ...frameVisual.outerStyle,
                    width: `min(100%, calc(var(--ap-canvas-h) * ${aspectRatioValue.toFixed(6)} + ${framePadPx}px))`,
                  }}
                  className="relative transition-[width,padding,box-shadow] duration-300 select-none"
                >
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
                    onClick={canInteractiveCrop ? undefined : () => setIsZoomOpen(true)}
                    onPointerDown={handleCropPointerDown}
                    onPointerMove={handleCropPointerMove}
                    onPointerUp={handleCropPointerUp}
                    onPointerCancel={() => {
                      dragStartRef.current = null;
                      setIsDraggingCrop(false);
                    }}
                    style={{
                      ...frameVisual.innerStyle,
                      aspectRatio: `${oriented.widthCm} / ${oriented.heightCm}`,
                      containerType: "inline-size",
                    }}
                    className={`relative w-full overflow-hidden bg-stone-900 transition-[aspect-ratio] duration-300 ${
                      canInteractiveCrop
                        ? isDraggingCrop
                          ? "cursor-grabbing touch-none"
                          : "cursor-grab touch-none"
                        : "cursor-zoom-in"
                    }`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={imageUrl}
                      alt={`Vista previa del cuadro ${designName}`}
                      draggable={false}
                      onContextMenu={
                        allowContextMenu ? undefined : (e) => e.preventDefault()
                      }
                      style={{ objectPosition: cropObjectPosition }}
                      className="block w-full h-full object-cover select-none pointer-events-none"
                    />

                    {isDraggingCrop && canInteractiveCrop && (
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 z-20 grid grid-cols-3 grid-rows-3"
                      >
                        {Array.from({ length: 9 }).map((_, idx) => (
                          <span
                            key={idx}
                            className="border border-white/35"
                          />
                        ))}
                      </div>
                    )}

                    {!frameVisual.isFramed && (
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 ring-1 ring-inset ring-white/25"
                      />
                    )}

                    {/* Inscripción en vivo */}
                    {showCenteredDedication ? (
                      <div
                        className="pointer-events-none select-none absolute inset-x-0 bottom-0 z-20 flex flex-col items-center text-center px-[7%] pb-[5%] pt-[12%]"
                        style={{
                          background:
                            "linear-gradient(to top, rgba(255,255,255,0.92) 55%, rgba(255,255,255,0) 100%)",
                        }}
                      >
                        {petNameTrimmed && (
                          <span
                            className="block leading-none text-[#1C1917] max-w-full truncate"
                            style={{
                              fontFamily: "var(--font-kaushan), cursive",
                              fontSize: "clamp(16px, 9.2cqw, 44px)",
                            }}
                          >
                            {petNameTrimmed}
                          </span>
                        )}
                        {dedicationTrimmed && (
                          <span
                            className="block mt-1 italic font-serif text-[#292524] leading-[1.3] max-w-[92%]"
                            style={{
                              fontSize: "clamp(10px, 3.6cqw, 16px)",
                            }}
                          >
                            &ldquo;{dedicationTrimmed}&rdquo;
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
                            style={getPetInscriptionCssStyle(activeColor, {
                              fontSize: getResponsiveInscriptionFontSize(
                                petNameTrimmed,
                                { minPx: 14, maxPx: 48 },
                              ),
                            })}
                            className="font-brush tracking-wide font-normal leading-none select-none whitespace-nowrap block"
                          >
                            {petNameTrimmed}
                          </span>
                        </div>
                      )
                    )}
                  </div>
                </div>

                {canInteractiveCrop && (
                  <div className="absolute bottom-3.5 left-4 right-4 z-20 flex items-center justify-between gap-2 pointer-events-none">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-white/90 backdrop-blur-xs border border-stone-200/80 px-2.5 py-1 text-[11px] font-medium text-stone-600 shadow-2xs">
                      <Move className="w-3 h-3 text-primary" />
                      <span>Arrastra para encuadrar</span>
                    </span>
                    {isCropOffCenter && onChangeCropPosition && (
                      <button
                        type="button"
                        onClick={() =>
                          onChangeCropPosition(DEFAULT_CROP_POSITION)
                        }
                        className="pointer-events-auto inline-flex items-center gap-1 rounded-full bg-white/95 hover:bg-white border border-stone-200/90 px-2.5 py-1 text-[11px] font-semibold text-[#111816] shadow-xs transition-colors cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Centrar</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            ) : (
              /* VISTA EN SALA */
              <div
                onClick={() => setIsZoomOpen(true)}
                className="relative w-full sm:w-fit max-w-full mx-auto rounded-2xl overflow-hidden bg-[#E9E6E1] border border-stone-200/70 shadow-[0_10px_32px_-16px_rgba(17,24,22,0.14)] cursor-zoom-in select-none animate-in fade-in duration-200"
              >
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setIsZoomOpen(true);
                  }}
                  aria-label="Ampliar vista en sala"
                  className="absolute top-3.5 right-3.5 z-20 w-9 h-9 rounded-full bg-white/95 hover:bg-stone-50 border border-stone-200/80 text-stone-700 shadow-xs flex items-center justify-center transition-colors cursor-pointer"
                >
                  <ZoomIn className="w-4 h-4" />
                </button>

                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/images/room-sizes-reference-2.png"
                  alt="Vista del cuadro personalizado en sala"
                  draggable={false}
                  className="block w-full sm:w-auto max-w-full max-h-[440px] sm:max-h-[540px] object-contain pointer-events-none select-none"
                />

                {/* Cuadro escalado en la pared */}
                <div
                  style={{
                    left: "50%",
                    transform: "translateX(-50%)",
                    bottom: `${roomCoords.bottom}%`,
                    width: `${roomCoords.width}%`,
                    height: `${roomCoords.height}%`,
                  }}
                  className="absolute transition-all duration-500 ease-out z-10 pointer-events-none"
                >
                  <div className="absolute -top-5 sm:-top-6 left-1/2 -translate-x-1/2 bg-[#111816]/85 backdrop-blur-xs text-white text-[10px] font-semibold px-2.5 py-0.5 rounded-full whitespace-nowrap">
                    {displayedSizeDim}
                  </div>
                  <div
                    style={{
                      ...frameVisual.roomOuterStyle,
                      padding: frameVisual.isFramed ? `${roomFramePadPx}px` : 0,
                    }}
                    className="relative w-full h-full rounded-xs shadow-[0_14px_34px_rgba(0,0,0,0.45)] ring-1 ring-black/20 overflow-hidden bg-stone-900"
                  >
                    <div
                      style={{ containerType: "inline-size" }}
                      className="relative w-full h-full overflow-hidden"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={imageUrl}
                        alt={designName}
                        draggable={false}
                        style={{ objectPosition: cropObjectPosition }}
                        className="w-full h-full object-cover"
                      />
                      {showPetName && !showCenteredDedication && (
                        <div
                          style={{ bottom: "8%", right: "8%" }}
                          className="absolute z-20 max-w-[82%] text-right transform -rotate-[6deg] origin-bottom-right"
                        >
                          <span
                            style={getPetInscriptionCssStyle(activeColor, {
                              fontSize: getResponsiveInscriptionFontSize(
                                petNameTrimmed,
                                { minPx: 3, maxPx: 20 },
                              ),
                              WebkitTextStroke: `0.3px ${resolvePetInscriptionColor(activeColor).strokeRgba}`,
                            })}
                            className="font-brush tracking-wide font-normal leading-none whitespace-nowrap block"
                          >
                            {petNameTrimmed}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* DERECHA: CONTROLES MINIMALISTAS (MARCO · TAMAÑO · DIGITAL · NOMBRE) */}
          <div className="lg:col-span-6 space-y-4 sm:space-y-6">
            {/* 1. ELIGE TU MARCO (COMPACTO HORIZONTAL EN MÓVIL + GRILLA EN DESKTOP) */}
            <div className="space-y-2.5 sm:space-y-3">
              <h2 className="font-sans text-[14.5px] sm:text-[15px] font-bold text-[#111816]">
                Elige tu marco
              </h2>

              <div className="flex sm:grid sm:grid-cols-3 gap-2 sm:gap-2.5 overflow-x-auto pb-1 -mx-4 px-4 sm:mx-0 sm:px-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {frames.map((frame) => {
                  const isSelected = selectedFrame.id === frame.id;
                  const frameImg = getFrameImage(frame);
                  const shortName = getShortFrameLabel(frame);
                  const isPopularFrame =
                    frame.id === "frame-minimalist-black" ||
                    shortName === "Negro";

                  return (
                    <div
                      key={frame.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => onSelectFrame(frame)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          onSelectFrame(frame);
                        }
                      }}
                      className={`group relative rounded-xl overflow-hidden bg-white transition-all cursor-pointer flex sm:block items-center gap-2.5 p-1.5 pr-3 sm:p-0 min-w-[146px] sm:min-w-0 shrink-0 text-left sm:text-center ${
                        isSelected
                          ? "border-2 border-primary bg-[#F2F8F5] shadow-xs"
                          : "border border-stone-200/90 hover:border-stone-400"
                      }`}
                    >
                      {/* Muestra visual del marco (imagen real de Apolena o swatch) */}
                      <div className="relative w-12 h-12 rounded-lg sm:w-full sm:h-28 sm:rounded-none overflow-hidden bg-stone-200 shrink-0">
                        {frameImg ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={frameImg}
                            alt={frame.name}
                            className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-300"
                          />
                        ) : (
                          <div
                            className="w-full h-full"
                            style={{ backgroundColor: frame.colorHex || "#E5E7EB" }}
                          />
                        )}

                        {isPopularFrame && (
                          <span
                            title="Más elegido"
                            className="absolute top-1 left-1 sm:top-1.5 sm:left-1.5 w-4 h-4 sm:w-5 sm:h-5 rounded-full bg-[#D99B26] text-white flex items-center justify-center shadow-xs"
                          >
                            <Star className="w-2.5 h-2.5 sm:w-3 sm:h-3 fill-white text-white" />
                          </span>
                        )}

                        {frameImg && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onPreviewFrame(frame);
                            }}
                            aria-label={`Ver detalle de ${frame.name}`}
                            className="hidden sm:flex absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-white/90 hover:bg-white text-stone-700 shadow-xs items-center justify-center sm:opacity-0 sm:group-hover:opacity-100 transition-opacity cursor-pointer"
                          >
                            <ZoomIn className="w-3 h-3" />
                          </button>
                        )}
                      </div>

                      <div className="min-w-0 sm:px-2 sm:py-2.5 flex-1">
                        <div className="flex items-center justify-between gap-1 sm:block">
                          <p className="text-[13px] font-bold text-[#111816] leading-tight truncate">
                            {shortName}
                          </p>
                          {frameImg && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onPreviewFrame(frame);
                              }}
                              aria-label={`Ver detalle de ${frame.name}`}
                              className="sm:hidden w-5 h-5 rounded-full text-stone-400 hover:text-stone-700 flex items-center justify-center shrink-0 cursor-pointer"
                            >
                              <ZoomIn className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                        <p
                          className={`mt-0.5 text-[11.5px] sm:text-xs font-medium ${
                            frame.priceModifierPen === 0
                              ? "text-primary"
                              : "text-stone-500"
                          }`}
                        >
                          {frame.priceModifierPen === 0
                            ? "Gratis"
                            : `+ S/ ${formatPen(frame.priceModifierPen)}`}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 2. ELIGE TU TAMAÑO (TIRA HORIZONTAL COMPACTA EN MÓVIL + GRILLA EN DESKTOP) */}
            <div className="space-y-2 sm:space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-sans text-[14.5px] sm:text-[15px] font-bold text-[#111816]">
                  Elige tu tamaño
                </h2>

                <div className="inline-flex items-center rounded-full bg-white p-0.5 border border-stone-200/90 text-[11px] font-semibold">
                  <button
                    type="button"
                    onClick={() => setUnitSystem("cm")}
                    className={`px-2.5 py-0.5 sm:py-1 rounded-full transition-colors cursor-pointer ${
                      unitSystem === "cm"
                        ? "bg-[#111816] text-white"
                        : "text-stone-500 hover:text-[#111816]"
                    }`}
                  >
                    cm
                  </button>
                  <button
                    type="button"
                    onClick={() => setUnitSystem("in")}
                    className={`px-2.5 py-0.5 sm:py-1 rounded-full transition-colors cursor-pointer ${
                      unitSystem === "in"
                        ? "bg-[#111816] text-white"
                        : "text-stone-500 hover:text-[#111816]"
                    }`}
                  >
                    pulg
                  </button>
                </div>
              </div>

              <div className="flex sm:grid sm:grid-cols-3 gap-2 sm:gap-2.5 overflow-x-auto pt-3 pb-1 -mx-4 px-4 sm:mx-0 sm:px-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {sizes.map((preset, idx) => {
                  const isSelected = selectedSize.id === preset.id;
                  const dimObj = formatOrientedDimensions(preset, orientation);
                  const dimLabel =
                    unitSystem === "cm"
                      ? dimObj.cmDimensions.replace(/\s*cm$/i, "")
                      : dimObj.inchDimensions;
                  const hasDiscount = Boolean(
                    preset.isPromoApplied &&
                      preset.originalPricePen &&
                      preset.originalPricePen > preset.pricePen,
                  );
                  const bestSeller = isPopularSize(preset, idx, sizes.length);

                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => onSelectSize(preset)}
                      className={`relative rounded-xl px-3 py-2.5 sm:px-3.5 sm:py-3.5 text-left transition-all cursor-pointer min-w-[118px] sm:min-w-0 shrink-0 ${
                        isSelected
                          ? "border-2 border-primary bg-[#F2F8F5] shadow-xs"
                          : "border border-stone-200/90 bg-white hover:border-stone-400"
                      }`}
                    >
                      {bestSeller && (
                        <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 bg-[#D99B26] text-white text-[9px] sm:text-[9.5px] font-bold uppercase tracking-wider px-2 sm:px-2.5 py-0.5 rounded-full whitespace-nowrap shadow-2xs">
                          Más vendido
                        </span>
                      )}

                      <p className="text-[13.5px] sm:text-[15px] font-bold text-[#111816] leading-tight whitespace-nowrap">
                        {dimLabel}
                        {unitSystem === "cm" && (
                          <span className="text-[11px] sm:text-xs font-medium text-stone-500 ml-1">
                            cm
                          </span>
                        )}
                      </p>

                      <div className="mt-1 sm:mt-1.5 flex items-baseline gap-1.5 whitespace-nowrap tabular-nums">
                        {hasDiscount && preset.originalPricePen && (
                          <span className="text-[11px] sm:text-xs text-stone-400 line-through">
                            S/ {formatPen(preset.originalPricePen)}
                          </span>
                        )}
                        <span className="text-[13px] sm:text-[13.5px] font-bold text-[#111816]">
                          S/ {formatPen(preset.pricePen)}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 3. DESCARGA DIGITAL HD INCLUIDA (ESTILO FRAME & TAIL) */}
            {showDigitalDownloadCard && (
              <div className="rounded-2xl bg-white border border-stone-200/80 px-3.5 py-3 sm:px-4 sm:py-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                  <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-[#F2F4F3] text-[#111816] flex items-center justify-center shrink-0">
                    <Download className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[13.5px] sm:text-sm font-bold text-[#111816] leading-tight">
                      Descarga digital HD
                    </p>
                    <p className="text-[11.5px] sm:text-xs text-stone-500 mt-0.5 leading-snug line-clamp-2 sm:truncate">
                      Archivo de alta resolución, incluido con tu cuadro.
                    </p>
                  </div>
                </div>

                <div className="flex items-baseline gap-1.5 shrink-0 tabular-nums">
                  <span className="text-[11.5px] sm:text-xs text-stone-400 line-through">
                    S/ 49
                  </span>
                  <span className="text-[13.5px] sm:text-sm font-bold text-primary">
                    Gratis
                  </span>
                </div>
              </div>
            )}

            {/* 4. NOMBRE EN EL LIENZO (TOGGLE LIMPIO OPCIONAL) */}
            <div className="rounded-2xl bg-white border border-stone-200/80 px-3.5 py-3 sm:px-4 sm:py-3.5 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs text-stone-500">
                    ¿Quieres personalizarlo con su nombre?
                  </p>
                  <p className="text-sm font-bold text-[#111816] leading-tight mt-0.5">
                    Agregar nombre en el lienzo
                  </p>
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  <span className="text-xs font-semibold text-primary">
                    Gratis
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={includePetInscription}
                    aria-label="Activar nombre en el lienzo"
                    onClick={() =>
                      onTogglePetInscription(!includePetInscription)
                    }
                    className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors cursor-pointer ${
                      includePetInscription ? "bg-[#111816]" : "bg-stone-300"
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                        includePetInscription ? "translate-x-6" : "translate-x-1"
                      }`}
                    />
                  </button>
                </div>
              </div>

              {includePetInscription && (
                <div className="pt-2 border-t border-stone-100 space-y-3 animate-in fade-in duration-150">
                  <input
                    type="text"
                    maxLength={24}
                    value={petInscriptionName}
                    onChange={(e) =>
                      onChangePetInscriptionName(e.target.value)
                    }
                    placeholder="Ej. Luna, Rocky, Milo..."
                    className="w-full rounded-xl border border-stone-200 px-3.5 py-2.5 text-sm text-[#111816] placeholder:text-stone-400 focus:outline-none focus:border-primary"
                  />

                  {isPencilStyle && (
                    <input
                      type="text"
                      maxLength={110}
                      value={dedicationNote}
                      onChange={(e) => onChangeDedicationNote(e.target.value)}
                      placeholder="Dedicatoria opcional (ej. Siempre en nuestros corazones)"
                      className="w-full rounded-xl border border-stone-200 px-3.5 py-2.5 text-sm text-[#111816] placeholder:text-stone-400 focus:outline-none focus:border-primary"
                    />
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* ================================================================= */}
      {/* BARRA INFERIOR FIJA ESTILO FRAME & TAIL                           */}
      {/* ================================================================= */}
      <div className="fixed bottom-0 inset-x-0 sm:sticky z-30 w-full bg-white/95 backdrop-blur-md sm:bg-white border-t border-stone-200/90 shadow-[0_-6px_22px_-10px_rgba(17,24,22,0.12)]">
        <div className="max-w-[1160px] mx-auto px-4 sm:px-6 lg:px-8 pt-2.5 pb-[max(0.7rem,env(safe-area-inset-bottom))] sm:py-4 flex items-center justify-between gap-3">
          <div className="hidden sm:block min-w-0">
            <p className="text-sm sm:text-[15px] font-bold text-[#111816] truncate">
              {shortFrameSummary}
            </p>
            <p className="text-xs text-stone-500 mt-0.5 truncate">
              {showDigitalDownloadCard
                ? `${displayedSizeDim} · Digital HD incluido · Delivery Lima incluido`
                : `${displayedSizeDim} · Impresión Fine Art 300 DPI · Delivery Lima incluido`}
            </p>
          </div>

          <div className="w-full sm:w-auto flex items-center shrink-0">
            <button
              type="button"
              onClick={() => onAddToCart(true)}
              className="w-full sm:w-auto h-12 sm:h-[52px] px-7 sm:px-10 rounded-full bg-[#111816] hover:bg-primary text-white text-[14.5px] sm:text-[15px] font-semibold inline-flex items-center justify-center gap-2 shadow-sm transition-all active:scale-[0.98] cursor-pointer whitespace-nowrap tabular-nums"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>
                {ctaLabel} · S/ {formatPen(unitPricePen)}
              </span>
              {originalUnitPricePen && (
                <span className="text-xs text-white/60 line-through font-normal">
                  S/ {formatPen(originalUnitPricePen)}
                </span>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* ================================================================= */}
      {/* LIGHTBOX ZOOM AMPLIADO                                            */}
      {/* ================================================================= */}
      {isZoomOpen && mounted && typeof document !== "undefined" &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Vista ampliada del cuadro"
            className="fixed inset-0 z-[140] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-150"
            onClick={() => setIsZoomOpen(false)}
          >
            <button
              type="button"
              onClick={() => setIsZoomOpen(false)}
              aria-label="Cerrar vista ampliada"
              className="absolute top-4 right-4 z-20 w-10 h-10 rounded-full bg-white/95 text-[#111816] shadow-lg flex items-center justify-center cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div
              onClick={(e) => e.stopPropagation()}
              className="max-w-3xl w-full flex items-center justify-center"
            >
              <div
                style={{
                  ...frameVisual.outerStyle,
                  width: `min(88vw, calc(76vh * ${aspectRatioValue.toFixed(6)} + ${framePadPx}px))`,
                }}
                className="relative"
              >
                <div
                  style={{
                    ...frameVisual.innerStyle,
                    aspectRatio: `${oriented.widthCm} / ${oriented.heightCm}`,
                  }}
                  className="relative w-full overflow-hidden bg-stone-900"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={imageUrl}
                    alt={designName}
                    draggable={false}
                    onContextMenu={(e) => e.preventDefault()}
                    style={{ objectPosition: cropObjectPosition }}
                    className="w-full h-full object-cover select-none"
                  />
                </div>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
