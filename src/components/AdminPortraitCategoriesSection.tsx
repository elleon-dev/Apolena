"use client";

import React, { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  ArrowDown,
  ArrowUp,
  Check,
  Eye,
  EyeOff,
  FolderPlus,
  Image as ImageIcon,
  Layers,
  LayoutGrid,
  Loader2,
  Pencil,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { compressUploadedPhotoForStudio } from "@/lib/studio-photo-cache";
import { FormInput } from "@/components/ui/FormFields";
import { ConfirmModal } from "@/components/ConfirmModal";

export interface PortraitCategoryItem {
  id: string;
  parent_id?: string | null;
  name: string;
  description: string | null;
  image_url: string | null;
  image_position: string;
  show_on_home: boolean;
  position: number;
  is_active: boolean;
}

interface AdminPortraitCategoriesSectionProps {
  categories: PortraitCategoryItem[];
  onCategoriesChange: (next: PortraitCategoryItem[]) => void;
  showToast: (type: "success" | "error", text: string) => void;
}

const createCategorySchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Ingresa un nombre de al menos 2 caracteres.")
    .max(40, "El nombre no puede superar 40 caracteres."),
  description: z.string().trim().max(140).optional(),
});

const createSubcategorySchema = z.object({
  parent_id: z.string().trim().min(1, "Selecciona una categoría padre."),
  name: z
    .string()
    .trim()
    .min(2, "Ingresa un nombre de al menos 2 caracteres.")
    .max(45, "El nombre no puede superar 45 caracteres."),
});

type CreateCategoryValues = z.infer<typeof createCategorySchema>;
type CreateSubcategoryValues = z.infer<typeof createSubcategorySchema>;

export function AdminPortraitCategoriesSection({
  categories,
  onCategoriesChange,
  showToast,
}: AdminPortraitCategoriesSectionProps) {
  const [activeSubTab, setActiveSubTab] = useState<"parents" | "subcategories">(
    "parents",
  );
  const [selectedParentFilter, setSelectedParentFilter] =
    useState<string>("all");
  const [isBusy, setIsBusy] = useState(false);

  // Editor de categoría principal
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState("");
  const [draftDesc, setDraftDesc] = useState("");
  const [draftImageUrl, setDraftImageUrl] = useState<string | null>(null);
  const [draftImagePos, setDraftImagePos] = useState("object-top");
  const [draftShowOnHome, setDraftShowOnHome] = useState(true);

  // Editor inline de subcategoría
  const [editingSubId, setEditingSubId] = useState<string | null>(null);
  const [draftSubName, setDraftSubName] = useState("");
  const [draftSubParentId, setDraftSubParentId] = useState("");

  const [deleteTarget, setDeleteTarget] = useState<PortraitCategoryItem | null>(
    null,
  );
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const parentCategories = categories.filter((c) => !c.parent_id);
  const allSubcategories = categories.filter((c) => Boolean(c.parent_id));
  const parentNameMap = new Map(parentCategories.map((p) => [p.id, p.name]));

  const subCountByParent = allSubcategories.reduce<Record<string, number>>(
    (acc, sub) => {
      if (sub.parent_id) {
        acc[sub.parent_id] = (acc[sub.parent_id] || 0) + 1;
      }
      return acc;
    },
    {},
  );

  const {
    register: registerParent,
    handleSubmit: handleParentSubmit,
    reset: resetParent,
    formState: { errors: parentErrors },
  } = useForm<CreateCategoryValues>({
    resolver: zodResolver(createCategorySchema),
    defaultValues: { name: "", description: "" },
  });

  const {
    register: registerSub,
    handleSubmit: handleSubSubmit,
    reset: resetSub,
    setValue: setSubValue,
    formState: { errors: subErrors },
  } = useForm<CreateSubcategoryValues>({
    resolver: zodResolver(createSubcategorySchema),
    defaultValues: { parent_id: "", name: "" },
  });

  useEffect(() => {
    if (categories.length > 0) return;
    fetch("/api/admin/portrait-categories", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (Array.isArray(data?.categories)) {
          onCategoriesChange(data.categories);
        }
      })
      .catch(() => {});
  }, [categories.length, onCategoriesChange]);

  const openParentEditor = (cat: PortraitCategoryItem) => {
    if (expandedId === cat.id) {
      setExpandedId(null);
      return;
    }
    setExpandedId(cat.id);
    setDraftName(cat.name);
    setDraftDesc(cat.description || "");
    setDraftImageUrl(cat.image_url || null);
    setDraftImagePos(cat.image_position || "object-top");
    setDraftShowOnHome(cat.show_on_home !== false);
  };

  const handleUploadPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const dataUrl = await compressUploadedPhotoForStudio(file, 640, 0.88);
      setDraftImageUrl(dataUrl);
    } catch {
      showToast("error", "No se pudo procesar la foto circular.");
    }
  };

  const handleCreateParent = async (values: CreateCategoryValues) => {
    setIsBusy(true);
    try {
      const res = await fetch("/api/admin/portrait-categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          parent_id: null,
          name: values.name,
          description: values.description || null,
          show_on_home: true,
          is_active: true,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "No se pudo crear la categoría.");
      }
      if (Array.isArray(json.categories)) {
        onCategoriesChange(json.categories);
      }
      resetParent();
      showToast("success", `Categoría "${values.name}" creada.`);
    } catch (err: any) {
      showToast("error", err?.message || "Error al crear la categoría.");
    } finally {
      setIsBusy(false);
    }
  };

  const handleCreateSubcategory = async (values: CreateSubcategoryValues) => {
    setIsBusy(true);
    try {
      const res = await fetch("/api/admin/portrait-categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          parent_id: values.parent_id,
          name: values.name,
          show_on_home: false,
          is_active: true,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "No se pudo crear la subcategoría.");
      }
      if (Array.isArray(json.categories)) {
        onCategoriesChange(json.categories);
      }
      resetSub({ parent_id: values.parent_id, name: "" });
      showToast("success", `Subcategoría "${values.name}" creada.`);
    } catch (err: any) {
      showToast("error", err?.message || "Error al crear la subcategoría.");
    } finally {
      setIsBusy(false);
    }
  };

  const handleSaveParentEdit = async (cat: PortraitCategoryItem) => {
    const cleanName = draftName.trim();
    if (cleanName.length < 2) {
      showToast("error", "El nombre debe tener al menos 2 caracteres.");
      return;
    }
    setIsBusy(true);
    try {
      const res = await fetch("/api/admin/portrait-categories", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: cat.id,
          parent_id: null,
          name: cleanName,
          description: draftDesc.trim() || null,
          image_url: draftImageUrl,
          image_position: draftImagePos,
          show_on_home: draftShowOnHome,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "No se pudo actualizar la categoría.");
      }
      if (Array.isArray(json.categories)) {
        onCategoriesChange(json.categories);
      }
      setExpandedId(null);
      showToast("success", `Categoría "${cleanName}" actualizada.`);
    } catch (err: any) {
      showToast("error", err?.message || "Error al guardar la categoría.");
    } finally {
      setIsBusy(false);
    }
  };

  const handleSaveSubEdit = async (sub: PortraitCategoryItem) => {
    const cleanName = draftSubName.trim();
    if (cleanName.length < 2 || !draftSubParentId) {
      showToast("error", "Completa el nombre y la categoría padre.");
      return;
    }
    setIsBusy(true);
    try {
      const res = await fetch("/api/admin/portrait-categories", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: sub.id,
          parent_id: draftSubParentId,
          name: cleanName,
          show_on_home: false,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "No se pudo actualizar la subcategoría.");
      }
      if (Array.isArray(json.categories)) {
        onCategoriesChange(json.categories);
      }
      setEditingSubId(null);
      showToast("success", `Subcategoría "${cleanName}" actualizada.`);
    } catch (err: any) {
      showToast("error", err?.message || "Error al guardar la subcategoría.");
    } finally {
      setIsBusy(false);
    }
  };

  const handleMoveItems = async (
    list: PortraitCategoryItem[],
    idx: number,
    dir: "up" | "down",
  ) => {
    const target = dir === "up" ? idx - 1 : idx + 1;
    if (target < 0 || target >= list.length) return;
    const nextList = [...list];
    const [moved] = nextList.splice(idx, 1);
    nextList.splice(target, 0, moved);

    setIsBusy(true);
    try {
      const res = await fetch("/api/admin/portrait-categories", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderedIds: nextList.map((c) => c.id) }),
      });
      const json = await res.json();
      if (res.ok && Array.isArray(json.categories)) {
        onCategoriesChange(json.categories);
        showToast("success", `Orden actualizado ("${moved.name}").`);
      }
    } catch {
      showToast("error", "No se pudo guardar el orden.");
    } finally {
      setIsBusy(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const isParent = !deleteTarget.parent_id;
    if (isParent && parentCategories.length <= 1) {
      showToast("error", "Debe existir al menos una categoría principal.");
      setDeleteTarget(null);
      return;
    }
    const target = deleteTarget;
    setDeleteTarget(null);
    setIsBusy(true);
    try {
      const res = await fetch(
        `/api/admin/portrait-categories?id=${encodeURIComponent(target.id)}`,
        { method: "DELETE" },
      );
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "No se pudo eliminar.");
      }
      if (Array.isArray(json.categories)) {
        onCategoriesChange(json.categories);
      }
      showToast(
        "success",
        `${isParent ? "Categoría" : "Subcategoría"} "${target.name}" eliminada.`,
      );
    } catch (err: any) {
      showToast("error", err?.message || "Error al eliminar.");
    } finally {
      setIsBusy(false);
    }
  };

  const filteredSubcategories =
    selectedParentFilter === "all"
      ? allSubcategories
      : allSubcategories.filter((s) => s.parent_id === selectedParentFilter);

  return (
    <div className="space-y-5">
      {/* Selector de pestañas: Categorías Principales | Subcategorías */}
      <div className="bg-white border border-cream-200 rounded-2xl p-2 inline-flex flex-wrap items-center gap-1.5 shadow-2xs">
        <button
          type="button"
          onClick={() => setActiveSubTab("parents")}
          className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 transition-all cursor-pointer ${
            activeSubTab === "parents"
              ? "bg-[#111816] text-white shadow-xs"
              : "text-stone-600 hover:bg-[#F6F8F7]"
          }`}
        >
          <LayoutGrid className="w-3.5 h-3.5 text-[#D99B26]" />
          <span>Categorías ({parentCategories.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab("subcategories")}
          className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 transition-all cursor-pointer ${
            activeSubTab === "subcategories"
              ? "bg-[#111816] text-white shadow-xs"
              : "text-stone-600 hover:bg-[#F6F8F7]"
          }`}
        >
          <Layers className="w-3.5 h-3.5 text-[#D99B26]" />
          <span>Subcategorías ({allSubcategories.length})</span>
        </button>
      </div>

      {activeSubTab === "parents" ? (
        <div className="space-y-4">
          {/* Alta de nueva categoría principal */}
          <form
            noValidate
            onSubmit={handleParentSubmit(handleCreateParent)}
            className="bg-white border border-cream-200 rounded-3xl p-5 shadow-soft flex flex-col sm:flex-row sm:items-start gap-3"
          >
            <div className="flex-1">
              <FormInput
                id="new-portrait-category-name"
                label="Nueva categoría principal"
                placeholder="Ej. Familia y mascota, Cachorros, Aves..."
                error={parentErrors.name?.message}
                disabled={isBusy}
                {...registerParent("name")}
              />
            </div>
            <button
              type="submit"
              disabled={isBusy}
              className="sm:mt-6 px-5 py-2.5 rounded-full bg-primary hover:bg-primary-600 text-white text-xs font-semibold shadow-soft inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
            >
              <FolderPlus className="w-4 h-4 text-[#F5C451]" />
              <span>Agregar categoría</span>
            </button>
          </form>

          {/* Lista de categorías principales */}
          <div className="bg-white border border-cream-200 rounded-3xl shadow-soft divide-y divide-cream-200 overflow-hidden">
            {parentCategories.map((cat, idx) => {
              const isExpanded = expandedId === cat.id;
              const subCount = subCountByParent[cat.id] || 0;
              return (
                <div key={cat.id} className="p-4 sm:px-5 space-y-3">
                  <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="relative w-12 h-12 rounded-full overflow-hidden border-2 border-[#E6ECE9] bg-[#F6F8F7] shrink-0">
                        {cat.image_url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={cat.image_url}
                            alt={cat.name}
                            className={`w-full h-full object-cover ${cat.image_position || "object-top"}`}
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-stone-400">
                            <ImageIcon className="w-4 h-4" />
                          </div>
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-serif text-sm font-bold text-[#111816]">
                            {cat.name}
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-[#F6F8F7] border border-[#E6ECE9] text-[10px] font-mono text-stone-500">
                            {cat.id}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              cat.show_on_home
                                ? "bg-[#EEF6F3] text-primary"
                                : "bg-stone-100 text-stone-500"
                            }`}
                          >
                            {cat.show_on_home ? (
                              <>
                                <Eye className="w-2.5 h-2.5" />
                                <span>Visible en Home</span>
                              </>
                            ) : (
                              <>
                                <EyeOff className="w-2.5 h-2.5" />
                                <span>Oculta en Home</span>
                              </>
                            )}
                          </span>
                          {subCount > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedParentFilter(cat.id);
                                setSubValue("parent_id", cat.id);
                                setActiveSubTab("subcategories");
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FFFBEB] hover:bg-[#FEF3C7] border border-[#D99B26]/35 text-[10px] font-bold text-[#B87D14] cursor-pointer transition-colors"
                            >
                              <Layers className="w-2.5 h-2.5" />
                              <span>
                                {subCount}{" "}
                                {subCount === 1
                                  ? "subcategoría"
                                  : "subcategorías"}
                              </span>
                            </button>
                          )}
                        </div>
                        {cat.description && (
                          <p className="text-[11px] text-stone-500 truncate mt-0.5">
                            {cat.description}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <div className="inline-flex items-center rounded-full border border-cream-200 bg-cream-50 p-0.5">
                        <button
                          type="button"
                          disabled={idx === 0 || isBusy}
                          onClick={() =>
                            handleMoveItems(parentCategories, idx, "up")
                          }
                          aria-label={`Subir ${cat.name}`}
                          className="p-1 rounded-full text-stone-600 hover:bg-white hover:text-primary disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={
                            idx === parentCategories.length - 1 || isBusy
                          }
                          onClick={() =>
                            handleMoveItems(parentCategories, idx, "down")
                          }
                          aria-label={`Bajar ${cat.name}`}
                          className="p-1 rounded-full text-stone-600 hover:bg-white hover:text-primary disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => openParentEditor(cat)}
                        className={`px-3 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                          isExpanded
                            ? "bg-[#111816] text-white"
                            : "bg-[#F6F8F7] hover:bg-[#EDF2F0] text-[#111816] border border-[#E6ECE9]"
                        }`}
                      >
                        <Pencil className="w-3 h-3" />
                        <span>{isExpanded ? "Cerrar" : "Editar / Foto"}</span>
                      </button>

                      <button
                        type="button"
                        disabled={isBusy || parentCategories.length <= 1}
                        onClick={() => setDeleteTarget(cat)}
                        aria-label={`Eliminar ${cat.name}`}
                        className="p-1.5 rounded-full text-rose-600 hover:bg-rose-50 disabled:opacity-35 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="pt-3 border-t border-cream-200 grid grid-cols-1 md:grid-cols-12 gap-4 items-start bg-[#F6F8F7] rounded-2xl p-4">
                      <div className="md:col-span-4 flex flex-col items-center gap-2.5">
                        <div className="relative w-24 h-24 rounded-full overflow-hidden border-2 border-primary bg-white shadow-xs">
                          {draftImageUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={draftImageUrl}
                              alt={draftName}
                              className={`w-full h-full object-cover ${draftImagePos}`}
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-stone-400">
                              <ImageIcon className="w-6 h-6" />
                            </div>
                          )}
                        </div>
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept="image/*"
                          onChange={handleUploadPhoto}
                          className="hidden"
                        />
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="px-3.5 py-1.5 rounded-full bg-white hover:bg-[#EEF6F3] border border-[#E6ECE9] text-xs font-semibold text-[#111816] inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Upload className="w-3.5 h-3.5 text-primary" />
                          <span>Cambiar foto circular</span>
                        </button>
                        <select
                          value={draftImagePos}
                          onChange={(e) => setDraftImagePos(e.target.value)}
                          className="px-3 py-1.5 rounded-full bg-white border border-[#E6ECE9] text-[11px] font-semibold text-stone-700"
                        >
                          <option value="object-top">Encuadre: Arriba</option>
                          <option value="object-center">
                            Encuadre: Centro
                          </option>
                          <option value="object-bottom">Encuadre: Abajo</option>
                        </select>
                      </div>

                      <div className="md:col-span-8 space-y-3">
                        <div className="space-y-1">
                          <label className="text-xs font-semibold text-[#111816] block">
                            Nombre visible
                          </label>
                          <input
                            type="text"
                            value={draftName}
                            onChange={(e) => setDraftName(e.target.value)}
                            className="w-full px-3.5 py-2 rounded-xl bg-white border border-[#E6ECE9] text-xs font-semibold text-[#111816] focus:outline-none focus:border-primary"
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="text-xs font-semibold text-[#111816] block">
                            Descripción corta (opcional)
                          </label>
                          <input
                            type="text"
                            value={draftDesc}
                            onChange={(e) => setDraftDesc(e.target.value)}
                            placeholder="Ej. Retratos personalizados de perros de todas las razas"
                            className="w-full px-3.5 py-2 rounded-xl bg-white border border-[#E6ECE9] text-xs text-stone-700 focus:outline-none focus:border-primary"
                          />
                        </div>

                        <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#111816] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={draftShowOnHome}
                            onChange={(e) =>
                              setDraftShowOnHome(e.target.checked)
                            }
                            className="rounded border-stone-300 text-primary"
                          />
                          <span>
                            Mostrar en &ldquo;Elegir por categoría&rdquo; en la
                            Home Page
                          </span>
                        </label>

                        <div className="flex items-center justify-end gap-2 pt-2">
                          <button
                            type="button"
                            onClick={() => setExpandedId(null)}
                            className="px-4 py-2 rounded-full bg-white border border-[#E6ECE9] text-xs font-semibold text-stone-700 hover:bg-stone-100 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                            <span>Cancelar</span>
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleSaveParentEdit(cat)}
                            className="px-5 py-2 rounded-full bg-primary hover:bg-primary-600 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                          >
                            {isBusy ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Check className="w-3.5 h-3.5 text-[#F5C451]" />
                            )}
                            <span>Guardar categoría</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        /* PESTAÑA DEDICADA: SUBCATEGORÍAS (GESTOR COMPLETO) */
        <div className="space-y-4">
          {/* Alta de nueva subcategoría */}
          <form
            noValidate
            onSubmit={handleSubSubmit(handleCreateSubcategory)}
            className="bg-white border border-cream-200 rounded-3xl p-5 shadow-soft grid grid-cols-1 sm:grid-cols-12 gap-3 items-start"
          >
            <div className="sm:col-span-4 space-y-1">
              <label
                htmlFor="new-sub-parent"
                className="text-xs font-semibold text-[#111816] block"
              >
                Categoría padre
              </label>
              <select
                id="new-sub-parent"
                disabled={isBusy}
                {...registerSub("parent_id")}
                className="w-full px-3.5 py-2.5 rounded-xl bg-cream-50 border border-cream-200 text-xs font-semibold text-[#111816] focus:outline-none focus:border-primary"
              >
                <option value="">Selecciona una categoría...</option>
                {parentCategories.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              {subErrors.parent_id?.message && (
                <p className="text-[11px] font-medium text-rose-600">
                  {subErrors.parent_id.message}
                </p>
              )}
            </div>

            <div className="sm:col-span-5">
              <FormInput
                id="new-sub-name"
                label="Nombre de la subcategoría"
                placeholder="Ej. Mujer y perro, Varios gatos, Mascotas mixtas..."
                error={subErrors.name?.message}
                disabled={isBusy}
                {...registerSub("name")}
              />
            </div>

            <div className="sm:col-span-3 sm:pt-6">
              <button
                type="submit"
                disabled={isBusy}
                className="w-full px-4 py-2.5 rounded-full bg-primary hover:bg-primary-600 text-white text-xs font-semibold shadow-soft inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <FolderPlus className="w-4 h-4 text-[#F5C451]" />
                <span>Agregar subcategoría</span>
              </button>
            </div>
          </form>

          {/* Filtro por categoría padre */}
          <div className="flex flex-wrap items-center gap-1.5 px-1">
            <button
              type="button"
              onClick={() => setSelectedParentFilter("all")}
              className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-colors cursor-pointer ${
                selectedParentFilter === "all"
                  ? "bg-[#111816] text-white border-[#111816]"
                  : "bg-white text-stone-700 border-cream-200 hover:border-stone-400"
              }`}
            >
              Todas ({allSubcategories.length})
            </button>
            {parentCategories.map((p) => {
              const count = subCountByParent[p.id] || 0;
              if (count === 0) return null;
              const isSelected = selectedParentFilter === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelectedParentFilter(p.id)}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-colors cursor-pointer ${
                    isSelected
                      ? "bg-primary text-white border-primary"
                      : "bg-white text-stone-700 border-cream-200 hover:border-primary/50"
                  }`}
                >
                  {p.name} ({count})
                </button>
              );
            })}
          </div>

          {/* Lista estructurada de Subcategorías */}
          <div className="bg-white border border-cream-200 rounded-3xl shadow-soft divide-y divide-cream-200 overflow-hidden">
            {filteredSubcategories.length === 0 ? (
              <div className="p-8 text-center text-xs text-stone-500">
                Aún no hay subcategorías en esta categoría. Crea una arriba.
              </div>
            ) : (
              filteredSubcategories.map((sub, idx) => {
                const isEditing = editingSubId === sub.id;
                const parentLabel =
                  (sub.parent_id && parentNameMap.get(sub.parent_id)) ||
                  sub.parent_id ||
                  "—";
                return (
                  <div
                    key={sub.id}
                    className="p-4 sm:px-5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3"
                  >
                    {isEditing ? (
                      <div className="flex-1 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
                        <select
                          value={draftSubParentId}
                          onChange={(e) => setDraftSubParentId(e.target.value)}
                          className="sm:col-span-4 px-3 py-1.5 rounded-xl bg-[#F6F8F7] border border-[#E6ECE9] text-xs font-semibold text-[#111816]"
                        >
                          {parentCategories.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          value={draftSubName}
                          onChange={(e) => setDraftSubName(e.target.value)}
                          className="sm:col-span-5 px-3 py-1.5 rounded-xl bg-white border border-primary text-xs font-semibold text-[#111816] focus:outline-none"
                        />
                        <div className="sm:col-span-3 flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setEditingSubId(null)}
                            className="px-3 py-1.5 rounded-full bg-stone-100 text-stone-700 text-xs font-semibold cursor-pointer"
                          >
                            Cancelar
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleSaveSubEdit(sub)}
                            className="px-3.5 py-1.5 rounded-full bg-primary text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                          >
                            Guardar
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="min-w-0 flex flex-wrap items-center gap-2">
                          <span className="font-serif text-sm font-bold text-[#111816]">
                            {sub.name}
                          </span>
                          <span className="px-2.5 py-0.5 rounded-full bg-[#EEF6F3] text-primary text-[10.5px] font-bold">
                            {parentLabel}
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-[#F6F8F7] border border-[#E6ECE9] text-[10px] font-mono text-stone-500">
                            {sub.id}
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <div className="inline-flex items-center rounded-full border border-cream-200 bg-cream-50 p-0.5">
                            <button
                              type="button"
                              disabled={idx === 0 || isBusy}
                              onClick={() =>
                                handleMoveItems(
                                  filteredSubcategories,
                                  idx,
                                  "up",
                                )
                              }
                              aria-label={`Subir ${sub.name}`}
                              className="p-1 rounded-full text-stone-600 hover:bg-white hover:text-primary disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={
                                idx === filteredSubcategories.length - 1 ||
                                isBusy
                              }
                              onClick={() =>
                                handleMoveItems(
                                  filteredSubcategories,
                                  idx,
                                  "down",
                                )
                              }
                              aria-label={`Bajar ${sub.name}`}
                              className="p-1 rounded-full text-stone-600 hover:bg-white hover:text-primary disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              setEditingSubId(sub.id);
                              setDraftSubName(sub.name);
                              setDraftSubParentId(sub.parent_id || "");
                            }}
                            className="px-3 py-1.5 rounded-full bg-[#F6F8F7] hover:bg-[#EDF2F0] text-[#111816] border border-[#E6ECE9] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" />
                            <span>Editar</span>
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setDeleteTarget(sub)}
                            aria-label={`Eliminar ${sub.name}`}
                            className="p-1.5 rounded-full text-rose-600 hover:bg-rose-50 disabled:opacity-35 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title={
          deleteTarget?.parent_id
            ? "Eliminar subcategoría"
            : "Eliminar categoría principal"
        }
        description={
          deleteTarget
            ? deleteTarget.parent_id
              ? `¿Seguro que deseas eliminar la subcategoría "${deleteTarget.name}"? Los diseños existentes no se borrarán.`
              : `¿Seguro que deseas eliminar la categoría "${deleteTarget.name}" y sus subcategorías vinculadas? Los diseños existentes no se borrarán.`
            : ""
        }
        confirmLabel="Eliminar"
        variant="destructive"
        isLoading={isBusy}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
