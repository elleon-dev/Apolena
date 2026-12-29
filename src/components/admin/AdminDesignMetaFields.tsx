"use client";

import React from "react";
import { FlaskConical, Sparkles } from "lucide-react";
import type { FamousCharacter } from "@/data/characters";
import {
  ART_TECHNIQUE_OPTIONS,
  AUDIENCE_CATEGORY_CHIPS,
  SUBJECT_MODE_OPTIONS,
  getArtTechniqueOption,
  getSubjectModeOption,
  resolveTemplateMeta,
  subjectModeUsesDualSlots,
  type ArtTechniqueMode,
  type AudienceCategoryId,
  type PriceTier,
  type SubjectMode,
} from "@/lib/studio-templates";

interface AdminDesignMetaFieldsProps {
  value: FamousCharacter;
  onChange: (next: FamousCharacter) => void;
  onOpenTestModal: () => void;
}

export function AdminDesignMetaFields({
  value,
  onChange,
  onOpenTestModal,
}: AdminDesignMetaFieldsProps) {
  const meta = resolveTemplateMeta(value);
  const usesDual = subjectModeUsesDualSlots(meta.subjectMode);

  const handleSubjectChange = (nextSubject: SubjectMode) => {
    const opt = getSubjectModeOption(nextSubject);
    onChange({
      ...value,
      subjectMode: nextSubject,
      petSlots: opt.usesDualSlots ? 2 : 1,
      slotLabels: opt.defaultSlotLabels,
      priceTier: opt.defaultPriceTier,
      audienceTags: opt.defaultAudienceTags,
    });
  };

  const handleArtModeChange = (nextArt: ArtTechniqueMode) => {
    const opt = getArtTechniqueOption(nextArt);
    const nextTags = new Set<AudienceCategoryId>(meta.audienceTags);
    if (!opt.usesReferenceScene) nextTags.add("fine_art");
    onChange({
      ...value,
      artMode: nextArt,
      supportsDedication: opt.defaultSupportsDedication,
      supportsPetName: opt.defaultSupportsPetName,
      audienceTags: Array.from(nextTags),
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

  return (
    <div className="pt-3 border-t border-cream-200 space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-semibold text-stone-900 text-sm flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-[#174B3D]" />
            <span>4. Formato, Técnica y Calidad (Estudio Unificado)</span>
          </p>
          <p className="text-[11px] text-stone-500">
            Controla qué tipo de foto pide al cliente, cómo se genera y en qué
            filtros aparece.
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

      {/* Sujeto + Técnica */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1">
          <label className="font-semibold text-stone-800 block text-xs">
            ¿Quién sale en el cuadro?
          </label>
          <select
            value={meta.subjectMode}
            onChange={(e) => handleSubjectChange(e.target.value as SubjectMode)}
            className="w-full px-3 py-2.5 rounded-xl bg-cream-50 border border-cream-200 focus:outline-none focus:border-[#174B3D] text-xs font-semibold text-stone-800"
          >
            {SUBJECT_MODE_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>
          <p className="text-[10px] text-stone-500">
            {getSubjectModeOption(meta.subjectMode).description}
          </p>
        </div>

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
      </div>

      {/* Etiquetas de audiencia ("¿Quién sale en el cuadro?") */}
      <div className="space-y-1.5">
        <label className="font-semibold text-stone-800 block text-xs">
          Etiquetas de filtro en tienda (&ldquo;Funciona con&rdquo;)
        </label>
        <div className="flex flex-wrap gap-1.5">
          {AUDIENCE_CATEGORY_CHIPS.map((chip) => {
            const active = meta.audienceTags.includes(chip.id);
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => toggleAudienceTag(chip.id)}
                className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition-colors cursor-pointer ${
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

      {/* Etiquetas de roles Izquierda / Derecha cuando usa 2 slots */}
      {usesDual && (
        <div className="grid grid-cols-2 gap-3 p-3 rounded-2xl bg-cream-50/80 border border-cream-200">
          <div className="space-y-1">
            <label className="font-semibold text-stone-700 block text-[11px]">
              Etiqueta posición izquierda
            </label>
            <input
              type="text"
              value={meta.slotLabels.left}
              onChange={(e) =>
                onChange({
                  ...value,
                  slotLabels: { ...meta.slotLabels, left: e.target.value },
                })
              }
              placeholder="Ej. Izquierda · Persona"
              className="w-full px-3 py-2 rounded-xl bg-white border border-cream-200 text-xs focus:outline-none focus:border-[#174B3D]"
            />
          </div>
          <div className="space-y-1">
            <label className="font-semibold text-stone-700 block text-[11px]">
              Etiqueta posición derecha
            </label>
            <input
              type="text"
              value={meta.slotLabels.right}
              onChange={(e) =>
                onChange({
                  ...value,
                  slotLabels: { ...meta.slotLabels, right: e.target.value },
                })
              }
              placeholder="Ej. Derecha · Mascota"
              className="w-full px-3 py-2 rounded-xl bg-white border border-cream-200 text-xs focus:outline-none focus:border-[#174B3D]"
            />
          </div>
        </div>
      )}

      {/* Precio + Opciones de personalización */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
        <div className="space-y-1">
          <label className="font-semibold text-stone-800 block text-xs">
            Nivel de precio
          </label>
          <select
            value={meta.priceTier}
            onChange={(e) =>
              onChange({
                ...value,
                priceTier: e.target.value as PriceTier,
              })
            }
            className="w-full px-3 py-2 rounded-xl bg-cream-50 border border-cream-200 text-xs font-semibold text-stone-800 focus:outline-none focus:border-[#174B3D]"
          >
            <option value="standard">Estándar (1 sujeto / Fine Art)</option>
            <option value="duo">Dúo 2 Mascotas (+S/ 30 tarifa Dúo)</option>
            <option value="owner_pet">
              Dueño / Pareja + Mascota (Tarifa Dúo)
            </option>
          </select>
        </div>

        <div className="grid grid-cols-2 gap-2 pt-1 sm:pt-5">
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
              onChange={(e) =>
                onChange({ ...value, isNew: e.target.checked })
              }
              className="rounded border-stone-300 text-[#174B3D]"
            />
            <span>Badge Nuevo</span>
          </label>
        </div>
      </div>

      {/* Descripción corta + Blueprint pre-calculado */}
      <div className="space-y-2.5">
        <div className="space-y-1">
          <label className="font-semibold text-stone-800 block text-xs">
            Descripción breve para el cliente (Español)
          </label>
          <textarea
            rows={2}
            value={value.description || ""}
            onChange={(e) =>
              onChange({ ...value, description: e.target.value })
            }
            placeholder="Ej. Retrato pictórico clásico con luz cálida de galería..."
            className="w-full px-3 py-2 rounded-xl bg-cream-50 border border-cream-200 text-xs text-stone-800 focus:outline-none focus:border-[#174B3D]"
          />
        </div>

        <div className="space-y-1">
          <label className="font-semibold text-stone-800 block text-xs">
            Blueprint técnico de estilo (Inglés — acelera la generación)
          </label>
          <textarea
            rows={2}
            value={value.styleBlueprint || ""}
            onChange={(e) =>
              onChange({ ...value, styleBlueprint: e.target.value })
            }
            placeholder="Se autocompleta al analizar la imagen. Evita análisis en vivo y ahorra 3-5 s al cliente."
            className="w-full px-3 py-2 rounded-xl bg-cream-50 border border-cream-200 text-[11px] font-mono text-stone-700 focus:outline-none focus:border-[#174B3D]"
          />
        </div>
      </div>
    </div>
  );
}
