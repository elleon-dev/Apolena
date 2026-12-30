"use client";

import React, { useState } from "react";
import {
  CheckCircle2,
  Clock,
  Download,
  FlaskConical,
  Loader2,
  RefreshCw,
  Sparkles,
  X,
} from "lucide-react";
import type { FamousCharacter } from "@/data/characters";
import {
  MultiPhotoDropTray,
  type UploadedPhotoItem,
} from "@/components/studio/MultiPhotoDropTray";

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

const QUICK_SAMPLES: Array<{
  id: "dog" | "cat" | "duo";
  label: string;
  photos: UploadedPhotoItem[];
}> = [
  {
    id: "dog",
    label: "Perrito",
    photos: [
      {
        id: "sample-dog",
        dataUrl: "/samples/dog-sample.jpg",
        fileName: "dog-sample.jpg",
      },
    ],
  },
  {
    id: "cat",
    label: "Gatito",
    photos: [
      {
        id: "sample-cat",
        dataUrl: "/samples/cat-sample.jpg",
        fileName: "cat-sample.jpg",
      },
    ],
  },
  {
    id: "duo",
    label: "2 Mascotas",
    photos: [
      {
        id: "sample-duo-1",
        dataUrl: "/samples/dog-sample.jpg",
        fileName: "dog-sample.jpg",
      },
      {
        id: "sample-duo-2",
        dataUrl: "/samples/cat-sample.jpg",
        fileName: "cat-sample.jpg",
      },
    ],
  },
];

export function AdminDesignTestModal({
  character,
  onClose,
}: AdminDesignTestModalProps) {
  const [photos, setPhotos] = useState<UploadedPhotoItem[]>([]);
  const [activeSampleId, setActiveSampleId] = useState<
    "dog" | "cat" | "duo" | null
  >(null);
  const [customPrompt, setCustomPrompt] = useState("");
  const [preferredProvider, setPreferredProvider] = useState<
    "auto" | "gemini" | "openai"
  >("auto");
  const [isRunning, setIsRunning] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<QualityTestResult | null>(null);

  const handlePhotosChange = (next: UploadedPhotoItem[]) => {
    setPhotos(next);
    setActiveSampleId(null);
    setErrorMsg(null);
  };

  const handlePickQuickSample = (sample: (typeof QUICK_SAMPLES)[number]) => {
    setPhotos(sample.photos);
    setActiveSampleId(sample.id);
    setErrorMsg(null);
  };

  const runTest = async () => {
    const resolvedPhotos =
      photos.length > 0
        ? photos.map((p) => p.dataUrl)
        : ["/samples/dog-sample.jpg"];

    setIsRunning(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/admin/test-design", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          character,
          photos: resolvedPhotos,
          samplePreset: activeSampleId || undefined,
          customPrompt: customPrompt.trim() || undefined,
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
          <span className="font-medium text-stone-600">{label}</span>
          <span className="font-bold text-stone-900 tabular-nums">
            {val.toFixed(1)}
          </span>
        </div>
        <div className="h-1.5 rounded-full bg-stone-200/80 overflow-hidden">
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
      className="fixed inset-0 z-[80] bg-stone-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white border border-[#E6ECE9] rounded-3xl max-w-4xl w-full max-h-[92vh] overflow-y-auto shadow-2xl"
      >
        {/* Cabecera limpia */}
        <div className="sticky top-0 z-10 flex items-center justify-between px-5 py-4 bg-white/95 backdrop-blur-xs border-b border-[#E6ECE9]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-2xl bg-primary text-[#F5C451] flex items-center justify-center shrink-0">
              <FlaskConical className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="font-serif text-base sm:text-lg font-bold text-[#111816] truncate">
                Probar: {character.name || "Nuevo diseño"}
              </h3>
              <p className="text-[11px] text-stone-500 truncate">
                Sube 1 a 4 fotos (mascotas o personas) igual que en la tienda.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar prueba"
            className="w-8 h-8 rounded-full bg-[#F6F8F7] hover:bg-stone-200/80 flex items-center justify-center text-stone-700 cursor-pointer shrink-0 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 sm:p-6 grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
          {/* Izquierda: carga flexible multi-foto + controles simples */}
          <div className="space-y-4">
            <MultiPhotoDropTray
              photos={photos}
              onChangePhotos={handlePhotosChange}
              onSubmit={runTest}
              isSubmitting={isRunning}
              emptyVariant="dropzone"
              emptyCtaLabel="Sube una o varias fotos"
              emptyHelperText="Arrastra o elige hasta 4 fotos (1 mascota, varias o con personas)"
              submitLabel={result ? "Generar otra prueba" : "Generar prueba"}
            />

            {/* Muestras rápidas 1 clic */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-medium text-stone-400 mr-1">
                Muestra rápida:
              </span>
              {QUICK_SAMPLES.map((sample) => {
                const isSelected = activeSampleId === sample.id;
                return (
                  <button
                    key={sample.id}
                    type="button"
                    disabled={isRunning}
                    onClick={() => handlePickQuickSample(sample)}
                    className={`px-3 py-1 rounded-full border text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                      isSelected
                        ? "bg-primary text-white border-primary"
                        : "bg-[#F6F8F7] text-stone-700 border-[#E6ECE9] hover:border-primary/40"
                    }`}
                  >
                    {sample.label}
                  </button>
                );
              })}
            </div>

            {/* Ajuste opcional rápido */}
            <div className="space-y-1.5">
              <input
                type="text"
                value={customPrompt}
                onChange={(e) => setCustomPrompt(e.target.value)}
                disabled={isRunning}
                placeholder="Ajuste opcional (ej. más iluminado, fondo más limpio...)"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F6F8F7] border border-[#E6ECE9] text-xs text-[#111816] placeholder:text-stone-400 focus:outline-none focus:border-primary transition-colors"
              />
            </div>

            {/* Motor discreto */}
            <div className="flex items-center justify-between gap-2 pt-1">
              <span className="text-[11px] font-semibold text-stone-500">
                Motor IA
              </span>
              <div className="inline-flex items-center p-0.5 rounded-full bg-[#F6F8F7] border border-[#E6ECE9]">
                {(
                  [
                    { id: "auto", label: "Auto" },
                    { id: "gemini", label: "Gemini" },
                    { id: "openai", label: "OpenAI" },
                  ] as const
                ).map((eng) => (
                  <button
                    key={eng.id}
                    type="button"
                    disabled={isRunning}
                    onClick={() => setPreferredProvider(eng.id)}
                    className={`px-3 py-1 rounded-full text-[11px] font-semibold transition-colors cursor-pointer ${
                      preferredProvider === eng.id
                        ? "bg-[#111816] text-white"
                        : "text-stone-600 hover:text-[#111816]"
                    }`}
                  >
                    {eng.label}
                  </button>
                ))}
              </div>
            </div>

            {errorMsg && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
                {errorMsg}
              </div>
            )}

            {/* Botón directo cuando aún no se subió foto (usa muestra por defecto en 1 clic) */}
            {photos.length === 0 && (
              <button
                type="button"
                disabled={isRunning}
                onClick={runTest}
                className="w-full py-3 px-4 rounded-full bg-primary hover:bg-primary-600 disabled:opacity-60 text-white font-semibold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer disabled:cursor-not-allowed"
              >
                {isRunning ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Generando vista previa...</span>
                  </>
                ) : result ? (
                  <>
                    <RefreshCw className="w-4 h-4" />
                    <span>Probar de nuevo</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4 text-[#F5C451]" />
                    <span>Probar con muestra rápida</span>
                  </>
                )}
              </button>
            )}
          </div>

          {/* Derecha: resultado completo sin recorte + evaluación limpia */}
          <div className="space-y-3">
            {!result && !isRunning && (
              <div className="min-h-[320px] rounded-2xl border border-dashed border-[#D5DFDA] bg-[#F6F8F7]/70 flex flex-col items-center justify-center p-6 text-center space-y-2">
                <div className="w-11 h-11 rounded-full bg-white border border-[#E6ECE9] flex items-center justify-center text-primary">
                  <Sparkles className="w-5 h-5" />
                </div>
                <p className="font-serif text-sm font-semibold text-[#111816]">
                  Vista previa del resultado
                </p>
                <p className="text-xs text-stone-500 max-w-[240px]">
                  Sube tus fotos o elige una muestra rápida para ver el retrato
                  completo antes de publicar.
                </p>
              </div>
            )}

            {isRunning && (
              <div className="min-h-[320px] rounded-2xl border border-[#E6ECE9] bg-[#F6F8F7] flex flex-col items-center justify-center p-6 text-center space-y-3">
                <Loader2 className="w-8 h-8 animate-spin text-primary" />
                <div className="space-y-1">
                  <p className="text-xs font-bold text-[#111816]">
                    Generando retrato de prueba...
                  </p>
                  <p className="text-[11px] text-stone-500">
                    Usando el mismo motor flexible de la tienda (~10–15 s)
                  </p>
                </div>
              </div>
            )}

            {result && !isRunning && (
              <div className="space-y-3">
                {/* Imagen completa sin recorte */}
                <div className="relative rounded-2xl overflow-hidden border border-[#E6ECE9] bg-[#F6F8F7] flex items-center justify-center p-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={result.previewImageUrl}
                    alt={`Prueba generada de ${character.name}`}
                    className="w-auto h-auto max-w-full max-h-[380px] object-contain rounded-xl"
                  />
                  <div className="absolute top-3 left-3 flex items-center gap-1.5">
                    <span className="px-2.5 py-1 rounded-full bg-[#111816]/85 text-white text-[10px] font-bold inline-flex items-center gap-1 backdrop-blur-xs">
                      <Clock className="w-3 h-3 text-[#F5C451]" />
                      {result.executionSeconds.toFixed(1)} s
                    </span>
                    {typeof result.qualityScore === "number" && (
                      <span
                        className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold inline-flex items-center gap-1 ${
                          result.qualityScore >= 8
                            ? "bg-emerald-600 text-white"
                            : result.qualityScore >= 6.5
                              ? "bg-amber-500 text-stone-950"
                              : "bg-rose-600 text-white"
                        }`}
                      >
                        <CheckCircle2 className="w-3 h-3" />
                        {result.qualityScore.toFixed(1)} / 10
                      </span>
                    )}
                  </div>
                  <a
                    href={result.previewImageUrl}
                    download={`prueba-${character.id || "diseno"}.jpg`}
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Descargar prueba"
                    aria-label="Descargar imagen de prueba"
                    className="absolute top-3 right-3 w-8 h-8 rounded-full bg-white/95 hover:bg-white border border-[#E6ECE9] text-[#111816] flex items-center justify-center shadow-xs transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </a>
                </div>

                {result.qualityBreakdown && (
                  <div className="rounded-2xl bg-[#F6F8F7] border border-[#E6ECE9] p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-bold text-[#111816]">
                        Calidad IA
                      </span>
                      <span className="text-stone-500 font-medium">
                        {result.provider.toUpperCase()}
                        {result.wasAutoRetried ? " · Auto-corregido" : ""}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      {renderScoreBar(
                        "Fidelidad",
                        result.qualityBreakdown.petFidelity,
                      )}
                      {renderScoreBar(
                        "Proporciones",
                        result.qualityBreakdown.proportions,
                      )}
                      {renderScoreBar(
                        "Escena",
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
