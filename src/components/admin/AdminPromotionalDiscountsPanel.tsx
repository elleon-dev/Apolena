"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  Calendar,
  Check,
  ChevronDown,
  ChevronUp,
  Globe,
  Layers,
  Loader2,
  Package,
  Pencil,
  Percent,
  Plus,
  Power,
  Sparkles,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import type { ProductRecord } from "@/lib/db-service";
import {
  isPricingDiscountExpired,
  resolveSizePricing,
} from "@/lib/pricing-discounts";
import {
  getProductFamilyMeta,
  isWallArtCanvasProduct,
  listAllProductFamilies,
} from "@/lib/product-registry";
import {
  campaignToPricingDiscount,
  isCampaignMatchingProduct,
  type CampaignTargetScope,
  type PromotionalCampaignRecord,
} from "@/lib/promotional-campaigns";
import { ConfirmModal } from "@/components/ConfirmModal";
import {
  FormCheckbox,
  FormFieldError,
  FormInput,
} from "@/components/ui/FormFields";

interface AdminPromotionalDiscountsPanelProps {
  products: ProductRecord[];
  isLoadingProducts?: boolean;
  onProductsUpdated: (nextProducts: ProductRecord[]) => void;
  showToast: (type: "success" | "error", msg: string) => void;
}

const campaignFormSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Ingresa un nombre visible para la campaña (ej. Promo De Lanzamiento).")
      .max(60, "Máximo 60 caracteres."),
    type: z.enum(["percentage", "fixed"]),
    value: z
      .string()
      .trim()
      .refine((v) => v !== "" && !Number.isNaN(Number(v)) && Number(v) > 0, {
        message: "Ingresa un descuento mayor a 0.",
      }),
    target_scope: z.enum(["all_store", "family", "products"]),
    target_families: z.array(z.string()),
    target_product_ids: z.array(z.string()),
    size_scope: z.enum(["all", "selected"]),
    size_ids: z.array(z.string()),
    ends_at: z.string().optional().or(z.literal("")),
    allow_coupon_stacking: z.boolean(),
    is_active: z.boolean(),
  })
  .superRefine((data, ctx) => {
    if (data.type === "percentage" && Number(data.value) > 90) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["value"],
        message: "El porcentaje máximo permitido es 90%.",
      });
    }
    if (data.target_scope === "family" && data.target_families.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["target_families"],
        message: "Selecciona al menos una categoría / familia.",
      });
    }
    if (
      data.target_scope === "products" &&
      data.target_product_ids.length === 0
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["target_product_ids"],
        message: "Selecciona al menos un producto.",
      });
    }
    if (data.size_scope === "selected" && data.size_ids.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["size_ids"],
        message: "Selecciona al menos una medida 300 DPI.",
      });
    }
  });

type CampaignFormValues = z.infer<typeof campaignFormSchema>;

const ALL_FAMILIES = listAllProductFamilies();

function toCampaignFormValues(
  campaign?: PromotionalCampaignRecord | null,
): CampaignFormValues {
  if (!campaign) {
    return {
      name: "",
      type: "percentage",
      value: "20",
      target_scope: "family",
      target_families: ["wall_art"],
      target_product_ids: [],
      size_scope: "all",
      size_ids: [],
      ends_at: "",
      allow_coupon_stacking: false,
      is_active: true,
    };
  }
  return {
    name: campaign.name || "",
    type: campaign.type === "fixed" ? "fixed" : "percentage",
    value: String(campaign.value > 0 ? campaign.value : 10),
    target_scope: campaign.target_scope || "family",
    target_families: Array.isArray(campaign.target_families)
      ? campaign.target_families
      : [],
    target_product_ids: Array.isArray(campaign.target_product_ids)
      ? campaign.target_product_ids
      : [],
    size_scope: campaign.size_scope === "selected" ? "selected" : "all",
    size_ids: Array.isArray(campaign.size_ids) ? campaign.size_ids : [],
    ends_at: campaign.ends_at ? campaign.ends_at.slice(0, 10) : "",
    allow_coupon_stacking: Boolean(campaign.allow_coupon_stacking),
    is_active: Boolean(campaign.is_active),
  };
}

/**
 * Gestor unificado de Campañas Promocionales (tabla normalizada `promotional_campaigns`).
 * 1 sola campaña puede cubrir Toda la tienda, toda una familia (ej. Cuadros = 4 formatos,
 * o futuras familias como Tazas/Almohadas/Polos) o productos puntuales.
 */
export function AdminPromotionalDiscountsPanel({
  products,
  isLoadingProducts = false,
  onProductsUpdated,
  showToast,
}: AdminPromotionalDiscountsPanelProps) {
  const [campaigns, setCampaigns] = useState<PromotionalCampaignRecord[]>([]);
  const [isLoadingCampaigns, setIsLoadingCampaigns] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingCampaignId, setEditingCampaignId] = useState<string | null>(
    null,
  );
  const [isSaving, setIsSaving] = useState(false);
  const [busyCampaignId, setBusyCampaignId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] =
    useState<PromotionalCampaignRecord | null>(null);
  const [expandedCampaignIds, setExpandedCampaignIds] = useState<
    Record<string, boolean>
  >({});

  useEffect(() => {
    setIsLoadingCampaigns(true);
    fetch("/api/admin/campaigns", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (Array.isArray(data?.campaigns)) {
          setCampaigns(data.campaigns);
        }
        if (Array.isArray(data?.products) && data.products.length > 0) {
          onProductsUpdated(data.products);
        }
      })
      .catch(() => {})
      .finally(() => setIsLoadingCampaigns(false));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Medidas activas canónicas de Cuadros (para alcance opcional por medida)
  const wallArtActiveSizes = useMemo(() => {
    const baseWallArt =
      products.find((p) => p.slug === "cuadros-personalizados") ||
      products.find((p) => isWallArtCanvasProduct(p));
    const sizes = baseWallArt?.customization_config?.sizes || [];
    return sizes.filter((s) => s.isAvailable !== false);
  }, [products]);

  const {
    register,
    control,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors },
  } = useForm<CampaignFormValues>({
    resolver: zodResolver(campaignFormSchema),
    defaultValues: toCampaignFormValues(null),
  });

  const watchValues = watch();

  const targetsIncludeWallArt = useMemo(() => {
    if (watchValues.target_scope === "all_store") return true;
    if (watchValues.target_scope === "family") {
      return watchValues.target_families.includes("wall_art");
    }
    return products.some(
      (p) =>
        watchValues.target_product_ids.includes(p.id) &&
        isWallArtCanvasProduct(p),
    );
  }, [
    watchValues.target_scope,
    watchValues.target_families,
    watchValues.target_product_ids,
    products,
  ]);

  const openCreateForm = () => {
    setEditingCampaignId(null);
    reset(toCampaignFormValues(null));
    setShowForm(true);
  };

  const openEditForm = (campaign: PromotionalCampaignRecord) => {
    setEditingCampaignId(campaign.id);
    reset(toCampaignFormValues(campaign));
    setShowForm(true);
  };

  const toggleArrayField = (
    field: "target_families" | "target_product_ids" | "size_ids",
    item: string,
  ) => {
    const current = watchValues[field] || [];
    const next = current.includes(item)
      ? current.filter((x) => x !== item)
      : [...current, item];
    setValue(field, next, { shouldValidate: true });
  };

  const onSubmitCampaign = async (values: CampaignFormValues) => {
    setIsSaving(true);
    try {
      const effectiveSizeScope =
        targetsIncludeWallArt && wallArtActiveSizes.length > 0
          ? values.size_scope
          : "all";
      const res = await fetch("/api/admin/campaigns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editingCampaignId || undefined,
          name: values.name.trim(),
          type: values.type,
          value: Number(values.value),
          target_scope: values.target_scope,
          target_families:
            values.target_scope === "family" ? values.target_families : [],
          target_product_ids:
            values.target_scope === "products" ? values.target_product_ids : [],
          size_scope: effectiveSizeScope,
          size_ids: effectiveSizeScope === "selected" ? values.size_ids : [],
          ends_at: values.ends_at?.trim() || null,
          allow_coupon_stacking: values.allow_coupon_stacking,
          is_active: values.is_active,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(
          data?.error || "No se pudo guardar la campaña promocional.",
        );
      }
      if (Array.isArray(data.campaigns)) setCampaigns(data.campaigns);
      if (Array.isArray(data.products)) onProductsUpdated(data.products);
      showToast(
        "success",
        editingCampaignId
          ? `Campaña "${values.name}" actualizada en la tienda.`
          : `Campaña "${values.name}" creada y sincronizada.`,
      );
      setShowForm(false);
      setEditingCampaignId(null);
    } catch (err: any) {
      showToast("error", err?.message || "Error al guardar la campaña.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleActive = async (campaign: PromotionalCampaignRecord) => {
    setBusyCampaignId(campaign.id);
    try {
      const res = await fetch("/api/admin/campaigns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: campaign.id,
          toggleOnly: true,
          is_active: !campaign.is_active,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(data?.error || "No se pudo cambiar el estado.");
      }
      if (Array.isArray(data.campaigns)) setCampaigns(data.campaigns);
      if (Array.isArray(data.products)) onProductsUpdated(data.products);
      showToast(
        "success",
        !campaign.is_active
          ? `Campaña "${campaign.name}" activada.`
          : `Campaña "${campaign.name}" pausada.`,
      );
    } catch (err: any) {
      showToast("error", err?.message || "Error al cambiar el estado.");
    } finally {
      setBusyCampaignId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setBusyCampaignId(deleteTarget.id);
    try {
      const res = await fetch(
        `/api/admin/campaigns?id=${encodeURIComponent(deleteTarget.id)}`,
        { method: "DELETE" },
      );
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(data?.error || "No se pudo eliminar la campaña.");
      }
      if (Array.isArray(data.campaigns)) setCampaigns(data.campaigns);
      if (Array.isArray(data.products)) onProductsUpdated(data.products);
      showToast("success", `Campaña "${deleteTarget.name}" eliminada.`);
      setDeleteTarget(null);
    } catch (err: any) {
      showToast("error", err?.message || "Error al eliminar la campaña.");
    } finally {
      setBusyCampaignId(null);
    }
  };

  const describeScope = (
    campaign: PromotionalCampaignRecord,
    matchedProducts: ProductRecord[],
  ): { icon: React.ComponentType<{ className?: string }>; label: string } => {
    if (campaign.target_scope === "all_store") {
      return {
        icon: Globe,
        label: `Toda la tienda (${matchedProducts.length} productos)`,
      };
    }
    if (campaign.target_scope === "family") {
      const labels = (campaign.target_families || []).map(
        (f) => getProductFamilyMeta(f).label,
      );
      return {
        icon: Layers,
        label: `${labels.join(", ") || "Familia"} (${matchedProducts.length} ${
          matchedProducts.length === 1 ? "producto" : "productos"
        })`,
      };
    }
    const names = matchedProducts.map((p) => p.title);
    return {
      icon: Package,
      label:
        names.length > 0
          ? names.length <= 2
            ? names.join(" · ")
            : `${names.slice(0, 2).join(" · ")} +${names.length - 2}`
          : `${campaign.target_product_ids.length} productos`,
    };
  };

  const activeCampaignsCount = campaigns.filter(
    (c) => c.is_active && !isPricingDiscountExpired(campaignToPricingDiscount(c)),
  ).length;

  if ((isLoadingCampaigns || isLoadingProducts) && campaigns.length === 0) {
    return (
      <div className="bg-white border border-cream-200 rounded-3xl p-12 text-center space-y-2 shadow-soft">
        <Loader2 className="w-6 h-6 animate-spin text-[#174B3D] mx-auto" />
        <p className="text-xs text-stone-500">
          Cargando campañas promocionales...
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Cabecera unificada */}
      <div className="bg-white border border-cream-200 rounded-3xl p-5 sm:p-6 shadow-soft flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-terracotta-600">
            <Tag className="w-3.5 h-3.5" />
            <span>Campañas Unificadas · Cero Duplicación</span>
          </span>
          <h3 className="font-serif text-xl font-semibold text-stone-900">
            Descuentos Promocionales
          </h3>
          <p className="text-xs text-stone-500 max-w-2xl">
            Crea 1 sola campaña para toda una categoría (ej. todos los Cuadros o
            futuras Tazas/Polos), para toda la tienda o para un producto puntual.
            Nunca sobrescribe tus precios base.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <span className="px-3 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold">
            {activeCampaignsCount}{" "}
            {activeCampaignsCount === 1 ? "campaña activa" : "campañas activas"}
          </span>
          <button
            type="button"
            onClick={() => (showForm ? setShowForm(false) : openCreateForm())}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-[#1A3C34] hover:bg-[#132E28] text-white text-xs font-bold shadow-soft cursor-pointer"
          >
            {showForm ? (
              <>
                <X className="w-3.5 h-3.5" />
                <span>Cerrar formulario</span>
              </>
            ) : (
              <>
                <Plus className="w-3.5 h-3.5 text-[#e2c287]" />
                <span>Nueva Campaña</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Formulario Crear / Editar Campaña */}
      {showForm && (
        <form
          noValidate
          onSubmit={handleSubmit(onSubmitCampaign)}
          className="bg-white border-2 border-[#1A3C34]/20 rounded-3xl p-5 sm:p-6 shadow-soft space-y-5"
        >
          <div className="flex items-center justify-between">
            <div>
              <h4 className="font-serif text-lg font-bold text-stone-900">
                {editingCampaignId
                  ? "Editar Campaña Promocional"
                  : "Nueva Campaña Promocional"}
              </h4>
              <p className="text-[11px] text-stone-500">
                Si dos campañas coinciden en el mismo producto, gana la más
                específica (Producto &gt; Categoría &gt; Toda la tienda).
              </p>
            </div>
          </div>

          {/* Fila 1: Nombre, Tipo, Valor, Vigencia */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
            <div className="md:col-span-4">
              <FormInput
                label="Nombre / Etiqueta visible"
                required
                placeholder="Ej. Promo De Lanzamiento"
                maxLength={60}
                error={errors.name?.message}
                {...register("name")}
              />
            </div>

            <div className="md:col-span-3 space-y-1">
              <label className="font-bold text-stone-800 text-xs block">
                Tipo <span className="text-red-600">*</span>
              </label>
              <Controller
                name="type"
                control={control}
                render={({ field }) => (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => field.onChange("percentage")}
                      className={`px-3 py-2.5 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer ${
                        field.value === "percentage"
                          ? "bg-[#1A3C34] text-white border-[#1A3C34]"
                          : "bg-cream-50 text-stone-700 border-cream-300 hover:bg-cream-100"
                      }`}
                    >
                      <Percent className="w-3.5 h-3.5" />
                      <span>%</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => field.onChange("fixed")}
                      className={`px-3 py-2.5 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer ${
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

            <div className="md:col-span-2">
              <FormInput
                label={
                  watchValues.type === "percentage" ? "Desc. (%)" : "Desc. (S/)"
                }
                required
                type="number"
                step="0.5"
                min="1"
                max={watchValues.type === "percentage" ? "90" : undefined}
                error={errors.value?.message}
                {...register("value")}
              />
            </div>

            <div className="md:col-span-3">
              <FormInput
                label="Vence (opcional)"
                type="date"
                icon={<Calendar className="w-3 h-3 text-stone-500" />}
                error={errors.ends_at?.message}
                {...register("ends_at")}
              />
            </div>
          </div>

          {/* Fila 2: Alcance (Toda la tienda / Por Categoría / Productos específicos) */}
          <div className="space-y-3 pt-2 border-t border-cream-200/80">
            <label className="font-bold text-stone-800 text-xs block">
              ¿A qué productos aplica esta campaña?{" "}
              <span className="text-red-600">*</span>
            </label>

            <Controller
              name="target_scope"
              control={control}
              render={({ field }) => (
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      {
                        id: "family" as CampaignTargetScope,
                        label: "Por categoría / familia (Recomendado)",
                        icon: Layers,
                      },
                      {
                        id: "all_store" as CampaignTargetScope,
                        label: "Toda la tienda",
                        icon: Globe,
                      },
                      {
                        id: "products" as CampaignTargetScope,
                        label: "Productos específicos",
                        icon: Package,
                      },
                    ] as const
                  ).map((opt) => {
                    const Icon = opt.icon;
                    const active = field.value === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => field.onChange(opt.id)}
                        className={`px-3.5 py-2 rounded-full border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                          active
                            ? "bg-[#1A3C34] text-white border-[#1A3C34]"
                            : "bg-cream-50 text-stone-700 border-cream-300 hover:bg-cream-100"
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            />

            {/* Selector de Familias (Cuadros, Tazas, Almohadas, Polos, Accesorios, Digital) */}
            {watchValues.target_scope === "family" && (
              <div className="space-y-1.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {ALL_FAMILIES.map((fam) => {
                    const selected = watchValues.target_families.includes(
                      fam.id,
                    );
                    const prodCount = products.filter(
                      (p) =>
                        String(p.category || "wall_art")
                          .trim()
                          .toLowerCase() === fam.id,
                    ).length;
                    return (
                      <button
                        key={fam.id}
                        type="button"
                        onClick={() =>
                          toggleArrayField("target_families", fam.id)
                        }
                        className={`text-left p-3 rounded-2xl border transition-all flex items-center gap-2.5 cursor-pointer ${
                          selected
                            ? "bg-emerald-50 border-[#1A3C34] ring-1 ring-[#1A3C34]/15"
                            : "bg-cream-50/70 border-cream-200 hover:bg-white"
                        }`}
                      >
                        <span
                          className={`w-4 h-4 rounded-md border flex items-center justify-center shrink-0 ${
                            selected
                              ? "bg-[#1A3C34] border-[#1A3C34] text-white"
                              : "bg-white border-stone-300"
                          }`}
                        >
                          {selected && <Check className="w-3 h-3" />}
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-stone-900 truncate">
                            {fam.label}
                          </p>
                          <p className="text-[10px] text-stone-500">
                            {prodCount > 0
                              ? `${prodCount} ${prodCount === 1 ? "producto actual" : "productos actuales"} + futuros`
                              : "Categoría lista para futuros productos"}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
                <FormFieldError message={errors.target_families?.message} />
              </div>
            )}

            {/* Selector de Productos específicos */}
            {watchValues.target_scope === "products" && (
              <div className="space-y-1.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                  {products.map((prod) => {
                    const selected = watchValues.target_product_ids.includes(
                      prod.id,
                    );
                    const famMeta = getProductFamilyMeta(prod.category);
                    return (
                      <button
                        key={prod.id}
                        type="button"
                        onClick={() =>
                          toggleArrayField("target_product_ids", prod.id)
                        }
                        className={`text-left p-3 rounded-2xl border transition-all flex items-center gap-2.5 cursor-pointer ${
                          selected
                            ? "bg-emerald-50 border-[#1A3C34] ring-1 ring-[#1A3C34]/15"
                            : "bg-cream-50/70 border-cream-200 hover:bg-white"
                        }`}
                      >
                        <span
                          className={`w-4 h-4 rounded-md border flex items-center justify-center shrink-0 ${
                            selected
                              ? "bg-[#1A3C34] border-[#1A3C34] text-white"
                              : "bg-white border-stone-300"
                          }`}
                        >
                          {selected && <Check className="w-3 h-3" />}
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-stone-900 truncate">
                            {prod.title}
                          </p>
                          <p className="text-[10px] text-stone-500">
                            {famMeta.shortLabel}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
                <FormFieldError message={errors.target_product_ids?.message} />
              </div>
            )}

            {/* Opcional: filtro por medida 300 DPI cuando la campaña incluye Cuadros */}
            {targetsIncludeWallArt && wallArtActiveSizes.length > 0 && (
              <div className="pt-2 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-bold text-stone-700">
                    Medidas en Cuadros:
                  </span>
                  <Controller
                    name="size_scope"
                    control={control}
                    render={({ field }) => (
                      <>
                        <button
                          type="button"
                          onClick={() => field.onChange("all")}
                          className={`px-3 py-1 rounded-full text-[11px] font-semibold border cursor-pointer ${
                            field.value === "all"
                              ? "bg-stone-900 text-white border-stone-900"
                              : "bg-cream-50 text-stone-700 border-cream-200"
                          }`}
                        >
                          Todas las medidas activas ({wallArtActiveSizes.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => field.onChange("selected")}
                          className={`px-3 py-1 rounded-full text-[11px] font-semibold border cursor-pointer ${
                            field.value === "selected"
                              ? "bg-stone-900 text-white border-stone-900"
                              : "bg-cream-50 text-stone-700 border-cream-200"
                          }`}
                        >
                          Solo medidas elegidas ({watchValues.size_ids.length})
                        </button>
                      </>
                    )}
                  />
                </div>

                {watchValues.size_scope === "selected" && (
                  <div className="flex flex-wrap gap-2">
                    {wallArtActiveSizes.map((sz) => {
                      const picked = watchValues.size_ids.includes(sz.id);
                      return (
                        <button
                          key={sz.id}
                          type="button"
                          onClick={() => toggleArrayField("size_ids", sz.id)}
                          className={`px-3 py-1.5 rounded-full text-xs font-semibold border inline-flex items-center gap-1.5 cursor-pointer ${
                            picked
                              ? "bg-emerald-50 border-[#1A3C34] text-[#1A3C34]"
                              : "bg-white border-cream-300 text-stone-600"
                          }`}
                        >
                          {picked && <Check className="w-3 h-3" />}
                          <span>{sz.cmDimensions}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
                <FormFieldError message={errors.size_ids?.message} />
              </div>
            )}
          </div>

          {/* Footer opciones + guardar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-cream-200">
            <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-5">
              <FormCheckbox
                label="Activar campaña ahora"
                {...register("is_active")}
              />
              <FormCheckbox
                label="Permitir acumular con cupones (si no, gana el mayor ahorro)"
                {...register("allow_coupon_stacking")}
              />
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowForm(false);
                  setEditingCampaignId(null);
                }}
                className="px-4 py-2.5 rounded-full bg-cream-100 hover:bg-cream-200 text-stone-700 text-xs font-semibold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#1A3C34] hover:bg-[#132E28] text-white text-xs font-bold shadow-soft cursor-pointer disabled:opacity-50"
              >
                {isSaving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5 text-[#e2c287]" />
                )}
                <span>
                  {editingCampaignId ? "Guardar Cambios" : "Crear Campaña"}
                </span>
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Lista de Campañas Promocionales (1 tarjeta limpia por campaña) */}
      {campaigns.length === 0 ? (
        <div className="bg-white border border-dashed border-cream-300 rounded-3xl p-10 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-cream-100 text-stone-600 flex items-center justify-center mx-auto">
            <Tag className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <p className="font-serif text-lg font-semibold text-stone-900">
              No hay campañas promocionales activas
            </p>
            <p className="text-xs text-stone-500 max-w-md mx-auto">
              Todos tus productos se muestran actualmente a su precio base
              original. Crea una campaña cuando quieras lanzar una oferta para
              Cuadros o futuras categorías.
            </p>
          </div>
          <button
            type="button"
            onClick={openCreateForm}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#1A3C34] text-white text-xs font-bold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Crear primera campaña</span>
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {campaigns.map((campaign) => {
            const asDiscount = campaignToPricingDiscount(campaign);
            const expired =
              campaign.is_active && isPricingDiscountExpired(asDiscount);
            const liveActive = campaign.is_active && !expired;
            const matchedProducts = products.filter((p) =>
              isCampaignMatchingProduct(campaign, {
                id: p.id,
                slug: p.slug,
                category: p.category,
              }),
            );
            const scopeInfo = describeScope(campaign, matchedProducts);
            const ScopeIcon = scopeInfo.icon;
            const isExpanded = Boolean(expandedCampaignIds[campaign.id]);
            const isBusy = busyCampaignId === campaign.id;

            return (
              <div
                key={campaign.id}
                className={`rounded-3xl border shadow-soft overflow-hidden transition-colors ${
                  liveActive
                    ? "bg-emerald-50/40 border-emerald-200"
                    : expired
                      ? "bg-amber-50/40 border-amber-200"
                      : "bg-white border-cream-200"
                }`}
              >
                <div className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                        liveActive
                          ? "bg-[#1A3C34] text-[#e2c287]"
                          : "bg-cream-100 text-stone-500"
                      }`}
                    >
                      <Tag className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="font-serif text-base font-bold text-stone-900">
                          {campaign.name}
                        </h4>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                            liveActive
                              ? "bg-emerald-100 text-emerald-900 border-emerald-200"
                              : expired
                                ? "bg-amber-100 text-amber-900 border-amber-200"
                                : "bg-stone-100 text-stone-600 border-stone-200"
                          }`}
                        >
                          {liveActive
                            ? `Activo · ${
                                campaign.type === "percentage"
                                  ? `-${campaign.value}%`
                                  : `-S/ ${campaign.value.toFixed(2)}`
                              }`
                            : expired
                              ? "Vencida"
                              : `Pausada · ${
                                  campaign.type === "percentage"
                                    ? `-${campaign.value}%`
                                    : `-S/ ${campaign.value.toFixed(2)}`
                                }`}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-stone-600">
                        <span className="inline-flex items-center gap-1 font-semibold text-[#174B3D]">
                          <ScopeIcon className="w-3.5 h-3.5" />
                          <span>{scopeInfo.label}</span>
                        </span>
                        {campaign.size_scope === "selected" &&
                          campaign.size_ids.length > 0 && (
                            <span className="text-stone-500">
                              · {campaign.size_ids.length} medidas seleccionadas
                            </span>
                          )}
                        {campaign.ends_at && (
                          <span className="inline-flex items-center gap-1 text-stone-500">
                            <Calendar className="w-3 h-3" />
                            <span>Vence: {campaign.ends_at}</span>
                          </span>
                        )}
                        <span className="text-stone-500">
                          ·{" "}
                          {campaign.allow_coupon_stacking
                            ? "Acumulable con cupones"
                            : "No acumulable (gana mayor ahorro)"}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleToggleActive(campaign)}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold border transition-colors cursor-pointer disabled:opacity-50 ${
                        campaign.is_active
                          ? "bg-white hover:bg-amber-50 text-amber-800 border-amber-200"
                          : "bg-[#1A3C34] hover:bg-[#132E28] text-white border-[#1A3C34]"
                      }`}
                    >
                      <Power className="w-3.5 h-3.5" />
                      <span>{campaign.is_active ? "Pausar" : "Activar"}</span>
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => openEditForm(campaign)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold border bg-white hover:bg-cream-100 text-stone-800 border-cream-300 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Editar</span>
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => setDeleteTarget(campaign)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full text-xs font-bold border bg-white hover:bg-red-50 text-red-700 border-red-200 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Eliminar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedCampaignIds((prev) => ({
                          ...prev,
                          [campaign.id]: !prev[campaign.id],
                        }))
                      }
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-full bg-cream-100 hover:bg-cream-200 text-stone-700 text-xs font-semibold cursor-pointer"
                    >
                      <span>{isExpanded ? "Ocultar" : "Ver precios"}</span>
                      {isExpanded ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Vista previa desplegable de productos alcanzados */}
                {isExpanded && (
                  <div className="px-4 sm:px-5 pb-5 pt-3 border-t border-cream-200/80 bg-white/80">
                    {matchedProducts.length === 0 ? (
                      <p className="text-xs text-stone-500">
                        Aún no hay productos creados en el alcance seleccionado.
                        En cuanto agregues uno, heredará esta campaña
                        automáticamente.
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {matchedProducts.map((prod) => {
                          const isCanvas = isWallArtCanvasProduct(prod);
                          const activeSizes = isCanvas
                            ? (prod.customization_config?.sizes || []).filter(
                                (s) => s.isAvailable !== false,
                              )
                            : [];
                          const famMeta = getProductFamilyMeta(prod.category);

                          return (
                            <div
                              key={prod.id}
                              className="p-3.5 rounded-2xl bg-cream-50/70 border border-cream-200 space-y-2"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <p className="text-xs font-bold text-stone-900 truncate">
                                  {prod.title}
                                </p>
                                <span className="px-2 py-0.5 rounded-full bg-white border border-cream-200 text-[10px] font-semibold text-stone-600 shrink-0">
                                  {famMeta.shortLabel}
                                </span>
                              </div>
                              {activeSizes.length > 0 ? (
                                <div className="flex flex-wrap gap-1.5">
                                  {activeSizes.map((sz) => {
                                    const res = resolveSizePricing(
                                      sz,
                                      asDiscount,
                                    );
                                    return (
                                      <span
                                        key={sz.id}
                                        className="px-2.5 py-1 rounded-xl bg-white border border-cream-200 text-[11px] inline-flex items-center gap-1.5"
                                      >
                                        <span className="text-stone-500">
                                          {sz.cmDimensions}:
                                        </span>
                                        {res.isPromoApplied && (
                                          <span className="line-through text-stone-400">
                                            S/ {sz.pricePen}
                                          </span>
                                        )}
                                        <strong className="text-[#1A3C34]">
                                          S/ {res.finalPricePen.toFixed(2)}
                                        </strong>
                                      </span>
                                    );
                                  })}
                                </div>
                              ) : (
                                <p className="text-[11px] text-stone-600">
                                  Precio base: S/ {prod.base_price.toFixed(2)}
                                </p>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        variant="destructive"
        title={`¿Eliminar campaña "${deleteTarget?.name || ""}"?`}
        description="Todos los productos alcanzados por esta campaña volverán inmediatamente a sus precios base originales (salvo que otra campaña activa siga vigente)."
        confirmLabel="Sí, eliminar campaña"
        cancelLabel="Cancelar"
        isLoading={Boolean(busyCampaignId)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
}
