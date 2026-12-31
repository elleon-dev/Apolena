"use client";

import React, { useEffect, useState } from "react";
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

import type { PortraitCategoryItem } from "@/components/AdminPortraitCategoriesSection";

interface AdminDesignMetaFieldsProps {
  value: FamousCharacter;
  onChange: (next: FamousCharacter) => void;
  onOpenTestModal: () => void;
  portraitCategories?: PortraitCategoryItem[];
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
  portraitCategories = [],
}: AdminDesignMetaFieldsProps) {
  const [fetchedCategories, setFetchedCategories] = useState<
    PortraitCategoryItem[]
  >([]);

  useEffect(() => {
    if (portraitCategories.length > 0) return;
    let active = true;
    fetch("/api/admin/portrait-categories", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && Array.isArray(data?.categories)) {
          setFetchedCategories(data.categories);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [portraitCategories.length]);

  const resolvedCategories =
    portraitCategories.length > 0 ? portraitCategories : fetchedCategories;

  const parentChips: Array<{ id: AudienceCategoryId; label: string }> =
    resolvedCategories.filter((c) => !c.parent_id).length > 0
      ? resolvedCategories
          .filter((c) => !c.parent_id)
          .map((c) => ({ id: c.id as AudienceCategoryId, label: c.name }))
      : AUDIENCE_CATEGORY_CHIPS.map((c) => ({ id: c.id, label: c.label }));

  const meta = resolveTemplateMeta(value);
  // Respetar explícitamente `value.audienceTags` (incluyendo `[]` en Nuevo Diseño o al limpiar)
  // para que las subcategorías solo aparezcan cuando el admin selecciona la categoría padre.
  const selectedTags: AudienceCategoryId[] = Array.isArray(value.audienceTags)
    ? value.audienceTags
    : meta.audienceTags;

  const visibleSubcategoryGroups = parentChips
    .map((parent) => ({
      parent,
      subs: resolvedCategories.filter((c) => c.parent_id === parent.id),
    }))
    .filter(
      (group) =>
        group.subs.length > 0 &&
        (selectedTags.includes(group.parent.id) ||
          group.subs.some((s) =>
            selectedTags.includes(s.id as AudienceCategoryId),
          )),
    );

  const toggleSubcategoryTag = (
    subId: AudienceCategoryId,
    parentId: AudienceCategoryId,
  ) => {
    const exists = selectedTags.includes(subId);
    let nextTags: AudienceCategoryId[];
    if (exists) {
      nextTags = selectedTags.filter((t) => t !== subId);
    } else {
      nextTags = Array.from(new Set([...selectedTags, parentId, subId]));
    }
    onChange({
      ...value,
      audienceTags: nextTags,
    });
  };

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
    const exists = selectedTags.includes(tag);
    if (exists) {
      const childIds = new Set<string>(
        resolvedCategories
          .filter((c) => c.parent_id === tag)
          .map((c) => c.id),
      );
      if (tag === "multi_pets") childIds.add("duo_pets");
      if (tag === "man_pet" || tag === "woman_pet") childIds.add("owner_pet");
      const nextTags = selectedTags.filter(
        (t) => t !== tag && !childIds.has(t),
      );
      onChange({
        ...value,
        audienceTags: nextTags,
      });
      return;
    }
    onChange({
      ...value,
      audienceTags: Array.from(new Set([...selectedTags, tag])),
    });
  };

  const selectAllAudiences = () => {
    const allParentIds = parentChips.map((c) => c.id);
    const baseParents =
      allParentIds.length > 0 ? allParentIds : [...ALL_SIX_AUDIENCES];
    const preservedSubs = selectedTags.filter((t) =>
      resolvedCategories.some((c) => Boolean(c.parent_id) && c.id === t),
    );
    onChange({
      ...value,
      subjectMode: "adaptive",
      audienceTags: Array.from(new Set([...baseParents, ...preservedSubs])),
    });
  };

  const clearAllAudiences = () => {
    onChange({
      ...value,
      audienceTags: [],
    });
  };

  return (
    <div className="pt-3 border-t border-cream-200 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-semibold text-stone-900 text-sm flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-primary" />
            <span>4. Estilo y Categorías</span>
          </p>
          <p className="text-[11px] text-stone-500">
            La IA adapta el diseño a las fotos del cliente.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenTestModal}
          disabled={!value.name?.trim()}
          className="px-3.5 py-1.5 rounded-full bg-primary hover:bg-primary-600 disabled:opacity-45 text-[#F5C451] font-bold text-[11px] inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:cursor-not-allowed shadow-xs"
        >
          <FlaskConical className="w-3.5 h-3.5" />
          <span>Probar diseño</span>
        </button>
      </div>

      {/* Técnica artística del motor */}
      <div className="space-y-1">
        <label className="font-semibold text-stone-800 block text-xs">
          Técnica artística
        </label>
        <select
          value={meta.artMode}
          onChange={(e) =>
            handleArtModeChange(e.target.value as ArtTechniqueMode)
          }
          className="w-full px-3 py-2.5 rounded-xl bg-cream-50 border border-cream-200 focus:outline-none focus:border-primary text-xs font-semibold text-stone-800"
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
          <label className="font-semibold text-[#111816] block text-xs">
            Categorías
          </label>
          <div className="flex items-center gap-3">
            {selectedTags.length > 0 && (
              <button
                type="button"
                onClick={clearAllAudiences}
                className="text-[10px] font-semibold text-stone-500 hover:text-stone-900 hover:underline cursor-pointer"
              >
                Limpiar
              </button>
            )}
            <button
              type="button"
              onClick={selectAllAudiences}
              className="text-[10px] font-bold text-primary hover:underline cursor-pointer"
            >
              Marcar todas
            </button>
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {parentChips.map((chip) => {
            const active = selectedTags.includes(chip.id);
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => toggleAudienceTag(chip.id)}
                className={`px-3 py-1.5 rounded-full text-[11px] font-bold border transition-colors cursor-pointer ${
                  active
                    ? "bg-primary text-white border-primary"
                    : "bg-white text-stone-600 border-cream-300 hover:border-primary/40"
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>

        {selectedTags.length === 0 && (
          <p className="text-[11px] text-amber-700 font-medium pt-0.5">
            Elige al menos una categoría.
          </p>
        )}

        {visibleSubcategoryGroups.length > 0 && (
          <div className="pt-2.5 space-y-2 rounded-2xl bg-[#F6F8F7] border border-[#E6ECE9] p-3 animate-in fade-in duration-150">
            <label className="font-semibold text-[#111816] block text-[11px]">
              Subcategorías
            </label>
            <div className="space-y-2">
              {visibleSubcategoryGroups.map(({ parent, subs }) => (
                <div
                  key={parent.id}
                  className="flex flex-wrap items-center gap-1.5"
                >
                  <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500 min-w-[118px]">
                    {parent.label}:
                  </span>
                  {subs.map((sub) => {
                    const active = selectedTags.includes(
                      sub.id as AudienceCategoryId,
                    );
                    return (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() =>
                          toggleSubcategoryTag(
                            sub.id as AudienceCategoryId,
                            parent.id,
                          )
                        }
                        className={`px-2.5 py-1 rounded-full text-[10.5px] font-semibold border transition-colors cursor-pointer ${
                          active
                            ? "bg-[#111816] text-white border-[#111816]"
                            : "bg-white text-stone-700 border-[#E6ECE9] hover:border-[#111816]/45"
                        }`}
                      >
                        {sub.name}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        )}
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
            className="rounded border-stone-300 text-primary"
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
            className="rounded border-stone-300 text-primary"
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
            className="rounded border-stone-300 text-primary"
          />
          <span>Destacado</span>
        </label>
        <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-stone-700 cursor-pointer">
          <input
            type="checkbox"
            checked={meta.isNew}
            onChange={(e) => onChange({ ...value, isNew: e.target.checked })}
            className="rounded border-stone-300 text-primary"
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
          className="w-full px-3 py-2 rounded-xl bg-cream-50 border border-cream-200 text-xs text-stone-800 focus:outline-none focus:border-primary"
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
            className="w-full px-3 py-2 rounded-xl bg-white border border-cream-200 text-[11px] font-mono text-stone-700 focus:outline-none focus:border-primary"
          />
        </div>
      </details>
    </div>
  );
}
