"use client";

import React, { useEffect, useState } from "react";
import { Swiper, SwiperSlide } from "swiper/react";
import { FreeMode } from "swiper/modules";
import "swiper/css";
import "swiper/css/free-mode";
import {
  ArrowRight,
  Check,
  ChevronRight,
  Frame,
  Home,
  Maximize2,
  PenTool,
  RefreshCw,
  Ruler,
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
  formatOrientedDimensions,
  getRoomFrameCoordsForSize,
  getVisualFramePresentation,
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
  type PetInscriptionColorId,
} from "@/lib/pet-inscription";

interface MobileFotolienzoAppShellProps {
  imageUrl: string;
  alt: string;
  orientation: CanvasOrientation;
  photoDimensions?: { width: number; height: number } | null;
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
  onContinue: () => void;
  ctaLabel?: string;
}

type ActiveSheet = "size" | "frame" | "name" | "details" | null;

function getShortFrameName(frame: FrameOption): string {
  const n = frame.name.toLowerCase();
  if (n.includes("canvas") || n.includes("bastidor") || n.includes("3d")) {
    return "Canvas 3D";
  }
  if (n.includes("negro")) return "Negro";
  if (n.includes("natural")) return "Natural";
  if (n.includes("blanco")) return "Blanco";
  if (n.includes("gold") || n.includes("dorado") || n.includes("oro")) {
    return "Gold";
  }
  return frame.name;
}

export function MobileFotolienzoAppShell({
  imageUrl,
  alt,
  orientation,
  photoDimensions,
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
  onContinue,
  ctaLabel = "Agregar al carrito",
}: MobileFotolienzoAppShellProps) {
  const [viewMode, setViewMode] = useState<"canvas" | "room">("canvas");
  const [activeSheet, setActiveSheet] = useState<ActiveSheet>(null);
  const [isZoomOpen, setIsZoomOpen] = useState(false);
  const [mobileZoomScale, setMobileZoomScale] = useState<number>(1);

  const frameVisual = getVisualFramePresentation(selectedFrame);
  const oriented = formatOrientedDimensions(selectedSize, orientation);
  const roomCoords = getRoomFrameCoordsForSize(selectedSize, orientation);
  const hasName = includePetInscription && Boolean(petInscriptionName.trim());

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
    <div className="lg:hidden pb-28 space-y-3 animate-in fade-in duration-200">
      {/* 1. STAGE PRINCIPAL COMPACTO + CONTROLES RÁPIDOS (IDÉNTICO A ESTILOS PERSONALIZADOS) */}
      <div className="rounded-3xl overflow-hidden bg-white border border-cream-200 shadow-card">
        {/* Barra superior de modos */}
        <div className="px-3 pt-3 pb-2 flex items-center justify-between gap-2 bg-[#F8F3EA]">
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

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
              setMobileZoomScale(viewMode === "room" ? 1.75 : 1);
              setIsZoomOpen(true);
            }}
              aria-label="Ampliar fotografía"
              className="w-8 h-8 rounded-full bg-white border border-cream-200 text-[#174B3D] flex items-center justify-center shadow-2xs cursor-pointer"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onChangePhoto}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-white border border-[#D9C7AE] text-[11px] font-semibold text-[#174B3D] shadow-2xs cursor-pointer"
            >
              <RefreshCw className="w-3 h-3 text-[#94713F]" />
              <span>Cambiar</span>
            </button>
          </div>
        </div>

        {/* Viewport Visual */}
        <div
          className={`relative flex items-center justify-center overflow-hidden select-none ${
            viewMode === "room"
              ? "px-1.5 pt-1.5 pb-2 bg-[#ece9e2]/60"
              : "px-2.5 py-3.5 min-h-[360px] bg-[#F8F3EA]"
          }`}
        >
          {viewMode === "canvas" ? (
            <div
              onClick={() => {
                setMobileZoomScale(1);
                setIsZoomOpen(true);
              }}
              style={frameVisual.outerStyle}
              className="relative transition-all duration-300 cursor-zoom-in select-none"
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
                style={frameVisual.innerStyle}
                className="relative overflow-hidden bg-stone-900"
              >
                <img
                  src={imageUrl}
                  alt={alt}
                  className="block w-auto max-w-[86vw] max-h-[420px] object-contain select-none"
                />
                {hasName && (
                  <div className="pointer-events-none select-none absolute bottom-5 right-5 z-20 max-w-[75%] text-right transform -rotate-[6deg] origin-bottom-right">
                    <span
                      style={getPetInscriptionCssStyle(petInscriptionColor)}
                      className={`font-brush ${
                        petInscriptionName.trim().length > 14
                          ? "text-base"
                          : petInscriptionName.trim().length > 8
                            ? "text-xl"
                            : "text-2xl"
                      } tracking-wide font-normal leading-none whitespace-nowrap block`}
                    >
                      {petInscriptionName.trim()}
                    </span>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="relative w-full max-w-[460px] rounded-xl overflow-hidden border border-cream-200 bg-[#EFEFEF] shadow-sm mx-auto">
              <img
                src="/images/room-sizes-reference-2.png"
                alt="Escala de tamaños en sala"
                draggable={false}
                className="block w-full h-auto pointer-events-none select-none mx-auto"
              />
              <div
                onClick={() => {
                  setMobileZoomScale(1.75);
                  setIsZoomOpen(true);
                }}
                style={{
                  left: "50%",
                  transform: "translateX(-50%)",
                  bottom: `${roomCoords.bottom}%`,
                  width: `${roomCoords.width}%`,
                  height: `${roomCoords.height}%`,
                }}
                className="absolute transition-all duration-500 ease-out z-10"
              >
                <div
                  style={frameVisual.roomOuterStyle}
                  className="relative w-full h-full rounded-xs shadow-[0_10px_24px_rgba(0,0,0,0.45)] ring-1 ring-black/20 overflow-hidden bg-stone-900"
                >
                  <img
                    src={imageUrl}
                    alt={alt}
                    draggable={false}
                    className="w-full h-full object-cover pointer-events-none select-none"
                  />
                  <div className="absolute top-0.5 left-0.5 bg-stone-900/85 text-white text-[7px] font-semibold px-1 py-0.5 rounded-xs whitespace-nowrap">
                    {oriented.cmDimensions}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* 2. TARJETA COMPACTA DE PRODUCTO Y SELECTORES RÁPIDOS (SIN SCROLL) */}
        <div className="p-4 space-y-3.5 bg-white border-t border-cream-200/80">
          {/* Título + Precio en vivo */}
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="font-serif text-lg font-bold text-stone-900 leading-tight truncate">
                Fotolienzo Personalizado
              </h2>
              <p className="text-[11px] text-stone-500 mt-0.5 truncate">
                {selectedSize.tier} ({oriented.cmDimensions}) ·{" "}
                {selectedFrame.name}
              </p>
            </div>
            <div className="text-right shrink-0">
              <p className="font-mono text-lg font-extrabold text-[#174B3D] leading-none">
                S/ {finalPrice.toFixed(2)}
              </p>
              {originalDisplayPrice && savingsPen > 0 ? (
                <div className="flex items-center justify-end gap-1 mt-1">
                  <span className="font-mono text-[10px] text-stone-400 line-through">
                    S/ {originalDisplayPrice.toFixed(2)}
                  </span>
                  <span
                    className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full border ${
                      promoBadgeLabel
                        ? "bg-red-50 text-[#DC2626] border-red-200"
                        : "bg-emerald-50 text-emerald-700 border-emerald-200"
                    }`}
                  >
                    {promoBadgeLabel || `-S/ ${savingsPen.toFixed(0)}`}
                  </span>
                </div>
              ) : couponDiscountPen > 0 && appliedCoupon ? (
                <div className="flex items-center justify-end gap-1 mt-1">
                  <span className="font-mono text-[10px] text-stone-400 line-through">
                    S/ {unitPrice.toFixed(2)}
                  </span>
                  <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full border bg-emerald-50 text-emerald-700 border-emerald-200">
                    {appliedCoupon.type === "percentage"
                      ? `-${appliedCoupon.value}%`
                      : `-S/ ${couponDiscountPen.toFixed(0)}`}
                  </span>
                </div>
              ) : null}
            </div>
          </div>

          {/* Selector horizontal de MEDIDAS */}
          <div className="space-y-1.5 pt-0.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500">
                Medida
              </span>
              <button
                type="button"
                onClick={() => setActiveSheet("size")}
                className="text-[11px] font-bold text-[#174B3D] underline underline-offset-2 cursor-pointer"
              >
                Ver guía de tamaños
              </button>
            </div>
            <Swiper
              modules={[FreeMode]}
              slidesPerView="auto"
              spaceBetween={8}
              freeMode={{ enabled: true, momentumRatio: 0.75 }}
              grabCursor
              className="w-full !py-0.5"
            >
              {catalogSizes.map((preset) => {
                const isSelected = selectedSize.id === preset.id;
                const dims = formatOrientedDimensions(preset, orientation);
                const chipPrice =
                  preset.pricePen + (selectedFrame?.priceModifierPen || 0);
                return (
                  <SwiperSlide key={preset.id} className="!w-auto">
                    <button
                      type="button"
                      onClick={() => onSelectSize(preset)}
                      className={`flex flex-col items-start px-3 py-2 rounded-xl border transition-all text-left cursor-pointer ${
                        isSelected
                          ? "border-[#174B3D] bg-[#174B3D]/5 ring-1 ring-[#174B3D]/25"
                          : "border-cream-200 bg-cream-50/70"
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`text-[11px] font-bold leading-none whitespace-nowrap ${
                            isSelected ? "text-[#174B3D]" : "text-stone-800"
                          }`}
                        >
                          {dims.cmDimensions}
                        </span>
                        {isSelected && (
                          <span className="w-3.5 h-3.5 rounded-full bg-[#174B3D] text-white flex items-center justify-center shrink-0">
                            <Check className="w-2 h-2 stroke-[3]" />
                          </span>
                        )}
                      </div>
                      <span className="font-mono text-[10px] font-semibold text-stone-500 mt-1 leading-none whitespace-nowrap">
                        S/ {chipPrice.toFixed(0)}
                      </span>
                    </button>
                  </SwiperSlide>
                );
              })}
            </Swiper>
          </div>

          {/* Selector horizontal de MARCOS */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500">
                Marco
              </span>
              <button
                type="button"
                onClick={() => setActiveSheet("frame")}
                className="text-[11px] font-bold text-[#174B3D] underline underline-offset-2 cursor-pointer"
              >
                Ver detalles de marcos
              </button>
            </div>
            <Swiper
              modules={[FreeMode]}
              slidesPerView="auto"
              spaceBetween={8}
              freeMode={{ enabled: true, momentumRatio: 0.75 }}
              grabCursor
              className="w-full !py-0.5"
            >
              {catalogFrames.map((frame) => {
                const isSelected = selectedFrame.id === frame.id;
                const frameImg = frame.imageUrl || frame.images?.[0] || null;
                return (
                  <SwiperSlide key={frame.id} className="!w-auto">
                    <button
                      type="button"
                      onClick={() => onSelectFrame(frame)}
                      className={`flex items-center gap-2 pl-1.5 pr-3 py-1.5 rounded-xl border transition-all text-left cursor-pointer ${
                        isSelected
                          ? "border-[#174B3D] bg-[#174B3D]/5 ring-1 ring-[#174B3D]/25"
                          : "border-cream-200 bg-cream-50/70"
                      }`}
                    >
                      <div className="relative w-9 h-9 rounded-lg overflow-hidden border border-cream-200 shrink-0 flex items-center justify-center bg-stone-200">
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
                            <Frame className="w-4 h-4 text-white/80" />
                          </span>
                        )}
                        {isSelected && (
                          <span className="absolute inset-0 bg-[#174B3D]/40 flex items-center justify-center">
                            <Check className="w-3.5 h-3.5 text-white stroke-[3]" />
                          </span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <p
                          className={`text-[11px] font-bold leading-tight whitespace-nowrap ${
                            isSelected ? "text-[#174B3D]" : "text-stone-800"
                          }`}
                        >
                          {getShortFrameName(frame)}
                        </p>
                        <p className="text-[10px] font-semibold text-stone-500 leading-tight mt-0.5 whitespace-nowrap">
                          {frame.priceModifierPen === 0
                            ? "Incluido"
                            : `+ S/ ${frame.priceModifierPen.toFixed(0)}`}
                        </p>
                      </div>
                    </button>
                  </SwiperSlide>
                );
              })}
            </Swiper>
          </div>

          {/* 2 Botones de Bottom Sheets: Nombre en lienzo + Cupón / Envío */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setActiveSheet("name")}
              className={`flex items-center justify-between gap-1.5 px-3 py-2.5 rounded-2xl border text-left transition-colors cursor-pointer ${
                hasName
                  ? "bg-emerald-50/70 border-emerald-200 text-[#174B3D]"
                  : "bg-cream-50 border-cream-200 text-stone-700"
              }`}
            >
              <div className="min-w-0 flex items-center gap-2">
                <PenTool className="w-3.5 h-3.5 text-[#94713F] shrink-0" />
                <div className="min-w-0">
                  <p className="text-[11px] font-bold truncate">
                    {hasName ? petInscriptionName.trim() : "Nombre en lienzo"}
                  </p>
                  <p className="text-[9px] text-stone-500 truncate">
                    {hasName ? "Incluido · Sin costo" : "Opcional · Gratis"}
                  </p>
                </div>
              </div>
              <ChevronRight className="w-3.5 h-3.5 text-stone-400 shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => setActiveSheet("details")}
              className={`flex items-center justify-between gap-1.5 px-3 py-2.5 rounded-2xl border text-left transition-colors cursor-pointer ${
                appliedCoupon
                  ? "bg-emerald-50/70 border-emerald-200 text-[#174B3D]"
                  : "bg-cream-50 border-cream-200 text-stone-700"
              }`}
            >
              <div className="min-w-0 flex items-center gap-2">
                <Tag className="w-3.5 h-3.5 text-[#94713F] shrink-0" />
                <div className="min-w-0">
                  <p className="text-[11px] font-bold truncate">
                    {appliedCoupon ? appliedCoupon.code : "Cupón y envío"}
                  </p>
                  <p className="text-[9px] text-stone-500 truncate">
                    {appliedCoupon
                      ? `- S/ ${couponDiscountPen.toFixed(2)}`
                      : "Envío incluido"}
                  </p>
                </div>
              </div>
              <ChevronRight className="w-3.5 h-3.5 text-stone-400 shrink-0" />
            </button>
          </div>

          <WhatsappAssistButton
            variant="compact"
            context={{
              stage: "studio",
              productType: "fotolienzo",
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

      {/* BARRA INFERIOR FIJA (PRECIO + CONTINUAR) */}
      <div className="fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-cream-200 px-4 py-3 shadow-[0_-8px_24px_rgba(20,20,20,0.08)]">
        <div className="flex items-center justify-between gap-3 max-w-lg mx-auto">
          <div className="min-w-0">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-stone-400 block leading-none">
              Total Fotolienzo
            </span>
            <div className="flex items-baseline gap-1.5 mt-0.5">
              <span className="font-mono text-lg font-extrabold text-[#174B3D]">
                S/ {finalPrice.toFixed(2)}
              </span>
              {couponDiscountPen > 0 && (
                <span className="font-mono text-[11px] text-stone-400 line-through">
                  S/ {unitPrice.toFixed(2)}
                </span>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onContinue}
            className="flex-1 max-w-[220px] py-3 px-4 sm:px-5 rounded-full bg-[#174B3D] hover:bg-[#11392E] text-white text-xs font-bold flex items-center justify-center gap-2 shadow-md active:scale-[0.98] transition-all cursor-pointer min-w-0"
          >
            <ShoppingBag className="w-3.5 h-3.5 text-[#c6a26c] shrink-0" />
            <span className="truncate">{ctaLabel}</span>
            <ArrowRight className="w-3.5 h-3.5 text-[#c6a26c] shrink-0" />
          </button>
        </div>
      </div>

      {/* BOTTOM SHEETS */}
      {activeSheet && (
        <div
          className="fixed inset-0 z-50 flex flex-col justify-end bg-stone-950/60 backdrop-blur-[1px] animate-in fade-in duration-150"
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
                sizes={catalogSizes}
                selectedSize={selectedSize}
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
                  Graba el nombre de tu mascota en tipografía pincel blanca en
                  la esquina inferior derecha del fotolienzo (opcional, sin
                  costo adicional).
                </p>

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
        </div>
      )}

      {/* MODAL ZOOM FULLSCREEN (IDÉNTICO A ESTILOS PERSONALIZADOS: CUADRO Y SALA A ESCALA) */}
      {isZoomOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Vista ampliada de tu Fotolienzo"
          className="fixed inset-0 !mt-0 h-[100dvh] z-[90] bg-stone-950 flex flex-col"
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
                      padding: frameVisual.isFramed ? "2.5px" : 0,
                    }}
                    className="relative w-full h-full rounded-[1px] shadow-xl ring-1 ring-black/25 overflow-hidden bg-stone-900"
                  >
                    <img
                      src={imageUrl}
                      alt="Fotolienzo ampliado en sala"
                      draggable={false}
                      className="w-full h-full object-cover pointer-events-none"
                    />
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
                      boxShadow: frameVisual.isFramed
                        ? "0 0 0 1.5px rgba(0, 0, 0, 0.6), 0 4px 12px rgba(0, 0, 0, 0.5)"
                        : frameVisual.innerStyle.boxShadow,
                    }}
                  >
                    <img
                      src={imageUrl}
                      alt={alt}
                      className="block w-full h-auto object-contain"
                    />
                    {hasName && (
                      <div className="pointer-events-none select-none absolute bottom-6 right-6 z-20 max-w-[75%] text-right transform -rotate-[6deg] origin-bottom-right">
                        <span
                          style={getPetInscriptionCssStyle(petInscriptionColor)}
                          className={`font-brush ${
                            petInscriptionName.trim().length > 14
                              ? "text-lg"
                              : petInscriptionName.trim().length > 9
                                ? "text-2xl"
                                : "text-3xl"
                          } tracking-wide font-normal leading-none whitespace-nowrap block`}
                        >
                          {petInscriptionName.trim()}
                        </span>
                      </div>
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
        </div>
      )}
    </div>
  );
}
