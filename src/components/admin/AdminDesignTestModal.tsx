"use client";

import React, { useState } from "react";
import {
  CheckCircle2,
  Clock,
  FlaskConical,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Upload,
  X,
} from "lucide-react";
import type { FamousCharacter } from "@/data/characters";
import {
  resolveTemplateMeta,
  subjectModeAllowsHumans,
  subjectModeUsesDualSlots,
} from "@/lib/studio-templates";
import { compressUploadedPhotoForStudio } from "@/lib/studio-photo-cache";

interface QualityTestResult {
  previewImageUrl: string;
  provider: string;
  modelUsed: string;
  executionSeconds: number;
  qualityScore: number | null;
  qualityBreakdown: {
    petFidelity: number;
    proportions: number;
    characterMatch: number;
    framing: number;
  } | null;
  wasAutoRetried: boolean;
  isSimulation?: boolean;
  simulationReason?: string | null;
}

interface AdminDesignTestModalProps {
  character: FamousCharacter;
  onClose: () => void;
}

export function AdminDesignTestModal({
  character,
  onClose,
}: AdminDesignTestModalProps) {
  const meta = resolveTemplateMeta(character);
  const usesDual = subjectModeUsesDualSlots(meta.subjectMode);
  const allowsHumans = subjectModeAllowsHumans(meta.subjectMode);

  const [samplePreset, setSamplePreset] = useState<"dog" | "cat" | "duo">(
    usesDual ? "duo" : "dog",
  );
  const [customPhoto1, setCustomPhoto1] = useState<string | null>(null);
  const [customPhoto2, setCustomPhoto2] = useState<string | null>(null);
  const [preferredProvider, setPreferredProvider] = useState<
    "auto" | "gemini" | "openai"
  >("auto");
  const [isRunning, setIsRunning] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<QualityTestResult | null>(null);

  const handleUploadCustom = async (
    file: File | undefined,
    slot: 1 | 2,
  ) => {
    if (!file) return;
    try {
      const dataUrl = await compressUploadedPhotoForStudio(file, 1024, 0.88);
      if (slot === 1) setCustomPhoto1(dataUrl);
      else setCustomPhoto2(dataUrl);
    } catch {
      setErrorMsg("No se pudo leer la foto de prueba seleccionada.");
    }
  };

  const runTest = async () => {
    setIsRunning(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/admin/test-design", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          character,
          samplePreset,
          customPetImageUrl: customPhoto1 || undefined,
          customSecondPetImageUrl: customPhoto2 || undefined,
          preferredProvider:
            preferredProvider === "auto" ? undefined : preferredProvider,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "No se pudo completar la prueba.");
      }
      setResult(json as QualityTestResult);
    } catch (err: any) {
      setErrorMsg(err?.message || "Error al probar este diseño.");
    } finally {
      setIsRunning(false);
    }
  };

  const renderScoreBar = (label: string, val: number) => {
    const pct = Math.max(0, Math.min(100, Math.round((val / 10) * 100)));
    const tone =
      val >= 8
        ? "bg-emerald-600"
        : val >= 6.5
          ? "bg-amber-500"
          : "bg-red-500";
    return (
      <div className="space-y-1">
        <div className="flex items-center justify-between text-[11px]">
          <span className="font-semibold text-stone-700">{label}</span>
          <span className="font-bold text-stone-900 tabular-nums">
            {val.toFixed(1)}/10
          </span>
        </div>
        <div className="h-1.5 rounded-full bg-stone-200 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all ${tone}`}
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Probar diseño ${character.name}`}
      onClick={onClose}
      className="fixed inset-0 z-[80] bg-stone-950/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white border border-cream-200 rounded-3xl max-w-4xl w-full max-h-[92vh] overflow-y-auto shadow-2xl"
      >
        <div className="sticky top-0 z-10 flex items-center justify-between px-5 py-4 bg-cream-50 border-b border-cream-200">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-2xl bg-[#174B3D] text-[#f4dcab] flex items-center justify-center shrink-0">
              <FlaskConical className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#94713F]">
                Laboratorio de Calidad · 1 Clic
              </p>
              <h3 className="font-serif text-base sm:text-lg font-bold text-stone-900 truncate">
                Probar diseño: {character.name || "Nuevo diseño"}
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar prueba"
            className="w-8 h-8 rounded-full bg-cream-100 hover:bg-cream-200 flex items-center justify-center text-stone-700 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Columna izquierda: configuración de prueba */}
          <div className="space-y-4">
            <div className="rounded-2xl bg-cream-50 border border-cream-200 p-3.5 space-y-2">
              <p className="text-[11px] font-bold text-stone-800 uppercase tracking-wide">
                Configuración detectada del diseño
              </p>
              <div className="flex flex-wrap gap-1.5 text-[11px]">
                <span className="px-2.5 py-0.5 rounded-full bg-[#174B3D] text-[#f4dcab] font-bold">
                  Sujeto: {meta.subjectMode}
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 font-bold">
                  Técnica: {meta.artMode}
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-white border border-cream-300 text-stone-700 font-semibold">
                  Precio: {meta.priceTier}
                </span>
              </div>
              {allowsHumans && (
                <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                  Este diseño incluye <strong>Persona + Mascota</strong>. Sube
                  una foto real abajo para validar la fidelidad humana y animal.
                </p>
              )}
            </div>

            <div className="space-y-2">
              <p className="text-xs font-bold text-stone-800">
                1. Foto de prueba
              </p>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: "dog", label: "Perrito" },
                    { id: "cat", label: "Gatito" },
                    { id: "duo", label: "Dúo (2)" },
                  ] as const
                ).map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      setSamplePreset(preset.id);
                      setCustomPhoto1(null);
                      setCustomPhoto2(null);
                    }}
                    className={`px-3 py-2 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                      !customPhoto1 && samplePreset === preset.id
                        ? "bg-[#174B3D] text-white border-[#174B3D]"
                        : "bg-white text-stone-700 border-cream-300 hover:border-[#174B3D]/40"
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                <label className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border border-dashed border-stone-300 hover:border-[#174B3D] bg-cream-50/70 text-xs font-semibold text-stone-700 cursor-pointer">
                  <Upload className="w-3.5 h-3.5 text-[#174B3D]" />
                  <span>
                    {customPhoto1
                      ? "Foto 1 lista ✓"
                      : allowsHumans
                        ? "Subir foto (Persona/Grupo)"
                        : "Subir foto propia"}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handleUploadCustom(e.target.files?.[0], 1)}
                  />
                </label>

                {usesDual && (
                  <label className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border border-dashed border-stone-300 hover:border-[#174B3D] bg-cream-50/70 text-xs font-semibold text-stone-700 cursor-pointer">
                    <Upload className="w-3.5 h-3.5 text-[#174B3D]" />
                    <span>
                      {customPhoto2
                        ? "Foto 2 lista ✓"
                        : `Subir ${meta.slotLabels.right}`}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) =>
                        handleUploadCustom(e.target.files?.[0], 2)
                      }
                    />
                  </label>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-bold text-stone-800">
                2. Motor de prueba
              </p>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: "auto", label: "Auto Rápido" },
                    { id: "gemini", label: "Gemini" },
                    { id: "openai", label: "OpenAI" },
                  ] as const
                ).map((eng) => (
                  <button
                    key={eng.id}
                    type="button"
                    onClick={() => setPreferredProvider(eng.id)}
                    className={`px-3 py-2 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                      preferredProvider === eng.id
                        ? "bg-stone-900 text-white border-stone-900"
                        : "bg-white text-stone-700 border-cream-300 hover:border-stone-500"
                    }`}
                  >
                    {eng.label}
                  </button>
                ))}
              </div>
            </div>

            {errorMsg && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
                {errorMsg}
              </div>
            )}

            <button
              type="button"
              disabled={isRunning}
              onClick={runTest}
              className="w-full py-3 px-4 rounded-full bg-[#174B3D] hover:bg-[#11392E] disabled:opacity-60 text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-md transition-colors cursor-pointer disabled:cursor-not-allowed"
            >
              {isRunning ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Generando prueba real (~10-15 s)...</span>
                </>
              ) : result ? (
                <>
                  <RefreshCw className="w-4 h-4" />
                  <span>Ejecutar otra prueba</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4 text-[#f4dcab]" />
                  <span>Ejecutar prueba de calidad ahora</span>
                </>
              )}
            </button>
          </div>

          {/* Columna derecha: resultado y métricas */}
          <div className="space-y-3">
            {!result && !isRunning && (
              <div className="h-full min-h-[300px] rounded-2xl border-2 border-dashed border-cream-300 bg-cream-50/60 flex flex-col items-center justify-center p-6 text-center space-y-2">
                <ShieldCheck className="w-8 h-8 text-[#174B3D]/50" />
                <p className="font-serif text-sm font-bold text-stone-800">
                  Valida la calidad antes de publicar
                </p>
                <p className="text-xs text-stone-500 max-w-xs">
                  Verás el resultado real generado por el motor rápido junto con
                  el tiempo de respuesta y el puntaje del Juez de Calidad.
                </p>
              </div>
            )}

            {isRunning && (
              <div className="h-full min-h-[300px] rounded-2xl border border-cream-200 bg-cream-50 flex flex-col items-center justify-center p-6 text-center space-y-3">
                <Loader2 className="w-8 h-8 animate-spin text-[#174B3D]" />
                <p className="text-xs font-bold text-[#174B3D]">
                  Procesando retrato de prueba y evaluando fidelidad...
                </p>
              </div>
            )}

            {result && !isRunning && (
              <div className="space-y-3">
                <div className="relative rounded-2xl overflow-hidden border border-cream-200 bg-stone-100 aspect-[2/3] max-h-[360px] mx-auto">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={result.previewImageUrl}
                    alt={`Prueba generada de ${character.name}`}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                    <span className="px-2.5 py-1 rounded-full bg-stone-900/85 text-white text-[10px] font-bold inline-flex items-center gap-1 backdrop-blur-xs">
                      <Clock className="w-3 h-3 text-[#f4dcab]" />
                      {result.executionSeconds.toFixed(1)} s
                    </span>
                    {typeof result.qualityScore === "number" && (
                      <span
                        className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold inline-flex items-center gap-1 ${
                          result.qualityScore >= 8
                            ? "bg-emerald-600 text-white"
                            : result.qualityScore >= 6.5
                              ? "bg-amber-500 text-stone-950"
                              : "bg-red-600 text-white"
                        }`}
                      >
                        <CheckCircle2 className="w-3 h-3" />
                        {result.qualityScore.toFixed(1)} / 10
                      </span>
                    )}
                  </div>
                </div>

                {result.qualityBreakdown && (
                  <div className="rounded-2xl bg-cream-50 border border-cream-200 p-3.5 space-y-2">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-bold text-stone-800">
                        Evaluación del Juez de Calidad
                      </span>
                      <span className="text-stone-500">
                        {result.provider.toUpperCase()}
                        {result.wasAutoRetried ? " · Auto-corregido" : ""}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      {renderScoreBar(
                        "Fidelidad facial",
                        result.qualityBreakdown.petFidelity,
                      )}
                      {renderScoreBar(
                        "Proporciones",
                        result.qualityBreakdown.proportions,
                      )}
                      {renderScoreBar(
                        "Estilo / Escena",
                        result.qualityBreakdown.characterMatch,
                      )}
                      {renderScoreBar(
                        "Encuadre",
                        result.qualityBreakdown.framing,
                      )}
                    </div>
                  </div>
                )}

                {result.isSimulation && result.simulationReason && (
                  <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-2.5">
                    Modo simulación: {result.simulationReason}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
