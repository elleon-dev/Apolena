"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowRight,
  Check,
  ChevronLeft,
  Clock,
  Pencil,
  RotateCw,
  Sparkles,
  X,
} from "lucide-react";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { FramePreviewModal } from "@/components/canvas/FramePreviewModal";
import {
  cachedPhotosToItems,
  MultiPhotoDropTray,
  type UploadedPhotoItem,
} from "@/components/studio/MultiPhotoDropTray";
import { PortraitPaintingLoaderModal } from "@/components/studio/PortraitPaintingLoaderModal";
import { EditMasterpieceModal } from "@/components/studio/EditMasterpieceModal";
import { CustomizeStepView } from "@/components/studio/CustomizeStepView";
import { PhotoTipsBand } from "@/components/studio/PhotoTipsBand";
import { useCart } from "@/components/CartProvider";
import { loadStoredCart } from "@/lib/cart";
import {
  loadSessionPhotoList,
  saveSessionPhotoList,
} from "@/lib/studio-photo-cache";
import {
  loadSavedCreations,
  mapJobToSavedCreation,
  setActiveCreationId,
  upsertSavedCreation,
  type SavedStudioCreation,
} from "@/lib/studio-drafts";
import {
  PortraitGenerationError,
  startAndTrackPortraitGeneration,
} from "@/lib/portrait-generation-client";
import {
  DEFAULT_CROP_POSITION,
  formatOrientedDimensions,
  type CropPosition,
} from "@/lib/canvas-visuals";
import type { FrameOption } from "@/lib/print-export";
import type { ResolvedPrintPreset } from "@/lib/pricing-discounts";
import type { PetInscriptionColorId } from "@/lib/pet-inscription";
import type { GeneratedVariant, GenerationJob } from "@/lib/types";

export interface CreatorDesignOption {
  id: string;
  name: string;
  category: string;
  previewUrl: string;
  productId: string;
  productType: "cuadros_personalizados" | "cuadros_duo" | "retrato_lapiz";
  productSlug: string;
  isFeatured?: boolean;
  isNew?: boolean;
  audienceTags?: string[];
}

export interface UnifiedPortraitCreatorProps {
  design: CreatorDesignOption;
  allDesigns: CreatorDesignOption[];
  sizesByProductType: Record<
    CreatorDesignOption["productType"],
    ResolvedPrintPreset[]
  >;
  framesByProductType: Record<
    CreatorDesignOption["productType"],
    FrameOption[]
  >;
  promoTitle?: string | null;
  promoSubtitle?: string | null;
  promoEndsAt?: string | null;
  discountBadgeText?: string | null;
  headerPromoBannerText?: string | null;
  initialJobId?: string | null;
  initialStep?: 1 | 2;
}

interface VersionGalleryTile {
  key: string;
  jobId: string;
  variantId: string | null;
  characterId: string;
  characterName: string;
  imageUrl: string;
  petImageUrl: string;
  variants: GeneratedVariant[];
}

function computePromoCountdownParts(endsAt?: string | null): {
  hours: string;
  minutes: string;
  seconds: string;
} {
  const now = new Date();
  const endOfTodayMs = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    23,
    59,
    59,
  ).getTime();

  let targetMs = endOfTodayMs;
  if (endsAt && /^\d{4}-\d{2}-\d{2}/.test(endsAt)) {
    const parsed = new Date(`${endsAt.slice(0, 10)}T23:59:59-05:00`).getTime();
    // Si la campaña vence dentro de las próximas 24 h, mostrar el tiempo exacto; de lo contrario, el cierre diario (00h-23h)
    if (
      Number.isFinite(parsed) &&
      parsed > now.getTime() &&
      parsed - now.getTime() <= 24 * 60 * 60 * 1000
    ) {
      targetMs = parsed;
    }
  }

  const diffSec = Math.max(0, Math.floor((targetMs - now.getTime()) / 1000));
  const totalHours = Math.floor(diffSec / 3600);
  const minutes = Math.floor((diffSec % 3600) / 60);
  const seconds = diffSec % 60;
  return {
    hours: String(totalHours).padStart(2, "0"),
    minutes: String(minutes).padStart(2, "0"),
    seconds: String(seconds).padStart(2, "0"),
  };
}

function PreviewCompactPromoStrip({
  title,
  subtitle,
  endsAt,
  layout = "inline",
}: {
  title: string;
  subtitle?: string | null;
  endsAt?: string | null;
  layout?: "inline" | "topbar";
}) {
  const [countdown, setCountdown] = useState<{
    hours: string;
    minutes: string;
    seconds: string;
  } | null>(null);

  useEffect(() => {
    const update = () => setCountdown(computePromoCountdownParts(endsAt));
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [endsAt]);

  const isTopbar = layout === "topbar";

  return (
    <div
      className={
        isTopbar
          ? "relative w-full overflow-hidden bg-[#122E23] text-white px-6 py-2 border-b border-white/10"
          : "relative w-full overflow-hidden bg-[#122E23] text-white px-4 py-2.5 sm:rounded-xl border-y sm:border border-white/10"
      }
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 ap-promo-snow-layer-1"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 ap-promo-snow-layer-2"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 ap-promo-snow-layer-3"
      />

      {isTopbar ? (
        <div className="relative z-10 max-w-7xl mx-auto flex items-center justify-center gap-3.5 text-center">
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-sans italic font-bold uppercase tracking-[0.04em] text-[13px] leading-none text-white whitespace-nowrap">
              {title}
            </span>
            {subtitle && (
              <>
                <span aria-hidden="true" className="text-white/60 text-xs">
                  ·
                </span>
                <span className="font-sans font-semibold text-[13px] leading-none text-white/95 truncate">
                  {subtitle}
                </span>
              </>
            )}
          </div>

          {countdown && (
            <div
              aria-label="Tiempo restante de la promoción"
              className="flex items-center gap-1 shrink-0"
            >
              {[
                { value: countdown.hours, unit: "h" },
                { value: countdown.minutes, unit: "m" },
                { value: countdown.seconds, unit: "s" },
              ].map((slot) => (
                <span
                  key={slot.unit}
                  className="inline-flex items-baseline gap-0.5 rounded-md bg-white/10 border border-white/10 px-1.5 py-1 tabular-nums leading-none"
                >
                  <span className="text-[12px] font-bold text-[#D9F4A7]">
                    {slot.value}
                  </span>
                  <span className="text-[9.5px] font-semibold text-white/75">
                    {slot.unit}
                  </span>
                </span>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="relative z-10 flex items-center justify-between gap-3">
          <div className="min-w-0 text-left">
            <p className="font-sans italic font-bold uppercase tracking-[0.04em] text-[12px] sm:text-[13px] leading-tight text-white truncate">
              {title}
            </p>
            {subtitle && (
              <p className="mt-0.5 font-sans font-medium text-[11.5px] sm:text-[12.5px] leading-snug text-white/90 truncate">
                {subtitle}
              </p>
            )}
          </div>

          {countdown && (
            <div
              aria-label="Tiempo restante de la promoción"
              className="flex items-center gap-1 shrink-0"
            >
              {[
                { value: countdown.hours, unit: "h" },
                { value: countdown.minutes, unit: "m" },
                { value: countdown.seconds, unit: "s" },
              ].map((slot) => (
                <span
                  key={slot.unit}
                  className="inline-flex items-baseline gap-0.5 rounded-md bg-white/10 border border-white/10 px-1.5 py-1 tabular-nums leading-none"
                >
                  <span className="text-[12px] font-bold text-[#D9F4A7]">
                    {slot.value}
                  </span>
                  <span className="text-[9.5px] font-semibold text-white/75">
                    {slot.unit}
                  </span>
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function InlinePortraitPaintingOverlay({
  progress,
  label = "Pintando tu nueva versión...",
}: {
  progress: number;
  label?: string;
}) {
  const [displayProgress, setDisplayProgress] = useState(0);

  useEffect(() => {
    setDisplayProgress(Math.max(0, Math.min(progress, 99)));
  }, []);

  useEffect(() => {
    const tick = window.setInterval(() => {
      setDisplayProgress((prev) => {
        const target = Math.max(prev, Math.min(100, progress));
        if (target >= 100) return 100;
        if (target > prev) {
          return Math.min(
            target,
            prev + Math.max(1, Math.ceil((target - prev) / 3)),
          );
        }
        if (prev < 92) {
          const step = prev < 45 ? 1.5 : prev < 75 ? 0.9 : 0.4;
          return Math.min(92, Number((prev + step).toFixed(1)));
        }
        return prev;
      });
    }, 650);

    return () => window.clearInterval(tick);
  }, [progress]);

  const roundedPercent = Math.min(100, Math.max(0, Math.round(displayProgress)));
  const cleanLabel = label.endsWith("...") ? label : `${label}...`;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className="absolute inset-0 z-20 flex flex-col items-center justify-center px-6 bg-black/35 text-white animate-in fade-in duration-200"
    >
      <div
        aria-hidden="true"
        className="w-11 h-11 rounded-full border-[1.5px] border-white/25 border-t-white animate-spin"
      />
      <p className="mt-4 font-sans text-[15px] sm:text-base font-medium tracking-[-0.01em] text-white text-center drop-shadow-[0_1px_8px_rgba(0,0,0,0.45)]">
        {cleanLabel}
      </p>
      <div className="mt-3 w-48 sm:w-56 h-[3px] rounded-full bg-white/25 overflow-hidden">
        <div
          className="h-full rounded-full bg-white transition-[width] duration-500 ease-out"
          style={{ width: `${Math.max(4, roundedPercent)}%` }}
        />
      </div>
      <p className="mt-2 text-[11px] font-medium text-white/85 tabular-nums">
        {roundedPercent} %
      </p>
    </div>
  );
}

function AllVersionsDrawer({
  open,
  versionTiles,
  activeImageUrl,
  onSelect,
  onClose,
}: {
  open: boolean;
  versionTiles: VersionGalleryTile[];
  activeImageUrl: string | null;
  onSelect: (tile: VersionGalleryTile) => void;
  onClose: () => void;
}) {
  const [rendered, setRendered] = useState(open);
  const [isVisible, setIsVisible] = useState(false);
  const [dragOffset, setDragOffset] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const dragRef = useRef<{
    pointerId: number;
    startY: number;
    startTime: number;
  } | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const contentTouchStartYRef = useRef<number | null>(null);
  const contentDraggingRef = useRef(false);

  // Montaje + transición fluida de entrada/salida (bottom sheet móvil / modal desktop)
  useEffect(() => {
    if (open) {
      setRendered(true);
      setDragOffset(0);
      setIsDragging(false);
      let raf2 = 0;
      const raf1 = window.requestAnimationFrame(() => {
        raf2 = window.requestAnimationFrame(() => {
          setIsVisible(true);
        });
      });
      return () => {
        window.cancelAnimationFrame(raf1);
        window.cancelAnimationFrame(raf2);
      };
    } else {
      setIsVisible(false);
      const timer = window.setTimeout(() => {
        setRendered(false);
        setDragOffset(0);
        setIsDragging(false);
      }, 300);
      return () => window.clearTimeout(timer);
    }
  }, [open]);

  // Bloquear scroll del body y cerrar con Escape
  useEffect(() => {
    if (!rendered) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [rendered, onClose]);

  if (!rendered) return null;

  const isMobileViewport = () =>
    typeof window !== "undefined" && window.innerWidth < 640;

  const handleHeaderPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isMobileViewport()) return;
    if ((e.target as HTMLElement).closest("button")) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      pointerId: e.pointerId,
      startY: e.clientY,
      startTime: Date.now(),
    };
    setIsDragging(true);
  };

  const handleHeaderPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = dragRef.current;
    if (!start || start.pointerId !== e.pointerId) return;
    const dy = e.clientY - start.startY;
    if (dy >= 0) {
      setDragOffset(dy);
    } else {
      // Suave resistencia elástica al jalar hacia arriba
      setDragOffset(Math.max(-18, dy * 0.16));
    }
  };

  const finishHeaderDrag = (clientY: number) => {
    const start = dragRef.current;
    if (!start) return;
    dragRef.current = null;
    setIsDragging(false);
    const dy = clientY - start.startY;
    const elapsed = Math.max(1, Date.now() - start.startTime);
    const velocity = dy / elapsed;
    if (dy > 110 || (dy > 45 && velocity > 0.45)) {
      onClose();
    } else {
      setDragOffset(0);
    }
  };

  // Permitir arrastrar hacia abajo desde la grilla cuando el scroll interno está arriba del todo
  const handleGridTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!isMobileViewport()) return;
    const el = scrollContainerRef.current;
    if (el && el.scrollTop <= 0) {
      contentTouchStartYRef.current = e.touches[0]?.clientY ?? null;
      contentDraggingRef.current = false;
    } else {
      contentTouchStartYRef.current = null;
    }
  };

  const handleGridTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    const startY = contentTouchStartYRef.current;
    if (startY === null) return;
    const currentY = e.touches[0]?.clientY ?? startY;
    const dy = currentY - startY;
    const el = scrollContainerRef.current;
    if (dy > 6 && (!el || el.scrollTop <= 0)) {
      contentDraggingRef.current = true;
      setIsDragging(true);
      setDragOffset(dy);
    } else if (contentDraggingRef.current && dy <= 0) {
      setDragOffset(0);
    }
  };

  const handleGridTouchEnd = () => {
    if (!contentDraggingRef.current) {
      contentTouchStartYRef.current = null;
      return;
    }
    contentTouchStartYRef.current = null;
    contentDraggingRef.current = false;
    setIsDragging(false);
    if (dragOffset > 110) {
      onClose();
    } else {
      setDragOffset(0);
    }
  };

  const dragProgress = Math.min(1, Math.max(0, dragOffset / 380));
  const backdropOpacity = isVisible ? Math.max(0.08, 1 - dragProgress * 0.85) : 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Todas tus versiones"
      className="fixed inset-0 z-[130] flex items-end sm:items-center justify-center sm:p-4"
      onClick={onClose}
    >
      {/* Fondo oscurecido con opacidad acoplada al arrastre */}
      <div
        aria-hidden="true"
        style={{ opacity: backdropOpacity }}
        className={`absolute inset-0 bg-black/45 backdrop-blur-[2px] ${
          isDragging ? "" : "transition-opacity duration-300 ease-out"
        }`}
      />

      {/* Hoja inferior interactiva en móvil / modal compacto en desktop */}
      <div
        onClick={(e) => e.stopPropagation()}
        style={
          isDragging || dragOffset !== 0
            ? {
                transform: isVisible
                  ? `translate3d(0, ${dragOffset}px, 0)`
                  : "translate3d(0, 100%, 0)",
              }
            : undefined
        }
        className={`relative z-10 w-full sm:max-w-[440px] max-h-[86dvh] sm:max-h-[82vh] flex flex-col rounded-t-[24px] sm:rounded-2xl bg-white shadow-[0_-12px_40px_rgba(0,0,0,0.22)] sm:shadow-2xl overflow-hidden will-change-transform ${
          isDragging
            ? ""
            : "transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)]"
        } ${
          isVisible
            ? "translate-y-0 sm:scale-100 sm:opacity-100"
            : "translate-y-full sm:translate-y-4 sm:scale-95 sm:opacity-0"
        }`}
      >
        {/* Cabecera arrastrable en móvil (handle + título) y con X en desktop */}
        <div
          onPointerDown={handleHeaderPointerDown}
          onPointerMove={handleHeaderPointerMove}
          onPointerUp={(e) => finishHeaderDrag(e.clientY)}
          onPointerCancel={(e) => finishHeaderDrag(e.clientY)}
          className="relative px-4 pt-3 pb-3.5 sm:px-5 sm:pt-5 sm:pb-3.5 text-center sm:text-left shrink-0 bg-white touch-none select-none cursor-grab active:cursor-grabbing sm:cursor-default"
        >
          {/* Barra táctil estilo Vaul / iOS */}
          <div
            aria-hidden="true"
            className="w-10 h-1 rounded-full bg-stone-300 mx-auto mb-3 sm:hidden"
          />

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="hidden sm:flex absolute top-4 right-4 w-8 h-8 rounded-full hover:bg-stone-100 text-stone-500 hover:text-[#111816] items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>

          <h2 className="font-sans italic font-bold text-[17px] sm:text-[18px] text-[#111816] leading-tight sm:pr-8">
            Todas tus versiones
          </h2>
          <p className="mt-1 text-[12.5px] sm:text-[13px] text-stone-500">
            {versionTiles.length}{" "}
            {versionTiles.length === 1 ? "retrato" : "retratos"} · Toca
            cualquier versión para editarla o pedirla.
          </p>
        </div>

        {/* Grilla limpia de 3 columnas estilo Frame & Tail */}
        <div
          ref={scrollContainerRef}
          onTouchStart={handleGridTouchStart}
          onTouchMove={handleGridTouchMove}
          onTouchEnd={handleGridTouchEnd}
          className="flex-1 overflow-y-auto overscroll-contain px-3.5 sm:px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:pb-5"
        >
          <div className="grid grid-cols-3 gap-2 sm:gap-2.5">
            {versionTiles.map((tile) => {
              const isCurrent = tile.imageUrl === activeImageUrl;
              return (
                <button
                  key={tile.key}
                  type="button"
                  onClick={() => onSelect(tile)}
                  aria-label={`Seleccionar versión ${tile.characterName}`}
                  className={`group relative aspect-[4/5] w-full rounded-xl overflow-hidden bg-stone-100 transition-all cursor-pointer ${
                    isCurrent
                      ? "ring-2 ring-[#111816] ring-offset-1"
                      : "hover:opacity-95"
                  }`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={tile.imageUrl}
                    alt={tile.characterName}
                    loading="lazy"
                    className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                  />
                  {isCurrent && (
                    <span
                      aria-label="Versión seleccionada"
                      className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-[#111816] text-white flex items-center justify-center shadow-sm"
                    >
                      <Check className="w-3 h-3 stroke-[3]" />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

export function UnifiedPortraitCreatorClient({
  design,
  allDesigns,
  sizesByProductType,
  framesByProductType,
  promoTitle = null,
  promoSubtitle = null,
  promoEndsAt = null,
  discountBadgeText = null,
  headerPromoBannerText = null,
  initialJobId = null,
  initialStep = 1,
}: UnifiedPortraitCreatorProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { addItem, updateItem } = useCart();

  const urlJobId = initialJobId || searchParams.get("job");
  const editCartItemId = searchParams.get("editCartItem")?.trim() || null;
  const hasHydratedCartEditRef = useRef<string | null>(null);

  // Paso activo: 1 = Crear (/preview/[jobId]), 2 = Personalizar (/personalizar/[jobId]), 3 = Pedido (/checkout)
  const [step, setStep] = useState<1 | 2>(initialStep);

  // Diseño activo (permite cambiar de estilo desde "Editar")
  const [activeDesign, setActiveDesign] = useState<CreatorDesignOption>(design);

  // Fotos subidas (1 a 4)
  const [photos, setPhotos] = useState<UploadedPhotoItem[]>([]);

  // Estado de generación activa
  const [isGenerating, setIsGenerating] = useState(false);
  const [loaderTitle, setLoaderTitle] = useState("Pintando tu retrato");
  const [generationProgress, setGenerationProgress] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [needsAuthRedirect, setNeedsAuthRedirect] = useState(false);

  // Resultado activo en vista previa
  const [activeJobId, setActiveJobId] = useState<string | null>(urlJobId);
  const [activeVariants, setActiveVariants] = useState<GeneratedVariant[]>([]);
  const [activeVariantId, setActiveVariantId] = useState<string | null>(null);
  const [activeImageUrl, setActiveImageUrl] = useState<string | null>(null);
  const [activePetPhotoUrl, setActivePetPhotoUrl] = useState<string | null>(null);
  const [randomPetNotice, setRandomPetNotice] = useState<string | null>(null);
  const [isHydratingJob, setIsHydratingJob] = useState(Boolean(urlJobId));

  // Historial de versiones locales
  const [savedCreations, setSavedCreations] = useState<SavedStudioCreation[]>([]);
  const hydratedUrlJobIdRef = useRef<string | null>(null);
  const selectionEpochRef = useRef(0);

  // Modales auxiliares
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isAllVersionsOpen, setIsAllVersionsOpen] = useState(false);
  const [previewFrameModal, setPreviewFrameModal] = useState<FrameOption | null>(
    null,
  );

  // Estado de Paso 2 (Personalizar) sincronizado al productType del diseño activo
  const sizes =
    sizesByProductType[activeDesign.productType] ||
    sizesByProductType.cuadros_personalizados;
  const frames =
    framesByProductType[activeDesign.productType] ||
    framesByProductType.cuadros_personalizados;
  const availableSizes = useMemo(
    () => sizes.filter((s) => s.isAvailable !== false),
    [sizes],
  );
  const availableFrames = useMemo(
    () => frames.filter((f) => f.isAvailable !== false),
    [frames],
  );
  const [selectedSize, setSelectedSize] = useState<ResolvedPrintPreset>(
    availableSizes[1] || availableSizes[0] || sizes[0],
  );
  const [selectedFrame, setSelectedFrame] = useState<FrameOption>(
    availableFrames[0] || frames[0],
  );

  // Mantener medida y marco sincronizados con la tabla vigente si cambia el productType del diseño
  useEffect(() => {
    setSelectedSize((prev) => {
      const sameId = availableSizes.find((s) => s.id === prev?.id);
      return sameId || availableSizes[1] || availableSizes[0] || prev;
    });
  }, [availableSizes]);

  useEffect(() => {
    setSelectedFrame((prev) => {
      const sameId = availableFrames.find((f) => f.id === prev?.id);
      return sameId || availableFrames[0] || prev;
    });
  }, [availableFrames]);
  const [includePetInscription, setIncludePetInscription] = useState(false);
  const [petInscriptionName, setPetInscriptionName] = useState("");
  const [petInscriptionColor, setPetInscriptionColor] =
    useState<PetInscriptionColorId>("white");
  const [dedicationNote, setDedicationNote] = useState("");
  const [cropPosition] = useState<CropPosition>(DEFAULT_CROP_POSITION);

  // Si el usuario llegó desde "Editar" en `/cart`, pre-cargar tamaño, marco e inscripción del ítem
  useEffect(() => {
    if (!editCartItemId || hasHydratedCartEditRef.current === editCartItemId) {
      return;
    }
    const stored = loadStoredCart();
    const cartMatch = stored.items.find((it) => it.id === editCartItemId);
    if (!cartMatch) return;
    hasHydratedCartEditRef.current = editCartItemId;

    const c = cartMatch.customizations || {};
    if (c.size_id) {
      const matchedSize = availableSizes.find((s) => s.id === c.size_id);
      if (matchedSize) setSelectedSize(matchedSize);
    }
    if (c.frame_id) {
      const matchedFrame = availableFrames.find((f) => f.id === c.frame_id);
      if (matchedFrame) setSelectedFrame(matchedFrame);
    }
    if (c.pet_inscription?.enabled) {
      setIncludePetInscription(true);
      setPetInscriptionName(c.pet_inscription.pet_name || "");
    } else {
      setIncludePetInscription(false);
      setPetInscriptionName("");
    }
    if (typeof c.dedication_note === "string") {
      setDedicationNote(c.dedication_note);
    }
  }, [editCartItemId, availableSizes, availableFrames]);

  const resolveDesignById = useCallback(
    (id: string): CreatorDesignOption => {
      return allDesigns.find((d) => d.id === id) || design;
    },
    [allDesigns, design],
  );

  // Sincronizar cuando cambia el slug en la URL
  useEffect(() => {
    setActiveDesign(design);
  }, [design]);

  // Hidratar fotos de sesión + creaciones guardadas
  useEffect(() => {
    const cachedPhotos = loadSessionPhotoList();
    if (cachedPhotos.length > 0) {
      setPhotos(cachedPhotosToItems(cachedPhotos));
    }
    setSavedCreations(loadSavedCreations());
  }, []);

  // Aplicar un GenerationJob completado al estado
  const applyCompletedJob = useCallback(
    (
      job: GenerationJob,
      targetDesign?: CreatorDesignOption,
      options?: { moveToTop?: boolean; preferredVariantId?: string | null },
    ) => {
      const variants = Array.isArray(job.variants) ? job.variants : [];
      const preferredMatch = options?.preferredVariantId
        ? variants.find((v) => v.id === options.preferredVariantId)
        : undefined;
      const chosenVariantId =
        preferredMatch?.id ||
        job.settings?.selectedVariantId ||
        variants[0]?.id ||
        null;
      const chosenVariant =
        variants.find((v) => v.id === chosenVariantId) || variants[0];
      const outputUrl = chosenVariant?.imageUrl || job.outputImageUrl || null;
      if (!outputUrl) return;

      const matchedDesign =
        targetDesign || resolveDesignById(job.templateId || design.id);
      setActiveDesign(matchedDesign);
      setActiveJobId(job.id);
      setActiveVariants(variants);
      setActiveVariantId(chosenVariantId);
      setActiveImageUrl(outputUrl);
      setActivePetPhotoUrl(job.petImageUrl || null);
      setRandomPetNotice(
        job.settings?.random_pet_fallback?.triggered
          ? job.settings.random_pet_fallback.reason ||
              "No detectamos una mascota en tu foto, así que creamos una muestra aleatoria para que veas este estilo."
          : null,
      );

      const saved = mapJobToSavedCreation(job, () => matchedDesign.name);
      if (saved) {
        const entry: SavedStudioCreation = {
          ...saved,
          selectedVariantId: chosenVariantId,
          fusedResultUrl: outputUrl,
          productSlug: matchedDesign.productSlug,
        };
        const moveToTop = options?.moveToTop !== false;
        if (moveToTop) {
          const nextList = upsertSavedCreation(entry);
          setSavedCreations(nextList);
        } else {
          setSavedCreations((prev) => {
            const idx = prev.findIndex((c) => c.jobId === entry.jobId);
            if (idx === -1) {
              return upsertSavedCreation(entry);
            }
            const next = [...prev];
            next[idx] = entry;
            return next;
          });
        }
        setActiveCreationId(saved.jobId);
      }
    },
    [design.id, resolveDesignById],
  );

  const applyCompletedJobRef = useRef(applyCompletedJob);
  applyCompletedJobRef.current = applyCompletedJob;
  const resolveDesignByIdRef = useRef(resolveDesignById);
  resolveDesignByIdRef.current = resolveDesignById;

  // Hidratar `urlJobId` UNA sola vez por cambio real de ruta (jamás al seleccionar otra versión localmente)
  useEffect(() => {
    if (!urlJobId) {
      setIsHydratingJob(false);
      return;
    }

    if (hydratedUrlJobIdRef.current === urlJobId) {
      setIsHydratingJob(false);
      return;
    }
    hydratedUrlJobIdRef.current = urlJobId;

    let cancelled = false;
    const hydrationEpoch = selectionEpochRef.current;
    setIsHydratingJob(true);

    // 1. Pintado inmediato desde caché local si ya existe
    const localList = loadSavedCreations();
    const localMatch = localList.find((c) => c.jobId === urlJobId);
    const localPreferredVariantId = localMatch?.selectedVariantId || null;
    if (localMatch && localMatch.fusedResultUrl) {
      setActiveJobId(localMatch.jobId);
      setActiveVariants(localMatch.variants || []);
      setActiveVariantId(localPreferredVariantId);
      setActiveImageUrl(localMatch.fusedResultUrl);
      setActivePetPhotoUrl(localMatch.petImageUrl || null);
      const matchedDesign = resolveDesignByIdRef.current(localMatch.characterId);
      setActiveDesign(matchedDesign);
    }

    // 2. Sincronizar estado fresco desde el servidor sin reordenar ni pisar clics más recientes
    fetch(`/api/jobs/${encodeURIComponent(urlJobId)}`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (cancelled || hydrationEpoch !== selectionEpochRef.current) return;
        const job = json?.job as GenerationJob | undefined;
        if (job && job.status === "completed") {
          applyCompletedJobRef.current(job, undefined, {
            moveToTop: false,
            preferredVariantId: localPreferredVariantId,
          });
        }
      })
      .catch(() => {
        // Mantener caché local si falla la red
      })
      .finally(() => {
        if (!cancelled && hydrationEpoch === selectionEpochRef.current) {
          setIsHydratingJob(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [urlJobId]);

  // Construir lista deduplicada en orden estable (sin reordenar al seleccionar otra versión)
  const versionTiles = useMemo<VersionGalleryTile[]>(() => {
    const seen = new Set<string>();
    const list: VersionGalleryTile[] = [];

    // 1. Mantener el orden cronológico guardado en `savedCreations`
    for (const creation of savedCreations) {
      if (creation.productSlug === "fotolienzo") continue;
      const vars =
        Array.isArray(creation.variants) && creation.variants.length > 0
          ? creation.variants
          : [
              {
                id: creation.selectedVariantId || "variant-1",
                provider: "gemini" as const,
                providerTitle: "Propuesta 1",
                modelUsed: "",
                imageUrl: creation.fusedResultUrl,
                executionSeconds: 0,
              },
            ];
      for (const v of vars) {
        if (!v.imageUrl || seen.has(v.imageUrl)) continue;
        seen.add(v.imageUrl);
        list.push({
          key: `${creation.jobId}:${v.id}`,
          jobId: creation.jobId,
          variantId: v.id,
          characterId: creation.characterId,
          characterName: creation.characterName,
          imageUrl: v.imageUrl,
          petImageUrl: creation.petImageUrl,
          variants: vars,
        });
      }
    }

    // 2. Respaldo solo si el trabajo activo todavía no figura en `savedCreations`
    if (activeJobId && activeVariants.length > 0) {
      for (const variant of activeVariants) {
        if (!variant.imageUrl || seen.has(variant.imageUrl)) continue;
        seen.add(variant.imageUrl);
        list.unshift({
          key: `${activeJobId}:${variant.id}`,
          jobId: activeJobId,
          variantId: variant.id,
          characterId: activeDesign.id,
          characterName: activeDesign.name,
          imageUrl: variant.imageUrl,
          petImageUrl: activePetPhotoUrl || photos[0]?.dataUrl || "",
          variants: activeVariants,
        });
      }
    } else if (activeJobId && activeImageUrl && !seen.has(activeImageUrl)) {
      seen.add(activeImageUrl);
      list.unshift({
        key: `${activeJobId}:main`,
        jobId: activeJobId,
        variantId: activeVariantId,
        characterId: activeDesign.id,
        characterName: activeDesign.name,
        imageUrl: activeImageUrl,
        petImageUrl: activePetPhotoUrl || photos[0]?.dataUrl || "",
        variants: activeVariants,
      });
    }

    return list;
  }, [
    activeJobId,
    activeVariants,
    activeImageUrl,
    activeVariantId,
    activeDesign.id,
    activeDesign.name,
    activePetPhotoUrl,
    photos,
    savedCreations,
  ]);

  const handlePhotosChange = (next: UploadedPhotoItem[]) => {
    setPhotos(next);
    setErrorMessage(null);
    setNeedsAuthRedirect(false);
    saveSessionPhotoList(
      next.map((p) => ({ dataUrl: p.dataUrl, fileName: p.fileName })),
    );
  };

  // Lanzar nueva generación (desde pantalla inicial o desde modal "Edita tu obra maestra")
  const runNewGeneration = async (
    targetDesign: CreatorDesignOption,
    sourcePhotos: UploadedPhotoItem[],
    customPrompt?: string,
  ) => {
    if (sourcePhotos.length === 0 || isGenerating) return;

    setIsEditModalOpen(false);
    setErrorMessage(null);
    setNeedsAuthRedirect(false);
    setLoaderTitle(
      activeImageUrl ? "Pintando tu nueva versión..." : "Pintando tu retrato",
    );
    setIsGenerating(true);
    setGenerationProgress(activeImageUrl ? 4 : 8);

    saveSessionPhotoList(
      sourcePhotos.map((p) => ({ dataUrl: p.dataUrl, fileName: p.fileName })),
    );

    try {
      const completedJob = await startAndTrackPortraitGeneration({
        characterId: targetDesign.id,
        photos: sourcePhotos.map((p) => p.dataUrl),
        customPrompt: customPrompt?.trim() || null,
        onProgress: (pct) => setGenerationProgress(pct),
      });

      selectionEpochRef.current += 1;
      hydratedUrlJobIdRef.current = completedJob.id;
      applyCompletedJob(completedJob, targetDesign);
      setStep(1);

      const nextUrl = `/preview/${encodeURIComponent(completedJob.id)}`;
      window.history.replaceState({}, "", nextUrl);
    } catch (err: unknown) {
      if (
        err instanceof PortraitGenerationError &&
        err.code === "GUEST_GENERATION_LIMIT_REACHED"
      ) {
        setNeedsAuthRedirect(true);
        setErrorMessage(err.message);
      } else {
        setErrorMessage(
          err instanceof Error
            ? err.message
            : "No pudimos generar tu retrato en este momento. Intenta nuevamente.",
        );
      }
    } finally {
      setIsGenerating(false);
      setGenerationProgress(0);
    }
  };

  // Reintentar: pide una nueva variación en `/api/jobs/[id]/variation`; si alcanzó el límite de 3 variaciones, crea una nueva generación fresca
  const handleRetryVariation = async () => {
    if (!activeJobId || isGenerating) return;

    setErrorMessage(null);
    setNeedsAuthRedirect(false);
    setLoaderTitle("Pintando tu nueva versión...");
    setIsGenerating(true);
    setGenerationProgress(6);

    try {
      const res = await fetch(
        `/api/jobs/${encodeURIComponent(activeJobId)}/variation`,
        {
          method: "POST",
        },
      );
      const json = await res.json().catch(() => ({}));

      if (res.status === 409 || json.code === "MAX_VARIATIONS_REACHED") {
        // Si ya tiene 3 variaciones y disponemos de foto(s), iniciar una nueva generación limpia
        const fallbackPhotos =
          photos.length > 0
            ? photos
            : activePetPhotoUrl
              ? [{ id: "existing", dataUrl: activePetPhotoUrl }]
              : [];
        if (fallbackPhotos.length > 0) {
          setIsGenerating(false);
          await runNewGeneration(activeDesign, fallbackPhotos);
          return;
        }
        throw new Error(
          json.error ||
            "Alcanzaste el límite de reintentos para esta imagen. Usa Editar para subir otra foto o probar otro estilo.",
        );
      }

      if (!res.ok || !json.job) {
        throw new Error(
          json.error || "No se pudo generar otra versión en este momento.",
        );
      }

      setGenerationProgress(100);
      selectionEpochRef.current += 1;
      applyCompletedJob(json.job as GenerationJob, activeDesign, {
        moveToTop: false,
      });
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "No se pudo generar otra versión. Intenta nuevamente.",
      );
    } finally {
      setIsGenerating(false);
      setGenerationProgress(0);
    }
  };

  const handleSelectVersion = (tile: VersionGalleryTile) => {
    // Invalidar cualquier hidratación en vuelo para evitar rebotes o trabas al cambiar rápido
    selectionEpochRef.current += 1;
    hydratedUrlJobIdRef.current = tile.jobId;
    setIsHydratingJob(false);

    const matchedDesign = resolveDesignById(tile.characterId);
    setActiveDesign(matchedDesign);
    setActiveJobId(tile.jobId);
    setActiveVariants(tile.variants);
    setActiveVariantId(tile.variantId);
    setActiveImageUrl(tile.imageUrl);
    setRandomPetNotice(null);
    if (tile.petImageUrl) {
      setActivePetPhotoUrl(tile.petImageUrl);
    }
    setActiveCreationId(tile.jobId);

    // Guardar la variante seleccionada en el lugar sin alterar el orden de `savedCreations`
    setSavedCreations((prev) => {
      const idx = prev.findIndex((c) => c.jobId === tile.jobId);
      if (idx === -1) return prev;
      const next = [...prev];
      next[idx] = {
        ...next[idx],
        selectedVariantId: tile.variantId,
        fusedResultUrl: tile.imageUrl,
      };
      try {
        window.localStorage.setItem(
          "apolena_saved_creations_v1",
          JSON.stringify(next),
        );
      } catch {
        // ignore
      }
      return next;
    });
    setIsAllVersionsOpen(false);
    const nextUrl = `/preview/${encodeURIComponent(tile.jobId)}`;
    window.history.replaceState({}, "", nextUrl);
  };

  const goToPreviewStep = () => {
    if (activeJobId && step === 2) {
      router.push(`/preview/${encodeURIComponent(activeJobId)}`);
      return;
    }
    setStep(1);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const goToCustomizeStep = () => {
    if (!hasGeneratedResult) return;
    if (activeJobId) {
      router.push(`/personalizar/${encodeURIComponent(activeJobId)}`);
      return;
    }
    setStep(2);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // Precio total en Paso 2
  const unitPricePen =
    (selectedSize?.pricePen || 0) + (selectedFrame?.priceModifierPen || 0);
  const originalUnitPricePen =
    selectedSize?.isPromoApplied &&
    selectedSize.originalPricePen &&
    selectedSize.originalPricePen > selectedSize.pricePen
      ? selectedSize.originalPricePen + (selectedFrame?.priceModifierPen || 0)
      : null;

  const isPencilStyle = activeDesign.productType === "retrato_lapiz";

  const handleAddToCart = (goToCheckout: boolean) => {
    if (!activeImageUrl || !selectedSize || !selectedFrame) return;

    const orientedPrint = formatOrientedDimensions(selectedSize, "portrait");
    const hasInscription =
      includePetInscription && Boolean(petInscriptionName.trim());

    const cartPayload = {
      product_id: activeDesign.productId,
      generation_job_id: activeJobId,
      selected_variant_id: activeVariantId || "variant-1",
      pet_photo_url: activePetPhotoUrl || photos[0]?.dataUrl || null,
      generated_art_url: activeImageUrl,
      unit_price: unitPricePen,
      customizations: {
        product_type: activeDesign.productType,
        orientation: "portrait",
        crop_position: {
          x: Number(cropPosition.x.toFixed(4)),
          y: Number(cropPosition.y.toFixed(4)),
        },
        theme_id: activeDesign.id,
        theme_name: activeDesign.name,
        size_id: selectedSize.id,
        size_label: `${orientedPrint.cmDimensions} (${orientedPrint.inchDimensions})`,
        cm_dimensions: orientedPrint.cmDimensions,
        dpi: selectedSize.dpi,
        finish_mode: "full-bleed",
        finish_label: "Lienzo Completo (Full Screen)",
        frame_id: selectedFrame.id,
        frame_name: selectedFrame.name,
        frame_price_pen: selectedFrame.priceModifierPen || 0,
        catalog_discount_label: selectedSize.isPromoApplied
          ? selectedSize.promoCampaignLabel ||
            selectedSize.promoBadgeLabel ||
            null
          : null,
        catalog_discount_pen: selectedSize.isPromoApplied
          ? selectedSize.promoDiscountPen || 0
          : 0,
        original_size_price_pen:
          selectedSize.originalPricePen ?? selectedSize.pricePen,
        allow_coupon_stacking: selectedSize.isPromoApplied
          ? Boolean(selectedSize.allowCouponStacking)
          : true,
        pet_count: Math.max(1, photos.length || 1),
        selected_variant_id: activeVariantId || "variant-1",
        dedication_note: dedicationNote.trim() || null,
        pet_inscription: hasInscription
          ? {
              enabled: true,
              pet_name: petInscriptionName.trim(),
              color: isPencilStyle ? "dark" : petInscriptionColor,
              style: isPencilStyle
                ? "pencil-calligraphy-bottom"
                : `brush-${petInscriptionColor}-diagonal`,
            }
          : null,
      },
    };

    if (editCartItemId) {
      updateItem(editCartItemId, cartPayload, { openDrawer: !goToCheckout });
    } else {
      addItem(cartPayload, { openDrawer: !goToCheckout });
    }

    if (goToCheckout) {
      router.push("/cart");
    }
  };

  const handleBackNavigation = () => {
    if (step === 2) {
      goToPreviewStep();
      return;
    }
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
    } else {
      router.push("/productos");
    }
  };

  const hasGeneratedResult = Boolean(activeImageUrl);
  const isInlineRegenerating = Boolean(isGenerating && hasGeneratedResult);
  const maxVisibleThumbs = isInlineRegenerating ? 3 : 4;
  const visibleVersionThumbnails = versionTiles.slice(0, maxVisibleThumbs);
  const overflowVersionCount = Math.max(
    0,
    versionTiles.length - maxVisibleThumbs,
  );

  return (
    <div className="min-h-screen flex flex-col bg-white text-[#111816]">
      <Header promoBannerText={headerPromoBannerText} />

      {/* Franja promocional superior en desktop (ancho completo estilo Frame & Tail, solo en Paso 1) */}
      {step === 1 && promoTitle && (
        <div className="hidden lg:block w-full">
          <PreviewCompactPromoStrip
            title={promoTitle}
            subtitle={promoSubtitle}
            endsAt={promoEndsAt}
            layout="topbar"
          />
        </div>
      )}

      {/* Barra superior compacta: botón atrás + divisor | Stepper 1 Crear — 2 Personalizar — 3 Pedido */}
      <div className="w-full max-w-[540px] lg:max-w-5xl mx-auto px-3 sm:px-6 py-2 sm:py-2.5">
        <div className="flex items-center gap-2.5 sm:gap-3.5">
          <button
            type="button"
            onClick={handleBackNavigation}
            aria-label={step === 2 ? "Volver al paso Crear" : "Volver atrás"}
            className="w-8 h-8 sm:w-9 sm:h-9 shrink-0 rounded-full border border-stone-200 bg-white hover:bg-stone-50 text-stone-700 flex items-center justify-center transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <span className="h-5 w-px bg-stone-200 shrink-0" aria-hidden="true" />

          <nav
            aria-label="Progreso de creación"
            className="flex-1 flex items-center justify-between sm:justify-center gap-1.5 sm:gap-4 text-[12px] sm:text-[13.5px] min-w-0"
          >
            {/* Paso 1: Crear */}
            <button
              type="button"
              onClick={goToPreviewStep}
              className={`inline-flex items-center gap-1.5 font-semibold shrink-0 transition-colors cursor-pointer ${
                step === 1
                  ? "text-[#111816]"
                  : "text-primary hover:text-primary-600"
              }`}
            >
              <span
                className={`w-5 h-5 sm:w-6 sm:h-6 rounded-full text-[11px] sm:text-xs font-bold flex items-center justify-center ${
                  step === 1
                    ? "bg-[#111816] text-white"
                    : "bg-primary text-white"
                }`}
              >
                {step > 1 ? <Check className="w-3 h-3 stroke-[3]" /> : "1"}
              </span>
              <span>Crear</span>
            </button>

            <span
              className="flex-1 sm:flex-none sm:w-12 h-px bg-stone-200 min-w-[12px]"
              aria-hidden="true"
            />

            {/* Paso 2: Personalizar */}
            <button
              type="button"
              disabled={!hasGeneratedResult}
              onClick={goToCustomizeStep}
              className={`inline-flex items-center gap-1.5 font-medium shrink-0 transition-colors ${
                step === 2
                  ? "text-[#111816] font-semibold cursor-pointer"
                  : hasGeneratedResult
                    ? "text-stone-500 hover:text-[#111816] cursor-pointer"
                    : "text-stone-400 cursor-not-allowed"
              }`}
            >
              <span
                className={`w-5 h-5 sm:w-6 sm:h-6 rounded-full text-[11px] sm:text-xs font-bold flex items-center justify-center ${
                  step === 2
                    ? "bg-[#111816] text-white"
                    : "border border-stone-300 text-stone-400"
                }`}
              >
                2
              </span>
              <span>Personalizar</span>
            </button>

            <span
              className="flex-1 sm:flex-none sm:w-12 h-px bg-stone-200 min-w-[12px]"
              aria-hidden="true"
            />

            {/* Paso 3: Pedido */}
            <span className="inline-flex items-center gap-1.5 font-medium text-stone-400 shrink-0">
              <span className="w-5 h-5 sm:w-6 sm:h-6 rounded-full border border-stone-300 text-[11px] sm:text-xs font-bold flex items-center justify-center">
                3
              </span>
              <span>Pedido</span>
            </span>
          </nav>
        </div>
      </div>

      {/* ================================================================= */}
      {/* CONTENIDO PRINCIPAL: PASO 1 (CREAR) O PASO 2 (PERSONALIZAR)       */}
      {/* ================================================================= */}
      <main className="flex-1 w-full">
        {step === 1 ? (
          <>
            <section className="w-full max-w-[540px] mx-auto px-4 sm:px-6 pt-0 sm:pt-1 pb-6 sm:pb-12 space-y-3 sm:space-y-4">
              {errorMessage && (
                <div
                  role="alert"
                  className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs text-red-800 space-y-1.5"
                >
                  <p className="font-medium leading-relaxed">{errorMessage}</p>
                  {needsAuthRedirect && (
                    <Link
                      href={`/auth/login?callbackUrl=${encodeURIComponent(`/crear/${activeDesign.id}`)}`}
                      className="inline-flex items-center font-bold text-primary underline underline-offset-2"
                    >
                      Iniciar sesión gratis →
                    </Link>
                  )}
                </div>
              )}

              {isHydratingJob && !hasGeneratedResult ? (
                <div className="w-full max-w-[380px] mx-auto aspect-[2/3] rounded-2xl bg-stone-100 animate-pulse border border-stone-200/70" />
              ) : hasGeneratedResult && activeImageUrl ? (
                <>
                  {/* TARJETA PROTAGONISTA CON RESULTADO COMPLETO SIN RECORTES */}
                  <div className="-mx-4 sm:mx-0 flex justify-center bg-[#F6F8F7] sm:bg-transparent">
                    <div className="relative w-fit max-w-full mx-auto sm:rounded-2xl overflow-hidden bg-white sm:border sm:border-stone-200/80 sm:shadow-[0_14px_40px_-16px_rgba(17,24,22,0.22)] select-none">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={activeImageUrl}
                        alt={`Vista previa de retrato personalizado ${activeDesign.name}`}
                        draggable={false}
                        onContextMenu={(e) => e.preventDefault()}
                        style={{
                          maxHeight: "max(320px, calc(100svh - 330px))",
                        }}
                        className={`block w-auto max-w-full h-auto object-contain transition-all duration-500 ${
                          isInlineRegenerating
                            ? "scale-105 blur-2xl brightness-[0.65]"
                            : ""
                        }`}
                      />

                      {isInlineRegenerating ? (
                        <InlinePortraitPaintingOverlay
                          progress={generationProgress}
                          label={loaderTitle}
                        />
                      ) : (
                        <>
                          {/* Insignia de descuento estilo pill pegada al borde derecho */}
                          {discountBadgeText && (
                            <div className="absolute top-3 right-0 bg-[#122E23]/95 text-white text-[12.5px] sm:text-[13.5px] font-semibold pl-3.5 pr-4 py-1.5 rounded-l-full shadow-sm">
                              {discountBadgeText}
                            </div>
                          )}

                          {/* Botones flotantes Reintentar / Editar abajo al centro */}
                          <div className="absolute bottom-3.5 sm:bottom-5 inset-x-0 flex items-center justify-center gap-2.5 sm:gap-3 px-3">
                            <button
                              type="button"
                              disabled={isGenerating}
                              onClick={handleRetryVariation}
                              className="inline-flex items-center justify-center gap-1.5 sm:gap-2 rounded-full bg-white/95 hover:bg-white text-[#111816] text-[13.5px] sm:text-[14.5px] font-semibold h-10 sm:h-11 min-w-[126px] sm:min-w-[144px] px-5 shadow-[0_6px_18px_rgba(0,0,0,0.16)] border border-black/5 transition-all active:scale-[0.97] cursor-pointer disabled:opacity-60"
                            >
                              <RotateCw className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                              <span>Reintentar</span>
                            </button>

                            <button
                              type="button"
                              disabled={isGenerating}
                              onClick={() => setIsEditModalOpen(true)}
                              className="inline-flex items-center justify-center gap-1.5 sm:gap-2 rounded-full bg-white/95 hover:bg-white text-[#111816] text-[13.5px] sm:text-[14.5px] font-semibold h-10 sm:h-11 min-w-[126px] sm:min-w-[144px] px-5 shadow-[0_6px_18px_rgba(0,0,0,0.16)] border border-black/5 transition-all active:scale-[0.97] cursor-pointer disabled:opacity-60"
                            >
                              <Pencil className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                              <span>Editar</span>
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  </div>

                  {randomPetNotice && !isInlineRegenerating && (
                    <div
                      role="status"
                      className="rounded-xl border border-amber-200/90 bg-amber-50/90 px-3.5 py-2.5 flex items-center justify-between gap-3 text-left"
                    >
                      <p className="text-[12px] sm:text-[12.5px] leading-snug text-amber-950">
                        <span className="font-semibold">Muestra aleatoria: </span>
                        {randomPetNotice}
                      </p>
                      <button
                        type="button"
                        onClick={() => setIsEditModalOpen(true)}
                        className="shrink-0 rounded-full bg-[#111816] hover:bg-[#1e2a26] text-white text-[11.5px] font-semibold px-3 py-1.5 transition-colors cursor-pointer"
                      >
                        Subir foto real
                      </button>
                    </div>
                  )}

                  {/* TUS VERSIONES + VER TODOS */}
                  {(versionTiles.length > 0 || isInlineRegenerating) && (
                    <div className="pt-0.5 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="inline-flex items-center gap-1.5 text-[13px] sm:text-sm font-semibold text-[#111816]">
                          <Clock className="w-4 h-4 text-stone-500" />
                          <span>Tus versiones</span>
                        </div>
                        <button
                          type="button"
                          disabled={isInlineRegenerating}
                          onClick={() => setIsAllVersionsOpen(true)}
                          className="text-[13px] sm:text-sm font-medium text-stone-600 hover:text-[#111816] underline underline-offset-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          Ver todos (
                          {versionTiles.length + (isInlineRegenerating ? 1 : 0)}
                          )
                        </button>
                      </div>

                      <div className="flex items-center gap-2 sm:gap-2.5 overflow-x-auto pb-0.5">
                        {isInlineRegenerating && (
                          <div
                            aria-label="Generando nueva versión"
                            className="relative w-[58px] h-[58px] sm:w-[72px] sm:h-[72px] rounded-xl shrink-0 border-2 border-[#111816] bg-[#F4F5F4] flex items-center justify-center"
                          >
                            <RotateCw className="w-5 h-5 text-[#111816] animate-spin" />
                          </div>
                        )}

                        {visibleVersionThumbnails.map((tile) => {
                          const isCurrent =
                            !isInlineRegenerating &&
                            tile.imageUrl === activeImageUrl;
                          return (
                            <button
                              key={tile.key}
                              type="button"
                              disabled={isInlineRegenerating}
                              onClick={() => handleSelectVersion(tile)}
                              aria-label={`Ver versión ${tile.characterName}`}
                              className={`relative w-[58px] h-[58px] sm:w-[72px] sm:h-[72px] rounded-xl overflow-hidden shrink-0 border-2 transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                                isCurrent
                                  ? "border-[#111816] ring-1 ring-[#111816]/15"
                                  : "border-stone-200 hover:border-stone-400 opacity-85 hover:opacity-100"
                              }`}
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={tile.imageUrl}
                                alt={tile.characterName}
                                className="w-full h-full object-cover"
                              />
                            </button>
                          );
                        })}

                        {overflowVersionCount > 0 && (
                          <button
                            type="button"
                            disabled={isInlineRegenerating}
                            onClick={() => setIsAllVersionsOpen(true)}
                            className="w-[58px] h-[58px] sm:w-[72px] sm:h-[72px] rounded-xl bg-stone-100 hover:bg-stone-200/80 border border-stone-200 text-xs sm:text-sm font-semibold text-stone-700 flex items-center justify-center shrink-0 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            +{overflowVersionCount}
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {/* FRANJA PROMOCIONAL COMPACTA CON CONTEO REGRESIVO (EN MÓVIL DEBAJO DE TUS VERSIONES; EN DESKTOP VA ARRIBA) */}
                  {promoTitle && (
                    <div className="lg:hidden -mx-4 sm:mx-0">
                      <PreviewCompactPromoStrip
                        title={promoTitle}
                        subtitle={promoSubtitle}
                        endsAt={promoEndsAt}
                      />
                    </div>
                  )}

                  {/* CTA PRINCIPAL HACIA PASO 2 (PERSONALIZAR): fijo abajo en móvil y en flujo en desktop */}
                  <div className="fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-stone-200/80 px-4 pt-2.5 pb-[max(0.7rem,env(safe-area-inset-bottom))] shadow-[0_-6px_20px_rgba(17,24,22,0.06)] lg:static lg:bg-transparent lg:backdrop-blur-none lg:border-0 lg:p-0 lg:pt-1 lg:shadow-none">
                    <div className="max-w-[540px] mx-auto">
                      <button
                        type="button"
                        disabled={isInlineRegenerating}
                        onClick={goToCustomizeStep}
                        className="w-full h-12 sm:h-[54px] inline-flex items-center justify-center gap-2 rounded-full bg-[#111816] hover:bg-primary text-white font-semibold text-[14.5px] sm:text-[15.5px] shadow-[0_8px_22px_-10px_rgba(17,24,22,0.45)] transition-all active:scale-[0.98] cursor-pointer disabled:opacity-65 disabled:cursor-not-allowed"
                      >
                        <span>Personalizar tu cuadro</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </>
              ) : (
                <>
                  {/* VISTA PREVIA DEL ESTILO SELECCIONADO + CARGA MULTI-FOTO */}
                  <div
                    style={{
                      maxWidth: "max(300px, calc((100svh - 240px) * 0.8))",
                    }}
                    className="relative w-full mx-auto aspect-[4/5] rounded-2xl overflow-hidden bg-stone-100 border border-stone-200/80 shadow-[0_10px_30px_-14px_rgba(17,24,22,0.16)]"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={activeDesign.previewUrl}
                      alt={activeDesign.name}
                      className="w-full h-full object-cover object-top"
                    />

                    {discountBadgeText && (
                      <div className="absolute top-4 right-4 bg-primary-600/95 text-white text-sm sm:text-[15px] font-semibold px-4 py-2 rounded-lg shadow-sm">
                        {discountBadgeText}
                      </div>
                    )}

                    <div className="absolute bottom-3.5 left-3.5 right-3.5 flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-white/95 backdrop-blur-xs text-[#111816] text-xs font-semibold px-3.5 py-1.5 shadow-sm border border-stone-200/80">
                        <Sparkles className="w-3.5 h-3.5 text-[#D99B26]" />
                        <span>{activeDesign.name}</span>
                      </span>

                      <button
                        type="button"
                        onClick={() => setIsEditModalOpen(true)}
                        className="inline-flex items-center gap-1 rounded-full bg-white/95 hover:bg-white text-stone-700 text-xs font-semibold px-3 py-1.5 shadow-sm border border-stone-200/80 cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" />
                        <span>Cambiar estilo</span>
                      </button>
                    </div>
                  </div>

                  <MultiPhotoDropTray
                    alwaysShowTray
                    photos={photos}
                    onChangePhotos={handlePhotosChange}
                    onSubmit={() => runNewGeneration(activeDesign, photos)}
                    isSubmitting={isGenerating}
                    submitLabel="Crea tu obra maestra"
                  />

                  {versionTiles.length > 0 && (
                    <div className="pt-2 space-y-2.5 border-t border-stone-100">
                      <div className="flex items-center justify-between gap-2">
                        <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#111816]">
                          <Clock className="w-3.5 h-3.5 text-stone-500" />
                          <span>Tus versiones anteriores</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setIsAllVersionsOpen(true)}
                          className="text-xs font-medium text-stone-600 hover:text-[#111816] underline underline-offset-2 cursor-pointer"
                        >
                          Ver todos ({versionTiles.length})
                        </button>
                      </div>
                      <div className="flex items-center gap-2.5 sm:gap-3 overflow-x-auto pb-1">
                        {visibleVersionThumbnails.map((tile) => (
                          <button
                            key={tile.key}
                            type="button"
                            onClick={() => handleSelectVersion(tile)}
                            className="w-[64px] h-[64px] sm:w-[76px] sm:h-[76px] rounded-2xl overflow-hidden shrink-0 border border-stone-200 hover:border-[#111816] transition-all cursor-pointer"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={tile.imageUrl}
                              alt={tile.characterName}
                              className="w-full h-full object-cover"
                            />
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {promoTitle && (
                    <div className="lg:hidden -mx-4 sm:mx-0 pt-1">
                      <PreviewCompactPromoStrip
                        title={promoTitle}
                        subtitle={promoSubtitle}
                        endsAt={promoEndsAt}
                      />
                    </div>
                  )}
                </>
              )}
            </section>

            {/* BANDA "TODO COMIENZA CON TU FOTO." */}
            <PhotoTipsBand />
          </>
        ) : (
          /* =============================================================== */
          /* PASO 2: PERSONALIZAR CUADRO (LIMPIO ESTILO FRAME & TAIL)         */
          /* =============================================================== */
          activeImageUrl &&
          selectedSize &&
          selectedFrame && (
            <CustomizeStepView
              imageUrl={activeImageUrl}
              designName={activeDesign.name}
              isPencilStyle={isPencilStyle}
              sizes={availableSizes}
              selectedSize={selectedSize}
              onSelectSize={setSelectedSize}
              frames={availableFrames}
              selectedFrame={selectedFrame}
              onSelectFrame={setSelectedFrame}
              onPreviewFrame={setPreviewFrameModal}
              includePetInscription={includePetInscription}
              onTogglePetInscription={setIncludePetInscription}
              petInscriptionName={petInscriptionName}
              onChangePetInscriptionName={setPetInscriptionName}
              petInscriptionColor={petInscriptionColor}
              onChangePetInscriptionColor={setPetInscriptionColor}
              dedicationNote={dedicationNote}
              onChangeDedicationNote={setDedicationNote}
              cropPosition={cropPosition}
              ctaLabel={editCartItemId ? "Guardar cambios" : "Añadir al carrito"}
              unitPricePen={unitPricePen}
              originalUnitPricePen={originalUnitPricePen}
              onAddToCart={handleAddToCart}
            />
          )
        )}
      </main>

      {step === 1 && (
        <div className={hasGeneratedResult ? "pb-20 lg:pb-0" : ""}>
          <Footer />
        </div>
      )}

      {/* ================================================================= */}
      {/* OVERLAY LOADER "PINTANDO TU RETRATO" (SOLO GENERACIÓN INICIAL)    */}
      {/* ================================================================= */}
      <PortraitPaintingLoaderModal
        open={isGenerating && !hasGeneratedResult}
        progress={generationProgress}
        title={loaderTitle}
      />

      {/* ================================================================= */}
      {/* MODAL "EDITA TU OBRA MAESTRA" (ESTILOS + CAMBIOS + FOTOS)          */}
      {/* ================================================================= */}
      <EditMasterpieceModal
        open={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
        currentDesign={activeDesign}
        allDesigns={allDesigns}
        photos={
          photos.length > 0
            ? photos
            : activePetPhotoUrl
              ? [{ id: "active-pet", dataUrl: activePetPhotoUrl }]
              : []
        }
        onChangePhotos={handlePhotosChange}
        isSubmitting={isGenerating}
        onSubmitEdit={({
          design: chosenDesign,
          photos: chosenPhotos,
          customPrompt,
        }) => {
          void runNewGeneration(chosenDesign, chosenPhotos, customPrompt);
        }}
      />

      {/* ================================================================= */}
      {/* DRAWER INTERACTIVO (MÓVIL) / MODAL (DESKTOP) TODAS TUS VERSIONES  */}
      {/* ================================================================= */}
      <AllVersionsDrawer
        open={isAllVersionsOpen}
        versionTiles={versionTiles}
        activeImageUrl={activeImageUrl}
        onSelect={handleSelectVersion}
        onClose={() => setIsAllVersionsOpen(false)}
      />

      {/* Modal de vista previa de marco */}
      <FramePreviewModal
        frame={previewFrameModal}
        selectedFrameId={selectedFrame?.id || ""}
        onSelect={(frame) => {
          setSelectedFrame(frame);
          setPreviewFrameModal(null);
        }}
        onClose={() => setPreviewFrameModal(null)}
      />
    </div>
  );
}
