"use client";

import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useModalBackNavigation } from "@/lib/useModalBackNavigation";
import {
  ArrowRight,
  ArrowUp,
  Check,
  ChevronRight,
  Frame,
  Home,
  Move,
  PenTool,
  RefreshCw,
  RotateCcw,
  Ruler,
  Share2,
  ShoppingBag,
  Sparkles,
  Tag,
  Truck,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import type { FrameOption } from "@/lib/print-export";
import type { ResolvedPrintPreset } from "@/lib/pricing-discounts";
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
import { SizeSelectorGrid } from "@/components/canvas/SizeSelectorGrid";
import { FrameSelectorList } from "@/components/canvas/FrameSelectorList";
import {
  CouponInputBox,
  type AppliedCouponClient,
} from "@/components/CouponInputBox";
import { PetInscriptionColorPicker } from "@/components/canvas/PetInscriptionColorPicker";
import { WhatsappAssistButton } from "@/components/WhatsappAssistButton";
import {
  getPetInscriptionCssStyle,
  resolvePetInscriptionColor,
  type PetInscriptionColorId,
} from "@/lib/pet-inscription";
import { PENCIL_DEDICATION_PRESETS } from "@/lib/pencil-portrait";

interface MobileFotolienzoAppShellProps {
  imageUrl: string;
  alt: string;
  orientation: CanvasOrientation;
  photoDimensions?: { width: number; height: number } | null;
  cropPosition?: CropPosition;
  onChangeCropPosition?: (next: CropPosition) => void;
  catalogSizes: ResolvedPrintPreset[];
  selectedSize: ResolvedPrintPreset;
  onSelectSize: (preset: ResolvedPrintPreset) => void;
  catalogFrames: FrameOption[];
  selectedFrame: FrameOption;
  onSelectFrame: (frame: FrameOption) => void;
  onPreviewFrame: (frame: FrameOption) => void;
  includePetInscription: boolean;
  onTogglePetInscription: (enabled: boolean) => void;
  petInscriptionName: string;
  onChangePetInscriptionName: (value: string) => void;
  petInscriptionColor?: PetInscriptionColorId;
  onChangePetInscriptionColor?: (color: PetInscriptionColorId) => void;
  unitPrice: number;
  basePricePen: number;
  compareAtPricePen?: number;
  appliedCoupon: AppliedCouponClient | null;
  couponDiscountPen: number;
  couponDisabledReason?: string | null;
  nonStackablePromoSavings?: number;
  couponValidationSubtotal?: number;
  couponReplacedPromo?: boolean;
  extraSavingsOverPromo?: number;
  onApplyCoupon: (coupon: AppliedCouponClient) => void;
  onRemoveCoupon: () => void;
  onChangePhoto: () => void;
  onOpenShareModal?: () => void;
  onContinue: () => void;
  ctaLabel?: string;
  productType?: "fotolienzo" | "retrato_lapiz" | "cuadros_duo";
  productTitle?: string;
  inscriptionLayout?: "corner-diagonal" | "bottom-centered";
  dedicationQuote?: string;
  onChangeDedicationQuote?: (value: string) => void;
  proposalsSlot?: React.ReactNode;
}

type ActiveSheet = "size" | "frame" | "name" | "details" | null;

function formatPenChip(amount: number): string {
  const rounded = Number(amount.toFixed(2));
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2);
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

export function MobileFotolienzoAppShell({
  imageUrl,
  alt,
  orientation,
  photoDimensions,
  cropPosition,
  onChangeCropPosition,
  catalogSizes,
  selectedSize,
  onSelectSize,
  catalogFrames,
  selectedFrame,
  onSelectFrame,
  onPreviewFrame,
  includePetInscription,
  onTogglePetInscription,
  petInscriptionName,
  onChangePetInscriptionName,
  petInscriptionColor = "white",
  onChangePetInscriptionColor,
  unitPrice,
  basePricePen,
  compareAtPricePen,
  appliedCoupon,
  couponDiscountPen,
  couponDisabledReason = null,
  nonStackablePromoSavings = 0,
  couponValidationSubtotal,
  couponReplacedPromo = false,
  extraSavingsOverPromo = 0,
  onApplyCoupon,
  onRemoveCoupon,
  onChangePhoto,
  onOpenShareModal,
  onContinue,
  ctaLabel = "Continuar",
  productType = "fotolienzo",
  productTitle = "Fotolienzo Personalizado",
  inscriptionLayout = "corner-diagonal",
  dedicationQuote = "",
  onChangeDedicationQuote,
  proposalsSlot,
}: MobileFotolienzoAppShellProps) {
  const [viewMode, setViewMode] = useState<"canvas" | "room">("canvas");
  const [activeSheet, setActiveSheet] = useState<ActiveSheet>(null);
  const [isZoomOpen, setIsZoomOpen] = useState(false);

  useModalBackNavigation(isZoomOpen, () => setIsZoomOpen(false));
  useModalBackNavigation(Boolean(activeSheet), () => setActiveSheet(null));
  const [mobileZoomScale, setMobileZoomScale] = useState<number>(1);
  const [isFramingMode, setIsFramingMode] = useState(false);
  const [isDraggingCrop, setIsDraggingCrop] = useState(false);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const faceRef = useRef<HTMLDivElement | null>(null);
  const suppressNextClickRef = useRef(false);
  const dragRef = useRef<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    startX: number;
    startY: number;
    didDrag: boolean;
  } | null>(null);
  const [showStickyPreview, setShowStickyPreview] = useState(false);
  const [headerHeight, setHeaderHeight] = useState<number>(96);

  // Medir dinámicamente la altura real del <header> para que la mini-barra sticky
  // siempre quede justo debajo sin superponerse en ningún dispositivo móvil.
  useEffect(() => {
    const headerEl = document.querySelector("header");
    if (!headerEl) return;
    const updateHeight = () => {
      const h = Math.round(headerEl.getBoundingClientRect().height);
      if (h > 0) setHeaderHeight(h);
    };
    updateHeight();
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(updateHeight);
      ro.observe(headerEl);
    }
    window.addEventListener("resize", updateHeight);
    return () => {
      ro?.disconnect();
      window.removeEventListener("resize", updateHeight);
    };
  }, []);

  useEffect(() => {
    const el = stageRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        setShowStickyPreview(
          !entry.isIntersecting && entry.boundingClientRect.top < headerHeight,
        );
      },
      {
        threshold: 0.12,
        rootMargin: `-${headerHeight}px 0px 0px 0px`,
      },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [headerHeight]);

  const scrollToStage = () => {
    const el = stageRef.current;
    if (!el) return;
    const top =
      el.getBoundingClientRect().top + window.scrollY - headerHeight - 8;
    window.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
  };

  const frameVisual = getVisualFramePresentation(selectedFrame);
  const oriented = formatOrientedDimensions(selectedSize, orientation);
  const roomCoords = getRoomFrameCoordsForSize(selectedSize, orientation);
  const hasName = includePetInscription && Boolean(petInscriptionName.trim());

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
    ? Math.max(1.5, Math.min(4, Number((roomCoords.width * 0.1).toFixed(1))))
    : 0;
  const petNameTrimmed = petInscriptionName.trim();

  useEffect(() => {
    if (!canInteractivePan && isFramingMode) {
      setIsFramingMode(false);
    }
  }, [canInteractivePan, isFramingMode]);

  const handleFacePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!canInteractivePan) return;
    // En touch solo capturamos arrastre cuando el modo Encuadrar está activo (no secuestrar scroll)
    if (e.pointerType !== "mouse" && !isFramingMode) return;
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
    if (wasDrag) {
      suppressNextClickRef.current = true;
      window.setTimeout(() => {
        suppressNextClickRef.current = false;
      }, 60);
    }
    if (allowOpenZoom && !wasDrag && !isFramingMode) {
      setMobileZoomScale(1);
      setIsZoomOpen(true);
    }
  };

  const finalPrice = Math.max(0, Number((unitPrice - couponDiscountPen).toFixed(2)));
  const savingsPen =
    !couponReplacedPromo && compareAtPricePen && compareAtPricePen > basePricePen
      ? Number((compareAtPricePen - basePricePen).toFixed(2))
      : 0;
  const originalDisplayPrice =
    savingsPen > 0 ? Number((unitPrice + savingsPen).toFixed(2)) : null;
  const promoBadgeLabel =
    !couponReplacedPromo && selectedSize.isPromoApplied
      ? selectedSize.promoBadgeLabel
      : null;
  const nonStackablePromoLabel =
    selectedSize.promoCampaignLabel && selectedSize.promoBadgeLabel
      ? `${selectedSize.promoCampaignLabel} (${selectedSize.promoBadgeLabel})`
      : selectedSize.promoCampaignLabel || selectedSize.promoBadgeLabel || null;

  useEffect(() => {
    if (!activeSheet && !isZoomOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setActiveSheet(null);
        setIsZoomOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [activeSheet, isZoomOpen]);

  return (
    <div className="lg:hidden -mx-4 sm:mx-0 pb-28 space-y-2.5 animate-in fade-in duration-200">
      {/* MINI-VISTA PREVIA VIVA STICKY AL SCROLLEAR A MEDIDAS / MARCOS */}
      <div
        aria-hidden={!showStickyPreview}
        style={{ top: `${headerHeight}px` }}
        className={`fixed inset-x-0 z-30 lg:hidden transition-all duration-200 ${
          showStickyPreview && !activeSheet && !isZoomOpen
            ? "translate-y-0 opacity-100"
            : "-translate-y-3 opacity-0 pointer-events-none"
        }`}
      >
        <div className="bg-[#FFFBF2]/95 backdrop-blur-md border-b border-[#E8DEC8] px-3 py-2 shadow-sm">
          <div className="max-w-lg mx-auto flex items-center justify-between gap-2.5">
            <button
              type="button"
              onClick={scrollToStage}
              className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
            >
              <div
                style={{
                  ...frameVisual.roomOuterStyle,
                  padding: frameVisual.isFramed ? "3px" : 0,
                }}
                className="w-10 h-12 rounded-[2px] overflow-hidden bg-stone-900 shadow-sm shrink-0 transition-all duration-200"
              >
                <img
                  src={imageUrl}
                  alt="Vista previa en vivo"
                  style={{ objectPosition: cropObjectPosition }}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="min-w-0 leading-tight">
                <p className="text-[11px] font-bold text-[#174B3D] truncate">
                  {oriented.cmDimensions} · {getShortFrameName(selectedFrame)}
                </p>
                <p className="text-[10px] text-stone-500 truncate mt-0.5">
                  {hasName
                    ? `Nombre: ${petInscriptionName.trim()}`
                    : "Vista previa actualizada en vivo"}
                </p>
              </div>
            </button>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setViewMode(viewMode === "room" ? "canvas" : "room");
                  scrollToStage();
                }}
                className="px-2.5 py-1 rounded-full bg-white border border-[#D9C7AE] text-[#174B3D] text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Home className="w-3 h-3 text-[#c6a26c]" />
                <span>{viewMode === "room" ? "Cuadro" : "En Sala"}</span>
              </button>
              <button
                type="button"
                onClick={scrollToStage}
                aria-label="Volver arriba a ver el fotolienzo"
                className="w-7 h-7 rounded-full bg-[#174B3D]/10 text-[#174B3D] flex items-center justify-center cursor-pointer"
              >
                <ArrowUp className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 1. STAGE PRINCIPAL COMPACTO + CONTROLES RÁPIDOS (UNIFICADO CON ESTILOS PERSONALIZADOS) */}
      <div className="rounded-none sm:rounded-3xl overflow-hidden bg-white border-y sm:border border-cream-200 shadow-card">
        {/* Barra superior de modos */}
        <div
          ref={stageRef}
          className="px-3 pt-3 pb-2 flex items-center justify-between gap-2 bg-[#F8F3EA] scroll-mt-20"
        >
          <div className="inline-flex items-center p-0.5 rounded-full bg-white border border-cream-200 shadow-2xs">
            <button
              type="button"
              onClick={() => setViewMode("canvas")}
              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-[11px] font-bold transition-all cursor-pointer ${
                viewMode === "canvas"
                  ? "bg-[#174B3D] text-white shadow-2xs"
                  : "text-stone-600"
              }`}
            >
              <Frame className="w-3 h-3" />
              <span>Cuadro</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode("room")}
              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-[11px] font-bold transition-all cursor-pointer ${
                viewMode === "room"
                  ? "bg-[#174B3D] text-white shadow-2xs"
                  : "text-stone-600"
              }`}
            >
              <Home className="w-3 h-3 text-[#c6a26c]" />
              <span>En Sala</span>
            </button>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {onOpenShareModal && (
              <button
                type="button"
                onClick={onOpenShareModal}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-white hover:bg-cream-50 border border-[#D9C7AE] text-[11px] font-bold text-[#174B3D] shadow-2xs transition-colors cursor-pointer"
                aria-label="Compartir tu fotolienzo"
              >
                <Share2 className="w-3 h-3 text-[#94713F]" />
                <span>Compartir</span>
              </button>
            )}
            <button
              type="button"
              onClick={onChangePhoto}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-white hover:bg-cream-50 border border-[#D9C7AE] text-[11px] font-bold text-[#174B3D] shadow-2xs transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3 h-3 text-[#94713F]" />
              <span>Cambiar</span>
            </button>
          </div>
        </div>

        {/* Viewport Visual */}
        <div
          className={`relative flex flex-col items-center justify-center overflow-hidden select-none ${
            viewMode === "room"
              ? "px-1.5 pt-1.5 pb-2 bg-[#ece9e2]/60"
              : "px-3 pt-4 pb-12 min-h-[370px] bg-[#F8F3EA]"
          }`}
        >
          {viewMode === "canvas" ? (
            <div
              style={{
                ...frameVisual.outerStyle,
                width: `min(100%, calc(365px * ${aspectRatioValue.toFixed(6)} + ${framePadPx}px))`,
              }}
              className={`relative transition-[width,padding,box-shadow] duration-300 select-none ${
                isFramingMode
                  ? "ring-2 ring-[#174B3D] ring-offset-2 ring-offset-[#F8F3EA]"
                  : ""
              }`}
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
                ref={faceRef}
                role="button"
                tabIndex={0}
                onPointerDown={handleFacePointerDown}
                onPointerMove={handleFacePointerMove}
                onPointerUp={(e) => finishPointerDrag(e, true)}
                onPointerCancel={(e) => finishPointerDrag(e, false)}
                onClick={() => {
                  if (suppressNextClickRef.current || isFramingMode) return;
                  setMobileZoomScale(1);
                  setIsZoomOpen(true);
                }}
                style={{
                  ...frameVisual.innerStyle,
                  aspectRatio: `${oriented.widthCm} / ${oriented.heightCm}`,
                  containerType: "inline-size",
                }}
                className={`relative w-full overflow-hidden bg-stone-900 transition-[aspect-ratio] duration-300 ${
                  isFramingMode
                    ? "touch-none cursor-grab active:cursor-grabbing"
                    : "cursor-pointer"
                }`}
              >
                <img
                  src={imageUrl}
                  alt={alt}
                  draggable={false}
                  style={{ objectPosition: cropObjectPosition }}
                  className="block w-full h-full object-cover select-none pointer-events-none"
                />

                {/* Guías de tercios al ajustar encuadre */}
                {(isFramingMode || isDraggingCrop) && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 z-30"
                  >
                    <div className="absolute inset-x-0 top-1/3 border-t border-white/50" />
                    <div className="absolute inset-x-0 top-2/3 border-t border-white/50" />
                    <div className="absolute inset-y-0 left-1/3 border-l border-white/50" />
                    <div className="absolute inset-y-0 left-2/3 border-l border-white/50" />
                  </div>
                )}

                {inscriptionLayout === "bottom-centered" ? (
                  (hasName || dedicationQuote.trim()) && (
                    <div
                      className="pointer-events-none select-none absolute inset-x-0 bottom-0 z-20 flex flex-col items-center text-center px-[7%] pb-[5%] pt-[12%]"
                      style={{
                        background:
                          "linear-gradient(to top, rgba(255,255,255,0.92) 0%, rgba(255,255,255,0.72) 55%, rgba(255,255,255,0) 100%)",
                      }}
                    >
                      {hasName && (
                        <span
                          className="block leading-[1.05] text-[#1C1917]"
                          style={{
                            fontFamily: "var(--font-kaushan), cursive",
                            fontSize: "clamp(14px, 9.2cqw, 36px)",
                          }}
                        >
                          {petNameTrimmed}
                        </span>
                      )}
                      {dedicationQuote.trim() && (
                        <span
                          className="block mt-1 italic font-serif text-[#292524] leading-[1.3] max-w-[92%]"
                          style={{
                            fontSize: "clamp(9px, 3.6cqw, 14px)",
                          }}
                        >
                          &ldquo;
                          {dedicationQuote
                            .trim()
                            .replace(/^[“”"']+|[“”"']+$/g, "")
                            .trim()}
                          &rdquo;
                        </span>
                      )}
                    </div>
                  )
                ) : (
                  hasName && (
                    <div
                      style={{ bottom: "8%", right: "8%" }}
                      className="pointer-events-none select-none absolute z-20 max-w-[78%] text-right transform -rotate-[6deg] origin-bottom-right"
                    >
                      <span
                        style={getPetInscriptionCssStyle(petInscriptionColor, {
                          fontSize: getResponsiveInscriptionFontSize(
                            petNameTrimmed,
                            { minPx: 12, maxPx: 38 },
                          ),
                        })}
                        className="font-brush tracking-wide font-normal leading-none whitespace-nowrap block"
                      >
                        {petNameTrimmed}
                      </span>
                    </div>
                  )
                )}
              </div>
            </div>
          ) : (
            <div
              role="button"
              tabIndex={0}
              onClick={() => {
                setMobileZoomScale(1.75);
                setIsZoomOpen(true);
              }}
              className="relative w-full max-w-[460px] rounded-xl overflow-hidden border border-cream-200 bg-[#EFEFEF] shadow-sm mx-auto cursor-pointer"
            >
              <img
                src="/images/room-sizes-reference-2.png"
                alt="Escala de tamaños en sala"
                draggable={false}
                className="block w-full h-auto pointer-events-none select-none mx-auto"
              />
                <div
                  style={{
                    left: "50%",
                    transform: "translateX(-50%)",
                    bottom: `${roomCoords.bottom}%`,
                    width: `${roomCoords.width}%`,
                    height: `${roomCoords.height}%`,
                  }}
                  className="absolute transition-all duration-500 ease-out z-10"
                >
                  <div className="pointer-events-none absolute -top-5 left-1/2 -translate-x-1/2 bg-stone-900/85 text-white text-[8px] font-semibold px-1.5 py-0.5 rounded-full shadow-xs border border-white/15 whitespace-nowrap">
                    {oriented.cmDimensions}
                  </div>
                  <div
                    style={{
                      ...frameVisual.roomOuterStyle,
                      padding: frameVisual.isFramed ? `${roomFramePadPx}px` : 0,
                    }}
                    className="relative w-full h-full rounded-xs shadow-[0_10px_24px_rgba(0,0,0,0.45)] ring-1 ring-black/20 overflow-hidden bg-stone-900"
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
                      {inscriptionLayout === "bottom-centered" ? (
                        hasName && (
                          <div className="pointer-events-none select-none absolute inset-x-0 bottom-[4%] z-20 flex flex-col items-center text-center px-[6%]">
                            <span
                              className="block leading-none text-[#1C1917] truncate max-w-full"
                              style={{
                                fontFamily: "var(--font-kaushan), cursive",
                                fontSize: "clamp(4px, 9cqw, 14px)",
                              }}
                            >
                              {petNameTrimmed}
                            </span>
                          </div>
                        )
                      ) : (
                        hasName && (
                          <div
                            style={{ bottom: "8%", right: "8%" }}
                            className="absolute z-20 pointer-events-none select-none max-w-[82%] text-right transform -rotate-[6deg] origin-bottom-right"
                          >
                            <span
                              style={getPetInscriptionCssStyle(
                                petInscriptionColor,
                                {
                                  fontSize: getResponsiveInscriptionFontSize(
                                    petNameTrimmed,
                                    { minPx: 2.5, maxPx: 18 },
                                  ),
                                  WebkitTextStroke: `0.25px ${resolvePetInscriptionColor(petInscriptionColor).strokeRgba}`,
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
            </div>
          )}

          {/* Barra inferior del viewport: Proporción real / Encuadrar (izq.) + Zoom (der.) */}
          {viewMode === "canvas" ? (
            <div className="absolute bottom-2.5 inset-x-3 z-20 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                {canInteractivePan ? (
                  isFramingMode ? (
                    <>
                      <button
                        type="button"
                        onClick={() => setIsFramingMode(false)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#174B3D] text-white text-[11px] font-bold shadow-md cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5 text-[#c6a26c]" />
                        <span>Listo</span>
                      </button>
                      {isMovedFromCenter && onChangeCropPosition && (
                        <button
                          type="button"
                          onClick={() =>
                            onChangeCropPosition({ ...DEFAULT_CROP_POSITION })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-white/95 border border-[#D9C7AE] text-stone-700 text-[11px] font-semibold shadow-sm cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Centrar</span>
                        </button>
                      )}
                      <span className="text-[10px] font-medium text-stone-600 truncate">
                        Arrastra la foto
                      </span>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => setIsFramingMode(true)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/95 hover:bg-white border border-[#D9C7AE] text-[#174B3D] text-[11px] font-bold shadow-sm active:scale-95 transition-transform cursor-pointer"
                      >
                        <Move className="w-3.5 h-3.5 text-[#94713F]" />
                        <span>Encuadrar</span>
                      </button>
                      <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-white/80 border border-cream-200 text-[10px] font-semibold text-stone-600">
                        <Ruler className="w-3 h-3 text-[#174B3D]" />
                        <span>{oriented.cmDimensions}</span>
                      </span>
                    </>
                  )
                ) : (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/85 border border-cream-200 text-[10px] font-semibold text-stone-700">
                    <Ruler className="w-3 h-3 text-[#174B3D]" />
                    <span>Proporción real · {oriented.cmDimensions}</span>
                  </span>
                )}
              </div>

              {!isFramingMode && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileZoomScale(1);
                    setIsZoomOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-stone-900/85 hover:bg-stone-900 text-white text-[11px] font-bold shadow-lg backdrop-blur-sm border border-white/15 active:scale-95 transition-transform cursor-pointer shrink-0"
                  aria-label="Hacer zoom al fotolienzo"
                >
                  <ZoomIn className="w-3.5 h-3.5 text-[#c6a26c]" />
                  <span>Zoom</span>
                </button>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                setMobileZoomScale(1.75);
                setIsZoomOpen(true);
              }}
              className="absolute bottom-3 right-3 z-20 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-stone-900/85 hover:bg-stone-900 text-white text-[11px] font-bold shadow-lg backdrop-blur-sm border border-white/15 active:scale-95 transition-transform cursor-pointer"
              aria-label="Hacer zoom al fotolienzo"
            >
              <ZoomIn className="w-3.5 h-3.5 text-[#c6a26c]" />
              <span>Zoom</span>
            </button>
          )}
        </div>

        {/* 2. CONFIGURADOR VISUAL POR PASOS (1. MEDIDA · 2. MARCO · 3. EXTRAS) */}
        <div className="px-2.5 py-3 space-y-2.5 bg-[#FAF6EE] border-t border-cream-200/80">
          {proposalsSlot}
          {/* Título compacto */}
          <div className="flex items-center justify-between gap-2 px-1">
            <h2 className="font-serif text-lg font-bold text-stone-900 leading-tight truncate">
              {productTitle}
            </h2>
            {originalDisplayPrice && savingsPen > 0 ? (
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded-full border shrink-0 ${
                  promoBadgeLabel
                    ? "bg-red-50 text-[#DC2626] border-red-200"
                    : "bg-emerald-50 text-emerald-700 border-emerald-200"
                }`}
              >
                {promoBadgeLabel || `-S/ ${savingsPen.toFixed(0)}`}
              </span>
            ) : couponDiscountPen > 0 && appliedCoupon ? (
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full border bg-emerald-50 text-emerald-700 border-emerald-200 shrink-0">
                {appliedCoupon.type === "percentage"
                  ? `-${appliedCoupon.value}%`
                  : `-S/ ${couponDiscountPen.toFixed(0)}`}
              </span>
            ) : null}
          </div>

          {/* CARD 1: MEDIDA */}
          <div className="bg-white rounded-2xl border border-cream-200 p-3 shadow-2xs space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold text-stone-900 truncate">
                1. Medida{" "}
                <span className="font-normal text-stone-500">
                  · {oriented.cmDimensions}
                </span>
              </p>
              <button
                type="button"
                onClick={() => setActiveSheet("size")}
                className="text-[11px] font-semibold text-[#174B3D] underline underline-offset-2 shrink-0 cursor-pointer"
              >
                Guía de tamaños
              </button>
            </div>

            <div className="grid grid-cols-6 gap-2">
              {catalogSizes.map((preset, idx) => {
                const isSelected = selectedSize.id === preset.id;
                const dims = formatOrientedDimensions(preset, orientation);
                const frameMod = selectedFrame?.priceModifierPen || 0;
                const chipPrice = preset.pricePen + frameMod;
                const hasComparePrice = Boolean(
                  !couponReplacedPromo &&
                    preset.compareAtPricePen &&
                    preset.compareAtPricePen > preset.pricePen,
                );
                const compareChipPrice = hasComparePrice
                  ? (preset.compareAtPricePen || 0) + frameMod
                  : null;
                const isPopularSize =
                  preset.id === "size-40x60" ||
                  (dims.cmDimensions.includes("40") &&
                    dims.cmDimensions.includes("60"));
                const spanCls =
                  catalogSizes.length === 5 && idx >= 3
                    ? "col-span-3"
                    : "col-span-2";
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onSelectSize(preset)}
                    className={`${spanCls} relative flex flex-col items-center justify-center px-1.5 py-2.5 rounded-xl text-center transition-all cursor-pointer active:scale-[0.98] ${
                      isSelected
                        ? "border-2 border-[#174B3D] bg-[#174B3D]/[0.05] shadow-2xs"
                        : "border border-cream-200 bg-white hover:border-stone-300"
                    }`}
                  >
                    {isPopularSize && (
                      <span className="absolute -top-2 left-1/2 -translate-x-1/2 px-1.5 py-0.5 rounded-full bg-[#174B3D] text-[#f4dcab] text-[8px] font-extrabold uppercase tracking-wider whitespace-nowrap shadow-2xs">
                        Más elegido
                      </span>
                    )}
                    <span
                      className={`text-[11px] font-bold leading-tight whitespace-nowrap ${
                        isSelected ? "text-[#174B3D]" : "text-stone-900"
                      }`}
                    >
                      {dims.cmDimensions}
                    </span>
                    <div className="flex items-baseline justify-center gap-1 mt-1 leading-none">
                      {compareChipPrice && (
                        <span className="text-[9.5px] text-stone-400 line-through tabular-nums whitespace-nowrap">
                          S/ {formatPenChip(compareChipPrice)}
                        </span>
                      )}
                      <span
                        className={`text-[11.5px] font-extrabold tabular-nums whitespace-nowrap ${
                          isSelected
                            ? "text-[#174B3D]"
                            : compareChipPrice
                              ? "text-[#DC2626]"
                              : "text-stone-600"
                        }`}
                      >
                        S/ {formatPenChip(chipPrice)}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* CARD 2: MARCO */}
          <div className="bg-white rounded-2xl border border-cream-200 p-3 shadow-2xs space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold text-stone-900 truncate">
                2. Marco{" "}
                <span className="font-normal text-stone-500">
                  · {getShortFrameName(selectedFrame)}
                </span>
              </p>
              <button
                type="button"
                onClick={() => setActiveSheet("frame")}
                className="text-[11px] font-semibold text-[#174B3D] underline underline-offset-2 shrink-0 cursor-pointer"
              >
                Ver detalles
              </button>
            </div>

            <div className="flex flex-wrap justify-center gap-2">
              {catalogFrames.map((frame) => {
                const isSelected = selectedFrame.id === frame.id;
                const frameImg = frame.imageUrl || frame.images?.[0] || null;
                const isCanvas3D = frame.priceModifierPen === 0;
                const isPopularFrame =
                  frame.id === "frame-minimalist-black" ||
                  getShortFrameName(frame).toLowerCase() === "negro";
                return (
                  <button
                    key={frame.id}
                    type="button"
                    onClick={() => onSelectFrame(frame)}
                    className={`w-[calc(33.333%-6px)] flex flex-col items-center rounded-xl p-1.5 pb-2.5 text-center transition-all cursor-pointer active:scale-[0.98] ${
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
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span
                          className="w-full h-full flex items-center justify-center"
                          style={{
                            backgroundColor: frame.colorHex || "#174B3D",
                          }}
                        >
                          <Frame className="w-5 h-5 text-white/80" />
                        </span>
                      )}

                      <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded-full bg-white/95 text-[#174B3D] text-[9px] font-extrabold shadow-xs leading-none">
                        {isCanvas3D
                          ? "Incluido"
                          : `+S/ ${frame.priceModifierPen.toFixed(0)}`}
                      </span>

                      {isPopularFrame && (
                        <span className="absolute bottom-1 left-1/2 -translate-x-1/2 px-1.5 py-0.5 rounded-full bg-[#174B3D] text-white text-[8px] font-extrabold uppercase tracking-wider whitespace-nowrap shadow-xs">
                          Más pedido
                        </span>
                      )}
                    </div>

                    <p
                      className={`text-[11px] font-bold leading-tight mt-2 ${
                        isSelected ? "text-[#174B3D]" : "text-stone-900"
                      }`}
                    >
                      {getShortFrameName(frame)}
                    </p>
                    <p className="text-[10px] text-stone-500 leading-tight mt-0.5">
                      {isCanvas3D ? "Sin marco · 3D" : "Marco madera"}
                    </p>
                  </button>
                );
              })}
            </div>

            <p className="text-[11px] text-stone-500 leading-snug pt-0.5">
              Impresión HD en lienzo canvas 300 DPI. Llega tensado y listo para colgar.
            </p>
          </div>

          {/* CARD 3: EXTRAS */}
          <div className="bg-white rounded-2xl border border-cream-200 p-3 shadow-2xs space-y-2.5">
            <p className="text-xs font-bold text-stone-900">
              3. Extras{" "}
              <span className="font-normal text-stone-500">
                · {hasName ? petInscriptionName.trim() : "Opcional"}
              </span>
            </p>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setActiveSheet("name")}
                className={`flex items-center justify-between gap-1.5 px-3 py-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                  hasName
                    ? "bg-emerald-50/70 border-[#174B3D]/40 text-[#174B3D]"
                    : "bg-cream-50/70 border-cream-200 text-stone-800"
                }`}
              >
                <div className="min-w-0 flex items-center gap-2">
                  <PenTool className="w-3.5 h-3.5 text-[#94713F] shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold truncate">
                      {hasName
                        ? petInscriptionName.trim()
                        : inscriptionLayout === "bottom-centered"
                          ? "Nombre y dedicatoria"
                          : "Graba su nombre"}
                    </p>
                    <p className="text-[10px] text-emerald-700 font-semibold truncate">
                      {hasName || dedicationQuote.trim()
                        ? "Incluido ✓"
                        : inscriptionLayout === "bottom-centered"
                          ? "Gratis · Caligrafía"
                          : "Gratis · 4 colores"}
                    </p>
                  </div>
                </div>
                <ChevronRight className="w-3.5 h-3.5 text-stone-400 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => setActiveSheet("details")}
                className={`flex items-center justify-between gap-1.5 px-3 py-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                  appliedCoupon && couponDiscountPen > 0
                    ? "bg-emerald-50/70 border-[#174B3D]/40 text-[#174B3D]"
                    : "bg-cream-50/70 border-cream-200 text-stone-800"
                }`}
              >
                <div className="min-w-0 flex items-center gap-2">
                  <Tag className="w-3.5 h-3.5 text-[#94713F] shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold truncate">
                      {appliedCoupon && couponDiscountPen > 0
                        ? appliedCoupon.code
                        : "Cupón y envío"}
                    </p>
                    <p className="text-[10px] text-stone-500 truncate">
                      {appliedCoupon && couponDiscountPen > 0
                        ? `- S/ ${couponDiscountPen.toFixed(0)}`
                        : "Lima 3-5 días"}
                    </p>
                  </div>
                </div>
                <ChevronRight className="w-3.5 h-3.5 text-stone-400 shrink-0" />
              </button>
            </div>
          </div>

          <WhatsappAssistButton
            variant="compact"
            context={{
              stage: "studio",
              productType,
              orientation,
              sizeLabel: formatOrientedDimensions(
                selectedSize,
                orientation,
              ).cmDimensions,
              frameName: selectedFrame?.name || "Canvas - Estilo 3D",
              petName: hasName ? petInscriptionName.trim() : null,
              promoBadge:
                !couponReplacedPromo && selectedSize.promoBadgeLabel
                  ? `${selectedSize.promoBadgeLabel}${
                      selectedSize.promoCampaignLabel
                        ? ` · ${selectedSize.promoCampaignLabel}`
                        : ""
                    }`
                  : null,
              couponCode: appliedCoupon?.code || null,
              pricePen: finalPrice,
            }}
          />
        </div>
      </div>

      {/* BARRA INFERIOR FIJA (RESUMEN EN VIVO + PRECIO + AGREGAR) */}
      <div className="fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-cream-200 px-4 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-8px_24px_rgba(20,20,20,0.08)]">
        <div className="flex items-center justify-between gap-3 max-w-lg mx-auto">
          <div className="min-w-0">
            <p className="text-[11px] text-stone-500 truncate leading-tight">
              {oriented.cmDimensions} · {getShortFrameName(selectedFrame)}
              {hasName ? ` · ${petInscriptionName.trim()}` : ""}
            </p>
            <div className="flex items-baseline gap-1.5 mt-0.5">
              <span className="text-lg font-extrabold text-stone-900 leading-none tabular-nums">
                S/ {finalPrice.toFixed(2)}
              </span>
              {originalDisplayPrice && savingsPen > 0 ? (
                <span className="text-[11px] text-stone-400 line-through leading-none tabular-nums">
                  S/ {originalDisplayPrice.toFixed(2)}
                </span>
              ) : couponDiscountPen > 0 && appliedCoupon ? (
                <span className="text-[11px] text-stone-400 line-through leading-none tabular-nums">
                  S/ {unitPrice.toFixed(2)}
                </span>
              ) : null}
            </div>
            <p className="text-[9.5px] font-semibold text-emerald-700 flex items-center gap-1 mt-0.5">
              <Truck className="w-2.5 h-2.5 shrink-0" />
              <span>Delivery incluido Lima</span>
            </p>
          </div>

          <button
            type="button"
            onClick={onContinue}
            className="px-6 py-3.5 rounded-full bg-[#174B3D] hover:bg-[#11392E] text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-md active:scale-[0.98] transition-all cursor-pointer shrink-0"
          >
            <span>{ctaLabel}</span>
            <ArrowRight className="w-4 h-4 text-[#c6a26c] shrink-0" />
          </button>
        </div>
      </div>

      {/* BOTTOM SHEETS */}
      {activeSheet &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-[110] flex flex-col justify-end bg-stone-950/60 backdrop-blur-[1px] animate-in fade-in duration-150"
            onClick={() => setActiveSheet(null)}
          >
          <div
            className="bg-white rounded-t-3xl max-h-[84vh] overflow-y-auto p-5 space-y-4 shadow-2xl border-t border-cream-200 animate-in slide-in-from-bottom duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-cream-200">
              <div className="flex items-center gap-2 text-[#174B3D]">
                {activeSheet === "size" && <Ruler className="w-4 h-4 text-[#94713F]" />}
                {activeSheet === "frame" && <Frame className="w-4 h-4 text-[#94713F]" />}
                {activeSheet === "name" && <PenTool className="w-4 h-4 text-[#94713F]" />}
                {activeSheet === "details" && <Sparkles className="w-4 h-4 text-[#94713F]" />}
                <h3 className="font-serif text-lg font-bold text-stone-900">
                  {activeSheet === "size"
                    ? "Guía de tamaños (300 DPI)"
                    : activeSheet === "frame"
                      ? "Presentación y Marcos"
                      : activeSheet === "name"
                        ? "Nombre en el lienzo"
                        : "Cupón y detalles de envío"}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveSheet(null)}
                aria-label="Cerrar panel"
                className="w-8 h-8 rounded-full bg-cream-100 text-stone-700 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {activeSheet === "size" && (
              <SizeSelectorGrid
                variant="detailed"
                sizes={catalogSizes}
                selectedSize={selectedSize}
                frameModifierPen={selectedFrame?.priceModifierPen || 0}
                onSelect={(preset) => {
                  onSelectSize(preset);
                  setActiveSheet(null);
                }}
                orientation={orientation}
                photoDimensions={photoDimensions}
              />
            )}

            {activeSheet === "frame" && (
              <FrameSelectorList
                variant="detailed"
                frames={catalogFrames}
                selectedFrame={selectedFrame}
                onSelect={(frame) => {
                  onSelectFrame(frame);
                  setActiveSheet(null);
                }}
                onPreviewFrame={(frame) => {
                  setActiveSheet(null);
                  onPreviewFrame(frame);
                }}
              />
            )}

            {activeSheet === "name" && (
              <div className="space-y-4">
                <p className="text-xs text-stone-600 leading-relaxed">
                  {inscriptionLayout === "bottom-centered"
                    ? "Agrega el nombre caligráfico en negro y una frase o dedicatoria debajo del retrato a lápiz (opcional, sin costo adicional)."
                    : "Graba el nombre de tu mascota en tipografía pincel artística (elige entre 4 colores curados) en la esquina inferior derecha del fotolienzo (opcional, sin costo adicional)."}
                </p>

                {inscriptionLayout === "bottom-centered" ? (
                  <div className="space-y-3">
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
                        Nombre de tu mascota
                      </label>
                      <input
                        type="text"
                        maxLength={24}
                        value={petInscriptionName}
                        onChange={(e) => {
                          const v = e.target.value;
                          onChangePetInscriptionName(v);
                          onTogglePetInscription(Boolean(v.trim()));
                        }}
                        placeholder="Ej. Morita, Thiago, Luna..."
                        className="w-full px-4 py-3 rounded-2xl bg-cream-50 border border-cream-200 text-sm font-medium text-stone-900 focus:outline-none focus:border-[#174B3D]"
                      />
                    </div>
                    {onChangeDedicationQuote && (
                      <div className="space-y-2">
                        <label className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
                          Frase o dedicatoria debajo del nombre
                        </label>
                        <textarea
                          rows={2}
                          maxLength={110}
                          value={dedicationQuote}
                          onChange={(e) =>
                            onChangeDedicationQuote(e.target.value.slice(0, 110))
                          }
                          placeholder='Ej. "Gracias por tantos años de amor, siempre estarás en nuestro corazón"'
                          className="w-full px-4 py-2.5 rounded-2xl bg-cream-50 border border-cream-200 text-sm font-medium text-stone-900 focus:outline-none focus:border-[#174B3D] resize-none"
                        />
                        <div className="flex flex-wrap gap-1.5">
                          {PENCIL_DEDICATION_PRESETS.map((preset) => {
                            const active =
                              dedicationQuote.trim() === preset.quote;
                            return (
                              <button
                                key={preset.id}
                                type="button"
                                onClick={() =>
                                  onChangeDedicationQuote(
                                    active ? "" : preset.quote,
                                  )
                                }
                                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors cursor-pointer ${
                                  active
                                    ? "bg-[#174B3D] text-white border-[#174B3D]"
                                    : "bg-[#FAF5EB] text-[#174B3D] border-[#E8DEC8]"
                                }`}
                              >
                                {preset.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <>
                    <div className="flex items-center justify-between p-3.5 rounded-2xl bg-cream-50 border border-cream-200">
                      <span className="text-xs font-bold text-stone-800">
                        Incluir nombre en el cuadro
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onTogglePetInscription(!includePetInscription)
                        }
                        className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors cursor-pointer ${
                          includePetInscription
                            ? "bg-[#174B3D] text-white"
                            : "bg-white border border-cream-200 text-stone-600"
                        }`}
                      >
                        {includePetInscription ? "Activado" : "Desactivado"}
                      </button>
                    </div>

                    {includePetInscription && (
                      <div className="space-y-1.5">
                        <label className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
                          Nombre a grabar
                        </label>
                        <input
                          type="text"
                          maxLength={24}
                          value={petInscriptionName}
                          onChange={(e) =>
                            onChangePetInscriptionName(e.target.value)
                          }
                          placeholder="Ej. Apolo, Luna, Rocky..."
                          className="w-full px-4 py-3 rounded-2xl bg-cream-50 border border-cream-200 text-sm font-medium text-stone-900 focus:outline-none focus:border-[#174B3D]"
                        />
                        {onChangePetInscriptionColor && (
                          <PetInscriptionColorPicker
                            value={petInscriptionColor}
                            onChange={onChangePetInscriptionColor}
                          />
                        )}
                      </div>
                    )}
                  </>
                )}

                <button
                  type="button"
                  onClick={() => setActiveSheet(null)}
                  className="w-full py-3 rounded-full bg-[#174B3D] text-white text-xs font-bold cursor-pointer"
                >
                  Listo
                </button>
              </div>
            )}

            {activeSheet === "details" && (
              <div className="space-y-4">
                <div className="p-3.5 rounded-2xl bg-[#FFFBF2] border border-[#E8DEC8] space-y-1.5 text-xs text-stone-700">
                  <p className="font-bold text-[#174B3D] flex items-center gap-1.5">
                    <Truck className="w-3.5 h-3.5 text-[#94713F]" />
                    <span>Tiempos oficiales de entrega</span>
                  </p>
                  <p>• Lima Metropolitana: 3 a 5 días hábiles (envío incluido).</p>
                  <p>• Provincias: 5 a 7 días hábiles.</p>
                </div>

                <CouponInputBox
                  subtotal={couponValidationSubtotal ?? unitPrice}
                  appliedCoupon={
                    appliedCoupon
                      ? { ...appliedCoupon, discountAmount: couponDiscountPen }
                      : null
                  }
                  onApply={onApplyCoupon}
                  onRemove={onRemoveCoupon}
                  disabledReason={couponDisabledReason}
                  nonStackablePromoSavings={nonStackablePromoSavings}
                  nonStackablePromoLabel={nonStackablePromoLabel}
                  replacedPromoExtraSavings={
                    couponReplacedPromo ? extraSavingsOverPromo : 0
                  }
                />

                <button
                  type="button"
                  onClick={() => setActiveSheet(null)}
                  className="w-full py-3 rounded-full bg-[#174B3D] text-white text-xs font-bold cursor-pointer"
                >
                  Listo
                </button>
              </div>
            )}
          </div>
        </div>,
          document.body,
        )}

      {/* MODAL ZOOM FULLSCREEN (IDÉNTICO A ESTILOS PERSONALIZADOS: CUADRO Y SALA A ESCALA) */}
      {isZoomOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Vista ampliada de tu Fotolienzo"
            className="fixed inset-0 !mt-0 h-[100dvh] z-[120] bg-stone-950 flex flex-col"
            onContextMenu={(e) => e.preventDefault()}
          >
          {/* Barra superior */}
          <div className="px-4 py-3 flex items-center justify-between gap-2 border-b border-white/10 shrink-0">
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#c6a26c]">
                {viewMode === "room"
                  ? `Vista en Sala · ${oriented.cmDimensions}`
                  : `Vista Detallada · ${oriented.cmDimensions}`}
              </p>
              <p className="text-xs font-semibold text-white truncate">
                Fotolienzo · {getShortFrameName(selectedFrame)}
              </p>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() =>
                  setMobileZoomScale((s) => (s >= 2.2 ? 1 : s >= 1.5 ? 2.4 : 1.75))
                }
                className="px-2.5 py-1.5 rounded-full bg-white/15 hover:bg-white/25 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                {mobileZoomScale > 1.05 ? (
                  <ZoomOut className="w-3.5 h-3.5 text-[#c6a26c]" />
                ) : (
                  <ZoomIn className="w-3.5 h-3.5 text-[#c6a26c]" />
                )}
                <span>{mobileZoomScale === 1 ? "1x" : `${mobileZoomScale}x`}</span>
              </button>
              <button
                type="button"
                onClick={() => setIsZoomOpen(false)}
                aria-label="Cerrar zoom"
                className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Área desplazable con zoom real (sin recorte lateral ni barras visibles) */}
          <div className="flex-1 overflow-auto flex p-2.5 select-none [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {viewMode === "room" ? (
              <div
                className="relative m-auto shrink-0 rounded-2xl overflow-hidden bg-[#EFEFEF] shadow-2xl transition-[width] duration-200"
                style={{
                  width: `${Math.round(94 * mobileZoomScale)}vw`,
                  maxWidth: `${Math.round(480 * mobileZoomScale)}px`,
                }}
              >
                <img
                  src="/images/room-sizes-reference-2.png"
                  alt="Escala en sala ampliada"
                  draggable={false}
                  className="block w-full h-auto pointer-events-none"
                />
                <div
                  style={{
                    left: "50%",
                    transform: "translateX(-50%)",
                    bottom: `${roomCoords.bottom}%`,
                    width: `${roomCoords.width}%`,
                    height: `${roomCoords.height}%`,
                  }}
                  className="absolute transition-all duration-300 z-10"
                >
                  <div
                    style={{
                      ...frameVisual.roomOuterStyle,
                      padding: frameVisual.isFramed ? `${roomFramePadPx}px` : 0,
                    }}
                    className="relative w-full h-full rounded-[1px] shadow-xl ring-1 ring-black/25 overflow-hidden bg-stone-900"
                  >
                    <div
                      style={{ containerType: "inline-size" }}
                      className="relative w-full h-full overflow-hidden"
                    >
                      <img
                        src={imageUrl}
                        alt="Fotolienzo ampliado en sala"
                        draggable={false}
                        style={{ objectPosition: cropObjectPosition }}
                        className="w-full h-full object-cover pointer-events-none"
                      />
                      {hasName && (
                        <div
                          style={{ bottom: "8%", right: "8%" }}
                          className="absolute z-20 pointer-events-none select-none max-w-[82%] text-right transform -rotate-[6deg] origin-bottom-right"
                        >
                          <span
                            style={getPetInscriptionCssStyle(
                              petInscriptionColor,
                              {
                                fontSize: getResponsiveInscriptionFontSize(
                                  petNameTrimmed,
                                  { minPx: 3, maxPx: 22 },
                                ),
                                WebkitTextStroke: `0.3px ${resolvePetInscriptionColor(petInscriptionColor).strokeRgba}`,
                              },
                            )}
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
            ) : (
              <div
                className="m-auto shrink-0 transition-[width] duration-200"
                style={{
                  width: `${Math.round(94 * mobileZoomScale)}vw`,
                  maxWidth: `${Math.round(520 * mobileZoomScale)}px`,
                }}
              >
                <div
                  className="relative w-full select-none"
                  style={{
                    ...frameVisual.outerStyle,
                    padding: frameVisual.isFramed ? "8px" : 0,
                    borderRadius: frameVisual.isFramed ? "5px" : "0.5rem",
                    WebkitTouchCallout: "none",
                  }}
                >
                  <div
                    className="relative w-full overflow-hidden bg-stone-900"
                    style={{
                      ...frameVisual.innerStyle,
                      aspectRatio: `${oriented.widthCm} / ${oriented.heightCm}`,
                      containerType: "inline-size",
                      boxShadow: frameVisual.isFramed
                        ? "0 0 0 1.5px rgba(0, 0, 0, 0.6), 0 4px 12px rgba(0, 0, 0, 0.5)"
                        : frameVisual.innerStyle.boxShadow,
                    }}
                  >
                    <img
                      src={imageUrl}
                      alt={alt}
                      style={{ objectPosition: cropObjectPosition }}
                      className="block w-full h-full object-cover"
                    />
                    {inscriptionLayout === "bottom-centered" ? (
                      (hasName || dedicationQuote.trim()) && (
                        <div
                          className="pointer-events-none select-none absolute inset-x-0 bottom-0 z-20 flex flex-col items-center text-center px-[7%] pb-[5%] pt-[12%]"
                          style={{
                            background:
                              "linear-gradient(to top, rgba(255,255,255,0.92) 0%, rgba(255,255,255,0.72) 55%, rgba(255,255,255,0) 100%)",
                          }}
                        >
                          {hasName && (
                            <span
                              className="block leading-[1.05] text-[#1C1917]"
                              style={{
                                fontFamily: "var(--font-kaushan), cursive",
                                fontSize: "clamp(16px, 9.2cqw, 44px)",
                              }}
                            >
                              {petNameTrimmed}
                            </span>
                          )}
                          {dedicationQuote.trim() && (
                            <span
                              className="block mt-1 italic font-serif text-[#292524] leading-[1.3] max-w-[92%]"
                              style={{
                                fontSize: "clamp(10px, 3.6cqw, 16px)",
                              }}
                            >
                              &ldquo;
                              {dedicationQuote
                                .trim()
                                .replace(/^[“”"']+|[“”"']+$/g, "")
                                .trim()}
                              &rdquo;
                            </span>
                          )}
                        </div>
                      )
                    ) : (
                      hasName && (
                        <div
                          style={{ bottom: "8%", right: "8%" }}
                          className="pointer-events-none select-none absolute z-20 max-w-[78%] text-right transform -rotate-[6deg] origin-bottom-right"
                        >
                          <span
                            style={getPetInscriptionCssStyle(
                              petInscriptionColor,
                              {
                                fontSize: getResponsiveInscriptionFontSize(
                                  petNameTrimmed,
                                  { minPx: 14, maxPx: 44 },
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
              </div>
            )}
          </div>

          {/* Barra inferior: selector rápido de medidas en Sala + niveles de zoom */}
          <div className="px-4 py-3 border-t border-white/10 bg-stone-950 space-y-2 shrink-0">
            {viewMode === "room" && (
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                <span className="text-[10px] font-bold uppercase tracking-wider text-amber-400 shrink-0 mr-1">
                  Medida:
                </span>
                {catalogSizes.map((preset) => {
                  const isCurrent = selectedSize.id === preset.id;
                  const dims = formatOrientedDimensions(preset, orientation);
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => onSelectSize(preset)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                        isCurrent
                          ? "bg-[#174B3D] text-white ring-1 ring-[#c6a26c]"
                          : "bg-white/10 text-stone-300"
                      }`}
                    >
                      {dims.cmDimensions}
                    </button>
                  );
                })}
              </div>
            )}
            <div className="flex items-center justify-between gap-2 text-[11px] text-stone-400">
              <span>Desliza con el dedo para recorrer la imagen ampliada</span>
              <div className="flex items-center gap-1 shrink-0">
                {[1, 1.75, 2.4].map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setMobileZoomScale(lvl)}
                    className={`px-2 py-0.5 rounded-full font-bold text-[10px] cursor-pointer ${
                      Math.abs(mobileZoomScale - lvl) < 0.15
                        ? "bg-[#c6a26c] text-stone-950"
                        : "bg-white/10 text-stone-300"
                    }`}
                  >
                    {lvl === 1 ? "1x" : `${lvl}x`}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>,
          document.body,
        )}
    </div>
  );
}
