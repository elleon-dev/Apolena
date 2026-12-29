"use client";

import React, { useState } from "react";
import { Check, Loader2, RefreshCw, Sparkles } from "lucide-react";
import type { GeneratedVariant } from "@/lib/types";

export interface ProposalVariationItem {
  id: string;
  label: string;
  imageUrl: string;
}

interface ProposalVariationBarProps {
  jobId: string | null;
  proposals: ProposalVariationItem[];
  activeIndex: number;
  onSelectProposal: (index: number) => void;
  onVariationAdded?: (
    newVariant: GeneratedVariant,
    allVariants: GeneratedVariant[],
  ) => void;
  maxVariations?: number;
  compact?: boolean;
  onSwitchStyle?: () => void;
}

export function ProposalVariationBar({
  jobId,
  proposals,
  activeIndex,
  onSelectProposal,
  onVariationAdded,
  maxVariations = 3,
  compact = false,
  onSwitchStyle,
}: ProposalVariationBarProps) {
  const [isGeneratingVariation, setIsGeneratingVariation] = useState(false);
  const [variationError, setVariationError] = useState<string | null>(null);

  const canAddVariation = Boolean(
    jobId && onVariationAdded && proposals.length > 0 && proposals.length < maxVariations,
  );

  const handleRequestVariation = async () => {
    if (!jobId || !onVariationAdded || isGeneratingVariation) return;
    setIsGeneratingVariation(true);
    setVariationError(null);
    try {
      const res = await fetch(`/api/jobs/${encodeURIComponent(jobId)}/variation`, {
        method: "POST",
      });
      const json = await res.json();
      if (!res.ok || !json.success || !json.newVariant) {
        throw new Error(
          json.error || "No se pudo generar otra variación en este momento.",
        );
      }
      const allVariants: GeneratedVariant[] = Array.isArray(json.job?.variants)
        ? json.job.variants
        : [json.newVariant];
      onVariationAdded(json.newVariant as GeneratedVariant, allVariants);
    } catch (err: any) {
      setVariationError(
        err?.message || "No se pudo crear otra variación. Intenta nuevamente.",
      );
    } finally {
      setIsGeneratingVariation(false);
    }
  };

  if (proposals.length === 0) return null;

  return (
    <div
      className={`rounded-2xl bg-white border border-cream-200/90 shadow-2xs ${
        compact ? "p-2.5 space-y-2" : "p-3 sm:p-3.5 space-y-2.5"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-[#94713F]" />
          <span className="text-[11px] sm:text-xs font-bold text-[#174B3D]">
            {proposals.length > 1
              ? `Tus propuestas (${proposals.length})`
              : "Tu vista previa"}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {canAddVariation && (
            <button
              type="button"
              disabled={isGeneratingVariation}
              onClick={handleRequestVariation}
              className="px-3 py-1.5 rounded-full bg-[#174B3D] hover:bg-[#11392E] disabled:opacity-60 text-[#f4dcab] text-[11px] font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:cursor-not-allowed shadow-2xs"
            >
              {isGeneratingVariation ? (
                <>
                  <Loader2 className="w-3 h-3 animate-spin" />
                  <span>Creando variación (~12 s)...</span>
                </>
              ) : (
                <>
                  <RefreshCw className="w-3 h-3" />
                  <span>Probar otra variación</span>
                </>
              )}
            </button>
          )}
          {onSwitchStyle && (
            <button
              type="button"
              onClick={onSwitchStyle}
              className="px-2.5 py-1.5 rounded-full bg-cream-100 hover:bg-cream-200 text-stone-700 text-[11px] font-semibold transition-colors cursor-pointer"
            >
              Otro estilo
            </button>
          )}
        </div>
      </div>

      {/* Miniaturas de propuestas cuando existen 1+ */}
      {proposals.length > 1 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
          {proposals.map((prop, idx) => {
            const isSelected = idx === activeIndex;
            return (
              <button
                key={prop.id}
                type="button"
                onClick={() => onSelectProposal(idx)}
                className={`relative shrink-0 flex items-center gap-2 p-1.5 pr-3 rounded-xl border transition-all cursor-pointer ${
                  isSelected
                    ? "bg-[#174B3D]/5 border-[#174B3D] ring-1 ring-[#174B3D]/25"
                    : "bg-cream-50/60 border-cream-200 hover:border-[#c6a26c]"
                }`}
              >
                <div className="relative w-10 h-12 rounded-lg overflow-hidden bg-stone-100 shrink-0">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={prop.imageUrl}
                    alt={prop.label}
                    className="w-full h-full object-cover"
                  />
                  {isSelected && (
                    <span className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-[#174B3D] text-white flex items-center justify-center shadow-xs">
                      <Check className="w-2.5 h-2.5" />
                    </span>
                  )}
                </div>
                <div className="text-left">
                  <p className="text-[11px] font-bold text-stone-900 leading-tight">
                    Propuesta {idx + 1}
                  </p>
                  <p className="text-[10px] text-stone-500 leading-tight">
                    {isSelected ? "Seleccionada" : "Ver opción"}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {variationError && (
        <p
          role="alert"
          className="text-[11px] text-red-700 bg-red-50 border border-red-200 rounded-xl px-2.5 py-1.5 font-medium"
        >
          {variationError}
        </p>
      )}
    </div>
  );
}
