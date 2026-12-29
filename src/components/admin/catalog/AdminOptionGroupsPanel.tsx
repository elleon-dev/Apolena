"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useForm, useFieldArray } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Layers, Loader2, PackagePlus, Plus, Trash2 } from "lucide-react";
import type { ProductOptionGroupRecord, ProductRecord } from "@/lib/db-service";
import {
  listAllProductFamilies,
  type ProductFamilyMeta,
} from "@/lib/product-registry";
import { FormInput, FormSelect } from "@/components/ui/FormFields";

const optionValueSchema = z.object({
  id: z.string().optional(),
  label: z.string().trim().min(1, "Ingresa el nombre de la variante"),
  price_modifier_pen: z
    .string()
    .refine(
      (v) => v.trim() === "" || (!Number.isNaN(Number(v)) && Number(v) >= 0),
      "El recargo debe ser un número mayor o igual a 0",
    ),
  color_hex: z.string().optional(),
  sku_code: z.string().optional(),
});

const optionGroupFormSchema = z.object({
  name: z.string().trim().min(2, "Ingresa el nombre del grupo (ej. Talla)"),
  product_category: z.string().trim().min(2, "Selecciona una familia"),
  selection_type: z.enum(["single", "multiple"]),
  ui_style: z.enum(["pills", "swatches", "cards", "select"]),
  is_required: z.boolean(),
  values: z
    .array(optionValueSchema)
    .min(1, "Agrega al menos 1 opción dentro del grupo"),
});

type OptionGroupFormValues = z.infer<typeof optionGroupFormSchema>;

interface AdminOptionGroupsPanelProps {
  products: ProductRecord[];
  /** Cuando se abre desde un ítem lateral de familia específica (ej. "drinkware"), enfoca el panel en esa familia */
  lockedFamily?: string;
  showToast: (type: "success" | "error", msg: string) => void;
}

const NON_WALL_ART_FAMILIES: ProductFamilyMeta[] = listAllProductFamilies().filter(
  (f) => !f.sharesCanvasComponents,
);

/**
 * Panel administrativo de Grupos de Variantes aislados por familia de producto
 * (`drinkware` = tazas, `home_decor` = almohadas, `apparel` = polos, `accessories`, `digital`).
 * Completamente desacoplado de las tablas 300 DPI de la familia Cuadros (`wall_art`).
 */
export function AdminOptionGroupsPanel({
  products,
  lockedFamily,
  showToast,
}: AdminOptionGroupsPanelProps) {
  const [optionGroups, setOptionGroups] = useState<ProductOptionGroupRecord[]>(
    [],
  );
  const [selectedFamily, setSelectedFamily] = useState<string>(
    lockedFamily || "drinkware",
  );
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [deletingGroupId, setDeletingGroupId] = useState<string | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  const {
    register,
    control,
    handleSubmit,
    reset,
    setValue,
    formState: { errors },
  } = useForm<OptionGroupFormValues>({
    resolver: zodResolver(optionGroupFormSchema),
    defaultValues: {
      name: "",
      product_category: "drinkware",
      selection_type: "single",
      ui_style: "pills",
      is_required: true,
      values: [{ label: "", price_modifier_pen: "0", color_hex: "", sku_code: "" }],
    },
  });

  const { fields, append, remove } = useFieldArray({
    control,
    name: "values",
  });

  useEffect(() => {
    setIsLoading(true);
    fetch("/api/admin/option-groups", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (Array.isArray(data?.optionGroups)) {
          setOptionGroups(data.optionGroups);
        }
      })
      .catch(() => {})
      .finally(() => setIsLoading(false));
  }, []);

  useEffect(() => {
    if (lockedFamily) {
      setSelectedFamily(lockedFamily);
    }
  }, [lockedFamily]);

  useEffect(() => {
    setValue("product_category", selectedFamily);
  }, [selectedFamily, setValue]);

  const activeFamilyMeta = useMemo(
    () =>
      NON_WALL_ART_FAMILIES.find((f) => f.id === selectedFamily) ||
      NON_WALL_ART_FAMILIES[0],
    [selectedFamily],
  );

  const familyGroups = useMemo(
    () => optionGroups.filter((g) => g.product_category === selectedFamily),
    [optionGroups, selectedFamily],
  );

  const familyProducts = useMemo(
    () => products.filter((p) => p.category === selectedFamily),
    [products, selectedFamily],
  );

  const onSubmit = async (values: OptionGroupFormValues) => {
    setIsSaving(true);
    try {
      const res = await fetch("/api/admin/option-groups", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: values.name,
          product_category: values.product_category,
          selection_type: values.selection_type,
          ui_style: values.ui_style,
          is_required: values.is_required,
          values: values.values.map((v) => ({
            id: v.id || undefined,
            label: v.label,
            price_modifier_pen: Number(v.price_modifier_pen) || 0,
            color_hex: v.color_hex?.trim() || null,
            sku_code: v.sku_code?.trim() || null,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "No se pudo guardar el grupo.");
      }
      if (Array.isArray(data.optionGroups)) {
        setOptionGroups(data.optionGroups);
      }
      showToast(
        "success",
        `Grupo "${values.name}" guardado para ${activeFamilyMeta?.label || values.product_category}.`,
      );
      reset({
        name: "",
        product_category: selectedFamily,
        selection_type: "single",
        ui_style: "pills",
        is_required: true,
        values: [{ label: "", price_modifier_pen: "0", color_hex: "", sku_code: "" }],
      });
    } catch (err: any) {
      showToast("error", err?.message || "Error al guardar grupo de variantes.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmDelete = async (groupId: string) => {
    setDeletingGroupId(groupId);
    try {
      const res = await fetch(
        `/api/admin/option-groups?id=${encodeURIComponent(groupId)}`,
        { method: "DELETE" },
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "No se pudo eliminar el grupo.");
      }
      if (Array.isArray(data.optionGroups)) {
        setOptionGroups(data.optionGroups);
      }
      showToast("success", "Grupo de variantes eliminado.");
    } catch (err: any) {
      showToast("error", err?.message || "Error al eliminar el grupo.");
    } finally {
      setDeletingGroupId(null);
      setPendingDeleteId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Banner explicativo de aislamiento por familia */}
      <div className="bg-white border border-cream-200 rounded-3xl p-5 sm:p-6 shadow-soft space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#174B3D]">
              <Layers className="w-3.5 h-3.5" />
              <span>Arquitectura Multi-Categoría · Variantes Aisladas</span>
            </span>
            <h3 className="font-serif text-xl font-semibold text-stone-900 mt-1">
              Grupos de Variantes para Futuras Categorías
            </h3>
            <p className="text-xs text-stone-500 mt-0.5 max-w-3xl">
              Solo los cuadros (<code className="text-stone-700">wall_art</code>) comparten
              medidas 300 DPI y marcos. Cada categoría nueva (tazas, almohadas, polos,
              accesorios) tiene sus propios grupos de opciones independientes en{" "}
              <code className="text-stone-700">product_option_groups</code>.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-semibold shrink-0">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
            Cotizador y Órdenes listos
          </span>
        </div>

        {/* Selector de familia no-cuadro (oculto si el panel está enfocado desde un ítem lateral dedicado) */}
        {!lockedFamily && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {NON_WALL_ART_FAMILIES.map((fam) => {
              const count = optionGroups.filter(
                (g) => g.product_category === fam.id,
              ).length;
              const isSelected = selectedFamily === fam.id;
              return (
                <button
                  key={fam.id}
                  type="button"
                  onClick={() => setSelectedFamily(fam.id)}
                  className={`px-3.5 py-2 rounded-full text-xs font-bold transition-all cursor-pointer inline-flex items-center gap-1.5 border ${
                    isSelected
                      ? "bg-[#174B3D] text-white border-[#174B3D]"
                      : "bg-cream-50 text-stone-700 border-cream-200 hover:bg-cream-100"
                  }`}
                >
                  <span>{fam.label}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] ${
                      isSelected
                        ? "bg-white/20 text-white"
                        : "bg-white text-stone-500"
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {activeFamilyMeta && (
          <div className="p-4 rounded-2xl bg-cream-50 border border-cream-200/80 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
            <div className="space-y-1">
              <p className="font-semibold text-stone-900">
                {activeFamilyMeta.label}{" "}
                <span className="font-mono text-[11px] font-normal text-stone-500">
                  ({activeFamilyMeta.id} · {activeFamilyMeta.defaultVariantSchema} ·{" "}
                  {activeFamilyMeta.defaultFulfillmentType})
                </span>
              </p>
              <p className="text-stone-600">{activeFamilyMeta.description}</p>
            </div>
            <div className="flex flex-wrap gap-1.5 shrink-0">
              <span className="px-2.5 py-1 rounded-full bg-white border border-cream-200 text-stone-700 font-semibold">
                Productos registrados: {familyProducts.length}
              </span>
              <span className="px-2.5 py-1 rounded-full bg-white border border-cream-200 text-stone-700 font-semibold">
                {activeFamilyMeta.requiresShippingAddress
                  ? "Con envío físico"
                  : "Digital (Envío S/ 0)"}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Grid: Grupos existentes + Formulario de creación */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white border border-cream-200 rounded-3xl p-5 sm:p-6 shadow-soft space-y-4">
          <div className="flex items-center justify-between">
            <h4 className="font-serif text-lg font-semibold text-stone-900">
              Grupos configurados ({familyGroups.length})
            </h4>
          </div>

          {isLoading ? (
            <div className="py-8 flex items-center justify-center text-xs text-stone-500 gap-2">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Cargando grupos de opciones...</span>
            </div>
          ) : familyGroups.length === 0 ? (
            <div className="p-5 rounded-2xl bg-cream-50 border border-dashed border-cream-300 space-y-2 text-xs text-stone-600">
              <p className="font-semibold text-stone-800">
                Aún no hay grupos creados para {activeFamilyMeta?.label}.
              </p>
              {activeFamilyMeta?.exampleOptionGroups.length > 0 && (
                <div className="space-y-1 pt-1">
                  <p className="text-[11px] text-stone-500 font-semibold uppercase">
                    Ejemplos sugeridos para esta familia:
                  </p>
                  {activeFamilyMeta.exampleOptionGroups.map((ex) => (
                    <p key={ex.name} className="text-[11px]">
                      • <strong>{ex.name}:</strong> {ex.examples.join(", ")}
                    </p>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {familyGroups.map((group) => (
                <div
                  key={group.id}
                  className="p-4 rounded-2xl bg-cream-50 border border-cream-200 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-stone-900 text-sm">
                        {group.name}
                      </p>
                      <p className="text-[11px] text-stone-500 font-mono">
                        {group.id} · {group.ui_style} ·{" "}
                        {group.is_required ? "Obligatorio" : "Opcional"}
                      </p>
                    </div>
                    {pendingDeleteId === group.id ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={deletingGroupId === group.id}
                          onClick={() => handleConfirmDelete(group.id)}
                          className="px-2.5 py-1 rounded-full bg-rose-600 text-white text-[11px] font-bold cursor-pointer"
                        >
                          {deletingGroupId === group.id ? "..." : "Confirmar"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingDeleteId(null)}
                          className="px-2 py-1 rounded-full bg-white border border-cream-300 text-stone-600 text-[11px] cursor-pointer"
                        >
                          Cancelar
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setPendingDeleteId(group.id)}
                        className="p-1.5 rounded-full text-stone-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                        title="Eliminar grupo"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {group.values.map((v) => (
                      <span
                        key={v.id}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white border border-cream-200 text-[11px] text-stone-800"
                      >
                        {v.color_hex && (
                          <span
                            className="w-2.5 h-2.5 rounded-full border border-stone-300"
                            style={{ backgroundColor: v.color_hex }}
                          />
                        )}
                        <span className="font-semibold">{v.label}</span>
                        <span className="text-stone-500">
                          {v.price_modifier_pen > 0
                            ? `+S/ ${v.price_modifier_pen.toFixed(2)}`
                            : "Incluido"}
                        </span>
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Formulario para crear un nuevo grupo de variantes aislado */}
        <form
          noValidate
          onSubmit={handleSubmit(onSubmit)}
          className="bg-white border border-cream-200 rounded-3xl p-5 sm:p-6 shadow-soft space-y-4"
        >
          <div className="flex items-center gap-2">
            <PackagePlus className="w-4 h-4 text-terracotta-500" />
            <h4 className="font-serif text-lg font-semibold text-stone-900">
              Nuevo Grupo de Variantes
            </h4>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormInput
              label="Nombre del grupo"
              placeholder="Ej. Capacidad, Talla, Color..."
              error={errors.name?.message}
              {...register("name")}
            />
            <FormSelect
              label="Estilo visual"
              error={errors.ui_style?.message}
              {...register("ui_style")}
            >
              <option value="pills">Botones / Pills (S, M, L, 11oz)</option>
              <option value="swatches">Muestras de color (Swatches)</option>
              <option value="cards">Tarjetas con descripción</option>
              <option value="select">Lista desplegable</option>
            </FormSelect>
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-stone-700">
                Opciones del grupo
              </span>
              <button
                type="button"
                onClick={() =>
                  append({
                    label: "",
                    price_modifier_pen: "0",
                    color_hex: "",
                    sku_code: "",
                  })
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-cream-100 hover:bg-cream-200 text-[#174B3D] text-[11px] font-bold cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>Agregar opción</span>
              </button>
            </div>

            {fields.map((field, index) => (
              <div
                key={field.id}
                className="grid grid-cols-[1fr_110px_auto] gap-2 items-start p-3 rounded-2xl bg-cream-50 border border-cream-200"
              >
                <FormInput
                  label="Etiqueta"
                  placeholder="Ej. 15 oz Grande / Talla M"
                  error={errors.values?.[index]?.label?.message}
                  {...register(`values.${index}.label`)}
                />
                <FormInput
                  label="+ S/"
                  type="number"
                  step="0.50"
                  min="0"
                  error={errors.values?.[index]?.price_modifier_pen?.message}
                  {...register(`values.${index}.price_modifier_pen`)}
                />
                <button
                  type="button"
                  disabled={fields.length <= 1}
                  onClick={() => remove(index)}
                  className="mt-6 p-2 rounded-xl text-stone-400 hover:text-rose-600 disabled:opacity-30 cursor-pointer"
                  title="Quitar opción"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>

          <button
            type="submit"
            disabled={isSaving}
            className="w-full py-2.5 px-4 rounded-full bg-[#174B3D] hover:bg-[#123c31] text-white text-xs font-bold shadow-soft flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            {isSaving ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Plus className="w-4 h-4" />
            )}
            <span>Guardar grupo en {activeFamilyMeta?.label}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
