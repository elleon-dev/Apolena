"use client";

import React, { useRef, useState } from "react";
import {
  AlertCircle,
  ArrowLeftRight,
  CheckCircle2,
  Crop,
  Images,
  Info,
  Loader2,
  RefreshCw,
  Upload,
  Users,
} from "lucide-react";
import type { FamousCharacter } from "@/data/characters";
import { PetPhotoCropModal } from "@/components/canvas/PetPhotoCropModal";
import { getCharacterPrimaryVariantUrl } from "@/lib/character-variants";

export type DuoUploadMode = "two-photos" | "single-group-photo";

interface DuoPetUploadCardProps {
  character: FamousCharacter;
  uploadMode: DuoUploadMode;
  onChangeUploadMode: (mode: DuoUploadMode) => void;
  leftPetImage: string | null;
  rightPetImage: string | null;
  groupPetImage: string | null;
  swapGroupSides: boolean;
  onChangeLeftPet: (dataUrl: string | null) => void;
  onChangeRightPet: (dataUrl: string | null) => void;
  onChangeGroupPet: (dataUrl: string | null) => void;
  onSwapTwoPhotos: () => void;
  onToggleSwapGroupSides: (swap: boolean) => void;
  /** Se ejecuta cuando el usuario ya tiene lista(s) su(s) foto(s) para avanzar a generar */
  onReadyToContinue?: () => void;
}

async function compressToDataUrl(file: File, maxDim = 1280): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new window.Image();
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("No se pudo procesar la imagen."));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/jpeg", 0.9));
      };
      img.onerror = () => reject(new Error("Imagen inválida o dañada."));
      img.src = String(ev.target?.result || "");
    };
    reader.onerror = () => reject(new Error("No se pudo leer el archivo."));
    reader.readAsDataURL(file);
  });
}

export function DuoPetUploadCard({
  character,
  uploadMode,
  onChangeUploadMode,
  leftPetImage,
  rightPetImage,
  groupPetImage,
  swapGroupSides,
  onChangeLeftPet,
  onChangeRightPet,
  onChangeGroupPet,
  onSwapTwoPhotos,
  onToggleSwapGroupSides,
  onReadyToContinue,
}: DuoPetUploadCardProps) {
  const leftInputRef = useRef<HTMLInputElement>(null);
  const rightInputRef = useRef<HTMLInputElement>(null);
  const groupInputRef = useRef<HTMLInputElement>(null);
  const leftSlotRef = useRef<HTMLDivElement>(null);
  const rightSlotRef = useRef<HTMLDivElement>(null);
  const [highlightedSlot, setHighlightedSlot] = useState<
    "left" | "right" | null
  >(null);

  const [rawLeftImage, setRawLeftImage] = useState<string | null>(null);
  const [rawRightImage, setRawRightImage] = useState<string | null>(null);
  const [rawGroupImage, setRawGroupImage] = useState<string | null>(null);

  const [cropTarget, setCropTarget] = useState<
    "left" | "right" | "group-left" | "group-right" | null
  >(null);
  const [validatingSlot, setValidatingSlot] = useState<
    "left" | "right" | "group" | null
  >(null);
  const [validationError, setValidationError] = useState<string | null>(null);

  const leftLabel = character.slotLabels?.left || "Izquierda";
  const rightLabel = character.slotLabels?.right || "Derecha";
  const displayCharacterImageUrl = getCharacterPrimaryVariantUrl(character);

  const handleFilePicked = async (
    file: File | undefined,
    slot: "left" | "right" | "group",
  ) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setValidationError("Selecciona una imagen válida (JPG, PNG o WEBP).");
      return;
    }
    setValidationError(null);
    setValidatingSlot(slot);

    try {
      const dataUrl = await compressToDataUrl(file, 1280);

      // Validación visual rápida (no bloqueante ante error de red)
      try {
        const res = await fetch("/api/validate-pet", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ imageUrl: dataUrl }),
        });
        if (res.ok) {
          const json = await res.json();
          if (json && json.valid === false) {
            setValidationError(
              json.message ||
                "No detectamos una mascota clara en la foto. Elige una foto nítida donde se vea bien su rostro.",
            );
            setValidatingSlot(null);
            return;
          }
        }
      } catch {}

      if (slot === "left") {
        setRawLeftImage(dataUrl);
        onChangeLeftPet(dataUrl);
        if (rightPetImage) {
          setTimeout(() => onReadyToContinue?.(), 160);
        } else {
          setHighlightedSlot("right");
          setTimeout(() => {
            rightSlotRef.current?.scrollIntoView({
              behavior: "smooth",
              block: "center",
            });
          }, 140);
          setTimeout(() => setHighlightedSlot(null), 1600);
        }
      } else if (slot === "right") {
        setRawRightImage(dataUrl);
        onChangeRightPet(dataUrl);
        if (leftPetImage) {
          setTimeout(() => onReadyToContinue?.(), 160);
        } else {
          setHighlightedSlot("left");
          setTimeout(() => {
            leftSlotRef.current?.scrollIntoView({
              behavior: "smooth",
              block: "center",
            });
          }, 140);
          setTimeout(() => setHighlightedSlot(null), 1600);
        }
      } else {
        setRawGroupImage(dataUrl);
        onChangeGroupPet(dataUrl);
        setTimeout(() => onReadyToContinue?.(), 180);
      }
    } catch (err: any) {
      setValidationError(
        err?.message || "No se pudo procesar la foto seleccionada.",
      );
    } finally {
      setValidatingSlot(null);
    }
  };

  const cropSourceUrl =
    cropTarget === "left"
      ? rawLeftImage || leftPetImage
      : cropTarget === "right"
        ? rawRightImage || rightPetImage
        : cropTarget === "group-left" || cropTarget === "group-right"
          ? rawGroupImage || groupPetImage
          : null;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-6 items-start">
      {/* Resumen compacto horizontal SOLO EN MOBILE para que el uploader quede visible de inmediato sin scroll largo */}
      <div className="lg:hidden bg-white border border-[#E8DEC8] rounded-2xl p-3 shadow-2xs flex items-center gap-3">
        <div className="relative w-16 h-20 rounded-xl overflow-hidden bg-[#F5EFE4] border border-[#E8DEC8] shrink-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={displayCharacterImageUrl}
            alt={character.name}
            className="w-full h-full object-cover object-top"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-1/2 -translate-x-1/2 border-l border-dashed border-white/80"
          />
        </div>
        <div className="flex-1 min-w-0 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-serif font-bold text-[#174B3D] text-sm truncate">
              {character.name}
            </span>
            <span className="px-2 py-0.5 rounded-full bg-[#FAF5EB] border border-[#E6D7BE] text-[9.5px] font-bold text-[#94713F] shrink-0">
              2 Mascotas
            </span>
          </div>
          <div className="grid grid-cols-2 gap-1.5 text-[10.5px]">
            <div className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-[#FAF8F4] border border-[#EDE3D2] min-w-0">
              {uploadMode === "two-photos" && leftPetImage ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={leftPetImage}
                  alt="Mascota 1"
                  className="w-4 h-4 rounded-full object-cover shrink-0 border border-[#174B3D]"
                />
              ) : (
                <span className="w-4 h-4 rounded-full bg-[#174B3D] text-[#f0d59c] text-[9px] font-extrabold flex items-center justify-center shrink-0">
                  1
                </span>
              )}
              <span className="font-semibold text-stone-700 truncate">
                {leftLabel}
              </span>
            </div>
            <div className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-[#FAF8F4] border border-[#EDE3D2] min-w-0">
              {uploadMode === "two-photos" && rightPetImage ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={rightPetImage}
                  alt="Mascota 2"
                  className="w-4 h-4 rounded-full object-cover shrink-0 border border-[#174B3D]"
                />
              ) : (
                <span className="w-4 h-4 rounded-full bg-[#174B3D] text-[#f0d59c] text-[9px] font-extrabold flex items-center justify-center shrink-0">
                  2
                </span>
              )}
              <span className="font-semibold text-stone-700 truncate">
                {rightLabel}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Columna Izquierda Desktop: Referencia visual grande del estilo Dúo con división Izquierda / Derecha */}
      <div className="hidden lg:block lg:col-span-5">
        <div className="bg-white border border-[#E8DEC8] rounded-3xl p-4 shadow-soft space-y-3">
          <div className="relative aspect-[3/4] rounded-2xl overflow-hidden bg-[#F5EFE4] border border-[#E8DEC8]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={displayCharacterImageUrl}
              alt={character.name}
              className="w-full h-full object-cover object-top"
            />

            {/* Línea central punteada de referencia espacial */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-1/2 -translate-x-1/2 border-l-2 border-dashed border-white/75 shadow-sm"
            />

            {/* Etiquetas flotantes Izquierda / Derecha con miniatura asignada */}
            <div className="absolute bottom-3 inset-x-3 grid grid-cols-2 gap-2">
              <div className="rounded-xl bg-stone-950/80 backdrop-blur-md border border-white/20 px-2.5 py-2 flex items-center gap-2 text-white">
                {uploadMode === "two-photos" && leftPetImage ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={leftPetImage}
                    alt="Mascota izquierda"
                    className="w-7 h-7 rounded-full object-cover border border-[#f0d59c] shrink-0"
                  />
                ) : (
                  <span className="w-6 h-6 rounded-full bg-[#c6a26c] text-[#174B3D] text-[11px] font-extrabold flex items-center justify-center shrink-0">
                    1
                  </span>
                )}
                <div className="min-w-0 leading-tight">
                  <span className="block text-[9px] uppercase tracking-wider text-[#f0d59c] font-bold">
                    Posición 1
                  </span>
                  <span className="block text-[11px] font-bold truncate">
                    {leftLabel}
                  </span>
                </div>
              </div>

              <div className="rounded-xl bg-stone-950/80 backdrop-blur-md border border-white/20 px-2.5 py-2 flex items-center gap-2 text-white">
                {uploadMode === "two-photos" && rightPetImage ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={rightPetImage}
                    alt="Mascota derecha"
                    className="w-7 h-7 rounded-full object-cover border border-[#f0d59c] shrink-0"
                  />
                ) : (
                  <span className="w-6 h-6 rounded-full bg-[#c6a26c] text-[#174B3D] text-[11px] font-extrabold flex items-center justify-center shrink-0">
                    2
                  </span>
                )}
                <div className="min-w-0 leading-tight">
                  <span className="block text-[9px] uppercase tracking-wider text-[#f0d59c] font-bold">
                    Posición 2
                  </span>
                  <span className="block text-[11px] font-bold truncate">
                    {rightLabel}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="px-1 flex items-center justify-between gap-2 text-xs">
            <span className="font-serif font-bold text-[#174B3D] text-base">
              {character.name}
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-[#FAF5EB] border border-[#E6D7BE] text-[10px] font-bold text-[#94713F]">
              2 Mascotas · Vertical
            </span>
          </div>
        </div>
      </div>

      {/* Columna Derecha: Subida (2 fotos separadas o 1 foto grupal) + Asignación de lados */}
      <div className="lg:col-span-7 space-y-4">
        <div className="bg-white border border-[#E8DEC8] rounded-3xl p-5 sm:p-6 shadow-soft space-y-4">
          {/* Switch de modo de carga */}
          <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-[#FAF4E8] border border-[#E8DEC8]">
            <button
              type="button"
              onClick={() => onChangeUploadMode("two-photos")}
              className={`py-2.5 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                uploadMode === "two-photos"
                  ? "bg-[#174B3D] text-white shadow-xs"
                  : "text-stone-600 hover:text-stone-900"
              }`}
            >
              <Images className="w-3.5 h-3.5" />
              <span>2 fotos separadas</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeUploadMode("single-group-photo")}
              className={`py-2.5 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                uploadMode === "single-group-photo"
                  ? "bg-[#174B3D] text-white shadow-xs"
                  : "text-stone-600 hover:text-stone-900"
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>1 foto con ambas</span>
            </button>
          </div>

          {/* Tip breve */}
          <div className="rounded-2xl bg-[#FAF5EB] border border-[#E6D5B8] px-3.5 py-2.5 flex items-start gap-2 text-xs text-stone-700">
            <Info className="w-4 h-4 text-[#174B3D] shrink-0 mt-0.5" />
            <p className="leading-snug">
              {uploadMode === "two-photos" ? (
                <>
                  <strong className="text-[#174B3D]">Asigna cada lado:</strong>{" "}
                  sube la foto de cada mascota en su posición (izquierda o
                  derecha) o intercámbialas con 1 clic.
                </>
              ) : (
                <>
                  <strong className="text-[#174B3D]">Foto grupal:</strong> sube
                  una foto donde se vean bien ambos rostros. Puedes mantener su
                  orden o invertir qué mascota va en cada lado.
                </>
              )}
            </p>
          </div>

          {/* MODO A: 2 FOTOS SEPARADAS */}
          {uploadMode === "two-photos" ? (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {/* Slot 1: Izquierda */}
                <div
                  ref={leftSlotRef}
                  className={`rounded-2xl border bg-[#FAF8F4] p-3.5 space-y-3 transition-all ${
                    highlightedSlot === "left"
                      ? "border-[#174B3D] ring-2 ring-[#174B3D]/25 shadow-sm"
                      : "border-[#E8DEC8]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#174B3D]">
                      <span className="w-5 h-5 rounded-full bg-[#174B3D] text-[#f0d59c] text-[10px] font-extrabold flex items-center justify-center">
                        1
                      </span>
                      <span className="truncate">{leftLabel}</span>
                    </span>
                    {leftPetImage && (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    )}
                  </div>

                  {!leftPetImage ? (
                    <button
                      type="button"
                      onClick={() => leftInputRef.current?.click()}
                      className="w-full h-36 rounded-xl border-2 border-dashed border-[#D9C7AE] hover:border-[#174B3D] bg-white flex flex-col items-center justify-center gap-2 text-center p-3 transition-colors cursor-pointer"
                    >
                      {validatingSlot === "left" ? (
                        <Loader2 className="w-6 h-6 animate-spin text-[#174B3D]" />
                      ) : (
                        <Upload className="w-5 h-5 text-[#174B3D]" />
                      )}
                      <span className="text-xs font-bold text-stone-800">
                        Subir Mascota 1
                      </span>
                      <span className="text-[10.5px] text-stone-500">
                        Irá en el lado izquierdo
                      </span>
                    </button>
                  ) : (
                    <div className="space-y-2.5">
                      <div className="relative h-36 rounded-xl overflow-hidden border border-[#E8DEC8] bg-white">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={leftPetImage}
                          alt="Mascota 1 izquierda"
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setCropTarget("left")}
                          className="flex-1 py-1.5 px-2.5 rounded-full bg-[#174B3D]/10 text-[#174B3D] text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Crop className="w-3 h-3" />
                          <span>Recortar</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => leftInputRef.current?.click()}
                          className="py-1.5 px-2.5 rounded-full bg-white border border-[#D9C7AE] text-stone-700 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <RefreshCw className="w-3 h-3 text-[#94713F]" />
                          <span>Cambiar</span>
                        </button>
                      </div>
                    </div>
                  )}

                  <input
                    ref={leftInputRef}
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      void handleFilePicked(e.target.files?.[0], "left");
                      e.target.value = "";
                    }}
                    className="hidden"
                  />
                </div>

                {/* Slot 2: Derecha */}
                <div
                  ref={rightSlotRef}
                  className={`rounded-2xl border bg-[#FAF8F4] p-3.5 space-y-3 transition-all ${
                    highlightedSlot === "right"
                      ? "border-[#174B3D] ring-2 ring-[#174B3D]/25 shadow-sm"
                      : "border-[#E8DEC8]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#174B3D]">
                      <span className="w-5 h-5 rounded-full bg-[#174B3D] text-[#f0d59c] text-[10px] font-extrabold flex items-center justify-center">
                        2
                      </span>
                      <span className="truncate">{rightLabel}</span>
                    </span>
                    {rightPetImage && (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    )}
                  </div>

                  {!rightPetImage ? (
                    <button
                      type="button"
                      onClick={() => rightInputRef.current?.click()}
                      className="w-full h-36 rounded-xl border-2 border-dashed border-[#D9C7AE] hover:border-[#174B3D] bg-white flex flex-col items-center justify-center gap-2 text-center p-3 transition-colors cursor-pointer"
                    >
                      {validatingSlot === "right" ? (
                        <Loader2 className="w-6 h-6 animate-spin text-[#174B3D]" />
                      ) : (
                        <Upload className="w-5 h-5 text-[#174B3D]" />
                      )}
                      <span className="text-xs font-bold text-stone-800">
                        Subir Mascota 2
                      </span>
                      <span className="text-[10.5px] text-stone-500">
                        Irá en el lado derecho
                      </span>
                    </button>
                  ) : (
                    <div className="space-y-2.5">
                      <div className="relative h-36 rounded-xl overflow-hidden border border-[#E8DEC8] bg-white">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={rightPetImage}
                          alt="Mascota 2 derecha"
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setCropTarget("right")}
                          className="flex-1 py-1.5 px-2.5 rounded-full bg-[#174B3D]/10 text-[#174B3D] text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Crop className="w-3 h-3" />
                          <span>Recortar</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => rightInputRef.current?.click()}
                          className="py-1.5 px-2.5 rounded-full bg-white border border-[#D9C7AE] text-stone-700 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <RefreshCw className="w-3 h-3 text-[#94713F]" />
                          <span>Cambiar</span>
                        </button>
                      </div>
                    </div>
                  )}

                  <input
                    ref={rightInputRef}
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      void handleFilePicked(e.target.files?.[0], "right");
                      e.target.value = "";
                    }}
                    className="hidden"
                  />
                </div>
              </div>

              {/* Botón rápido de intercambio Izquierda <-> Derecha */}
              {(leftPetImage || rightPetImage) && (
                <div className="flex justify-center">
                  <button
                    type="button"
                    onClick={() => {
                      const prevRawLeft = rawLeftImage;
                      setRawLeftImage(rawRightImage);
                      setRawRightImage(prevRawLeft);
                      onSwapTwoPhotos();
                    }}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#FAF5EB] hover:bg-[#F2E6D2] border border-[#D9C7AE] text-xs font-bold text-[#174B3D] transition-colors cursor-pointer"
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5 text-[#94713F]" />
                    <span>Intercambiar lados (Izquierda ⇄ Derecha)</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            /* MODO B: 1 FOTO CON AMBAS MASCOTAS JUNTAS */
            <div className="space-y-3.5">
              {!groupPetImage ? (
                <button
                  type="button"
                  onClick={() => groupInputRef.current?.click()}
                  className="w-full py-10 px-6 rounded-2xl border-2 border-dashed border-[#D9C7AE] hover:border-[#174B3D] bg-[#FAF8F4] hover:bg-[#FAF5EB] flex flex-col items-center justify-center gap-2.5 text-center transition-all cursor-pointer"
                >
                  <div className="w-12 h-12 rounded-2xl bg-[#174B3D] text-[#f4dcab] flex items-center justify-center shadow-sm">
                    {validatingSlot === "group" ? (
                      <Loader2 className="w-6 h-6 animate-spin" />
                    ) : (
                      <Upload className="w-6 h-6" />
                    )}
                  </div>
                  <p className="text-sm font-bold text-stone-900">
                    Sube la foto donde salen tus 2 mascotas juntas
                  </p>
                  <p className="text-xs text-stone-500">
                    JPG, PNG o WEBP · Ideal con ambos rostros claros y buena luz
                  </p>
                </button>
              ) : (
                <div className="space-y-3">
                  <div className="flex flex-col sm:flex-row items-center gap-4 p-3.5 rounded-2xl bg-[#FAF8F4] border border-[#E8DEC8]">
                    <div className="relative w-36 h-28 rounded-xl overflow-hidden border border-[#E8DEC8] bg-white shrink-0">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={groupPetImage}
                        alt="Foto grupal de tus 2 mascotas"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="flex-1 space-y-2 text-center sm:text-left">
                      <div className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700">
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Foto con ambas mascotas lista</span>
                      </div>
                      <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                        <button
                          type="button"
                          onClick={() => groupInputRef.current?.click()}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-[#D9C7AE] text-xs font-semibold text-[#174B3D] cursor-pointer"
                        >
                          <RefreshCw className="w-3.5 h-3.5 text-[#94713F]" />
                          <span>Cambiar foto</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setCropTarget("group-left")}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#174B3D]/10 text-[#174B3D] text-xs font-bold cursor-pointer"
                        >
                          <Crop className="w-3.5 h-3.5" />
                          <span>Separar y recortar por lado</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Selector rápido de posición para foto grupal */}
                  <div className="rounded-2xl bg-[#FAF5EB] border border-[#E8DEC8] p-3.5 space-y-2">
                    <p className="text-xs font-bold text-[#174B3D]">
                      ¿En qué lado del personaje quieres cada mascota?
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => onToggleSwapGroupSides(false)}
                        className={`p-2.5 rounded-xl border text-left text-xs transition-all cursor-pointer ${
                          !swapGroupSides
                            ? "bg-[#174B3D] text-white border-[#174B3D] font-bold shadow-xs"
                            : "bg-white text-stone-700 border-[#E5D7C0] hover:border-[#174B3D]/40"
                        }`}
                      >
                        <span className="block">Mantener orden de tu foto</span>
                        <span
                          className={`block text-[10.5px] mt-0.5 ${
                            !swapGroupSides ? "text-[#f0d59c]" : "text-stone-500"
                          }`}
                        >
                          Izq → {leftLabel} · Der → {rightLabel}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleSwapGroupSides(true)}
                        className={`p-2.5 rounded-xl border text-left text-xs transition-all cursor-pointer ${
                          swapGroupSides
                            ? "bg-[#174B3D] text-white border-[#174B3D] font-bold shadow-xs"
                            : "bg-white text-stone-700 border-[#E5D7C0] hover:border-[#174B3D]/40"
                        }`}
                      >
                        <span className="block">⇄ Invertir lados</span>
                        <span
                          className={`block text-[10.5px] mt-0.5 ${
                            swapGroupSides ? "text-[#f0d59c]" : "text-stone-500"
                          }`}
                        >
                          Der → {leftLabel} · Izq → {rightLabel}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              <input
                ref={groupInputRef}
                type="file"
                accept="image/*"
                onChange={(e) => {
                  void handleFilePicked(e.target.files?.[0], "group");
                  e.target.value = "";
                }}
                className="hidden"
              />
            </div>
          )}

          {validationError && (
            <div className="rounded-2xl bg-rose-50 border border-rose-200 p-3 flex items-start gap-2 text-xs text-rose-800">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{validationError}</span>
            </div>
          )}
        </div>
      </div>

      {/* Modal reutilizado de recorte y enfoque (PetPhotoCropModal) */}
      <PetPhotoCropModal
        isOpen={Boolean(cropTarget && cropSourceUrl)}
        imageUrl={cropSourceUrl}
        onClose={() => setCropTarget(null)}
        onApplyCrop={(cropped) => {
          if (cropTarget === "left") {
            onChangeLeftPet(cropped);
          } else if (cropTarget === "right") {
            onChangeRightPet(cropped);
          } else if (cropTarget === "group-left") {
            // Al separar y recortar desde foto grupal, pasa a modo 2 fotos y abre recorte para el lado derecho
            setRawLeftImage(rawGroupImage || groupPetImage);
            setRawRightImage(rawGroupImage || groupPetImage);
            onChangeLeftPet(cropped);
            onChangeUploadMode("two-photos");
            setTimeout(() => setCropTarget("group-right"), 120);
            return;
          } else if (cropTarget === "group-right") {
            onChangeRightPet(cropped);
          }
          setCropTarget(null);
        }}
      />
    </div>
  );
}
