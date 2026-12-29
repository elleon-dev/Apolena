"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Camera,
  CheckCircle2,
  Loader2,
  RefreshCw,
  Sparkles,
  Upload,
  X,
} from "lucide-react";
import {
  SESSION_PHOTO_CHANGE_EVENT,
  clearSessionStudioPhotos,
  compressUploadedPhotoForStudio,
  loadSessionStudioPhoto,
  saveSessionStudioPhoto,
} from "@/lib/studio-photo-cache";

interface SessionPhotoQuickBarProps {
  /** Override opcional si el componente padre maneja el dataUrl en estado local */
  photoDataUrl?: string | null;
  /** Callback cuando el usuario carga/cambia la foto desde esta barra */
  onPhotoUploaded?: (dataUrl: string, fileName: string) => void;
  /** Callback cuando el usuario quita la foto de la sesión */
  onPhotoCleared?: () => void;
  /** Acción principal opcional cuando ya existe foto (ej. "Generar ahora") */
  primaryActionLabel?: string;
  onPrimaryAction?: () => void;
  /** Copy contextual cuando aún no hay foto */
  emptyTitle?: string;
  emptySubtitle?: string;
  /** Copy contextual cuando ya existe foto cargada */
  readyTitle?: string;
  readySubtitle?: string;
  className?: string;
}

/**
 * Barra reutilizable "Sube tu foto una vez" compartida entre `/products` y los
 * estudios de Apolena. Sincroniza automáticamente con `studio-photo-cache` para
 * que el usuario pruebe múltiples diseños en 1 clic sin re-subir su foto.
 */
export function SessionPhotoQuickBar({
  photoDataUrl,
  onPhotoUploaded,
  onPhotoCleared,
  primaryActionLabel,
  onPrimaryAction,
  emptyTitle = "Sube la foto de tu mascota una sola vez",
  emptySubtitle = "Luego toca cualquier estilo para ver tu vista previa gratis en ~15 seg.",
  readyTitle = "¡Tu foto está lista!",
  readySubtitle = "Toca cualquier estilo para revelar tu vista previa al instante.",
  className = "",
}: SessionPhotoQuickBarProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [cachedPhoto, setCachedPhoto] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isControlled = photoDataUrl !== undefined;
  const activePhoto = isControlled ? photoDataUrl : cachedPhoto;

  useEffect(() => {
    const sync = () => {
      const saved = loadSessionStudioPhoto("primary");
      setCachedPhoto(saved?.dataUrl || null);
    };
    sync();
    window.addEventListener(SESSION_PHOTO_CHANGE_EVENT, sync);
    return () => window.removeEventListener(SESSION_PHOTO_CHANGE_EVENT, sync);
  }, []);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setErrorMsg(null);
    setIsProcessing(true);
    try {
      const dataUrl = await compressUploadedPhotoForStudio(file, 1080, 0.88);
      saveSessionStudioPhoto({ dataUrl, fileName: file.name, validated: false });
      setCachedPhoto(dataUrl);
      onPhotoUploaded?.(dataUrl, file.name);
    } catch {
      setErrorMsg(
        "No pudimos leer esa imagen. Prueba con una foto JPG, PNG o WEBP.",
      );
    } finally {
      setIsProcessing(false);
    }
  };

  const handleClear = () => {
    clearSessionStudioPhotos();
    setCachedPhoto(null);
    setErrorMsg(null);
    onPhotoCleared?.();
  };

  return (
    <div className={className}>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        onChange={handleFileChange}
        className="hidden"
        aria-label="Subir foto de tu mascota"
      />

      {activePhoto ? (
        <div className="rounded-2xl bg-[#174B3D]/[0.06] border border-[#174B3D]/25 px-3.5 py-2.5 sm:px-4 sm:py-3 shadow-2xs flex flex-wrap sm:flex-nowrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="relative w-11 h-11 rounded-xl overflow-hidden border border-[#174B3D]/35 bg-white shrink-0 shadow-xs">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={activePhoto}
                alt="Foto de tu mascota lista"
                className="w-full h-full object-cover"
              />
              <span className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-[#174B3D] text-[#f4dcab] flex items-center justify-center ring-2 ring-[#FFFBF2]">
                <CheckCircle2 className="w-3 h-3" />
              </span>
            </div>

            <div className="min-w-0">
              <p className="text-xs sm:text-[13px] font-bold text-[#174B3D] leading-tight flex items-center gap-1.5">
                <span>{readyTitle}</span>
              </p>
              <p className="text-[11px] sm:text-xs text-stone-600 leading-snug mt-0.5 line-clamp-2">
                {readySubtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0 w-full sm:w-auto justify-end">
            {primaryActionLabel && onPrimaryAction && (
              <button
                type="button"
                onClick={onPrimaryAction}
                className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-full bg-[#174B3D] hover:bg-[#0E2F26] text-white text-[11.5px] font-bold shadow-xs transition-all cursor-pointer active:scale-95"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#f0d59c]" />
                <span>{primaryActionLabel}</span>
              </button>
            )}

            <button
              type="button"
              disabled={isProcessing}
              onClick={() => inputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-white hover:bg-[#FAF0E4] border border-[#D9C7AE] text-[#174B3D] text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-60"
            >
              {isProcessing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5 text-[#94713F]" />
              )}
              <span>Cambiar</span>
            </button>

            <button
              type="button"
              onClick={handleClear}
              aria-label="Quitar foto cargada"
              title="Quitar foto"
              className="w-8 h-8 rounded-full bg-white hover:bg-red-50 border border-[#E5D7C0] hover:border-red-200 text-stone-500 hover:text-red-700 flex items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl bg-white border border-[#E5D7C0] px-3.5 py-2.5 sm:px-4 sm:py-3 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-10 h-10 rounded-xl bg-[#FAF4E8] border border-[#E8DEC8] text-[#174B3D] flex items-center justify-center shrink-0">
              <Camera className="w-4 h-4 text-[#94713F]" />
            </span>
            <div className="min-w-0">
              <p className="text-xs sm:text-[13px] font-bold text-[#174B3D] leading-tight">
                {emptyTitle}
              </p>
              <p className="text-[11px] sm:text-xs text-stone-500 leading-snug mt-0.5">
                {emptySubtitle}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isProcessing}
            onClick={() => inputRef.current?.click()}
            className="w-full sm:w-auto shrink-0 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full bg-[#174B3D] hover:bg-[#0E2F26] disabled:opacity-60 text-white text-xs font-bold shadow-xs transition-all cursor-pointer active:scale-95"
          >
            {isProcessing ? (
              <>
                <Loader2 className="w-3.5 h-3.5 text-[#f0d59c] animate-spin" />
                <span>Preparando...</span>
              </>
            ) : (
              <>
                <Upload className="w-3.5 h-3.5 text-[#f0d59c]" />
                <span>Subir foto</span>
              </>
            )}
          </button>
        </div>
      )}

      {errorMsg && (
        <p
          role="alert"
          className="mt-2 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2"
        >
          {errorMsg}
        </p>
      )}
    </div>
  );
}
