"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { CheckCircle2, X } from "lucide-react";
import type { FrameOption } from "@/lib/print-export";
import { useModalBackNavigation } from "@/lib/useModalBackNavigation";

interface FramePreviewModalProps {
  frame: FrameOption | null;
  selectedFrameId: string;
  onSelect: (frame: FrameOption) => void;
  onClose: () => void;
}

export function FramePreviewModal({
  frame,
  selectedFrameId,
  onSelect,
  onClose,
}: FramePreviewModalProps) {
  const [activeImgIdx, setActiveImgIdx] = useState(0);

  useEffect(() => {
    setActiveImgIdx(0);
  }, [frame?.id]);

  useModalBackNavigation(Boolean(frame), onClose);

  if (!frame || typeof document === "undefined") return null;

  const modalImages =
    Array.isArray(frame.images) && frame.images.length > 0
      ? frame.images.filter(Boolean)
      : frame.imageUrl
        ? [frame.imageUrl]
        : [];
  const activeImg = modalImages[activeImgIdx] || modalImages[0] || null;
  const isCurrentlySelected = selectedFrameId === frame.id;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Vista previa de ${frame.name}`}
      className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-stone-950/75 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative max-w-lg w-full bg-white rounded-3xl overflow-hidden border border-cream-200 shadow-2xl animate-in zoom-in-95 duration-150"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar vista previa"
          className="absolute top-3.5 right-3.5 z-20 w-9 h-9 rounded-full bg-white/90 hover:bg-white text-stone-700 shadow-md flex items-center justify-center transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        {activeImg && (
          <div className="relative bg-cream-100 aspect-[4/3] w-full overflow-hidden">
            <img
              src={activeImg}
              alt={frame.name}
              className="w-full h-full object-cover"
            />
          </div>
        )}

        {modalImages.length > 1 && (
          <div className="px-5 pt-3 flex items-center gap-2 overflow-x-auto">
            {modalImages.map((imgUrl, idx) => (
              <button
                key={`${frame.id}-img-${idx}`}
                type="button"
                onClick={() => setActiveImgIdx(idx)}
                className={`w-14 h-14 rounded-xl overflow-hidden border-2 transition-all shrink-0 cursor-pointer ${
                  idx === activeImgIdx
                    ? "border-[#174B3D] ring-2 ring-[#174B3D]/25"
                    : "border-cream-200 opacity-70 hover:opacity-100"
                }`}
              >
                <img
                  src={imgUrl}
                  alt={`${frame.name} vista ${idx + 1}`}
                  className="w-full h-full object-cover"
                />
              </button>
            ))}
          </div>
        )}

        <div className="p-5 sm:p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className="w-4 h-4 rounded-full border border-stone-300 shrink-0 shadow-2xs"
                style={{ backgroundColor: frame.colorHex }}
              />
              <h3 className="font-serif text-lg font-bold text-stone-900 leading-snug">
                {frame.name}
              </h3>
            </div>
            <span className="text-xs font-bold px-3 py-1 rounded-full bg-[#174B3D]/10 text-[#174B3D] border border-[#174B3D]/20 shrink-0">
              {frame.priceModifierPen === 0
                ? "Incluido (S/ 0)"
                : `+ S/ ${frame.priceModifierPen.toFixed(2)}`}
            </span>
          </div>

          <p className="text-xs sm:text-sm text-stone-600 leading-relaxed">
            {frame.description}
          </p>

          <div className="flex items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => {
                onSelect(frame);
                onClose();
              }}
              className="flex-1 py-3 px-5 rounded-full bg-[#174B3D] hover:bg-[#134034] text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-soft transition-all cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4 text-[#c6a26c]" />
              <span>
                {isCurrentlySelected
                  ? "Marco seleccionado actualmente"
                  : "Elegir este marco"}
              </span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="py-3 px-4 rounded-full bg-cream-100 hover:bg-cream-200 text-stone-700 text-xs font-semibold transition-colors cursor-pointer"
            >
              Cerrar
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
