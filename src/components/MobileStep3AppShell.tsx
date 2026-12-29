"use client";

import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useModalBackNavigation } from "@/lib/useModalBackNavigation";
import {
  ArrowRight,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronRight,
  Columns,
  Download,
  Frame,
  Gift,
  Home,
  Loader2,
  Move,
  MoveHorizontal,
  PenTool,
  RefreshCw,
  RotateCcw,
  Ruler,
  Share2,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Tag,
  Truck,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import {
  CouponInputBox,
  type AppliedCouponClient,
} from "@/components/CouponInputBox";
import { ProtectedArtworkCanvas } from "@/components/ProtectedArtworkCanvas";
import { WhatsappAssistButton } from "@/components/WhatsappAssistButton";
import { PetInscriptionColorPicker } from "@/components/canvas/PetInscriptionColorPicker";
import {
  getPetInscriptionCssStyle,
  resolvePetInscriptionColor,
  type PetInscriptionColorId,
} from "@/lib/pet-inscription";
import type { FrameOption, PrintPreset } from "@/lib/print-export";
import type { ResolvedPrintPreset } from "@/lib/pricing-discounts";
import type { GeneratedVariant } from "@/lib/types";
import {
  type CanvasOrientation,
  type CropPosition,
  clamp01,
  computeCropOverflowInfo,
  formatCropObjectPosition,
  formatOrientedDimensions,
  getResponsiveInscriptionFontSize,
  type VisualFramePresentation,
} from "@/lib/canvas-visuals";

const DEFAULT_PORTRAIT_CROP: CropPosition = { x: 0.5, y: 0.22 };

export type { VisualFramePresentation };

interface MobileStep3AppShellProps {
  activeThemeName: string;
  isDoublePet: boolean;
  artworkUrl: string;
  artworkDimensions?: { width: number; height: number } | null;
  orientation?: CanvasOrientation;
  cropPosition?: CropPosition;
  onChangeCropPosition?: (next: CropPosition) => void;
  onArtworkDimensionsChange?: (dims: { width: number; height: number }) => void;
  petImage: string | null;
  generatedVariants: GeneratedVariant[];
  selectedVariantId: string | null;
  onSelectVariant: (variant: GeneratedVariant) => void;
  proposalsSlot?: React.ReactNode;
  viewMode: "fusion" | "compare" | "room";
  onChangeViewMode: (mode: "fusion" | "compare" | "room") => void;
  sliderPos: number;
  onChangeSliderPos: (pos: number) => void;
  currentRoomCoords: { bottom: number; width: number; height: number };
  catalogSizes: ResolvedPrintPreset[];
  selectedPrintPreset: ResolvedPrintPreset;
  onSelectPrintPreset: (preset: ResolvedPrintPreset) => void;
  catalogFrames: FrameOption[];
  selectedFrame: FrameOption;
  onSelectFrame: (frame: FrameOption) => void;
  visualFrame: VisualFramePresentation;
  currentUnitPrice: number;
  appliedCoupon?: AppliedCouponClient | null;
  couponDiscountPen?: number;
  nonStackablePromoSavings?: number;
  couponValidationSubtotal?: number;
  couponReplacedPromo?: boolean;
  extraSavingsOverPromo?: number;
  onApplyCoupon?: (coupon: AppliedCouponClient) => void;
  onRemoveCoupon?: () => void;
  includePetInscription: boolean;
  onTogglePetInscription: (enabled: boolean) => void;
  petInscriptionName: string;
  onChangePetInscriptionName: (value: string) => void;
  petInscriptionColor?: PetInscriptionColorId;
  onChangePetInscriptionColor?: (color: PetInscriptionColorId) => void;
  dedicationNote: string;
  onChangeDedicationNote: (value: string) => void;
  isExportingPrint: boolean;
  onDownloadSample: () => void;
  onOpenShareModal: () => void;
  onOrderClick: () => void;
  ctaLabel?: string;
  onUploadNewPhotos: () => void;
  onTryAnotherStyle: () => void;
  isSimulationJob: boolean;
  simulationNotice: string | null;
  isSendingQuotaAlert?: boolean;
  quotaAlertSent?: boolean;
  onSendQuotaAlert?: () => void;
}

type ActiveSheet = "size" | "frame" | "customize" | "details" | null;

// Activar en true en el futuro para volver a mostrar la Tarjeta de Dedicatoria en mobile
const SHOW_MOBILE_DEDICATION = false;
// Activar en true en el futuro para volver a mostrar el comparador Antes/Después
const SHOW_BEFORE_AFTER_COMPARATOR = false;

function formatPenChip(amount: number): string {
  const rounded = Number(amount.toFixed(2));
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2);
}

function getShortSizeLabel(preset: PrintPreset): string {
  const cleanCm = preset.cmDimensions.replace(/\s*\(.*?\)\s*/g, "").trim();
  return cleanCm || preset.tier;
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

export function MobileStep3AppShell({
  activeThemeName,
  isDoublePet,
  artworkUrl,
  artworkDimensions = null,
  orientation = "portrait",
  cropPosition,
  onChangeCropPosition,
  onArtworkDimensionsChange,
  petImage,
  generatedVariants,
  selectedVariantId,
  onSelectVariant,
  proposalsSlot,
  viewMode,
  onChangeViewMode,
  sliderPos,
  onChangeSliderPos,
  currentRoomCoords,
  catalogSizes,
  selectedPrintPreset,
  onSelectPrintPreset,
  catalogFrames,
  selectedFrame,
  onSelectFrame,
  visualFrame,
  currentUnitPrice,
  appliedCoupon = null,
  couponDiscountPen = 0,
  nonStackablePromoSavings = 0,
  couponValidationSubtotal,
  couponReplacedPromo = false,
  extraSavingsOverPromo = 0,
  onApplyCoupon,
  onRemoveCoupon,
  includePetInscription,
  onTogglePetInscription,
  petInscriptionName,
  onChangePetInscriptionName,
  petInscriptionColor = "white",
  onChangePetInscriptionColor,
  dedicationNote,
  onChangeDedicationNote,
  isExportingPrint,
  onDownloadSample,
  onOpenShareModal,
  onOrderClick,
  ctaLabel = "Continuar",
  onUploadNewPhotos,
  onTryAnotherStyle,
  isSimulationJob,
  simulationNotice,
  isSendingQuotaAlert = false,
  quotaAlertSent = false,
  onSendQuotaAlert,
}: MobileStep3AppShellProps) {
  const [activeSheet, setActiveSheet] = useState<ActiveSheet>(null);
  const [previewFrameModal, setPreviewFrameModal] = useState<{
    frame: FrameOption;
    activeIndex: number;
  } | null>(null);
  const [isDraggingSlider, setIsDraggingSlider] = useState(false);
  const [showMobileZoomModal, setShowMobileZoomModal] = useState(false);
  const [mobileZoomScale, setMobileZoomScale] = useState<number>(1.75);
  const [isFramingMode, setIsFramingMode] = useState(false);

  useModalBackNavigation(showMobileZoomModal, () => setShowMobileZoomModal(false));
  useModalBackNavigation(Boolean(previewFrameModal), () => setPreviewFrameModal(null));
  useModalBackNavigation(Boolean(activeSheet), () => setActiveSheet(null));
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

  // Mostrar mini-vista previa viva cuando el usuario baja a elegir Medida o Marco
  useEffect(() => {
    const el = stageRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        setShowStickyPreview(
          !entry.isIntersecting && entry.boundingClientRect.top < 0,
        );
      },
      { threshold: 0.12 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const scrollToStage = () => {
    stageRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const finalPrice = Math.max(
    0,
    Number((currentUnitPrice - couponDiscountPen).toFixed(2)),
  );
  const savingsPen =
    !couponReplacedPromo &&
    selectedPrintPreset.compareAtPricePen &&
    selectedPrintPreset.compareAtPricePen > selectedPrintPreset.pricePen
      ? Number(
          (
            selectedPrintPreset.compareAtPricePen - selectedPrintPreset.pricePen
          ).toFixed(2),
        )
      : 0;
  const originalPrice =
    savingsPen > 0 ? Number((currentUnitPrice + savingsPen).toFixed(2)) : null;
  const promoBadgeLabel =
    !couponReplacedPromo && selectedPrintPreset.isPromoApplied
      ? selectedPrintPreset.promoBadgeLabel
      : null;
  const nonStackablePromoLabel =
    selectedPrintPreset.promoCampaignLabel && selectedPrintPreset.promoBadgeLabel
      ? `${selectedPrintPreset.promoCampaignLabel} (${selectedPrintPreset.promoBadgeLabel})`
      : selectedPrintPreset.promoCampaignLabel ||
        selectedPrintPreset.promoBadgeLabel ||
        null;
  const oriented = formatOrientedDimensions(selectedPrintPreset, orientation);
  const shortSize = oriented.cmDimensions || getShortSizeLabel(selectedPrintPreset);
  const hasName = includePetInscription && Boolean(petInscriptionName.trim());
  const hasDedication = Boolean(dedicationNote.trim());
  const petNameTrimmed = petInscriptionName.trim();

  const normalizedCrop = {
    x:
      cropPosition && Number.isFinite(cropPosition.x)
        ? clamp01(cropPosition.x)
        : DEFAULT_PORTRAIT_CROP.x,
    y:
      cropPosition && Number.isFinite(cropPosition.y)
        ? clamp01(cropPosition.y)
        : DEFAULT_PORTRAIT_CROP.y,
  };
  const cropObjectPosition = formatCropObjectPosition(normalizedCrop);
  const overflow = computeCropOverflowInfo(
    artworkDimensions,
    oriented.widthCm,
    oriented.heightCm,
  );
  const canInteractivePan = Boolean(overflow.canPan && onChangeCropPosition);
  const isMovedFromDefault =
    Math.abs(normalizedCrop.x - DEFAULT_PORTRAIT_CROP.x) > 0.015 ||
    Math.abs(normalizedCrop.y - DEFAULT_PORTRAIT_CROP.y) > 0.015;
  const aspectRatioValue = oriented.widthCm / Math.max(1, oriented.heightCm);
  const framePadPx = visualFrame.isFramed ? 14 : 0;

  useEffect(() => {
    if (!canInteractivePan && isFramingMode) {
      setIsFramingMode(false);
    }
  }, [canInteractivePan, isFramingMode]);

  const handleFacePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!canInteractivePan) return;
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
      setShowMobileZoomModal(true);
    }
  };

  // Bloquear scroll del body mientras un bottom sheet o modal de zoom está abierto
  useEffect(() => {
    if (!activeSheet && !showMobileZoomModal) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setActiveSheet(null);
        setShowMobileZoomModal(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [activeSheet, showMobileZoomModal]);

  return (
    <div className="lg:hidden -mx-4 sm:mx-0 pb-28 space-y-2.5 animate-in fade-in duration-200">
      {/* MINI-VISTA PREVIA VIVA STICKY AL SCROLLEAR A MEDIDAS / MARCOS */}
      <div
        aria-hidden={!showStickyPreview}
        className={`fixed top-0 inset-x-0 z-30 lg:hidden transition-all duration-200 ${
          showStickyPreview && !activeSheet && !showMobileZoomModal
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
              {/* Miniatura con marco actualizado en tiempo real */}
              <div
                style={{
                  ...visualFrame.roomOuterStyle,
                  padding: visualFrame.isFramed ? "3px" : 0,
                }}
                className="w-10 h-12 rounded-[2px] overflow-hidden bg-stone-900 shadow-sm shrink-0 transition-all duration-200"
              >
                <img
                  src={artworkUrl}
                  alt="Vista previa en vivo"
                  style={{ objectPosition: cropObjectPosition }}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="min-w-0 leading-tight">
                <p className="text-[11px] font-bold text-[#174B3D] truncate">
                  {shortSize} · {getShortFrameName(selectedFrame)}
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
                  onChangeViewMode(viewMode === "room" ? "fusion" : "room");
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
                aria-label="Volver arriba a ver el cuadro"
                className="w-7 h-7 rounded-full bg-[#174B3D]/10 text-[#174B3D] flex items-center justify-center cursor-pointer"
              >
                <ArrowUp className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Aviso compacto si fue modo simulación + botón 1-clic de alerta */}
      {isSimulationJob && (
        <div className="mx-2.5 p-3.5 rounded-2xl bg-red-50 border border-red-200 text-red-900 text-[11px] leading-snug space-y-2.5">
          <div>
            <p className="font-bold text-red-950">Modo Demostración</p>
            <p className="mt-0.5 text-red-800">
              {simulationNotice ||
                "Mostrando vista ilustrativa temporal del estudio."}
            </p>
          </div>
          {onSendQuotaAlert && (
            <button
              type="button"
              disabled={isSendingQuotaAlert || quotaAlertSent}
              onClick={onSendQuotaAlert}
              className={`w-full py-2 px-3 rounded-full text-[11px] font-bold flex items-center justify-center gap-1.5 transition-colors ${
                quotaAlertSent
                  ? "bg-emerald-700 text-white"
                  : "bg-red-700 hover:bg-red-800 text-white disabled:opacity-60"
              }`}
            >
              {isSendingQuotaAlert ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Enviando aviso...</span>
                </>
              ) : quotaAlertSent ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>Aviso enviado al equipo Apolena</span>
                </>
              ) : (
                <span>Avisar al equipo de Apolena para recargar</span>
              )}
            </button>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* 1. STAGE PRINCIPAL SIEMPRE VISIBLE (OBRA + VISTAS + PROPUESTAS)      */}
      {/* =================================================================== */}
      <div className="rounded-none sm:rounded-3xl overflow-hidden bg-white border-y sm:border border-cream-200 shadow-card">
        {/* Barra superior flotante compacta (unificada con Fotolienzo) */}
        <div
          ref={stageRef}
          className="px-3 pt-3 pb-2 flex items-center justify-between gap-2 bg-[#F8F3EA] scroll-mt-20"
        >
          <div className="inline-flex items-center p-0.5 rounded-full bg-white/95 border border-cream-200 shadow-xs">
            <button
              type="button"
              onClick={() => onChangeViewMode("fusion")}
              className={`px-3 py-1.5 rounded-full text-[11px] font-bold transition-all flex items-center gap-1 cursor-pointer ${
                viewMode === "fusion"
                  ? "bg-[#174B3D] text-white shadow-xs"
                  : "text-stone-600"
              }`}
            >
              <Frame className="w-3 h-3" />
              <span>Cuadro</span>
            </button>
            {SHOW_BEFORE_AFTER_COMPARATOR && petImage && (
              <button
                type="button"
                onClick={() => onChangeViewMode("compare")}
                className={`px-2.5 py-1.5 rounded-full text-[11px] font-bold transition-all flex items-center gap-1 cursor-pointer ${
                  viewMode === "compare"
                    ? "bg-[#174B3D] text-white shadow-xs"
                    : "text-stone-600"
                }`}
              >
                <Columns className="w-3 h-3" />
                <span>Antes</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onChangeViewMode("room")}
              className={`px-3 py-1.5 rounded-full text-[11px] font-bold transition-all flex items-center gap-1 cursor-pointer ${
                viewMode === "room"
                  ? "bg-[#174B3D] text-white shadow-xs"
                  : "text-stone-600"
              }`}
            >
              <Home className="w-3 h-3 text-[#c6a26c]" />
              <span>En Sala</span>
            </button>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onOpenShareModal}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white hover:bg-cream-50 border border-[#D9C7AE] text-[#174B3D] text-[11px] font-bold shadow-2xs transition-colors cursor-pointer"
              aria-label="Compartir resultado en redes"
            >
              <Share2 className="w-3 h-3 text-[#94713F]" />
              <span>Compartir</span>
            </button>
            <button
              type="button"
              onClick={onDownloadSample}
              disabled={isExportingPrint}
              aria-label="Descargar muestra con marca de agua"
              className="w-8 h-8 rounded-full bg-white border border-cream-200 text-stone-700 flex items-center justify-center shadow-2xs disabled:opacity-50 cursor-pointer"
            >
              {isExportingPrint ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>

        {/* Lienzo / Sala (Proporción física exacta igual que Fotolienzo) */}
        <div
          className={`relative flex flex-col items-center justify-center overflow-hidden select-none ${
            viewMode === "room"
              ? "px-1.5 pt-1.5 pb-2 bg-[#ece9e2]/70"
              : "px-3 pt-4 pb-12 min-h-[370px] bg-[#F8F3EA]"
          }`}
        >
          {/* MODO 1: OBRA CON MARCO EN VIVO (Proporción real dinámica por medida) */}
          {viewMode === "fusion" && (
            <div
              onContextMenu={(e) => e.preventDefault()}
              className={`relative transition-[width,padding,box-shadow] duration-300 select-none ${
                isFramingMode
                  ? "ring-2 ring-[#174B3D] ring-offset-2 ring-offset-[#F8F3EA]"
                  : ""
              }`}
              style={{
                ...visualFrame.outerStyle,
                padding: visualFrame.isFramed ? "7px" : 0,
                borderRadius: visualFrame.isFramed ? "4px" : "0.5rem",
                width: `min(100%, calc(365px * ${aspectRatioValue.toFixed(6)} + ${framePadPx}px))`,
                WebkitTouchCallout: "none",
              }}
            >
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
                  setShowMobileZoomModal(true);
                }}
                className={`relative w-full overflow-hidden bg-stone-900 transition-[aspect-ratio] duration-300 ${
                  isFramingMode
                    ? "touch-none cursor-grab active:cursor-grabbing"
                    : "cursor-pointer"
                }`}
                style={{
                  ...visualFrame.innerStyle,
                  aspectRatio: `${oriented.widthCm} / ${oriented.heightCm}`,
                  containerType: "inline-size",
                  boxShadow: visualFrame.isFramed
                    ? "0 0 0 1.5px rgba(0, 0, 0, 0.55), 0 2px 8px rgba(0, 0, 0, 0.45)"
                    : visualFrame.innerStyle.boxShadow,
                }}
              >
                <ProtectedArtworkCanvas
                  src={artworkUrl}
                  alt="Retrato finalizado"
                  cover
                  objectPosition={cropObjectPosition}
                  onDimensionsChange={onArtworkDimensionsChange}
                  className="rounded-none block"
                />

                {/* Guías de tercios al encuadrar */}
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

                {hasName && (
                  <div
                    style={{ bottom: "8%", right: "8%" }}
                    className="absolute z-20 pointer-events-none select-none max-w-[78%] text-right transform -rotate-[6deg] origin-bottom-right"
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
                )}

                <div
                  onContextMenu={(e) => e.preventDefault()}
                  className="absolute inset-0 z-10 pointer-events-none select-none"
                />
              </div>
            </div>
          )}

          {/* MODO 2: COMPARADOR ANTES / DESPUÉS (Oculto temporalmente) */}
          {SHOW_BEFORE_AFTER_COMPARATOR && viewMode === "compare" && petImage && (
            <div
              onContextMenu={(e) => e.preventDefault()}
              className="relative h-[300px] aspect-[3/4] max-w-full rounded-2xl overflow-hidden border border-cream-200 bg-white shadow-card cursor-ew-resize select-none touch-none"
              onMouseDown={() => setIsDraggingSlider(true)}
              onMouseUp={() => setIsDraggingSlider(false)}
              onMouseLeave={() => setIsDraggingSlider(false)}
              onMouseMove={(e) => {
                if (!isDraggingSlider) return;
                const rect = e.currentTarget.getBoundingClientRect();
                const x = Math.max(
                  0,
                  Math.min(100, ((e.clientX - rect.left) / rect.width) * 100),
                );
                onChangeSliderPos(x);
              }}
              onTouchMove={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const touchX = e.touches[0].clientX;
                const x = Math.max(
                  0,
                  Math.min(100, ((touchX - rect.left) / rect.width) * 100),
                );
                onChangeSliderPos(x);
              }}
            >
              <img
                src={artworkUrl}
                alt="Retrato"
                draggable={false}
                className="absolute inset-0 w-full h-full object-cover pointer-events-none"
              />
              <div
                className="absolute inset-0 overflow-hidden"
                style={{ clipPath: `inset(0 ${100 - sliderPos}% 0 0)` }}
              >
                <img
                  src={petImage}
                  alt="Original"
                  draggable={false}
                  className="absolute inset-0 w-full h-full object-cover pointer-events-none"
                />
                <span className="absolute top-2.5 left-2.5 bg-white/90 px-2 py-0.5 rounded-full text-[10px] font-semibold text-stone-800">
                  Original
                </span>
              </div>
              <span className="absolute top-2.5 right-2.5 bg-white/90 px-2 py-0.5 rounded-full text-[10px] font-semibold text-stone-900 max-w-[45%] truncate">
                {activeThemeName}
              </span>
              <div
                className="absolute top-0 bottom-0 w-0.5 bg-white pointer-events-none"
                style={{ left: `${sliderPos}%` }}
              >
                <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-8 h-8 rounded-full bg-white text-stone-800 border border-cream-200 flex items-center justify-center shadow-md">
                  <MoveHorizontal className="w-3.5 h-3.5" />
                </div>
              </div>
            </div>
          )}

          {/* MODO 3: EN SALA (Ancho completo en mobile para apreciar claramente el cuadro en la pared) */}
          {viewMode === "room" && (
            <div
              role="button"
              tabIndex={0}
              onContextMenu={(e) => e.preventDefault()}
              onClick={() => {
                setMobileZoomScale(1.75);
                setShowMobileZoomModal(true);
              }}
              className="relative w-full max-w-[460px] rounded-xl overflow-hidden border border-cream-200 bg-[#EFEFEF] shadow-card select-none mx-auto cursor-pointer"
            >
              <img
                src="/images/room-sizes-reference-2.png"
                alt="Escala en sala"
                draggable={false}
                className="block w-full h-auto pointer-events-none mx-auto"
              />
              <div
                style={{
                  left: "50%",
                  transform: "translateX(-50%)",
                  bottom: `${currentRoomCoords.bottom}%`,
                  width: `${currentRoomCoords.width}%`,
                  height: `${currentRoomCoords.height}%`,
                }}
                className="absolute transition-all duration-300 z-10"
              >
                <div className="pointer-events-none absolute -top-5 left-1/2 -translate-x-1/2 bg-stone-900/85 text-white text-[8px] font-semibold px-1.5 py-0.5 rounded-full shadow-xs border border-white/15 whitespace-nowrap">
                  {oriented.cmDimensions}
                </div>
                <div
                  style={{
                    ...visualFrame.roomOuterStyle,
                    padding: visualFrame.isFramed
                      ? `${Math.max(1.5, Math.min(4, Number((currentRoomCoords.width * 0.1).toFixed(1))))}px`
                      : 0,
                  }}
                  className="relative w-full h-full rounded-[1px] shadow-lg ring-1 ring-black/20 overflow-hidden bg-stone-900"
                >
                  <div
                    style={{ containerType: "inline-size" }}
                    className="relative w-full h-full overflow-hidden"
                  >
                    <img
                      src={artworkUrl}
                      alt="Cuadro en sala"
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
                                petInscriptionName.trim(),
                                { minPx: 2.5, maxPx: 18 },
                              ),
                              WebkitTextStroke: `0.25px ${resolvePetInscriptionColor(petInscriptionColor).strokeRgba}`,
                            },
                          )}
                          className="font-brush tracking-wide font-normal leading-none whitespace-nowrap block"
                        >
                          {petInscriptionName.trim()}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Barra inferior del viewport: Encuadrar + Medida real (izq.) + Zoom (der.) */}
          {viewMode === "fusion" ? (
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
                      {isMovedFromDefault && onChangeCropPosition && (
                        <button
                          type="button"
                          onClick={() =>
                            onChangeCropPosition({ ...DEFAULT_PORTRAIT_CROP })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-white/95 border border-[#D9C7AE] text-stone-700 text-[11px] font-semibold shadow-sm cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Centrar</span>
                        </button>
                      )}
                      <span className="text-[10px] font-medium text-stone-600 truncate">
                        Arrastra la obra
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
                    setShowMobileZoomModal(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-stone-900/85 hover:bg-stone-900 text-white text-[11px] font-bold shadow-lg backdrop-blur-sm border border-white/15 active:scale-95 transition-transform cursor-pointer shrink-0"
                  aria-label="Hacer zoom al cuadro"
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
                setMobileZoomScale(viewMode === "room" ? 1.75 : 1);
                setShowMobileZoomModal(true);
              }}
              className="absolute bottom-3 right-3 z-20 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-stone-900/85 hover:bg-stone-900 text-white text-[11px] font-bold shadow-lg backdrop-blur-sm border border-white/15 active:scale-95 transition-transform cursor-pointer"
              aria-label="Hacer zoom al cuadro"
            >
              <ZoomIn className="w-3.5 h-3.5 text-[#c6a26c]" />
              <span>Zoom</span>
            </button>
          )}
        </div>

        {/* Tira de Propuestas IA + botón "Probar otra variación" */}
        {proposalsSlot ? (
          <div className="px-3 py-2 bg-white border-t border-cream-200/80">
            {proposalsSlot}
          </div>
        ) : (
          generatedVariants.length > 1 && (
            <div className="px-3 py-2.5 bg-white border-t border-cream-200/80 flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500 shrink-0">
                Propuestas
              </span>
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
                {generatedVariants.map((variant, idx) => {
                  const isSelected = selectedVariantId === variant.id;
                  return (
                    <button
                      key={variant.id}
                      type="button"
                      onClick={() => onSelectVariant(variant)}
                      className={`flex items-center gap-2 pl-1 pr-2.5 py-1 rounded-xl border transition-all shrink-0 ${
                        isSelected
                          ? "border-[#174B3D] bg-[#174B3D]/5 ring-1 ring-[#174B3D]/20"
                          : "border-cream-200 bg-cream-50/70"
                      }`}
                    >
                      <div className="relative w-9 h-9 rounded-lg overflow-hidden bg-stone-200 shrink-0">
                        <img
                          src={variant.imageUrl}
                          alt={`Propuesta ${idx + 1}`}
                          className="w-full h-full object-cover object-top"
                        />
                        {isSelected && (
                          <span className="absolute inset-0 bg-[#174B3D]/35 flex items-center justify-center">
                            <Check className="w-3.5 h-3.5 text-white stroke-[3]" />
                          </span>
                        )}
                      </div>
                      <span
                        className={`text-[11px] font-bold ${
                          isSelected ? "text-[#174B3D]" : "text-stone-700"
                        }`}
                      >
                        Opción {idx + 1}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )
        )}

        {/* Micro-tranquilidad anti-dudas: impresión limpia sin marcas de agua */}
        <div className="px-3 py-2 bg-[#FFFBF2] border-t border-cream-200/70 flex items-center justify-center gap-1.5 text-[10.5px] font-semibold text-[#174B3D]">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
          <span>
            Tu cuadro final se imprime 100% limpio, sin marcas de agua, en 300 DPI.
          </span>
        </div>

        {/* ================================================================= */}
        {/* 2. CONFIGURADOR VISUAL POR PASOS (1. MEDIDA · 2. MARCO · 3. EXTRAS) */}
        {/* ================================================================= */}
        <div className="px-2.5 py-3 space-y-2.5 bg-[#FAF6EE] border-t border-cream-200/80">
          {/* Título compacto del retrato */}
          <div className="flex items-center justify-between gap-2 px-1">
            <h2 className="font-serif text-lg font-bold text-stone-900 leading-tight truncate">
              {isDoublePet ? "Retrato Doble" : "Retrato"} · {activeThemeName}
            </h2>
            {originalPrice && savingsPen > 0 ? (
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

          {/* CARD 1: MEDIDA (Grid 3 columnas visible completo sin scroll oculto) */}
          <div className="bg-white rounded-2xl border border-cream-200 p-3 shadow-2xs space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold text-stone-900 truncate">
                1. Medida{" "}
                <span className="font-normal text-stone-500">· {shortSize}</span>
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
                const isSelected = selectedPrintPreset.id === preset.id;
                const chipSize = getShortSizeLabel(preset);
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
                  (chipSize.includes("40") && chipSize.includes("60"));
                const spanCls =
                  catalogSizes.length === 5 && idx >= 3
                    ? "col-span-3"
                    : "col-span-2";
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onSelectPrintPreset(preset)}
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
                      {chipSize}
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

          {/* CARD 2: MARCO (Grid visual 3 columnas con foto grande + precio flotante) */}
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

          {/* CARD 3: EXTRAS (NOMBRE + CUPÓN / ENVÍO) */}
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
                onClick={() => setActiveSheet("customize")}
                className={`flex items-center justify-between gap-1.5 px-3 py-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                  hasName || (SHOW_MOBILE_DEDICATION && hasDedication)
                    ? "bg-emerald-50/70 border-[#174B3D]/40 text-[#174B3D]"
                    : "bg-cream-50/70 border-cream-200 text-stone-800"
                }`}
              >
                <div className="min-w-0 flex items-center gap-2">
                  <PenTool className="w-3.5 h-3.5 text-[#94713F] shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold truncate">
                      {hasName ? petInscriptionName.trim() : "Graba su nombre"}
                    </p>
                    <p className="text-[10px] text-emerald-700 font-semibold truncate">
                      {hasName ? "Incluido ✓" : "Gratis · 4 colores"}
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

          {/* Accesos visibles para cambiar foto o probar otro estilo sin perder creaciones */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onUploadNewPhotos}
              className="py-2.5 px-3 rounded-xl bg-white hover:bg-cream-50 border border-cream-200 text-stone-700 text-[11px] font-bold inline-flex items-center justify-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5 text-[#94713F] shrink-0" />
              <span>Cambiar foto</span>
            </button>
            <button
              type="button"
              onClick={onTryAnotherStyle}
              className="py-2.5 px-3 rounded-xl bg-white hover:bg-cream-50 border border-[#D9C7AE] text-[#174B3D] text-[11px] font-bold inline-flex items-center justify-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5 text-[#94713F] shrink-0" />
              <span>Probar otro estilo</span>
            </button>
          </div>

          <WhatsappAssistButton
            variant="compact"
            context={{
              stage: "studio",
              productType: "cuadros_personalizados",
              themeName: activeThemeName,
              sizeLabel: selectedPrintPreset.cmDimensions,
              frameName: selectedFrame?.name || "Canvas - Estilo 3D",
              petName: hasName ? petInscriptionName.trim() : null,
              promoBadge:
                !couponReplacedPromo && selectedPrintPreset.promoBadgeLabel
                  ? `${selectedPrintPreset.promoBadgeLabel}${
                      selectedPrintPreset.promoCampaignLabel
                        ? ` · ${selectedPrintPreset.promoCampaignLabel}`
                        : ""
                    }`
                  : null,
              couponCode: appliedCoupon?.code || null,
              pricePen: finalPrice,
            }}
          />
        </div>
      </div>

      {/* =================================================================== */}
      {/* 3. BARRA INFERIOR FIJA (RESUMEN EN VIVO + PRECIO + AGREGAR)         */}
      {/* =================================================================== */}
      <div className="fixed bottom-0 inset-x-0 z-40 lg:hidden bg-white/95 backdrop-blur-md border-t border-cream-200 px-4 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-8px_24px_rgba(0,0,0,0.08)]">
        <div className="max-w-lg mx-auto flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] text-stone-500 truncate leading-tight">
              {shortSize} · {getShortFrameName(selectedFrame)}
              {hasName ? ` · ${petInscriptionName.trim()}` : ""}
            </p>
            <div className="flex items-baseline gap-1.5 mt-0.5">
              <span className="text-lg font-extrabold text-stone-900 leading-none tabular-nums">
                S/ {finalPrice.toFixed(2)}
              </span>
              {originalPrice && savingsPen > 0 ? (
                <span className="text-[11px] text-stone-400 line-through leading-none tabular-nums">
                  S/ {originalPrice.toFixed(2)}
                </span>
              ) : couponDiscountPen > 0 && appliedCoupon ? (
                <span className="text-[11px] text-stone-400 line-through leading-none tabular-nums">
                  S/ {currentUnitPrice.toFixed(2)}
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
            onClick={onOrderClick}
            className="px-6 py-3.5 rounded-full bg-[#174B3D] hover:bg-[#123B30] active:scale-[0.98] text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-card transition-all shrink-0 cursor-pointer"
          >
            <span>{ctaLabel}</span>
            <ArrowRight className="w-4 h-4 text-[#c6a26c] shrink-0" />
          </button>
        </div>
      </div>

      {/* =================================================================== */}
      {/* 4. BOTTOM SHEETS NATIVOS (TAMAÑO / MARCO / PERSONALIZAR / DETALLES)  */}
      {/* =================================================================== */}
      {activeSheet &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-[110] lg:hidden bg-black/55 backdrop-blur-[1px] flex flex-col justify-end animate-in fade-in duration-150"
            onClick={() => setActiveSheet(null)}
            role="dialog"
            aria-modal="true"
          >
          <div
            className="bg-white rounded-t-3xl shadow-2xl border-t border-cream-200 max-h-[78dvh] flex flex-col animate-in slide-in-from-bottom duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Indicador de arrastre + Encabezado */}
            <div className="pt-2.5 pb-3 px-5 border-b border-cream-200 shrink-0">
              <div className="w-10 h-1 rounded-full bg-stone-300 mx-auto mb-3" />
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-serif text-lg font-bold text-stone-900">
                  {activeSheet === "size" && "Selecciona el tamaño"}
                  {activeSheet === "frame" && "Presentación y Marco"}
                  {activeSheet === "customize" && "Personaliza tu cuadro"}
                  {activeSheet === "details" && "Cupón, entrega y opciones"}
                </h3>
                <button
                  type="button"
                  onClick={() => setActiveSheet(null)}
                  aria-label="Cerrar panel"
                  className="w-8 h-8 rounded-full bg-cream-100 text-stone-600 flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Contenido desplazable interno */}
            <div className="p-4 overflow-y-auto flex-1 space-y-2.5">
              {/* SHEET: TAMAÑOS */}
              {activeSheet === "size" &&
                catalogSizes.map((preset) => {
                  const isSelected = selectedPrintPreset.id === preset.id;
                  const finalPrice =
                    preset.pricePen + (selectedFrame?.priceModifierPen || 0);
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        onSelectPrintPreset(preset);
                      }}
                      className={`w-full p-3.5 rounded-2xl border text-left transition-all flex items-center justify-between gap-3 ${
                        isSelected
                          ? "border-[#174B3D] bg-[#174B3D]/5 ring-1 ring-[#174B3D]/25"
                          : "border-cream-200 bg-white"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-sm text-stone-900">
                            {preset.tier}
                          </span>
                          {isSelected && (
                            <span className="w-4 h-4 rounded-full bg-[#174B3D] text-white flex items-center justify-center">
                              <Check className="w-2.5 h-2.5 stroke-[3]" />
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-stone-600 font-medium mt-0.5">
                          {preset.cmDimensions}
                        </p>
                        {preset.recommendedUse && (
                          <p className="text-[11px] text-stone-500 mt-0.5 line-clamp-1">
                            {preset.recommendedUse}
                          </p>
                        )}
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-mono text-sm font-extrabold text-[#174B3D]">
                          S/ {finalPrice.toFixed(2)}
                        </p>
                        {preset.compareAtPricePen &&
                          preset.compareAtPricePen > preset.pricePen && (
                            <div className="flex items-center justify-end gap-1 mt-0.5">
                              <span className="font-mono text-[10px] text-stone-400 line-through">
                                S/{" "}
                                {(
                                  preset.compareAtPricePen +
                                  (selectedFrame?.priceModifierPen || 0)
                                ).toFixed(2)}
                              </span>
                              {preset.isPromoApplied &&
                                preset.promoBadgeLabel && (
                                  <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-red-50 text-[#DC2626] border border-red-200">
                                    {preset.promoBadgeLabel}
                                  </span>
                                )}
                            </div>
                          )}
                      </div>
                    </button>
                  );
                })}

              {/* SHEET: MARCOS */}
              {activeSheet === "frame" &&
                catalogFrames.map((frame) => {
                  const isSelected = selectedFrame.id === frame.id;
                  const frameImages = Array.from(
                    new Set(
                      [frame.imageUrl, ...(frame.images || [])].filter(
                        (u): u is string => Boolean(u),
                      ),
                    ),
                  );
                  const primaryThumb = frameImages[0] || null;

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
                      className={`w-full p-3 rounded-2xl border text-left transition-all flex items-center gap-3 cursor-pointer ${
                        isSelected
                          ? "border-[#174B3D] bg-[#174B3D]/5 ring-1 ring-[#174B3D]/25"
                          : "border-cream-200 bg-white"
                      }`}
                    >
                      {primaryThumb ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setPreviewFrameModal({ frame, activeIndex: 0 });
                          }}
                          aria-label={`Ver vista previa de ${frame.name}`}
                          className="relative w-14 h-14 rounded-xl overflow-hidden border border-cream-200 shrink-0 group cursor-zoom-in"
                        >
                          <img
                            src={primaryThumb}
                            alt={frame.name}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                          />
                          <span className="absolute bottom-1 right-1 w-5 h-5 rounded-full bg-black/65 text-white flex items-center justify-center backdrop-blur-xs shadow-xs">
                            <ZoomIn className="w-3 h-3" />
                          </span>
                        </button>
                      ) : (
                        <span
                          className="w-14 h-14 rounded-xl border border-stone-300 shrink-0 flex items-center justify-center"
                          style={{
                            backgroundColor: frame.colorHex || "#174B3D",
                          }}
                        >
                          <Frame className="w-5 h-5 text-white/80" />
                        </span>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-xs text-stone-900 truncate">
                            {frame.name}
                          </span>
                          <span className="text-[11px] font-bold text-[#174B3D] shrink-0">
                            {frame.priceModifierPen === 0
                              ? "Incluido"
                              : `+ S/ ${frame.priceModifierPen.toFixed(2)}`}
                          </span>
                        </div>
                        <p className="text-[11px] text-stone-500 mt-0.5 line-clamp-2">
                          {frame.description}
                        </p>
                      </div>
                    </div>
                  );
                })}

              {/* SHEET: PERSONALIZAR NOMBRE Y DEDICATORIA */}
              {activeSheet === "customize" && (
                <div className="space-y-4">
                  <div className="p-3.5 rounded-2xl bg-cream-50 border border-cream-200 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-stone-900 flex items-center gap-1.5">
                        <PenTool className="w-3.5 h-3.5 text-[#94713F]" />
                        Nombre en el lienzo (Gratis)
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onTogglePetInscription(!includePetInscription)
                        }
                        className={`px-2.5 py-1 rounded-full text-[10px] font-bold transition-colors ${
                          includePetInscription
                            ? "bg-[#174B3D] text-white"
                            : "bg-stone-200 text-stone-700"
                        }`}
                      >
                        {includePetInscription ? "Activo" : "Desactivado"}
                      </button>
                    </div>
                    <input
                      type="text"
                      maxLength={24}
                      value={petInscriptionName}
                      onChange={(e) => {
                        onChangePetInscriptionName(e.target.value);
                        if (!includePetInscription && e.target.value.trim()) {
                          onTogglePetInscription(true);
                        }
                      }}
                      placeholder="Ej. CHOPP, Luna, Max..."
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-cream-300 text-sm text-stone-900 focus:border-[#174B3D] focus:outline-none"
                    />
                    {onChangePetInscriptionColor && (
                      <PetInscriptionColorPicker
                        value={petInscriptionColor}
                        onChange={onChangePetInscriptionColor}
                      />
                    )}
                    <p className="text-[11px] text-stone-500">
                      Se pinta en estilo firma artística en la esquina inferior
                      derecha de tu cuadro.
                    </p>
                  </div>

                  {SHOW_MOBILE_DEDICATION && (
                    <div className="p-3.5 rounded-2xl bg-cream-50 border border-cream-200 space-y-2">
                      <span className="text-xs font-bold text-stone-900 flex items-center gap-1.5">
                        <Gift className="w-3.5 h-3.5 text-[#94713F]" />
                        Tarjeta de dedicatoria (Opcional · Gratis)
                      </span>
                      <textarea
                        rows={3}
                        maxLength={180}
                        value={dedicationNote}
                        onChange={(e) => onChangeDedicationNote(e.target.value)}
                        placeholder="Si es un regalo, escribe aquí un mensaje especial para incluirlo en una tarjeta impresa..."
                        className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-cream-300 text-sm text-stone-900 focus:border-[#174B3D] focus:outline-none resize-none"
                      />
                    </div>
                  )}
                </div>
              )}

              {/* SHEET: DETALLES DE ENTREGA, CUPÓN Y ACCIONES SECUNDARIAS */}
              {activeSheet === "details" && (
                <div className="space-y-3">
                  {onApplyCoupon && onRemoveCoupon && (
                    <CouponInputBox
                      subtotal={couponValidationSubtotal ?? currentUnitPrice}
                      appliedCoupon={
                        appliedCoupon
                          ? { ...appliedCoupon, discountAmount: couponDiscountPen }
                          : null
                      }
                      onApply={onApplyCoupon}
                      onRemove={onRemoveCoupon}
                      nonStackablePromoSavings={nonStackablePromoSavings}
                      nonStackablePromoLabel={nonStackablePromoLabel}
                      replacedPromoExtraSavings={
                        couponReplacedPromo ? extraSavingsOverPromo : 0
                      }
                    />
                  )}

                  <div className="p-3.5 rounded-2xl bg-cream-50 border border-cream-200 space-y-1.5 text-xs text-stone-700">
                    <p className="font-bold text-stone-900 flex items-center gap-1.5">
                      <Truck className="w-4 h-4 text-[#174B3D]" />
                      Tiempos de Entrega
                    </p>
                    <p>
                      <strong>Lima Metropolitana:</strong> 3 a 5 días hábiles
                      (delivery incluido).
                    </p>
                    <p>
                      <strong>Provincias y otros distritos:</strong> 5 a 7 días
                      hábiles.
                    </p>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-cream-50 border border-cream-200 space-y-1 text-xs text-stone-600">
                    <p className="font-bold text-stone-900">
                      Calidad Fine Art 300 DPI
                    </p>
                    <p>
                      Tu cuadro físico se imprime sin marcas de agua sobre
                      lienzo de algodón tensado en bastidor de madera, listo
                      para colgar. Al completarse la entrega se desbloquea tu
                      Recuerdo Digital HD sin marca en <em>Mis Órdenes</em>.
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveSheet(null);
                        onUploadNewPhotos();
                      }}
                      className="py-2.5 px-3 rounded-xl bg-white border border-cream-300 text-stone-800 text-xs font-semibold flex items-center justify-center gap-1.5"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>Subir otra foto</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveSheet(null);
                        onTryAnotherStyle();
                      }}
                      className="py-2.5 px-3 rounded-xl bg-[#c6a26c]/20 border border-[#c6a26c]/40 text-[#174B3D] text-xs font-bold flex items-center justify-center gap-1.5"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Otro escenario</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Botón Confirmar del Bottom Sheet */}
            <div className="p-4 border-t border-cream-200 pb-[max(1rem,env(safe-area-inset-bottom))] shrink-0">
              <button
                type="button"
                onClick={() => setActiveSheet(null)}
                className="w-full py-3.5 rounded-full bg-[#174B3D] text-white text-sm font-bold flex items-center justify-center gap-2"
              >
                <Check className="w-4 h-4 text-[#c6a26c]" />
                <span>
                  {activeSheet === "size"
                    ? `Confirmar tamaño · ${shortSize}`
                    : activeSheet === "frame"
                      ? `Confirmar · ${selectedFrame.name}`
                      : "Listo"}
                </span>
              </button>
            </div>
          </div>
        </div>,
          document.body,
        )}

      {/* =================================================================== */}
      {/* 5. LIGHTBOX PREVIEW DE IMAGEN DEL MARCO                             */}
      {/* =================================================================== */}
      {previewFrameModal && typeof document !== "undefined" && (() => {
        const { frame, activeIndex } = previewFrameModal;
        const gallery = Array.from(
          new Set(
            [frame.imageUrl, ...(frame.images || [])].filter(
              (u): u is string => Boolean(u),
            ),
          ),
        );
        const currentImg = gallery[activeIndex] || gallery[0] || "";

        return createPortal(
          <div
            className="fixed inset-0 z-[115] lg:hidden bg-black/80 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150"
            onClick={() => setPreviewFrameModal(null)}
            role="dialog"
            aria-modal="true"
            aria-label={`Vista previa de ${frame.name}`}
          >
            <div
              className="w-full max-w-md bg-white rounded-3xl overflow-hidden shadow-2xl border border-cream-200 flex flex-col max-h-[88dvh]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-4 py-3.5 border-b border-cream-200 flex items-center justify-between gap-2 bg-cream-50">
                <div className="min-w-0">
                  <h4 className="font-serif text-base font-bold text-stone-900 truncate">
                    {frame.name}
                  </h4>
                  <p className="text-[11px] font-bold text-[#174B3D]">
                    {frame.priceModifierPen === 0
                      ? "Incluido en el precio"
                      : `+ S/ ${frame.priceModifierPen.toFixed(2)}`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewFrameModal(null)}
                  aria-label="Cerrar vista previa del marco"
                  className="w-8 h-8 rounded-full bg-white border border-cream-300 text-stone-700 flex items-center justify-center shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 bg-stone-950 flex items-center justify-center overflow-hidden">
                {currentImg && (
                  <img
                    src={currentImg}
                    alt={frame.name}
                    className="max-h-[46dvh] w-auto max-w-full object-contain rounded-xl"
                  />
                )}
              </div>

              {gallery.length > 1 && (
                <div className="px-4 pt-3 flex items-center justify-center gap-2 overflow-x-auto no-scrollbar">
                  {gallery.map((imgUrl, idx) => (
                    <button
                      key={`${frame.id}-thumb-${idx}`}
                      type="button"
                      onClick={() =>
                        setPreviewFrameModal({ frame, activeIndex: idx })
                      }
                      className={`w-12 h-12 rounded-xl overflow-hidden border-2 shrink-0 transition-all ${
                        idx === activeIndex
                          ? "border-[#174B3D] ring-2 ring-[#174B3D]/25"
                          : "border-cream-200 opacity-70"
                      }`}
                    >
                      <img
                        src={imgUrl}
                        alt={`${frame.name} ángulo ${idx + 1}`}
                        className="w-full h-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              )}

              <div className="p-4 space-y-3">
                <p className="text-xs text-stone-600 leading-relaxed">
                  {frame.description}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    onSelectFrame(frame);
                    setPreviewFrameModal(null);
                  }}
                  className="w-full py-3 rounded-full bg-[#174B3D] text-white text-xs font-bold flex items-center justify-center gap-1.5"
                >
                  <Check className="w-3.5 h-3.5 text-[#c6a26c]" />
                  <span>Elegir este marco</span>
                </button>
              </div>
            </div>
          </div>,
          document.body,
        );
      })()}

      {/* =================================================================== */}
      {/* MODAL FULLSCREEN DE ZOOM EN MOBILE (OBRA PROTEGIDA Y SALA A ESCALA) */}
      {/* =================================================================== */}
      {showMobileZoomModal &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 !mt-0 h-[100dvh] z-[120] bg-stone-950 flex flex-col"
            onContextMenu={(e) => e.preventDefault()}
            role="dialog"
            aria-modal="true"
          >
          {/* Barra superior */}
          <div className="px-4 py-3 flex items-center justify-between gap-2 border-b border-white/10 shrink-0">
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#c6a26c]">
                {viewMode === "room"
                  ? `Vista en Sala · ${shortSize}`
                  : `Vista Detallada · ${shortSize}`}
              </p>
              <p className="text-xs font-semibold text-white truncate">
                {activeThemeName} · {getShortFrameName(selectedFrame)}
              </p>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() =>
                  setMobileZoomScale((s) => (s >= 2.2 ? 1 : s >= 1.5 ? 2.4 : 1.75))
                }
                className="px-2.5 py-1.5 rounded-full bg-white/15 hover:bg-white/25 text-white text-[11px] font-bold inline-flex items-center gap-1"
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
                onClick={() => setShowMobileZoomModal(false)}
                aria-label="Cerrar zoom"
                className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center"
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
                    bottom: `${currentRoomCoords.bottom}%`,
                    width: `${currentRoomCoords.width}%`,
                    height: `${currentRoomCoords.height}%`,
                  }}
                  className="absolute transition-all duration-300 z-10"
                >
                  <div
                    style={{
                      ...visualFrame.roomOuterStyle,
                      padding: visualFrame.isFramed
                        ? `${Math.max(1.5, Math.min(4, Number((currentRoomCoords.width * 0.1).toFixed(1))))}px`
                        : 0,
                    }}
                    className="relative w-full h-full rounded-[1px] shadow-xl ring-1 ring-black/25 overflow-hidden bg-stone-900"
                  >
                    <div
                      style={{ containerType: "inline-size" }}
                      className="relative w-full h-full overflow-hidden"
                    >
                      <img
                        src={artworkUrl}
                        alt="Cuadro ampliado en sala"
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
                                  petInscriptionName.trim(),
                                  { minPx: 3, maxPx: 22 },
                                ),
                                WebkitTextStroke: `0.3px ${resolvePetInscriptionColor(petInscriptionColor).strokeRgba}`,
                              },
                            )}
                            className="font-brush tracking-wide font-normal leading-none whitespace-nowrap block"
                          >
                            {petInscriptionName.trim()}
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
                    ...visualFrame.outerStyle,
                    padding: visualFrame.isFramed ? "8px" : 0,
                    borderRadius: visualFrame.isFramed ? "5px" : "0.5rem",
                    WebkitTouchCallout: "none",
                  }}
                >
                  <div
                    className="relative w-full overflow-hidden bg-stone-900"
                    style={{
                      ...visualFrame.innerStyle,
                      aspectRatio: `${oriented.widthCm} / ${oriented.heightCm}`,
                      containerType: "inline-size",
                      boxShadow: visualFrame.isFramed
                        ? "0 0 0 1.5px rgba(0, 0, 0, 0.6), 0 4px 12px rgba(0, 0, 0, 0.5)"
                        : visualFrame.innerStyle.boxShadow,
                    }}
                  >
                    <ProtectedArtworkCanvas
                      src={artworkUrl}
                      alt="Retrato ampliado"
                      cover
                      objectPosition={cropObjectPosition}
                      className="rounded-none block"
                    />
                    {hasName && (
                      <div
                        style={{ bottom: "8%", right: "8%" }}
                        className="absolute z-20 pointer-events-none select-none max-w-[78%] text-right transform -rotate-[6deg] origin-bottom-right"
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
                    )}
                    <div className="absolute inset-0 z-10 pointer-events-auto select-none" />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Barra inferior: selector rápido de medidas en Sala o niveles de zoom */}
          <div className="px-4 py-3 border-t border-white/10 bg-stone-950 space-y-2 shrink-0">
            {viewMode === "room" && (
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                <span className="text-[10px] font-bold uppercase tracking-wider text-amber-400 shrink-0 mr-1">
                  Medida:
                </span>
                {catalogSizes.map((preset) => {
                  const isCurrent = selectedPrintPreset.id === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => onSelectPrintPreset(preset)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold whitespace-nowrap shrink-0 transition-all ${
                        isCurrent
                          ? "bg-[#174B3D] text-white ring-1 ring-[#c6a26c]"
                          : "bg-white/10 text-stone-300"
                      }`}
                    >
                      {getShortSizeLabel(preset)}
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
                    className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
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
