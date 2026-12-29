"use client";

import React from "react";
import { ChevronDown, FlaskConical, Sparkles } from "lucide-react";
import type { FamousCharacter } from "@/data/characters";
import {
  ART_TECHNIQUE_OPTIONS,
  AUDIENCE_CATEGORY_CHIPS,
  getArtTechniqueOption,
  resolveTemplateMeta,
  type ArtTechniqueMode,
  type AudienceCategoryId,
} from "@/lib/studio-templates";

interface AdminDesignMetaFieldsProps {
  value: FamousCharacter;
  onChange: (next: FamousCharacter) => void;
  onOpenTestModal: () => void;
}

const ALL_SIX_AUDIENCES: AudienceCategoryId[] = [
  "dogs",
  "cats",
  "multi_pets",
  "man_pet",
  "woman_pet",
  "couple_pet",
];

export function AdminDesignMetaFields({
  value,
  onChange,
  onOpenTestModal,
}: AdminDesignMetaFieldsProps) {
  const meta = resolveTemplateMeta(value);

  const handleArtModeChange = (nextArt: ArtTechniqueMode) => {
    const opt = getArtTechniqueOption(nextArt);
    onChange({
      ...value,
      artMode: nextArt,
      supportsDedication: opt.defaultSupportsDedication,
      supportsPetName: opt.defaultSupportsPetName,
    });
  };

  const toggleAudienceTag = (tag: AudienceCategoryId) => {
    const exists = meta.audienceTags.includes(tag);
    const nextTags = exists
      ? meta.audienceTags.filter((t) => t !== tag)
      : [...meta.audienceTags, tag];
    onChange({
      ...value,
      audienceTags: nextTags.length > 0 ? nextTags : [tag],
    });
  };

  const selectAllAudiences = () => {
    onChange({
      ...value,
      subjectMode: "adaptive",
      audienceTags: [...ALL_SIX_AUDIENCES],
    });
  };

  return (
    <div className="pt-3 border-t border-cream-200 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-semibold text-stone-900 text-sm flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-[#174B3D]" />
            <span>4. Técnica IA y Audiencia</span>
          </p>
          <p className="text-[11px] text-stone-500">
            La IA siempre se adapta automáticamente a cualquier foto que suba el
            cliente (1 mascota, varias mascotas o personas + mascotas).
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenTestModal}
          disabled={!value.name?.trim()}
          className="px-3.5 py-1.5 rounded-full bg-[#174B3D] hover:bg-[#11392E] disabled:opacity-45 text-[#f4dcab] font-bold text-[11px] inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:cursor-not-allowed shadow-xs"
        >
          <FlaskConical className="w-3.5 h-3.5" />
          <span>Probar diseño (Test IA)</span>
        </button>
      </div>

      {/* Técnica artística del motor */}
      <div className="space-y-1">
        <label className="font-semibold text-stone-800 block text-xs">
          Técnica artística del motor
        </label>
        <select
          value={meta.artMode}
          onChange={(e) =>
            handleArtModeChange(e.target.value as ArtTechniqueMode)
          }
          className="w-full px-3 py-2.5 rounded-xl bg-cream-50 border border-cream-200 focus:outline-none focus:border-[#174B3D] text-xs font-semibold text-stone-800"
        >
          {ART_TECHNIQUE_OPTIONS.map((opt) => (
            <option key={opt.id} value={opt.id}>
              {opt.label}
            </option>
          ))}
        </select>
        <p className="text-[10px] text-stone-500">
          {getArtTechniqueOption(meta.artMode).description}
        </p>
      </div>

      {/* ¿Quién sale? (Dónde se muestra este diseño en la tienda y Home) */}
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="font-semibold text-stone-800 block text-xs">
            ¿Quién sale? (Dónde mostrar este diseño en tienda y Home)
          </label>
          <button
            type="button"
            onClick={selectAllAudiences}
            className="text-[10px] font-bold text-[#174B3D] hover:underline cursor-pointer"
          >
            Marcar todas
          </button>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {AUDIENCE_CATEGORY_CHIPS.map((chip) => {
            const active = meta.audienceTags.includes(chip.id);
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => toggleAudienceTag(chip.id)}
                className={`px-3 py-1.5 rounded-full text-[11px] font-bold border transition-colors cursor-pointer ${
                  active
                    ? "bg-[#174B3D] text-white border-[#174B3D]"
                    : "bg-white text-stone-600 border-cream-300 hover:border-[#174B3D]/40"
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Opciones rápidas en 1 fila limpia */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-0.5">
        <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-stone-700 cursor-pointer">
          <input
            type="checkbox"
            checked={meta.supportsPetName}
            onChange={(e) =>
              onChange({ ...value, supportsPetName: e.target.checked })
            }
            className="rounded border-stone-300 text-[#174B3D]"
          />
          <span>Nombre en lienzo</span>
        </label>
        <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-stone-700 cursor-pointer">
          <input
            type="checkbox"
            checked={meta.supportsDedication}
            onChange={(e) =>
              onChange({ ...value, supportsDedication: e.target.checked })
            }
            className="rounded border-stone-300 text-[#174B3D]"
          />
          <span>Dedicatoria</span>
        </label>
        <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-stone-700 cursor-pointer">
          <input
            type="checkbox"
            checked={meta.isFeatured}
            onChange={(e) =>
              onChange({ ...value, isFeatured: e.target.checked })
            }
            className="rounded border-stone-300 text-[#174B3D]"
          />
          <span>Destacado</span>
        </label>
        <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-stone-700 cursor-pointer">
          <input
            type="checkbox"
            checked={meta.isNew}
            onChange={(e) => onChange({ ...value, isNew: e.target.checked })}
            className="rounded border-stone-300 text-[#174B3D]"
          />
          <span>Badge Nuevo</span>
        </label>
      </div>

      {/* Descripción corta para el cliente */}
      <div className="space-y-1">
        <label className="font-semibold text-stone-800 block text-xs">
          Descripción breve para el cliente (Español)
        </label>
        <textarea
          rows={2}
          value={value.description || ""}
          onChange={(e) => onChange({ ...value, description: e.target.value })}
          placeholder="Ej. Retrato pictórico clásico con luz cálida de galería..."
          className="w-full px-3 py-2 rounded-xl bg-cream-50 border border-cream-200 text-xs text-stone-800 focus:outline-none focus:border-[#174B3D]"
        />
      </div>

      {/* Blueprint técnico plegable (solo avanzado) */}
      <details className="group rounded-xl border border-cream-200 bg-cream-50/60 px-3 py-2">
        <summary className="list-none flex items-center justify-between gap-2 cursor-pointer text-[11px] font-semibold text-stone-600 select-none">
          <span>
            Avanzado: Blueprint técnico IA{" "}
            {value.styleBlueprint?.trim() ? "(configurado)" : "(opcional)"}
          </span>
          <ChevronDown className="w-3.5 h-3.5 text-stone-400 transition-transform group-open:rotate-180" />
        </summary>
        <div className="pt-2">
          <textarea
            rows={2}
            value={value.styleBlueprint || ""}
            onChange={(e) =>
              onChange({ ...value, styleBlueprint: e.target.value })
            }
            placeholder="Se autocompleta al analizar la imagen. Evita análisis en vivo y ahorra 3-5 s al cliente."
            className="w-full px-3 py-2 rounded-xl bg-white border border-cream-200 text-[11px] font-mono text-stone-700 focus:outline-none focus:border-[#174B3D]"
          />
        </div>
      </details>
    </div>
  );
}
