"use client";

import React, { useRef, useState } from "react";
import { Loader2, Plus, Upload, X } from "lucide-react";
import {
  compressUploadedPhotoForStudio,
  MAX_STUDIO_UPLOAD_PHOTOS,
  type CachedStudioPhoto,
} from "@/lib/studio-photo-cache";

export interface UploadedPhotoItem {
  id: string;
  dataUrl: string;
  fileName?: string;
}

export function cachedPhotosToItems(
  photos: CachedStudioPhoto[],
): UploadedPhotoItem[] {
  return photos.slice(0, MAX_STUDIO_UPLOAD_PHOTOS).map((p, idx) => ({
    id: `cached-${idx}-${p.updatedAt || idx}`,
    dataUrl: p.dataUrl,
    fileName: p.fileName,
  }));
}

interface MultiPhotoDropTrayProps {
  photos: UploadedPhotoItem[];
  onChangePhotos: (next: UploadedPhotoItem[]) => void;
  onSubmit: () => void;
  submitLabel?: string;
  emptyCtaLabel?: string;
  emptyHelperText?: string;
  isSubmitting?: boolean;
  alwaysShowTray?: boolean;
  emptyVariant?: "pill" | "dropzone";
  /** Estilo del botón pill en estado vacío (`"overlay-mobile"` usa alto contraste blanco sobre foto oscura en móvil y verde oficial en desktop). */
  pillTone?: "primary" | "overlay-mobile";
  maxPhotos?: number;
  className?: string;
}

/**
 * Bandeja multi-foto estilo Frame & Tail:
 * - Vacía (cuando `alwaysShowTray=false`): muestra el botón píldora principal "Sube tu foto".
 * - Con 1 a 4 fotos (o `alwaysShowTray=true`): muestra la caja blanca con borde punteado,
 *   miniaturas cuadradas con botón `×`, botón `+` para añadir más fotos y el CTA oscuro
 *   "Crea tu obra maestra" debajo.
 */
export function MultiPhotoDropTray({
  photos,
  onChangePhotos,
  onSubmit,
  submitLabel = "Crea tu obra maestra",
  emptyCtaLabel = "Sube tu foto",
  emptyHelperText = "Vista previa gratuita · Sin registro",
  isSubmitting = false,
  alwaysShowTray = false,
  emptyVariant = "pill",
  pillTone = "primary",
  maxPhotos = MAX_STUDIO_UPLOAD_PHOTOS,
  className = "",
}: MultiPhotoDropTrayProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isCompressing, setIsCompressing] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  const processFiles = async (fileList: FileList | File[]) => {
    const incoming = Array.from(fileList).filter((f) =>
      f.type.startsWith("image/"),
    );
    if (incoming.length === 0) return;

    const remainingSlots = Math.max(0, maxPhotos - photos.length);
    if (remainingSlots === 0) {
      setErrorText(`Puedes subir hasta ${maxPhotos} fotos.`);
      return;
    }

    setErrorText(null);
    setIsCompressing(true);
    try {
      const toProcess = incoming.slice(0, remainingSlots);
      const compressed: UploadedPhotoItem[] = [];
      for (const file of toProcess) {
        const dataUrl = await compressUploadedPhotoForStudio(file, 1080, 0.88);
        compressed.push({
          id: `up-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          dataUrl,
          fileName: file.name,
        });
      }
      if (compressed.length > 0) {
        onChangePhotos([...photos, ...compressed].slice(0, maxPhotos));
      }
    } catch {
      setErrorText("No pudimos leer una de las imágenes. Intenta con JPG o PNG.");
    } finally {
      setIsCompressing(false);
    }
  };

  const handleInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      await processFiles(files);
    }
    e.target.value = "";
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      await processFiles(e.dataTransfer.files);
    }
  };

  const handleRemove = (id: string) => {
    setErrorText(null);
    onChangePhotos(photos.filter((p) => p.id !== id));
  };

  const showTray = alwaysShowTray || photos.length > 0;

  return (
    <div className={`w-full flex flex-col gap-3 ${className}`}>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple
        onChange={handleInputChange}
        className="hidden"
        aria-label="Sube una o varias fotos para crear tu retrato"
      />

      {!showTray ? (
        emptyVariant === "dropzone" ? (
          <div
            role="button"
            tabIndex={0}
            onClick={() => inputRef.current?.click()}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                inputRef.current?.click();
              }
            }}
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`w-full rounded-2xl border-[1.5px] border-dashed px-6 py-8 sm:py-10 text-center transition-all cursor-pointer flex flex-col items-center justify-center gap-2 ${
              isDragging
                ? "border-primary bg-[#F2F8F5]"
                : "border-stone-300 bg-white hover:border-primary hover:bg-[#FAFBF9]"
            }`}
          >
            <span className="w-10 h-10 rounded-full bg-[#F2F4F3] text-[#111816] flex items-center justify-center">
              {isCompressing ? (
                <Loader2 className="w-5 h-5 animate-spin text-primary" />
              ) : (
                <Upload className="w-4 h-4 stroke-[2.25]" />
              )}
            </span>
            <p className="text-[15px] font-bold text-[#111816]">
              {isCompressing ? "Preparando fotos..." : emptyCtaLabel}
            </p>
            <p className="text-xs text-stone-500 max-w-xs">
              {emptyHelperText ||
                "Sube una o varias fotos de tus mascotas o personas (hasta 4)"}
            </p>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2.5 sm:gap-3 w-full">
            <button
              type="button"
              disabled={isCompressing || isSubmitting}
              onClick={() => inputRef.current?.click()}
              className={`w-full h-[56px] sm:h-[60px] inline-flex items-center justify-center gap-3.5 rounded-full disabled:opacity-70 px-7 font-bold text-[16px] sm:text-[17px] transition-all active:scale-[0.98] cursor-pointer ${
                pillTone === "overlay-mobile"
                  ? "bg-white hover:bg-[#F6F8F7] text-[#111816] shadow-[0_14px_30px_-8px_rgba(0,0,0,0.45)] lg:bg-primary lg:hover:bg-primary-600 lg:text-white lg:shadow-[0_10px_24px_-8px_rgba(18,46,35,0.5)]"
                  : "bg-primary hover:bg-primary-600 text-white shadow-[0_10px_24px_-8px_rgba(18,46,35,0.5)] hover:shadow-[0_14px_28px_-8px_rgba(18,46,35,0.6)]"
              }`}
            >
              <span
                className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 shadow-2xs ${
                  pillTone === "overlay-mobile"
                    ? "bg-primary text-white lg:bg-white lg:text-primary"
                    : "bg-white text-primary"
                }`}
              >
                {isCompressing ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Upload className="w-4 h-4 stroke-[2.5]" />
                )}
              </span>
              <span>
                {isCompressing ? "Preparando fotos..." : emptyCtaLabel}
              </span>
            </button>

            {emptyHelperText && (
              <p
                className={`text-center text-[12.5px] sm:text-sm font-medium tracking-tight ${
                  pillTone === "overlay-mobile"
                    ? "text-white/90 lg:text-stone-700"
                    : "text-stone-700"
                }`}
              >
                {emptyHelperText}
              </p>
            )}
          </div>
        )
      ) : (
        <>
          {/* Caja blanca con borde punteado + miniaturas + botón + */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`w-full rounded-2xl border-[1.5px] border-dashed bg-white/95 p-3.5 sm:p-4 transition-colors shadow-[0_4px_18px_-10px_rgba(17,24,22,0.12)] ${
              isDragging
                ? "border-primary bg-[#F6F8F7]"
                : "border-stone-300/90"
            }`}
          >
            <div className="flex flex-wrap items-center gap-3">
              {photos.map((photo, idx) => (
                <div
                  key={photo.id}
                  className="relative w-16 h-16 sm:w-[70px] sm:h-[70px] shrink-0"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={photo.dataUrl}
                    alt={`Foto subida ${idx + 1}`}
                    className="w-full h-full object-cover rounded-xl border border-stone-200 bg-stone-100"
                  />
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => handleRemove(photo.id)}
                    aria-label={`Quitar foto ${idx + 1}`}
                    className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-stone-200 hover:bg-stone-300 text-stone-700 flex items-center justify-center shadow-xs transition-colors cursor-pointer"
                  >
                    <X className="w-3 h-3 stroke-[2.5]" />
                  </button>
                </div>
              ))}

              {photos.length < maxPhotos && (
                <button
                  type="button"
                  disabled={isCompressing || isSubmitting}
                  onClick={() => inputRef.current?.click()}
                  aria-label="Agregar otra foto"
                  title="Agregar más fotos (hasta 4)"
                  className="w-16 h-16 sm:w-[70px] sm:h-[70px] rounded-xl border border-stone-300 bg-white hover:border-primary hover:bg-[#F6F8F7] text-stone-600 hover:text-primary flex items-center justify-center transition-colors shrink-0 cursor-pointer disabled:opacity-60"
                >
                  {isCompressing ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : (
                    <Plus className="w-5 h-5 stroke-[1.75]" />
                  )}
                </button>
              )}

              {photos.length === 0 && (
                <button
                  type="button"
                  disabled={isCompressing || isSubmitting}
                  onClick={() => inputRef.current?.click()}
                  className="text-left flex-1 min-w-[140px] cursor-pointer"
                >
                  <p className="text-sm font-semibold text-[#111816]">
                    Sube 1 o varias fotos
                  </p>
                  <p className="text-xs text-stone-500 mt-0.5">
                    1 mascota, varias mascotas o tú con tu mascota
                  </p>
                </button>
              )}
            </div>
          </div>

          {/* CTA negro píldora "Crea tu obra maestra" */}
          <button
            type="button"
            disabled={photos.length === 0 || isCompressing || isSubmitting}
            onClick={onSubmit}
            className="w-full h-[52px] inline-flex items-center justify-center gap-2 rounded-full bg-[#111816] hover:bg-primary disabled:opacity-50 text-white px-6 font-semibold text-[15px] shadow-[0_10px_24px_-10px_rgba(17,24,22,0.45)] transition-all active:scale-[0.98] cursor-pointer"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Iniciando...</span>
              </>
            ) : (
              <span>{submitLabel}</span>
            )}
          </button>
        </>
      )}

      {errorText && (
        <p
          role="alert"
          className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2"
        >
          {errorText}
        </p>
      )}
    </div>
  );
}
