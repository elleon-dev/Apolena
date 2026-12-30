"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Palette,
  Pencil,
  X,
} from "lucide-react";
import type { CreatorDesignOption } from "@/components/studio/UnifiedPortraitCreatorClient";
import {
  MultiPhotoDropTray,
  type UploadedPhotoItem,
} from "@/components/studio/MultiPhotoDropTray";

type StyleTabId = "similar" | "bestsellers" | "new_popular" | "all";

const STYLE_TABS: Array<{ id: StyleTabId; label: string }> = [
  { id: "similar", label: "Similar" },
  { id: "bestsellers", label: "Más vendido" },
  { id: "new_popular", label: "Nuevo y popular" },
  { id: "all", label: "Todos" },
];

export interface EditMasterpieceModalProps {
  open: boolean;
  onClose: () => void;
  currentDesign: CreatorDesignOption;
  allDesigns: CreatorDesignOption[];
  photos: UploadedPhotoItem[];
  onChangePhotos: (next: UploadedPhotoItem[]) => void;
  isSubmitting?: boolean;
  onSubmitEdit: (payload: {
    design: CreatorDesignOption;
    photos: UploadedPhotoItem[];
    customPrompt: string;
  }) => void;
}

/**
 * Modal "Edita tu obra maestra" estilo Frame & Tail:
 * - Selector horizontal amplio de estilos con pestañas (Similar / Más vendido / Nuevo y popular / Todos) y flechas < >
 * - Input "DESCRIBE LOS CAMBIOS" (opcional) conectado a `customPrompt`
 * - Acceso limpio a cambiar/agregar fotos cuando el usuario lo necesite
 * - CTA oscuro "Edita tu obra maestra"
 */
export function EditMasterpieceModal({
  open,
  onClose,
  currentDesign,
  allDesigns,
  photos,
  onChangePhotos,
  isSubmitting = false,
  onSubmitEdit,
}: EditMasterpieceModalProps) {
  const [mounted, setMounted] = useState(false);
  const [activeTab, setActiveTab] = useState<StyleTabId>("similar");
  const [selectedDesignId, setSelectedDesignId] = useState(currentDesign.id);
  const [customPrompt, setCustomPrompt] = useState("");
  const [showPhotoEditor, setShowPhotoEditor] = useState(false);
  const trackRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    setSelectedDesignId(currentDesign.id);
    setActiveTab("similar");
    setShowPhotoEditor(photos.length === 0);

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKey);
    };
  }, [open, currentDesign.id, photos.length, onClose]);

  const filteredDesigns = useMemo(() => {
    const putCurrentFirst = (list: CreatorDesignOption[]) => {
      const rest = list.filter((d) => d.id !== currentDesign.id);
      return [currentDesign, ...rest];
    };

    if (activeTab === "all") {
      return putCurrentFirst(allDesigns);
    }

    if (activeTab === "bestsellers") {
      const featured = allDesigns.filter((d) => d.isFeatured);
      return putCurrentFirst(featured.length > 0 ? featured : allDesigns);
    }

    if (activeTab === "new_popular") {
      const fresh = allDesigns.filter((d) => d.isNew);
      const popular = allDesigns.filter((d) => !d.isNew && d.isFeatured);
      const merged = [...fresh, ...popular];
      return putCurrentFirst(merged.length > 0 ? merged : allDesigns);
    }

    // "similar": misma categoría o tags de audiencia compartidos, completado con el resto
    const baseCategory = currentDesign.category.toLowerCase();
    const baseTags = new Set(
      (currentDesign.audienceTags || []).map((t) => String(t).toLowerCase()),
    );

    const scored = allDesigns
      .filter((d) => d.id !== currentDesign.id)
      .map((d, idx) => {
        let score = 0;
        if (d.category.toLowerCase() === baseCategory) score += 4;
        if (d.productType === currentDesign.productType) score += 2;
        if (baseTags.size > 0 && Array.isArray(d.audienceTags)) {
          for (const tag of d.audienceTags) {
            if (baseTags.has(String(tag).toLowerCase())) {
              score += 1;
            }
          }
        }
        if (d.isFeatured) score += 0.5;
        return { item: d, score, idx };
      })
      .sort((a, b) => b.score - a.score || a.idx - b.idx)
      .map((entry) => entry.item);

    return [currentDesign, ...scored];
  }, [activeTab, allDesigns, currentDesign]);

  const scrollTrack = (direction: "prev" | "next") => {
    const el = trackRef.current;
    if (!el) return;
    const stepPx = Math.max(260, Math.round(el.clientWidth * 0.72));
    el.scrollBy({
      left: direction === "next" ? stepPx : -stepPx,
      behavior: "smooth",
    });
  };

  const handleConfirm = () => {
    if (photos.length === 0 || isSubmitting) {
      setShowPhotoEditor(true);
      return;
    }
    const chosen =
      allDesigns.find((d) => d.id === selectedDesignId) || currentDesign;
    onSubmitEdit({
      design: chosen,
      photos,
      customPrompt: customPrompt.trim(),
    });
    setCustomPrompt("");
  };

  if (!open || !mounted || typeof document === "undefined") return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Edita tu obra maestra"
      className="fixed inset-0 z-[135] flex items-center justify-center p-3 sm:p-4 bg-black/40 backdrop-blur-md animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[560px] max-h-[92vh] overflow-y-auto rounded-[28px] bg-white border border-stone-200/80 shadow-[0_24px_70px_-16px_rgba(17,24,22,0.38)] animate-in zoom-in-95 duration-150"
      >
        {/* 1. CABECERA BLANCA LIMPIA */}
        <div className="relative flex items-center justify-center px-6 py-4 bg-white border-b border-stone-100">
          <h2 className="font-serif italic font-bold text-[22px] sm:text-[26px] text-[#111816] tracking-tight">
            Edita tu obra maestra
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="absolute right-4 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full text-stone-600 hover:bg-stone-100 hover:text-[#111816] flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-5 h-5 stroke-[1.75]" />
          </button>
        </div>

        {/* 2. SECCIÓN CAMBIAR ESTILO SOBRE SUPERFICIE GRIS SUAVE */}
        <div className="bg-[#F4F5F4] px-5 sm:px-6 pt-4 pb-5 space-y-3.5">
          {/* Fila título + flechas de navegación */}
          <div className="flex items-center justify-between gap-3">
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.06em] text-stone-600">
              <Palette className="w-4 h-4 text-[#111816]" />
              <span>Cambiar estilo</span>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => scrollTrack("prev")}
                aria-label="Estilos anteriores"
                className="w-8 h-8 rounded-full hover:bg-white text-stone-600 hover:text-[#111816] flex items-center justify-center transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => scrollTrack("next")}
                aria-label="Siguientes estilos"
                className="w-8 h-8 rounded-full hover:bg-white text-stone-600 hover:text-[#111816] flex items-center justify-center transition-colors cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Pestañas de filtrado inline */}
          <div className="flex items-center gap-2 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {STYLE_TABS.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(tab.id);
                    trackRef.current?.scrollTo({ left: 0, behavior: "smooth" });
                  }}
                  className={`px-4 py-1.5 rounded-full text-xs sm:text-[13px] whitespace-nowrap transition-colors cursor-pointer ${
                    isActive
                      ? "bg-[#111816] text-white font-semibold shadow-2xs"
                      : "bg-white text-[#111816] border border-stone-200/80 hover:border-stone-400 font-medium"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Carrusel horizontal de tarjetas grandes cuadradas */}
          <div
            ref={trackRef}
            className="flex items-start gap-3.5 overflow-x-auto pt-1 pb-1 snap-x snap-mandatory [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {filteredDesigns.map((opt) => {
              const isSelected = opt.id === selectedDesignId;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSelectedDesignId(opt.id)}
                  className="w-[150px] sm:w-[164px] shrink-0 snap-start text-center group cursor-pointer focus:outline-none"
                >
                  <div
                    className={`relative w-full aspect-square rounded-2xl overflow-hidden bg-white transition-all ${
                      isSelected
                        ? "border-2 border-[#111816] shadow-md"
                        : "border border-stone-200/80 group-hover:border-stone-400"
                    }`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={opt.previewUrl}
                      alt={opt.name}
                      className="w-full h-full object-cover object-top group-hover:scale-[1.03] transition-transform duration-300"
                    />
                    {isSelected && (
                      <span
                        aria-hidden="true"
                        className="absolute top-2.5 right-2.5 w-6 h-6 rounded-full bg-[#111816]/85 text-white flex items-center justify-center shadow-xs"
                      >
                        <Check className="w-3.5 h-3.5 stroke-[2.75]" />
                      </span>
                    )}
                  </div>
                  <p className="mt-2 text-[13px] font-semibold text-[#111816] leading-snug line-clamp-1 px-1">
                    {opt.name}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* 3. SECCIÓN INFERIOR: DESCRIBE LOS CAMBIOS + FOTOS OPCIONALES + CTA */}
        <div className="bg-white px-5 sm:px-6 pt-5 pb-6 space-y-4">
          <div className="space-y-2">
            <label
              htmlFor="edit-masterpiece-prompt"
              className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.06em] text-stone-600"
            >
              <Pencil className="w-3.5 h-3.5 text-[#111816]" />
              <span>Describe los cambios</span>
            </label>

            <div className="flex items-center rounded-xl border border-stone-200 bg-white focus-within:border-[#111816] transition-colors">
              <input
                id="edit-masterpiece-prompt"
                type="text"
                maxLength={220}
                value={customPrompt}
                onChange={(e) => setCustomPrompt(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleConfirm();
                  }
                }}
                placeholder="Personalízalo: añade una corona, cambia el fondo..."
                className="flex-1 min-w-0 bg-transparent px-4 py-3 text-sm text-[#111816] placeholder:text-stone-400 focus:outline-none"
              />
              <span className="mr-2.5 px-2.5 py-1 rounded-full bg-stone-100 text-stone-500 text-[11px] font-medium shrink-0">
                opcional
              </span>
            </div>
          </div>

          {/* Acceso discreto para cambiar/agregar fotos sin recargar el modal */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                {photos.length > 0 && (
                  <div className="flex items-center -space-x-1.5">
                    {photos.slice(0, 4).map((p, idx) => (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        key={p.id}
                        src={p.dataUrl}
                        alt={`Foto ${idx + 1}`}
                        className="w-7 h-7 rounded-lg object-cover border-2 border-white shadow-2xs"
                      />
                    ))}
                  </div>
                )}
                <span className="text-xs text-stone-500 truncate">
                  {photos.length === 0
                    ? "Sube al menos una foto para generar"
                    : photos.length === 1
                      ? "1 foto seleccionada"
                      : `${photos.length} fotos seleccionadas`}
                </span>
              </div>

              <button
                type="button"
                onClick={() => setShowPhotoEditor((prev) => !prev)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:text-primary-600 cursor-pointer shrink-0"
              >
                <Camera className="w-3.5 h-3.5" />
                <span>
                  {showPhotoEditor ? "Ocultar fotos" : "Cambiar fotos"}
                </span>
              </button>
            </div>

            {showPhotoEditor && (
              <MultiPhotoDropTray
                alwaysShowTray
                photos={photos}
                onChangePhotos={onChangePhotos}
                onSubmit={handleConfirm}
                isSubmitting={isSubmitting}
                submitLabel="Edita tu obra maestra"
              />
            )}
          </div>

          {!showPhotoEditor && (
            <button
              type="button"
              disabled={photos.length === 0 || isSubmitting}
              onClick={handleConfirm}
              className="w-full h-[52px] inline-flex items-center justify-center rounded-full bg-[#111816] hover:bg-primary disabled:opacity-50 text-white font-semibold text-[15px] shadow-[0_10px_24px_-10px_rgba(17,24,22,0.45)] transition-all active:scale-[0.98] cursor-pointer"
            >
              Edita tu obra maestra
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
