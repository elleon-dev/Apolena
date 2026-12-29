"use client";

import React, { useEffect, useState } from "react";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  Percent,
  Tag,
  Calendar,
  Check,
  ChevronDown,
  ChevronUp,
  Loader2,
  Sparkles,
  Power,
  Trash2,
} from "lucide-react";
import type { PrintPreset } from "@/lib/print-export";
import {
  DEFAULT_PRODUCT_PRICING_DISCOUNT,
  isPricingDiscountActive,
  isPricingDiscountExpired,
  resolveSizePricing,
  type ProductPricingDiscount,
} from "@/lib/pricing-discounts";
import {
  FormCheckbox,
  FormFieldError,
  FormInput,
} from "@/components/ui/FormFields";
import { ConfirmModal } from "@/components/ConfirmModal";

interface AdminProductDiscountPanelProps {
  productName: string;
  familyLabel?: string;
  basePricePen?: number;
  sizes: PrintPreset[];
  discount?: ProductPricingDiscount | null;
  defaultExpanded?: boolean;
  isSaving?: boolean;
  onSave: (nextDiscount: ProductPricingDiscount | null) => Promise<void>;
}

const discountSchema = z
  .object({
    enabled: z.boolean(),
    label: z
      .string()
      .max(60, "La etiqueta puede tener como máximo 60 caracteres.")
      .optional()
      .or(z.literal("")),
    type: z.enum(["percentage", "fixed"]),
    value: z
      .string()
      .trim()
      .refine((v) => v !== "" && !Number.isNaN(Number(v)), {
        message: "Ingresa un valor numérico válido.",
      })
      .refine((v) => Number(v) > 0, {
        message: "El descuento debe ser mayor a 0.",
      }),
    scope: z.enum(["all", "selected"]),
    sizeIds: z.array(z.string()),
    endsAt: z.string().optional().or(z.literal("")),
    allowCouponStacking: z.boolean(),
  })
  .superRefine((data, ctx) => {
    const num = Number(data.value);
    if (data.type === "percentage" && num > 90) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["value"],
        message: "El descuento porcentual máximo permitido en catálogo es 90%.",
      });
    }
    if (data.scope === "selected" && data.sizeIds.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["sizeIds"],
        message: "Selecciona al menos una medida para aplicar el descuento.",
      });
    }
  });

type DiscountFormValues = z.infer<typeof discountSchema>;

function toFormValues(
  discount?: ProductPricingDiscount | null,
  hasSizes = true,
): DiscountFormValues {
  const src = discount || DEFAULT_PRODUCT_PRICING_DISCOUNT;
  return {
    enabled: Boolean(src.enabled),
    label: src.label || "",
    type: src.type === "fixed" ? "fixed" : "percentage",
    value: String(src.value > 0 ? src.value : 10),
    scope: hasSizes && src.scope === "selected" ? "selected" : "all",
    sizeIds: hasSizes && Array.isArray(src.sizeIds) ? src.sizeIds : [],
    endsAt: src.endsAt ? src.endsAt.slice(0, 10) : "",
    allowCouponStacking: Boolean(src.allowCouponStacking),
  };
}

export function AdminProductDiscountPanel({
  productName,
  familyLabel,
  basePricePen,
  sizes,
  discount,
  defaultExpanded,
  isSaving = false,
  onSave,
}: AdminProductDiscountPanelProps) {
  const activeSizes = sizes.filter((s) => s.isAvailable !== false);
  const hasSizes = activeSizes.length > 0;
  const currentlyActive = isPricingDiscountActive(discount);
  const currentlyExpired =
    Boolean(discount?.enabled) && isPricingDiscountExpired(discount);

  const [isExpanded, setIsExpanded] = useState(
    defaultExpanded !== undefined
      ? defaultExpanded
      : currentlyActive || currentlyExpired,
  );
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  const {
    register,
    control,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors, isDirty },
  } = useForm<DiscountFormValues>({
    resolver: zodResolver(discountSchema),
    defaultValues: toFormValues(discount, hasSizes),
  });

  // Sincronizar al cambiar de producto o actualizar promoción
  useEffect(() => {
    reset(toFormValues(discount, hasSizes));
  }, [productName, discount, hasSizes, reset]);

  const watchValues = watch();
  const previewDiscount: ProductPricingDiscount = {
    enabled: true,
    label: watchValues.label?.trim() || null,
    type: watchValues.type,
    value: Number(watchValues.value) || 0,
    scope: watchValues.scope,
    sizeIds: watchValues.sizeIds || [],
    endsAt: null,
    allowCouponStacking: watchValues.allowCouponStacking,
  };

  const toggleSizeId = (id: string) => {
    const current = watchValues.sizeIds || [];
    const next = current.includes(id)
      ? current.filter((x) => x !== id)
      : [...current, id];
    setValue("sizeIds", next, { shouldDirty: true, shouldValidate: true });
  };

  const handleFormSubmit = async (values: DiscountFormValues) => {
    const effectiveScope = hasSizes ? values.scope : "all";
    const payload: ProductPricingDiscount = {
      enabled: values.enabled,
      label: values.label?.trim() || null,
      type: values.type,
      value: Math.round(Number(values.value) * 100) / 100,
      scope: effectiveScope,
      sizeIds: effectiveScope === "selected" ? values.sizeIds : [],
      endsAt: values.endsAt?.trim() ? values.endsAt.trim() : null,
      allowCouponStacking: values.allowCouponStacking,
    };
    await onSave(payload);
  };

  const handleQuickToggle = async () => {
    const base = discount || DEFAULT_PRODUCT_PRICING_DISCOUNT;
    if (!base.enabled && base.scope === "selected" && base.sizeIds.length === 0) {
      setIsExpanded(true);
      setValue("enabled", true, { shouldDirty: true });
      return;
    }
    await onSave({
      ...base,
      enabled: !base.enabled,
    });
  };

  const handleDeleteDiscount = async () => {
    await onSave(null);
    reset(toFormValues(null, hasSizes));
    setIsExpanded(false);
    setShowDeleteConfirm(false);
  };

  return (
    <div
      className={`rounded-3xl border shadow-soft transition-colors overflow-hidden ${
        currentlyActive
          ? "bg-emerald-50/40 border-emerald-200"
          : currentlyExpired
            ? "bg-amber-50/40 border-amber-200"
            : "bg-white border-cream-200"
      }`}
    >
      {/* Header compacto */}
      <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div
            className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
              currentlyActive
                ? "bg-[#1A3C34] text-[#e2c287]"
                : "bg-cream-100 text-stone-600"
            }`}
          >
            <Tag className="w-4 h-4" />
          </div>
          <div className="min-w-0 space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="font-serif text-base font-bold text-stone-900">
                {productName}
              </h4>
              {familyLabel && (
                <span className="px-2 py-0.5 rounded-full bg-cream-100 text-stone-700 border border-cream-200 text-[10px] font-bold">
                  {familyLabel}
                </span>
              )}
              {currentlyActive ? (
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-900 border border-emerald-200 text-[10px] font-bold uppercase">
                  Activo ·{" "}
                  {discount?.type === "percentage"
                    ? `-${discount.value}%`
                    : `-S/ ${Number(discount?.value || 0).toFixed(2)}`}
                  {discount?.label ? ` · ${discount.label}` : ""}
                </span>
              ) : currentlyExpired ? (
                <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-200 text-[10px] font-bold uppercase">
                  Vencido
                </span>
              ) : (
                <span className="px-2.5 py-0.5 rounded-full bg-stone-100 text-stone-600 border border-stone-200 text-[10px] font-bold uppercase">
                  Sin descuento activo
                </span>
              )}
            </div>
            <p className="text-[11px] text-stone-500">
              Calculado dinámicamente sin sobrescribir tus precios base. Al desactivar o vencer, vuelven los precios originales.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {discount && discount.value > 0 && (
            <>
              <button
                type="button"
                disabled={isSaving}
                onClick={() => void handleQuickToggle()}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold border transition-colors cursor-pointer disabled:opacity-50 ${
                  discount.enabled
                    ? "bg-white hover:bg-amber-50 text-amber-800 border-amber-200"
                    : "bg-[#1A3C34] hover:bg-[#132E28] text-white border-[#1A3C34]"
                }`}
              >
                <Power className="w-3.5 h-3.5" />
                <span>{discount.enabled ? "Pausar" : "Activar"}</span>
              </button>
              <button
                type="button"
                disabled={isSaving}
                onClick={() => setShowDeleteConfirm(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full text-xs font-bold border bg-white hover:bg-red-50 text-red-700 border-red-200 transition-colors cursor-pointer disabled:opacity-50"
                title="Eliminar promoción y restaurar precios originales"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Eliminar</span>
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => setIsExpanded((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-cream-100 hover:bg-cream-200 text-stone-800 text-xs font-semibold cursor-pointer"
          >
            <span>{isExpanded ? "Ocultar" : "Configurar"}</span>
            {isExpanded ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Formulario configurable */}
      {isExpanded && (
        <form
          noValidate
          onSubmit={handleSubmit(handleFormSubmit)}
          className="px-4 sm:px-5 pb-5 pt-3 border-t border-cream-200/80 space-y-4 bg-white/80"
        >
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
            {/* Tipo de descuento */}
            <div className="md:col-span-4 space-y-1">
              <label className="font-bold text-stone-800 text-xs block">
                Tipo de Descuento <span className="text-red-600">*</span>
              </label>
              <Controller
                name="type"
                control={control}
                render={({ field }) => (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => field.onChange("percentage")}
                      className={`px-3 py-2.5 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                        field.value === "percentage"
                          ? "bg-[#1A3C34] text-white border-[#1A3C34]"
                          : "bg-cream-50 text-stone-700 border-cream-300 hover:bg-cream-100"
                      }`}
                    >
                      <Percent className="w-3.5 h-3.5" />
                      <span>Porcentaje</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => field.onChange("fixed")}
                      className={`px-3 py-2.5 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                        field.value === "fixed"
                          ? "bg-[#1A3C34] text-white border-[#1A3C34]"
                          : "bg-cream-50 text-stone-700 border-cream-300 hover:bg-cream-100"
                      }`}
                    >
                      <span>S/ Fijo</span>
                    </button>
                  </div>
                )}
              />
            </div>

            {/* Valor */}
            <div className="md:col-span-3">
              <FormInput
                label={
                  watchValues.type === "percentage"
                    ? "Porcentaje (1% - 90%)"
                    : "Monto fijo (S/)"
                }
                required
                type="number"
                step="0.5"
                min="1"
                max={watchValues.type === "percentage" ? "90" : undefined}
                placeholder={watchValues.type === "percentage" ? "15" : "25"}
                error={errors.value?.message}
                {...register("value")}
              />
            </div>

            {/* Etiqueta opcional */}
            <div className="md:col-span-3">
              <FormInput
                label="Etiqueta de campaña (opcional)"
                placeholder="Ej. Promo Navidad"
                maxLength={60}
                error={errors.label?.message}
                {...register("label")}
              />
            </div>

            {/* Fecha fin opcional */}
            <div className="md:col-span-2">
              <FormInput
                label="Vence (opcional)"
                type="date"
                icon={<Calendar className="w-3 h-3 text-stone-500" />}
                error={errors.endsAt?.message}
                {...register("endsAt")}
              />
            </div>
          </div>

          {/* Alcance: Medidas (Cuadros) o Precio Base (Productos Futuros sin medidas 300 DPI) */}
          {hasSizes ? (
            <div className="space-y-2.5">
              <label className="font-bold text-stone-800 text-xs block">
                Aplicar descuento a <span className="text-red-600">*</span>
              </label>
              <Controller
                name="scope"
                control={control}
                render={({ field }) => (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => field.onChange("all")}
                      className={`px-3.5 py-2 rounded-full border text-xs font-semibold cursor-pointer transition-colors ${
                        field.value === "all"
                          ? "bg-[#1A3C34] text-white border-[#1A3C34]"
                          : "bg-cream-50 text-stone-700 border-cream-300 hover:bg-cream-100"
                      }`}
                    >
                      Todas las medidas activas ({activeSizes.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => field.onChange("selected")}
                      className={`px-3.5 py-2 rounded-full border text-xs font-semibold cursor-pointer transition-colors ${
                        field.value === "selected"
                          ? "bg-[#1A3C34] text-white border-[#1A3C34]"
                          : "bg-cream-50 text-stone-700 border-cream-300 hover:bg-cream-100"
                      }`}
                    >
                      Solo medidas seleccionadas ({watchValues.sizeIds.length})
                    </button>
                  </div>
                )}
              />

              {/* Vista previa y selección por medida */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 pt-1">
                {activeSizes.map((preset) => {
                  const isSelected =
                    watchValues.scope === "all" ||
                    watchValues.sizeIds.includes(preset.id);
                  const resolved = resolveSizePricing(preset, {
                    ...previewDiscount,
                    scope: isSelected ? "all" : "selected",
                    sizeIds: isSelected ? [preset.id] : [],
                  });

                  return (
                    <button
                      key={preset.id}
                      type="button"
                      disabled={watchValues.scope === "all"}
                      onClick={() => toggleSizeId(preset.id)}
                      className={`text-left p-3 rounded-2xl border transition-all flex items-center justify-between gap-2 ${
                        watchValues.scope === "all"
                          ? "bg-emerald-50/60 border-emerald-200 cursor-default"
                          : isSelected
                            ? "bg-emerald-50 border-[#1A3C34] ring-1 ring-[#1A3C34]/20 cursor-pointer"
                            : "bg-cream-50/70 border-cream-200 hover:bg-white cursor-pointer opacity-75"
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`w-4 h-4 rounded-md border flex items-center justify-center shrink-0 ${
                            isSelected
                              ? "bg-[#1A3C34] border-[#1A3C34] text-white"
                              : "bg-white border-stone-300"
                          }`}
                        >
                          {isSelected && <Check className="w-3 h-3" />}
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-stone-900 truncate">
                            {preset.cmDimensions}
                          </p>
                          <p className="text-[10px] text-stone-500 truncate">
                            Base: S/ {preset.pricePen.toFixed(2)}
                          </p>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        {resolved.isPromoApplied ? (
                          <>
                            <span className="text-xs font-bold text-[#1A3C34] block">
                              S/ {resolved.finalPricePen.toFixed(2)}
                            </span>
                            <span className="text-[10px] font-bold text-emerald-700">
                              {resolved.discountSource === "size"
                                ? `Propio ${resolved.promoBadgeLabel}`
                                : resolved.promoBadgeLabel}
                            </span>
                          </>
                        ) : (
                          <span className="text-xs font-semibold text-stone-500">
                            S/ {preset.pricePen.toFixed(2)}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
              <FormFieldError message={errors.sizeIds?.message} />
            </div>
          ) : (
            (() => {
              const base = Number(basePricePen || 0);
              const valNum = Number(watchValues.value) || 0;
              const discountPen =
                base > 0 && valNum > 0
                  ? watchValues.type === "percentage"
                    ? Math.round(((base * valNum) / 100) * 100) / 100
                    : Math.min(base, valNum)
                  : 0;
              const finalPen = Math.max(0, base - discountPen);
              return (
                <div className="p-3.5 rounded-2xl bg-emerald-50/60 border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <div>
                    <p className="font-bold text-stone-900">
                      Aplica sobre el precio base del producto
                    </p>
                    <p className="text-[11px] text-stone-600">
                      Los recargos de variantes opcionales (talla, capacidad, caja de regalo, etc.) se suman aparte.
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="text-[11px] text-stone-500 line-through mr-2">
                      S/ {base.toFixed(2)}
                    </span>
                    <span className="text-sm font-bold text-[#1A3C34]">
                      S/ {finalPen.toFixed(2)}
                    </span>
                  </div>
                </div>
              );
            })()
          )}

          {/* Opciones booleanas y botón guardar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-cream-200">
            <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-5">
              <FormCheckbox
                label="Activar descuento ahora"
                {...register("enabled")}
              />
              <FormCheckbox
                label="Permitir acumular con cupones (si está desmarcado, un cupón mayor reemplaza esta promo sin acumularse)"
                {...register("allowCouponStacking")}
              />
            </div>

            <button
              type="submit"
              disabled={isSaving}
              className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-full bg-[#1A3C34] hover:bg-[#132E28] text-white text-xs font-bold shadow-soft cursor-pointer disabled:opacity-50 shrink-0"
            >
              {isSaving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5 text-[#e2c287]" />
              )}
              <span>{isDirty ? "Guardar Descuento" : "Guardar Configuración"}</span>
            </button>
          </div>
        </form>
      )}

      <ConfirmModal
        open={showDeleteConfirm}
        onOpenChange={setShowDeleteConfirm}
        variant="destructive"
        title={`¿Eliminar promoción de ${productName}?`}
        description={
          <span>
            Se eliminará la campaña{" "}
            <strong>
              {discount?.label ? `"${discount.label}"` : "promocional activa"}
            </strong>{" "}
            ({discount?.type === "percentage"
              ? `-${discount.value}%`
              : `-S/ ${Number(discount?.value || 0).toFixed(2)}`}
            ). Todas las medidas volverán inmediatamente a sus precios base
            originales y se actualizará el Home y la tienda.
          </span>
        }
        confirmLabel="Sí, eliminar promoción"
        cancelLabel="Cancelar"
        isLoading={isSaving}
        onConfirm={handleDeleteDiscount}
      />
    </div>
  );
}
