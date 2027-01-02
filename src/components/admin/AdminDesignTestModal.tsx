"use client";

import React, { useEffect, useState } from "react";
import {
  Brain,
  CheckCircle2,
  Clock,
  Download,
  FlaskConical,
  Loader2,
  RefreshCw,
  RotateCcw,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  X,
} from "lucide-react";
import type { FamousCharacter } from "@/data/characters";
import type {
  AdminFeedbackTag,
  DesignLearningProfileDTO,
} from "@/lib/design-learning-engine";
import {
  MultiPhotoDropTray,
  type UploadedPhotoItem,
} from "@/components/studio/MultiPhotoDropTray";

interface QualityTestResult {
  previewImageUrl: string;
  provider: string;
  modelUsed: string;
  providerModelId?: string | null;
  executionSeconds: number;
  qualityScore: number | null;
  qualityBreakdown: {
    petFidelity: number;
    proportions: number;
    characterMatch: number;
    framing: number;
    composition?: number;
    style?: number;
    technical?: number;
  } | null;
  telemetry?: {
    engineVersion?: string;
    manifestVersion?: number;
    complexityTier?: 1 | 2 | 3;
    usedFailover?: boolean;
    randomPetFallback?: boolean;
    estimatedCostUsd?: number;
  } | null;
  randomPetFallback?: {
    triggered: boolean;
    reason: string;
    speciesSummary?: string;
  } | null;
  wasAutoRetried: boolean;
  isSimulation?: boolean;
  simulationReason?: string | null;
  learningProfile?: DesignLearningProfileDTO | null;
}

const FEEDBACK_TAGS: Array<{ id: AdminFeedbackTag; label: string }> = [
  { id: "wrong_layout", label: "Collage / Layout" },
  { id: "bad_proportions", label: "Proporciones" },
  { id: "no_match_pet", label: "Fidelidad mascota" },
  { id: "invented_accessory", label: "Inventó accesorio" },
  { id: "sample_fur_bleed", label: "Pelaje ajeno" },
  { id: "cropped_ears", label: "Recortó orejas" },
  { id: "too_dark", label: "Muy oscuro" },
  { id: "wrong_style", label: "Cambió el estilo" },
];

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
  const [learningProfile, setLearningProfile] =
    useState<DesignLearningProfileDTO | null>(null);
  const [showImproveForm, setShowImproveForm] = useState(false);
  const [selectedTags, setSelectedTags] = useState<AdminFeedbackTag[]>([]);
  const [feedbackNote, setFeedbackNote] = useState("");
  const [isSavingFeedback, setIsSavingFeedback] = useState(false);
  const [feedbackNotice, setFeedbackNotice] = useState<string | null>(null);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);

  useEffect(() => {
    if (!character.id) return;
    let cancelled = false;
    fetch(
      `/api/admin/design-learning?slug=${encodeURIComponent(character.id)}`,
      { cache: "no-store" },
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!cancelled && data?.profile) {
          setLearningProfile(data.profile as DesignLearningProfileDTO);
        }
      })
      .catch(() => null);
    return () => {
      cancelled = true;
    };
  }, [character.id]);

  const toggleFeedbackTag = (tag: AdminFeedbackTag) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag],
    );
  };

  const submitLearningFeedback = async (verdict: "approve" | "improve") => {
    if (!character.id || isSavingFeedback) return;
    if (
      verdict === "improve" &&
      selectedTags.length === 0 &&
      !feedbackNote.trim()
    ) {
      return;
    }
    setIsSavingFeedback(true);
    setFeedbackNotice(null);
    setFeedbackError(null);
    try {
      const res = await fetch("/api/admin/design-learning", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          templateSlug: character.id,
          verdict,
          tags: verdict === "improve" ? selectedTags : [],
          adminNote: verdict === "improve" ? feedbackNote.trim() : null,
          lastScore: result?.qualityScore ?? null,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.profile) {
        setFeedbackError(
          json.error || "No se pudo guardar el aprendizaje. Intenta nuevamente.",
        );
        return;
      }
      setLearningProfile(json.profile as DesignLearningProfileDTO);
      setShowImproveForm(false);
      setSelectedTags([]);
      setFeedbackNote("");
      setFeedbackNotice(
        verdict === "approve"
          ? "Aprobado. El motor reforzó este estilo."
          : "Regla aprendida y activa. Pulsa «Generar otra prueba» para ver la mejora.",
      );
    } catch (err: any) {
      setFeedbackError(
        err?.message || "Error de red al guardar el aprendizaje.",
      );
    } finally {
      setIsSavingFeedback(false);
    }
  };

  const handleResetRules = async () => {
    if (!character.id || isSavingFeedback) return;
    setIsSavingFeedback(true);
    setFeedbackError(null);
    try {
      const res = await fetch(
        `/api/admin/design-learning?slug=${encodeURIComponent(character.id)}`,
        { method: "DELETE" },
      );
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedbackError(
          json.error || "No se pudieron reiniciar las reglas aprendidas.",
        );
        return;
      }
      setLearningProfile(json.profile || null);
      setFeedbackNotice("Reglas aprendidas reiniciadas.");
    } catch (err: any) {
      setFeedbackError(
        err?.message || "Error de red al reiniciar las reglas.",
      );
    } finally {
      setIsSavingFeedback(false);
    }
  };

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
      if (json.learningProfile) {
        setLearningProfile(json.learningProfile as DesignLearningProfileDTO);
      }
      setShowImproveForm(false);
      setFeedbackNotice(null);
      setFeedbackError(null);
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

  const referenceDesignUrl =
    character.characterImageUrl ||
    character.fusionSampleUrl ||
    character.lifestylePreviewUrl ||
    "";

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
        className="bg-white border border-[#E6ECE9] rounded-3xl max-w-5xl w-full max-h-[92vh] overflow-y-auto shadow-2xl"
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

        <div className="p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] gap-6 items-start">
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

          {/* Derecha: comparativa lado a lado (Diseño original vs. Resultado IA) + evaluación */}
          <div className="space-y-3">
            <div
              className={`grid gap-3 ${
                referenceDesignUrl ? "grid-cols-2" : "grid-cols-1"
              }`}
            >
              {/* Columna 1: Diseño original de referencia */}
              {referenceDesignUrl && (
                <div className="flex flex-col space-y-1.5">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-stone-500 px-1">
                    Diseño original
                  </span>
                  <div className="relative flex-1 min-h-[260px] sm:min-h-[320px] rounded-2xl overflow-hidden border border-[#E6ECE9] bg-[#F6F8F7] flex items-center justify-center p-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={referenceDesignUrl}
                      alt={`Diseño original ${character.name}`}
                      className="w-auto h-auto max-w-full max-h-[340px] object-contain rounded-xl"
                    />
                  </div>
                </div>
              )}

              {/* Columna 2: Resultado generado (o estado vacío / cargando) */}
              <div className="flex flex-col space-y-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-primary px-1">
                  Resultado generado
                </span>

                {!result && !isRunning && (
                  <div className="flex-1 min-h-[260px] sm:min-h-[320px] rounded-2xl border border-dashed border-[#D5DFDA] bg-[#F6F8F7]/70 flex flex-col items-center justify-center p-5 text-center space-y-2">
                    <div className="w-10 h-10 rounded-full bg-white border border-[#E6ECE9] flex items-center justify-center text-primary">
                      <Sparkles className="w-4 h-4" />
                    </div>
                    <p className="font-serif text-sm font-semibold text-[#111816]">
                      Comparativa en vivo
                    </p>
                    <p className="text-[11px] text-stone-500 max-w-[200px]">
                      Sube tus fotos o elige una muestra rápida para comparar
                      lado a lado.
                    </p>
                  </div>
                )}

                {isRunning && (
                  <div className="flex-1 min-h-[260px] sm:min-h-[320px] rounded-2xl border border-[#E6ECE9] bg-[#F6F8F7] flex flex-col items-center justify-center p-5 text-center space-y-3">
                    <Loader2 className="w-7 h-7 animate-spin text-primary" />
                    <div className="space-y-1">
                      <p className="text-xs font-bold text-[#111816]">
                        Generando retrato...
                      </p>
                      <p className="text-[11px] text-stone-500">
                        Motor de tienda (~12–18 s)
                      </p>
                    </div>
                  </div>
                )}

                {!result &&
              learningProfile &&
              learningProfile.activeRules.length > 0 && (
                <div className="rounded-2xl bg-white border border-[#E6ECE9] p-3.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#111816]">
                      <Brain className="w-3.5 h-3.5 text-primary" />
                      <span>
                        Aprendizaje IA activo (
                        {learningProfile.activeRules.length})
                      </span>
                    </span>
                    <button
                      type="button"
                      disabled={isSavingFeedback}
                      onClick={handleResetRules}
                      className="text-[10px] font-semibold text-stone-500 hover:text-rose-600 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Reiniciar</span>
                    </button>
                  </div>
                  <ul className="space-y-1 text-[10.5px] text-stone-600 leading-snug">
                    {learningProfile.activeRules.map((rule, idx) => (
                      <li key={idx} className="flex gap-1.5">
                        <span className="text-primary font-bold">•</span>
                        <span>{rule}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

            {result && !isRunning && (
                  <div className="relative flex-1 min-h-[260px] sm:min-h-[320px] rounded-2xl overflow-hidden border border-primary/25 bg-[#F6F8F7] flex items-center justify-center p-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={result.previewImageUrl}
                      alt={`Prueba generada de ${character.name}`}
                      className="w-auto h-auto max-w-full max-h-[340px] object-contain rounded-xl"
                    />
                    <div className="absolute top-2.5 left-2.5 flex flex-wrap items-center gap-1">
                      <span className="px-2 py-0.5 rounded-full bg-[#111816]/85 text-white text-[10px] font-bold inline-flex items-center gap-1 backdrop-blur-xs">
                        <Clock className="w-2.5 h-2.5 text-[#F5C451]" />
                        {result.executionSeconds.toFixed(1)} s
                      </span>
                      {typeof result.qualityScore === "number" && (
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold inline-flex items-center gap-1 ${
                            result.qualityScore >= 8
                              ? "bg-emerald-600 text-white"
                              : result.qualityScore >= 6.5
                                ? "bg-amber-500 text-stone-950"
                                : "bg-rose-600 text-white"
                          }`}
                        >
                          <CheckCircle2 className="w-2.5 h-2.5" />
                          {result.qualityScore.toFixed(1)}/10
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
                      className="absolute top-2.5 right-2.5 w-7 h-7 rounded-full bg-white/95 hover:bg-white border border-[#E6ECE9] text-[#111816] flex items-center justify-center shadow-xs transition-colors"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </a>
                  </div>
                )}
              </div>
            </div>

            {!result &&
              learningProfile &&
              learningProfile.activeRules.length > 0 && (
                <div className="rounded-2xl bg-white border border-[#E6ECE9] p-3.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#111816]">
                      <Brain className="w-3.5 h-3.5 text-primary" />
                      <span>
                        Aprendizaje IA activo (
                        {learningProfile.activeRules.length})
                      </span>
                    </span>
                    <button
                      type="button"
                      disabled={isSavingFeedback}
                      onClick={handleResetRules}
                      className="text-[10px] font-semibold text-stone-500 hover:text-rose-600 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Reiniciar</span>
                    </button>
                  </div>
                  <ul className="space-y-1 text-[10.5px] text-stone-600 leading-snug">
                    {learningProfile.activeRules.map((rule, idx) => (
                      <li key={idx} className="flex gap-1.5">
                        <span className="text-primary font-bold">•</span>
                        <span>{rule}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

            {result && !isRunning && (
              <div className="space-y-3">

                {result.qualityBreakdown && (
                  <div className="rounded-2xl bg-[#F6F8F7] border border-[#E6ECE9] p-3.5 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <div className="inline-flex items-center gap-1.5">
                        <span className="font-bold text-[#111816]">
                          Calidad IA
                        </span>
                        {result.telemetry?.complexityTier && (
                          <span className="px-1.5 py-0.5 rounded-md bg-white border border-[#E6ECE9] text-[10px] font-semibold text-stone-700">
                            Nivel {result.telemetry.complexityTier}
                          </span>
                        )}
                        {typeof result.telemetry?.estimatedCostUsd === "number" && (
                          <span className="text-[10px] text-stone-500 tabular-nums">
                            ~${result.telemetry.estimatedCostUsd.toFixed(3)}
                          </span>
                        )}
                      </div>
                      <span className="text-stone-500 font-medium">
                        {result.providerModelId || result.provider.toUpperCase()}
                        {result.telemetry?.usedFailover ? " · Failover" : ""}
                        {result.wasAutoRetried ? " · Auto-corregido" : ""}
                      </span>
                    </div>
                    {result.randomPetFallback?.triggered && (
                      <div className="rounded-xl bg-amber-50 border border-amber-200 px-2.5 py-1.5 text-[10.5px] text-amber-900">
                        <span className="font-semibold">Random Pet Engine:</span>{" "}
                        {result.randomPetFallback.reason}
                        {result.randomPetFallback.speciesSummary
                          ? ` (${result.randomPetFallback.speciesSummary})`
                          : ""}
                      </div>
                    )}
                    <div className="grid grid-cols-2 gap-3">
                      {renderScoreBar(
                        "Identidad",
                        result.qualityBreakdown.petFidelity,
                      )}
                      {renderScoreBar(
                        "Composición",
                        result.qualityBreakdown.composition ??
                          result.qualityBreakdown.characterMatch,
                      )}
                      {renderScoreBar(
                        "Estilo / Pincelada",
                        result.qualityBreakdown.style ??
                          result.qualityBreakdown.characterMatch,
                      )}
                      {renderScoreBar(
                        "Anatomía",
                        result.qualityBreakdown.proportions,
                      )}
                    </div>
                  </div>
                )}

                {result.isSimulation && result.simulationReason && (
                  <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-2.5">
                    Modo simulación: {result.simulationReason}
                  </p>
                )}

                {/* Aprendizaje continuo 1-clic */}
                {character.id && (
                  <div className="rounded-2xl bg-white border border-[#E6ECE9] p-3.5 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#111816]">
                        <Brain className="w-3.5 h-3.5 text-primary" />
                        <span>Aprendizaje IA</span>
                        {learningProfile && learningProfile.totalRuns > 0 && (
                          <span className="text-[10px] font-semibold text-stone-500 tabular-nums">
                            · Prom. {learningProfile.avgScore.toFixed(1)}/10 (
                            {learningProfile.totalRuns})
                          </span>
                        )}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={isSavingFeedback}
                          onClick={() => void submitLearningFeedback("approve")}
                          className="px-2.5 py-1 rounded-full bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors disabled:opacity-50"
                        >
                          <ThumbsUp className="w-3 h-3" />
                          <span>Aprobar</span>
                        </button>
                        <button
                          type="button"
                          disabled={isSavingFeedback}
                          onClick={() => setShowImproveForm((prev) => !prev)}
                          className={`px-2.5 py-1 rounded-full border text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors disabled:opacity-50 ${
                            showImproveForm
                              ? "bg-[#111816] text-white border-[#111816]"
                              : "bg-amber-50 hover:bg-amber-100 text-amber-900 border-amber-200"
                          }`}
                        >
                          <ThumbsDown className="w-3 h-3" />
                          <span>Enseñar mejora</span>
                        </button>
                      </div>
                    </div>

                    {showImproveForm && (
                      <div className="pt-1 space-y-2 border-t border-[#EDF1EF]">
                        <div className="flex flex-wrap gap-1.5">
                          {FEEDBACK_TAGS.map((tag) => {
                            const active = selectedTags.includes(tag.id);
                            return (
                              <button
                                key={tag.id}
                                type="button"
                                onClick={() => toggleFeedbackTag(tag.id)}
                                className={`px-2.5 py-1 rounded-full text-[10.5px] font-semibold border transition-colors cursor-pointer ${
                                  active
                                    ? "bg-primary text-white border-primary"
                                    : "bg-[#F6F8F7] text-stone-700 border-[#E6ECE9] hover:border-primary/40"
                                }`}
                              >
                                {tag.label}
                              </button>
                            );
                          })}
                        </div>
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={feedbackNote}
                            onChange={(e) => setFeedbackNote(e.target.value)}
                            onKeyDown={(e) => {
                              if (
                                e.key === "Enter" &&
                                !isSavingFeedback &&
                                (selectedTags.length > 0 || feedbackNote.trim())
                              ) {
                                e.preventDefault();
                                void submitLearningFeedback("improve");
                              }
                            }}
                            placeholder="Nota breve opcional (ej. mantener collage de 4 paneles)..."
                            className="flex-1 px-3 py-1.5 rounded-xl bg-[#F6F8F7] border border-[#E6ECE9] text-[11px] text-[#111816] placeholder:text-stone-400 focus:outline-none focus:border-primary"
                          />
                          <button
                            type="button"
                            disabled={
                              isSavingFeedback ||
                              (selectedTags.length === 0 &&
                                !feedbackNote.trim())
                            }
                            onClick={() =>
                              void submitLearningFeedback("improve")
                            }
                            className="px-3.5 py-1.5 rounded-full bg-primary hover:bg-primary-600 disabled:opacity-45 text-white text-[11px] font-bold cursor-pointer transition-colors shrink-0 inline-flex items-center gap-1.5"
                          >
                            {isSavingFeedback && (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            )}
                            <span>
                              {isSavingFeedback ? "Aprendiendo..." : "Aprender"}
                            </span>
                          </button>
                        </div>
                      </div>
                    )}

                    {feedbackError && (
                      <p className="text-[11px] font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-1.5">
                        {feedbackError}
                      </p>
                    )}

                    {feedbackNotice && (
                      <p className="text-[11px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-1.5">
                        {feedbackNotice}
                      </p>
                    )}

                    {learningProfile &&
                      learningProfile.activeRules.length > 0 && (
                        <div className="pt-1.5 border-t border-[#EDF1EF] space-y-1.5">
                          <div className="flex items-center justify-between">
                            <span className="text-[10.5px] font-bold text-primary">
                              {learningProfile.activeRules.length}{" "}
                              {learningProfile.activeRules.length === 1
                                ? "regla activa"
                                : "reglas activas"}
                            </span>
                            <button
                              type="button"
                              disabled={isSavingFeedback}
                              onClick={handleResetRules}
                              className="text-[10px] font-semibold text-stone-500 hover:text-rose-600 inline-flex items-center gap-1 cursor-pointer"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>Reiniciar</span>
                            </button>
                          </div>
                          <ul className="space-y-1 text-[10.5px] text-stone-600 leading-snug">
                            {learningProfile.activeRules.map((rule, idx) => (
                              <li key={idx} className="flex gap-1.5">
                                <span className="text-primary font-bold">•</span>
                                <span>{rule}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
