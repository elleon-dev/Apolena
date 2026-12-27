"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Check,
  Crop,
  Move,
  RectangleHorizontal,
  RectangleVertical,
  RotateCcw,
  Square,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { useModalBackNavigation } from "@/lib/useModalBackNavigation";

export type CropAspectId = "portrait" | "square" | "landscape";

interface PetPhotoCropModalProps {
  isOpen: boolean;
  imageUrl: string | null;
  onClose: () => void;
  onApplyCrop: (croppedDataUrl: string) => void;
  /** Si se define, bloquea el recortador a una proporción fija (ej. "square" = 1120×1120). */
  fixedAspect?: CropAspectId;
  title?: string;
  subtitle?: string;
  applyLabel?: string;
  /** Etiqueta de progreso cuando se recortan varias imágenes en cola (ej. "Imagen 1 de 3"). */
  queueLabel?: string | null;
  /** Acción opcional para omitir la imagen actual en una cola múltiple. */
  onSkip?: () => void;
}

const CROP_ASPECTS: Record<
  CropAspectId,
  { id: CropAspectId; label: string; ratio: number; outW: number; outH: number }
> = {
  portrait: {
    id: "portrait",
    label: "Vertical",
    ratio: 3 / 4,
    outW: 960,
    outH: 1280,
  },
  square: {
    id: "square",
    label: "Cuadrado",
    ratio: 1,
    outW: 1120,
    outH: 1120,
  },
  landscape: {
    id: "landscape",
    label: "Horizontal",
    ratio: 4 / 3,
    outW: 1280,
    outH: 960,
  },
};

const MIN_ZOOM = 1;
const MAX_ZOOM = 3.5;

export function PetPhotoCropModal({
  isOpen,
  imageUrl,
  onClose,
  onApplyCrop,
  fixedAspect,
  title = "Recortar y enfocar",
  subtitle = "Arrastra o pellizca para acercar · lo claro es lo que se dibujará",
  applyLabel = "Aplicar recorte",
  queueLabel = null,
  onSkip,
}: PetPhotoCropModalProps) {
  useModalBackNavigation(isOpen, onClose);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);

  const [aspectId, setAspectId] = useState<CropAspectId>(
    fixedAspect || "portrait",
  );
  const [cropError, setCropError] = useState<string | null>(null);
  const [naturalSize, setNaturalSize] = useState<{
    width: number;
    height: number;
  } | null>(null);
  const [viewportSize, setViewportSize] = useState<{
    width: number;
    height: number;
  }>({ width: 340, height: 360 });

  const [zoom, setZoom] = useState<number>(1);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [hasInteracted, setHasInteracted] = useState(false);

  // Multi-touch pointer tracking (arrastre + pinch-to-zoom nativo en móvil)
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(
    new Map(),
  );
  const dragStartRef = useRef<{
    clientX: number;
    clientY: number;
    startOffsetX: number;
    startOffsetY: number;
  } | null>(null);
  const pinchStartRef = useRef<{
    dist: number;
    startZoom: number;
  } | null>(null);
  const lastTapRef = useRef<number>(0);

  const activeAspect = CROP_ASPECTS[fixedAspect || aspectId];

  // Tamaño de la ventana de recorte centrada dentro del visor oscuro (dejando margen para ver lo que queda fuera)
  const cropBox = React.useMemo(() => {
    const padX = viewportSize.width < 380 ? 28 : 44;
    const padY = viewportSize.height < 360 ? 22 : 34;
    const availW = Math.max(120, viewportSize.width - padX * 2);
    const availH = Math.max(120, viewportSize.height - padY * 2);
    let w = availW;
    let h = w / activeAspect.ratio;
    if (h > availH) {
      h = availH;
      w = h * activeAspect.ratio;
    }
    return { width: w, height: h };
  }, [viewportSize, activeAspect.ratio]);

  // Escala base para cubrir exactamente la ventana de recorte a zoom 1x
  const baseImageSize = React.useMemo(() => {
    if (!naturalSize || naturalSize.width <= 0 || naturalSize.height <= 0) {
      return { width: cropBox.width, height: cropBox.height };
    }
    const scale = Math.max(
      cropBox.width / naturalSize.width,
      cropBox.height / naturalSize.height,
    );
    return {
      width: naturalSize.width * scale,
      height: naturalSize.height * scale,
    };
  }, [naturalSize, cropBox.width, cropBox.height]);

  const clampOffset = useCallback(
    (nextX: number, nextY: number, nextZoom: number) => {
      const scaledW = baseImageSize.width * nextZoom;
      const scaledH = baseImageSize.height * nextZoom;
      const maxX = Math.max(0, (scaledW - cropBox.width) / 2);
      const maxY = Math.max(0, (scaledH - cropBox.height) / 2);
      return {
        x: Math.max(-maxX, Math.min(maxX, nextX)),
        y: Math.max(-maxY, Math.min(maxY, nextY)),
      };
    },
    [baseImageSize.width, baseImageSize.height, cropBox.width, cropBox.height],
  );

  // Reiniciar al abrir con nueva imagen
  useEffect(() => {
    if (!isOpen) return;
    if (fixedAspect) {
      setAspectId(fixedAspect);
    }
    setNaturalSize(null);
    setCropError(null);
    setZoom(1);
    setOffset({ x: 0, y: 0 });
    setHasInteracted(false);
    activePointersRef.current.clear();
    dragStartRef.current = null;
    pinchStartRef.current = null;
    const raf = requestAnimationFrame(() => {
      const imgEl = imgRef.current;
      if (
        imgEl &&
        imgEl.complete &&
        imgEl.naturalWidth > 0 &&
        imgEl.naturalHeight > 0
      ) {
        setNaturalSize({
          width: imgEl.naturalWidth,
          height: imgEl.naturalHeight,
        });
      }
    });
    return () => cancelAnimationFrame(raf);
  }, [isOpen, imageUrl, fixedAspect]);

  // Re-encuadrar dentro de límites al cambiar relación de aspecto o tamaño de pantalla
  useEffect(() => {
    setOffset((prev) => clampOffset(prev.x, prev.y, zoom));
  }, [clampOffset, zoom]);

  // Medir contenedor oscuro con ResizeObserver
  useEffect(() => {
    if (!isOpen) return;
    const el = viewportRef.current;
    if (!el) return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setViewportSize({ width: rect.width, height: rect.height });
      }
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    window.addEventListener("resize", updateSize);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", updateSize);
    };
  }, [isOpen]);

  const handleZoomChange = useCallback(
    (nextZoom: number) => {
      const clamped = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, nextZoom));
      setZoom(clamped);
      setOffset((prev) => clampOffset(prev.x, prev.y, clamped));
      setHasInteracted(true);
    },
    [clampOffset],
  );

  const handleReset = useCallback(() => {
    setZoom(1);
    setOffset({ x: 0, y: 0 });
  }, []);

  const handleApply = useCallback(() => {
    const img = imgRef.current;
    if (
      !img ||
      !naturalSize ||
      naturalSize.width <= 0 ||
      naturalSize.height <= 0
    ) {
      onClose();
      return;
    }

    const scaledW = baseImageSize.width * zoom;
    const scaledH = baseImageSize.height * zoom;

    const imgLeftRelCrop = (cropBox.width - scaledW) / 2 + offset.x;
    const imgTopRelCrop = (cropBox.height - scaledH) / 2 + offset.y;

    const srcX = Math.max(0, (-imgLeftRelCrop / scaledW) * naturalSize.width);
    const srcY = Math.max(0, (-imgTopRelCrop / scaledH) * naturalSize.height);
    const srcW = Math.min(
      naturalSize.width - srcX,
      (cropBox.width / scaledW) * naturalSize.width,
    );
    const srcH = Math.min(
      naturalSize.height - srcY,
      (cropBox.height / scaledH) * naturalSize.height,
    );

    const canvas = document.createElement("canvas");
    canvas.width = activeAspect.outW;
    canvas.height = activeAspect.outH;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      onClose();
      return;
    }

    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, srcX, srcY, srcW, srcH, 0, 0, canvas.width, canvas.height);

    try {
      const croppedDataUrl = canvas.toDataURL("image/jpeg", 0.92);
      onApplyCrop(croppedDataUrl);
      if (!queueLabel) {
        onClose();
      }
    } catch {
      setCropError(
        "No se pudo exportar el recorte por restricción de origen. Vuelve a subir la imagen desde tu equipo para recortarla.",
      );
    }
  }, [
    activeAspect.outH,
    activeAspect.outW,
    baseImageSize.height,
    baseImageSize.width,
    cropBox.height,
    cropBox.width,
    naturalSize,
    offset.x,
    offset.y,
    onApplyCrop,
    onClose,
    queueLabel,
    zoom,
  ]);

  // Bloquear scroll + atajos de teclado en desktop
  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "+" || e.key === "=") handleZoomChange(zoom + 0.2);
      else if (e.key === "-") handleZoomChange(zoom - 0.2);
      else if (e.key === "0") handleReset();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [isOpen, onClose, handleZoomChange, handleReset, zoom]);

  // Wheel zoom en desktop (passive: false para evitar scroll de fondo)
  useEffect(() => {
    if (!isOpen) return;
    const el = viewportRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const delta = -e.deltaY * 0.0022;
      setZoom((prevZoom) => {
        const nextZoom = Math.max(
          MIN_ZOOM,
          Math.min(MAX_ZOOM, Number((prevZoom + delta).toFixed(3))),
        );
        setOffset((prevOff) => clampOffset(prevOff.x, prevOff.y, nextZoom));
        return nextZoom;
      });
      setHasInteracted(true);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [isOpen, clampOffset]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activePointersRef.current.size === 1) {
      // Doble toque rápido alterna entre 1x y 1.8x
      const now = Date.now();
      if (now - lastTapRef.current < 280) {
        lastTapRef.current = 0;
        handleZoomChange(zoom > 1.25 ? 1 : 1.8);
        return;
      }
      lastTapRef.current = now;

      setIsDragging(true);
      setHasInteracted(true);
      dragStartRef.current = {
        clientX: e.clientX,
        clientY: e.clientY,
        startOffsetX: offset.x,
        startOffsetY: offset.y,
      };
      pinchStartRef.current = null;
    } else if (activePointersRef.current.size === 2) {
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      pinchStartRef.current = { dist: Math.max(1, dist), startZoom: zoom };
      dragStartRef.current = null;
      setIsDragging(true);
      setHasInteracted(true);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!activePointersRef.current.has(e.pointerId)) return;
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activePointersRef.current.size === 2 && pinchStartRef.current) {
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      const ratio = dist / pinchStartRef.current.dist;
      const nextZoom = Math.max(
        MIN_ZOOM,
        Math.min(MAX_ZOOM, pinchStartRef.current.startZoom * ratio),
      );
      setZoom(nextZoom);
      setOffset((prev) => clampOffset(prev.x, prev.y, nextZoom));
      return;
    }

    if (activePointersRef.current.size === 1 && dragStartRef.current) {
      const dx = e.clientX - dragStartRef.current.clientX;
      const dy = e.clientY - dragStartRef.current.clientY;
      setOffset(
        clampOffset(
          dragStartRef.current.startOffsetX + dx,
          dragStartRef.current.startOffsetY + dy,
          zoom,
        ),
      );
    }
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    activePointersRef.current.delete(e.pointerId);
    if (activePointersRef.current.size < 2) {
      pinchStartRef.current = null;
    }
    if (activePointersRef.current.size === 1) {
      const remaining = Array.from(activePointersRef.current.values())[0];
      dragStartRef.current = {
        clientX: remaining.x,
        clientY: remaining.y,
        startOffsetX: offset.x,
        startOffsetY: offset.y,
      };
    } else if (activePointersRef.current.size === 0) {
      dragStartRef.current = null;
      setIsDragging(false);
    }
  };

  if (!isOpen || !imageUrl || typeof document === "undefined") {
    return null;
  }

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Recortar y enfocar mascota"
      className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center sm:p-5 bg-stone-950/85 backdrop-blur-sm animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-xl rounded-t-3xl sm:rounded-3xl bg-[#FFFBF2] border-t sm:border border-[#E8DEC8] shadow-2xl overflow-hidden flex flex-col max-h-[94dvh] sm:max-h-[90vh] animate-in slide-in-from-bottom-4 sm:zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabecera */}
        <div className="px-4 sm:px-5 py-3 border-b border-[#E8DEC8] bg-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-[#174B3D]/10 text-[#174B3D] flex items-center justify-center shrink-0">
              <Crop className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-stone-900 leading-tight truncate">
                  {title}
                </h3>
                {queueLabel && (
                  <span className="px-2 py-0.5 rounded-full bg-[#174B3D]/10 text-[#174B3D] text-[10px] font-bold shrink-0">
                    {queueLabel}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-stone-500 truncate">
                {subtitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="w-8 h-8 rounded-full bg-cream-100 hover:bg-cream-200 text-stone-600 flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Selector de proporción de enfoque (o etiqueta fija cuando `fixedAspect` está activo) */}
        <div className="px-4 sm:px-5 py-2 bg-[#FAF5EB] border-b border-[#E8DEC8]/80 flex items-center justify-between gap-2 shrink-0">
          {fixedAspect ? (
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#174B3D] text-white text-[11px] font-bold shadow-2xs">
              {fixedAspect === "square" ? (
                <Square className="w-3.5 h-3.5 text-[#f0d59c]" />
              ) : (
                <RectangleHorizontal className="w-3.5 h-3.5 text-[#f0d59c]" />
              )}
              <span>
                Formato {activeAspect.label} ({activeAspect.outW} ×{" "}
                {activeAspect.outH} px)
              </span>
            </div>
          ) : (
            <div className="inline-flex items-center gap-1 bg-white p-1 rounded-full border border-[#E8DEC8]">
              {(
                [
                  { id: "portrait", Icon: RectangleVertical, label: "Vertical" },
                  { id: "square", Icon: Square, label: "Cuadrado" },
                  { id: "landscape", Icon: RectangleHorizontal, label: "Horizontal" },
                ] as const
              ).map(({ id, Icon, label }) => {
                const active = aspectId === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setAspectId(id)}
                    className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1 rounded-full text-[11px] font-bold transition-all cursor-pointer ${
                      active
                        ? "bg-[#174B3D] text-white shadow-2xs"
                        : "text-stone-600 hover:text-stone-900"
                    }`}
                  >
                    <Icon className="w-3 h-3" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          )}

          <button
            type="button"
            onClick={handleReset}
            disabled={zoom === 1 && offset.x === 0 && offset.y === 0}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold text-stone-600 hover:text-[#174B3D] hover:bg-white disabled:opacity-40 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Restablecer</span>
          </button>
        </div>

        {/* Estudio oscuro interactivo (muestra la foto completa con máscara exterior atenuada) */}
        <div
          ref={viewportRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
          className={`relative w-full h-[52dvh] min-h-[290px] max-h-[430px] sm:h-[420px] bg-stone-950 overflow-hidden select-none touch-none flex items-center justify-center ${
            isDragging ? "cursor-grabbing" : "cursor-grab"
          }`}
        >
          {/* Imagen completa arrastrable y escalable */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            key={imageUrl}
            ref={imgRef}
            src={imageUrl}
            crossOrigin={imageUrl.startsWith("http") ? "anonymous" : undefined}
            alt="Recortar imagen"
            draggable={false}
            onLoad={(e) => {
              const target = e.currentTarget;
              if (target.naturalWidth > 0 && target.naturalHeight > 0) {
                setNaturalSize({
                  width: target.naturalWidth,
                  height: target.naturalHeight,
                });
              }
            }}
            style={{
              width: `${baseImageSize.width * zoom}px`,
              height: `${baseImageSize.height * zoom}px`,
              transform: `translate(${offset.x}px, ${offset.y}px)`,
            }}
            className="max-w-none pointer-events-none select-none will-change-transform"
          />

          {/* Ventana de recorte clara + sombra oscura exterior (box-shadow gigante) */}
          <div
            aria-hidden="true"
            style={{
              width: `${cropBox.width}px`,
              height: `${cropBox.height}px`,
              boxShadow: "0 0 0 9999px rgba(12, 10, 9, 0.64)",
            }}
            className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-xl ring-2 ring-white/95 transition-[width,height] duration-200"
          >
            {/* Guías de tercios (más visibles mientras se arrastra) */}
            <div
              className={`absolute inset-0 transition-opacity duration-200 ${
                isDragging ? "opacity-80" : "opacity-35"
              }`}
            >
              <div className="absolute inset-x-0 top-1/3 border-t border-white/60" />
              <div className="absolute inset-x-0 top-2/3 border-t border-white/60" />
              <div className="absolute inset-y-0 left-1/3 border-l border-white/60" />
              <div className="absolute inset-y-0 left-2/3 border-l border-white/60" />
            </div>

            {/* Esquinas de encuadre estilo cámara */}
            <span className="absolute -top-[2px] -left-[2px] w-5 h-5 border-t-[3px] border-l-[3px] border-[#f0d59c] rounded-tl-xl" />
            <span className="absolute -top-[2px] -right-[2px] w-5 h-5 border-t-[3px] border-r-[3px] border-[#f0d59c] rounded-tr-xl" />
            <span className="absolute -bottom-[2px] -left-[2px] w-5 h-5 border-b-[3px] border-l-[3px] border-[#f0d59c] rounded-bl-xl" />
            <span className="absolute -bottom-[2px] -right-[2px] w-5 h-5 border-b-[3px] border-r-[3px] border-[#f0d59c] rounded-br-xl" />
          </div>

          {/* Indicador de zoom activo */}
          <div className="pointer-events-none absolute top-3 right-3 z-20 px-2.5 py-1 rounded-full bg-stone-900/75 text-white text-[10px] font-bold tabular-nums backdrop-blur-xs border border-white/10">
            {zoom.toFixed(1)}×
          </div>

          {/* Sugerencia flotante que desaparece al interactuar para no tapar la foto */}
          {!hasInteracted && (
            <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 z-20 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-stone-900/80 text-white text-[11px] font-semibold backdrop-blur-xs border border-white/10 whitespace-nowrap">
              <Move className="w-3 h-3 text-[#f0d59c]" />
              <span>Arrastra o usa zoom para encuadrar</span>
            </div>
          )}
        </div>

        {/* Barra inferior de controles + CTAs (con safe-area en móvil) */}
        <div className="px-4 sm:px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] bg-white border-t border-[#E8DEC8] space-y-3 shrink-0">
          {/* Slider de Zoom */}
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => handleZoomChange(zoom - 0.25)}
              disabled={zoom <= MIN_ZOOM}
              aria-label="Alejar"
              className="w-8 h-8 rounded-full bg-cream-100 hover:bg-cream-200 text-stone-700 disabled:opacity-35 flex items-center justify-center shrink-0 cursor-pointer"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <input
              type="range"
              min={MIN_ZOOM}
              max={MAX_ZOOM}
              step={0.02}
              value={zoom}
              onChange={(e) => handleZoomChange(Number(e.target.value))}
              aria-label="Nivel de zoom"
              className="flex-1 h-2 accent-[#174B3D] cursor-pointer"
            />
            <button
              type="button"
              onClick={() => handleZoomChange(zoom + 0.25)}
              disabled={zoom >= MAX_ZOOM}
              aria-label="Acercar"
              className="w-8 h-8 rounded-full bg-cream-100 hover:bg-cream-200 text-stone-700 disabled:opacity-35 flex items-center justify-center shrink-0 cursor-pointer"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
          </div>

          {cropError && (
            <div className="px-3 py-2 rounded-xl bg-rose-50 border border-rose-200 text-[11px] font-medium text-rose-700">
              {cropError}
            </div>
          )}

          {/* Botones de acción */}
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-3 px-4 rounded-full bg-white hover:bg-cream-100 border border-[#D9C7AE] text-stone-700 text-xs sm:text-sm font-bold cursor-pointer transition-colors"
            >
              Cancelar
            </button>
            {onSkip && (
              <button
                type="button"
                onClick={onSkip}
                className="py-3 px-4 rounded-full bg-cream-100 hover:bg-cream-200 text-stone-700 text-xs sm:text-sm font-bold cursor-pointer transition-colors"
              >
                Omitir
              </button>
            )}
            <button
              type="button"
              onClick={handleApply}
              className="flex-[1.35] py-3 px-5 rounded-full bg-[#174B3D] hover:bg-[#0E2F26] text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 shadow-md active:scale-[0.99] transition-all cursor-pointer"
            >
              <Check className="w-4 h-4 text-[#f0d59c]" />
              <span>{applyLabel}</span>
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
