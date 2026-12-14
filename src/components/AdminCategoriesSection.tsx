"use client";

import React, { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  ArrowDown,
  ArrowUp,
  Check,
  FolderPlus,
  Pencil,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import type { FamousCharacter } from "@/data/characters";
import {
  inferCharacterCategory,
  normalizeCategoryName,
} from "@/lib/character-categories";
import { FormInput } from "@/components/ui/FormFields";
import { ConfirmModal } from "@/components/ConfirmModal";

interface AdminCategoriesSectionProps {
  categories: string[];
  characters: FamousCharacter[];
  isSaving: boolean;
  onSaveCategories: (
    nextCategories: string[],
    nextCharacters: FamousCharacter[] | null,
    successMessage: string,
  ) => Promise<void>;
  showToast: (type: "success" | "error", text: string) => void;
}

const createCategorySchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Ingresa un nombre de al menos 2 caracteres.")
    .max(40, "El nombre no puede superar 40 caracteres.")
    .refine((val) => val.toLowerCase() !== "todos", {
      message: '"Todos" es un filtro reservado del sistema.',
    }),
});

type CreateCategoryValues = z.infer<typeof createCategorySchema>;

export function AdminCategoriesSection({
  categories,
  characters,
  isSaving,
  onSaveCategories,
  showToast,
}: AdminCategoriesSectionProps) {
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [editingValue, setEditingValue] = useState("");
  const [editingError, setEditingError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<{
    name: string;
    count: number;
  } | null>(null);
  const [reassignTo, setReassignTo] = useState<string>("");

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<CreateCategoryValues>({
    resolver: zodResolver(createCategorySchema),
    defaultValues: { name: "" },
  });

  const charCountByCategory = useMemo(() => {
    const counts = new Map<string, number>();
    for (const ch of characters) {
      const cat = inferCharacterCategory({
        category: ch.category,
        slug: ch.id,
        name: ch.name,
        universe: ch.universe,
      });
      const key = cat.toLowerCase();
      counts.set(key, (counts.get(key) || 0) + 1);
    }
    return counts;
  }, [characters]);

  const handleCreate = async (values: CreateCategoryValues) => {
    const clean = normalizeCategoryName(values.name);
    if (!clean) return;

    const alreadyExists = categories.some(
      (c) => c.toLowerCase() === clean.toLowerCase(),
    );
    if (alreadyExists) {
      setError("name", {
        type: "manual",
        message: `La categoría "${clean}" ya existe.`,
      });
      return;
    }

    const nextCategories = [...categories, clean];
    await onSaveCategories(
      nextCategories,
      null,
      `Categoría "${clean}" creada correctamente.`,
    );
    reset({ name: "" });
  };

  const startRename = (index: number, currentName: string) => {
    setEditingIndex(index);
    setEditingValue(currentName);
    setEditingError(null);
  };

  const cancelRename = () => {
    setEditingIndex(null);
    setEditingValue("");
    setEditingError(null);
  };

  const commitRename = async (index: number) => {
    const oldName = categories[index];
    const clean = normalizeCategoryName(editingValue);

    if (clean.length < 2) {
      setEditingError("Ingresa al menos 2 caracteres.");
      return;
    }
    if (clean.toLowerCase() === "todos") {
      setEditingError('"Todos" es un filtro reservado.');
      return;
    }
    if (oldName.toLowerCase() === clean.toLowerCase() && oldName === clean) {
      cancelRename();
      return;
    }

    const duplicate = categories.some(
      (c, i) => i !== index && c.toLowerCase() === clean.toLowerCase(),
    );
    if (duplicate) {
      setEditingError(`Ya existe otra categoría llamada "${clean}".`);
      return;
    }

    const nextCategories = categories.map((c, i) => (i === index ? clean : c));
    let touchedChars = false;
    const nextCharacters = characters.map((ch) => {
      const currentCat = inferCharacterCategory({
        category: ch.category,
        slug: ch.id,
        name: ch.name,
        universe: ch.universe,
      });
      if (currentCat.toLowerCase() === oldName.toLowerCase()) {
        touchedChars = true;
        return { ...ch, category: clean };
      }
      return ch;
    });

    cancelRename();
    await onSaveCategories(
      nextCategories,
      touchedChars ? nextCharacters : null,
      `Categoría renombrada a "${clean}".`,
    );
  };

  const handleMove = async (index: number, direction: "up" | "down") => {
    const targetIdx = direction === "up" ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= categories.length) return;

    const nextCategories = [...categories];
    const [moved] = nextCategories.splice(index, 1);
    nextCategories.splice(targetIdx, 0, moved);

    await onSaveCategories(
      nextCategories,
      null,
      `Orden de categorías actualizado ("${moved}").`,
    );
  };

  const openDeleteModal = (catName: string) => {
    if (categories.length <= 1) {
      showToast("error", "Debe existir al menos una categoría activa.");
      return;
    }
    const count = charCountByCategory.get(catName.toLowerCase()) || 0;
    const remaining = categories.filter(
      (c) => c.toLowerCase() !== catName.toLowerCase(),
    );
    const defaultTarget =
      remaining.find((c) => c.toLowerCase() === "personajes") || remaining[0];
    setReassignTo(defaultTarget || "");
    setDeleteTarget({ name: catName, count });
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const catName = deleteTarget.name;
    const remaining = categories.filter(
      (c) => c.toLowerCase() !== catName.toLowerCase(),
    );
    if (remaining.length === 0) {
      setDeleteTarget(null);
      return;
    }

    const fallbackCategory =
      reassignTo && remaining.includes(reassignTo)
        ? reassignTo
        : remaining[0];

    let touchedChars = false;
    const nextCharacters = characters.map((ch) => {
      const currentCat = inferCharacterCategory({
        category: ch.category,
        slug: ch.id,
        name: ch.name,
        universe: ch.universe,
      });
      if (currentCat.toLowerCase() === catName.toLowerCase()) {
        touchedChars = true;
        return { ...ch, category: fallbackCategory };
      }
      return ch;
    });

    setDeleteTarget(null);
    await onSaveCategories(
      remaining,
      touchedChars ? nextCharacters : null,
      touchedChars
        ? `Categoría "${catName}" eliminada y sus personajes movidos a "${fallbackCategory}".`
        : `Categoría "${catName}" eliminada.`,
    );
  };

  const remainingForDelete = deleteTarget
    ? categories.filter(
        (c) => c.toLowerCase() !== deleteTarget.name.toLowerCase(),
      )
    : [];

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-1">
        <div>
          <h3 className="font-serif text-xl font-semibold text-stone-900">
            Categorías de Personajes y Escenas IA
          </h3>
          <p className="text-xs text-stone-500">
            Crea, renombra, reordena o elimina categorías. Se sincronizan en
            tiempo real con el Estudio IA (/products/cuadros-personalizados) y
            el selector de personajes.
          </p>
        </div>
      </div>

      {/* Formulario para crear nueva categoría (react-hook-form + zod) */}
      <form
        noValidate
        onSubmit={handleSubmit(handleCreate)}
        className="bg-white border border-cream-200 rounded-3xl p-5 sm:p-6 shadow-soft flex flex-col sm:flex-row sm:items-start gap-3"
      >
        <div className="flex-1">
          <FormInput
            id="new-character-category"
            label="Nueva categoría"
            placeholder="Ej. San Valentín, Halloween, Deportes, Arte Clásico..."
            error={errors.name?.message}
            disabled={isSaving}
            {...register("name")}
          />
        </div>
        <button
          type="submit"
          disabled={isSaving}
          className="sm:mt-6 px-5 py-2.5 rounded-full bg-[#174B3D] hover:bg-[#123B30] text-white text-xs font-semibold shadow-soft inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
        >
          <FolderPlus className="w-4 h-4 text-[#f0d59c]" />
          <span>Agregar categoría</span>
        </button>
      </form>

      {/* Listado ordenado de categorías */}
      <div className="bg-white border border-cream-200 rounded-3xl shadow-soft divide-y divide-cream-200 overflow-hidden">
        {categories.map((cat, idx) => {
          const count = charCountByCategory.get(cat.toLowerCase()) || 0;
          const isEditing = editingIndex === idx;

          return (
            <div
              key={`${cat}-${idx}`}
              className="p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-cream-50/50 transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded-md bg-cream-100 text-stone-600 border border-cream-200 shrink-0">
                  #{idx + 1}
                </span>

                <div className="w-8 h-8 rounded-xl bg-[#174B3D]/10 text-[#174B3D] flex items-center justify-center shrink-0">
                  <Tag className="w-4 h-4" />
                </div>

                {isEditing ? (
                  <div className="flex-1 max-w-md space-y-1">
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={editingValue}
                        onChange={(e) => {
                          setEditingValue(e.target.value);
                          if (editingError) setEditingError(null);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            void commitRename(idx);
                          } else if (e.key === "Escape") {
                            cancelRename();
                          }
                        }}
                        autoFocus
                        maxLength={40}
                        className="w-full px-3 py-1.5 rounded-xl bg-cream-50 border border-[#174B3D] text-xs font-semibold text-stone-900 focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={() => void commitRename(idx)}
                        aria-label="Guardar nombre"
                        className="p-1.5 rounded-full bg-[#174B3D] hover:bg-[#123B30] text-white cursor-pointer disabled:opacity-50"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={cancelRename}
                        aria-label="Cancelar edición"
                        className="p-1.5 rounded-full bg-cream-100 hover:bg-cream-200 text-stone-600 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    {editingError && (
                      <p className="text-[11px] font-medium text-rose-600">
                        {editingError}
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="min-w-0 flex items-center gap-2.5 flex-wrap">
                    <span className="font-serif text-base font-bold text-stone-900 truncate">
                      {cat}
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                        count > 0
                          ? "bg-sage-100 text-sage-800"
                          : "bg-stone-100 text-stone-500"
                      }`}
                    >
                      {count} {count === 1 ? "personaje" : "personajes"}
                    </span>
                  </div>
                )}
              </div>

              {!isEditing && (
                <div className="flex items-center gap-1.5 self-end sm:self-auto shrink-0">
                  <div className="inline-flex items-center rounded-full border border-cream-200 bg-cream-50 p-0.5">
                    <button
                      type="button"
                      disabled={idx === 0 || isSaving}
                      onClick={() => void handleMove(idx, "up")}
                      title="Subir una posición"
                      aria-label={`Subir ${cat}`}
                      className="p-1.5 rounded-full text-stone-600 hover:bg-white hover:text-[#174B3D] disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === categories.length - 1 || isSaving}
                      onClick={() => void handleMove(idx, "down")}
                      title="Bajar una posición"
                      aria-label={`Bajar ${cat}`}
                      className="p-1.5 rounded-full text-stone-600 hover:bg-white hover:text-[#174B3D] disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => startRename(idx, cat)}
                    className="px-3 py-1.5 rounded-full bg-stone-900 hover:bg-stone-800 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    <Pencil className="w-3 h-3" />
                    <span>Renombrar</span>
                  </button>

                  <button
                    type="button"
                    disabled={isSaving || categories.length <= 1}
                    onClick={() => openDeleteModal(cat)}
                    title="Eliminar categoría"
                    aria-label={`Eliminar ${cat}`}
                    className="p-1.5 rounded-full text-rose-600 hover:bg-rose-50 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Modal de confirmación de eliminación con reasignación segura */}
      <ConfirmModal
        open={Boolean(deleteTarget)}
        onOpenChange={(isOpen) => {
          if (!isOpen) setDeleteTarget(null);
        }}
        title={`Eliminar categoría "${deleteTarget?.name || ""}"`}
        description={
          <div className="space-y-3">
            <p>
              {deleteTarget && deleteTarget.count > 0
                ? `Esta categoría tiene ${deleteTarget.count} ${
                    deleteTarget.count === 1
                      ? "personaje asignado"
                      : "personajes asignados"
                  }. Selecciona a qué categoría moverlos antes de eliminarla.`
                : "Esta categoría no tiene personajes asignados y se eliminará del catálogo."}
            </p>
            {deleteTarget &&
              deleteTarget.count > 0 &&
              remainingForDelete.length > 0 && (
                <div className="space-y-1.5 text-left">
                  <label
                    htmlFor="reassign-category-select"
                    className="text-xs font-semibold text-stone-700 block"
                  >
                    Mover personajes a:
                  </label>
                  <select
                    id="reassign-category-select"
                    value={reassignTo}
                    onChange={(e) => setReassignTo(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-cream-50 border border-cream-200 text-xs font-semibold text-stone-800 focus:outline-none focus:border-[#174B3D]"
                  >
                    {remainingForDelete.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              )}
          </div>
        }
        confirmLabel="Eliminar categoría"
        variant="destructive"
        isLoading={isSaving}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
