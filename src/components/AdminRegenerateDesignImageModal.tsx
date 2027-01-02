"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Check,
  Loader2,
  RefreshCw,
  Sparkles,
  X,
  AlertCircle,
} from "lucide-react";
import type { FamousCharacter } from "@/data/characters";

export interface AdminRegenerateDesignImageModalProps {
  character: FamousCharacter;
  persistOnApply?: boolean;
  onClose: () => void;
  onApplied: (payload: {
    slug: string;
    imageUrl: string;
    lifestylePreviewUrl?: string;
    persisted: boolean;
  }) => void;
}

export function AdminRegenerateDesignImageModal({
  character,
  persistOnApply = true,
  onClose,
  onApplied,
}: AdminRegenerateDesignImageModalProps) {
  const [isGenerating, setIsGenerating] = useState(false);
  const [isApplying, setIsApplying] = useState(false);
  const [previewDataUrl, setPreviewDataUrl] = useState<string | null>(null);
  const [meta, setMeta] = useState<{
    providerUsed?: string;
    modelUsed?: string;
    estimatedCostUsd?: number;
    usedFailover?: boolean;
    executionSeconds?: number;
  } | null>(null);
  const [customNote, setCustomNote] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);

  const hasAutoStartedRef = useRef(false);
  const currentImageUrl =
    character.characterImageUrl ||
    character.fusionSampleUrl ||
    "/samples/dog-sample.jpg";

  useEffect(() => {
    if (!isGenerating) return;
    setElapsedSec(0);
    const id = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [isGenerating]);

  const handleGenerate = useCallback(
    async (noteOverride?: string) => {
      setIsGenerating(true);
      setErrorMsg(null);
      try {
        const res = await fetch("/api/admin/characters/regenerate-image", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "generate",
            slug: character.id,
            sourceImageUrl: currentImageUrl,
            name: character.name,
            category: character.category,
            description: character.description,
            customNote:
              typeof noteOverride === "string" ? noteOverride : customNote,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data?.previewDataUrl) {
          throw new Error(
            data?.error || "No se pudo generar la nueva versión del diseño.",
          );
        }
        setPreviewDataUrl(String(data.previewDataUrl));
        setMeta({
          providerUsed: data.providerUsed,
          modelUsed: data.modelUsed,
          estimatedCostUsd:
            typeof data.estimatedCostUsd === "number"
              ? data.estimatedCostUsd
              : undefined,
          usedFailover: Boolean(data.usedFailover),
          executionSeconds: data.executionSeconds,
        });
      } catch (err: any) {
        setErrorMsg(
          err?.message || "Error inesperado al generar la nueva versión.",
        );
      } finally {
        setIsGenerating(false);
      }
    },
    [
      character.id,
      character.name,
      character.category,
      character.description,
      currentImageUrl,
      customNote,
    ],
  );

  // Al abrir el modal, genera automáticamente la primera propuesta sutil
  useEffect(() => {
    if (hasAutoStartedRef.current) return;
    hasAutoStartedRef.current = true;
    void handleGenerate("");
  }, [handleGenerate]);

  const handleApply = async () => {
    if (!previewDataUrl || isApplying) return;
    if (!persistOnApply) {
      onApplied({
        slug: character.id,
        imageUrl: previewDataUrl,
        persisted: false,
      });
      onClose();
      return;
    }
    setIsApplying(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/admin/characters/regenerate-image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "apply",
          slug: character.id,
          previewDataUrl,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.imageUrl) {
        throw new Error(
          data?.error || "No se pudo guardar la nueva imagen en el catálogo.",
        );
      }
      onApplied({
        slug: character.id,
        imageUrl: String(data.imageUrl),
        lifestylePreviewUrl:
          typeof data.lifestylePreviewUrl === "string"
            ? data.lifestylePreviewUrl
            : undefined,
        persisted: true,
      });
      onClose();
    } catch (err: any) {
      setErrorMsg(
        err?.message || "Error al aplicar la nueva imagen al diseño.",
      );
    } finally {
      setIsApplying(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[130] flex items-center justify-center bg-black/55 backdrop-blur-sm p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={`Renovar imagen de ${character.name}`}
      onClick={(e) => {
        if (e.target === e.currentTarget && !isGenerating && !isApplying) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-3xl bg-white rounded-3xl border border-stone-200 shadow-2xl overflow-hidden my-auto">
        {/* Header */}
        <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-stone-100 bg-[#FAFBF9]">
          <div className="min-w-0 pr-3">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-primary/10 text-primary text-[11px] font-bold">
                <Sparkles className="w-3 h-3" />
                Renovar imagen
              </span>
              {character.category && (
                <span className="text-[11px] font-medium text-stone-500">
                  {character.category}
                </span>
              )}
            </div>
            <h3 className="font-serif text-lg sm:text-xl font-bold text-[#111816] truncate mt-0.5">
              {character.name}
            </h3>
          </div>
          <button
            type="button"
            disabled={isApplying}
            onClick={onClose}
            aria-label="Cerrar"
            className="w-9 h-9 rounded-full flex items-center justify-center text-stone-500 hover:bg-stone-100 hover:text-stone-900 transition-colors cursor-pointer disabled:opacity-40"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Comparador Actual vs Nueva versión */}
        <div className="p-5 sm:p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Actual */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-stone-500">
                  Imagen actual
                </span>
                <span className="text-[11px] text-stone-400">En tienda</span>
              </div>
              <div className="relative aspect-[4/5] w-full rounded-2xl overflow-hidden bg-stone-100 border border-stone-200">
                <img
                  src={currentImageUrl}
                  alt={`Actual: ${character.name}`}
                  className="w-full h-full object-cover"
                />
              </div>
            </div>

            {/* Nueva versión */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-primary">
                  Nueva imagen generada
                </span>
                {meta?.executionSeconds && !isGenerating ? (
                  <span className="text-[11px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-200/80 px-2 py-0.5 rounded-full truncate max-w-[230px]">
                    {meta.modelUsed || (meta.providerUsed === "gemini" ? "Gemini" : "OpenAI")}{" "}
                    · {meta.executionSeconds}s
                    {typeof meta.estimatedCostUsd === "number"
                      ? ` · $${meta.estimatedCostUsd.toFixed(3)}`
                      : ""}
                    {meta.usedFailover ? " (Failover)" : ""}
                  </span>
                ) : null}
              </div>
              <div className="relative aspect-[4/5] w-full rounded-2xl overflow-hidden bg-[#F4F6F5] border border-stone-200 flex items-center justify-center">
                {previewDataUrl ? (
                  <img
                    src={previewDataUrl}
                    alt={`Nueva versión: ${character.name}`}
                    className={`w-full h-full object-cover transition-all duration-300 ${
                      isGenerating ? "blur-sm scale-[1.02] opacity-60" : ""
                    }`}
                  />
                ) : (
                  <img
                    src={currentImageUrl}
                    alt=""
                    aria-hidden="true"
                    className="w-full h-full object-cover blur-md scale-105 opacity-35"
                  />
                )}

                {isGenerating && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center p-5 text-center bg-white/55 backdrop-blur-[2px]">
                    <div className="w-11 h-11 rounded-full bg-primary text-white flex items-center justify-center shadow-lg mb-3">
                      <Loader2 className="w-5 h-5 animate-spin" />
                    </div>
                    <p className="text-sm font-bold text-[#111816]">
                      Creando nueva versión...
                    </p>
                    <p className="text-xs text-stone-600 mt-1 max-w-[220px]">
                      Conservando el estilo con sutiles cambios originales (
                      {elapsedSec}s)
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Ajuste opcional para nueva iteración */}
          <div className="flex flex-col sm:flex-row gap-2 pt-1">
            <input
              type="text"
              value={customNote}
              onChange={(e) => setCustomNote(e.target.value)}
              disabled={isGenerating || isApplying}
              placeholder="Ajuste sutil opcional (ej: luz más cálida, otra pose o accesorio leve)..."
              className="flex-1 rounded-full border border-stone-200 bg-stone-50/70 px-4 py-2 text-xs sm:text-sm text-stone-800 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
            />
            <button
              type="button"
              disabled={isGenerating || isApplying}
              onClick={() => void handleGenerate()}
              className="px-4 py-2 rounded-full border border-stone-300 bg-white hover:bg-stone-50 text-stone-800 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isGenerating ? "animate-spin" : ""}`}
              />
              <span>Generar otra</span>
            </button>
          </div>

          {errorMsg && (
            <div className="flex items-start gap-2 rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-700">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}
        </div>

        {/* Footer acciones */}
        <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2.5 px-5 sm:px-6 py-4 border-t border-stone-100 bg-[#FAFBF9]">
          <p className="text-[11px] text-stone-500">
            El diseño actual no se modifica hasta que pulses{" "}
            <strong>Usar esta imagen</strong>.
          </p>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={isApplying}
              onClick={onClose}
              className="px-4 py-2.5 rounded-full border border-stone-200 bg-white hover:bg-stone-50 text-stone-700 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
            >
              Descartar
            </button>
            <button
              type="button"
              disabled={!previewDataUrl || isGenerating || isApplying}
              onClick={handleApply}
              className="px-5 py-2.5 rounded-full bg-primary hover:bg-primary-600 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer disabled:opacity-45"
            >
              {isApplying ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Guardando...</span>
                </>
              ) : (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>Usar esta imagen</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
