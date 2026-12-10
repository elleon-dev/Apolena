"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  Ticket,
  Plus,
  Copy,
  Check,
  Pencil,
  Trash2,
  X,
  Loader2,
  Percent,
  BadgeDollarSign,
  Calendar,
  ImagePlus,
  Upload,
  Eye,
  Wallet,
  TrendingUp,
  UserCheck,
  Link2,
  ExternalLink,
  Search,
} from "lucide-react";
import type { DiscountCoupon } from "@/lib/coupons";
import type { OrderRecord } from "@/lib/db-service";
import {
  buildCouponConversionReport,
  type CouponPayoutRecord,
} from "@/lib/coupon-commissions";
import { CouponConversionsModal } from "@/components/CouponConversionsModal";
import { PaginationBar } from "@/components/ui/PaginationBar";
import {
  FormCheckbox,
  FormFieldError,
  FormInput,
  FormSelect,
} from "@/components/ui/FormFields";

const couponFormSchema = z
  .object({
    code: z
      .string()
      .trim()
      .min(3, "Ingresa un código de al menos 3 caracteres.")
      .max(32, "El código no puede superar 32 caracteres.")
      .regex(
        /^[A-Z0-9_-]+$/,
        "Usa solo letras mayúsculas, números, guiones o guion bajo.",
      ),
    type: z.enum(["percentage", "fixed"]),
    applyScope: z.enum(["single_unit", "entire_order"]),
    value: z
      .string()
      .trim()
      .min(1, "Ingresa el valor del descuento.")
      .refine((v) => !Number.isNaN(Number(v)) && Number(v) > 0, {
        message: "El valor debe ser un número mayor a 0.",
      }),
    description: z
      .string()
      .max(140, "La nota interna no puede superar 140 caracteres.")
      .optional(),
    imageUrl: z
      .string()
      .nullable()
      .optional()
      .refine(
        (v) =>
          !v ||
          v.startsWith("https://") ||
          v.startsWith("http://") ||
          v.startsWith("/") ||
          /^data:image\/(jpeg|jpg|png|webp);base64,/i.test(v),
        "La imagen debe ser un archivo JPG, PNG o WEBP válido.",
      ),
    minOrderAmount: z
      .string()
      .optional()
      .refine(
        (v) => !v || (!Number.isNaN(Number(v)) && Number(v) >= 0),
        "Ingresa un monto mínimo válido (0 o mayor).",
      ),
    maxUses: z
      .string()
      .optional()
      .refine(
        (v) =>
          !v ||
          (!Number.isNaN(Number(v)) &&
            Number.isInteger(Number(v)) &&
            Number(v) >= 1),
        "Ingresa un número entero mayor o igual a 1.",
      ),
    expiresAt: z.string().optional(),
    isActive: z.boolean(),
    partnerName: z
      .string()
      .max(100, "Máximo 100 caracteres.")
      .optional(),
    partnerContact: z
      .string()
      .max(120, "Máximo 120 caracteres.")
      .optional(),
    commissionType: z.enum(["none", "percentage", "fixed"]),
    commissionValue: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    const numVal = Number(data.value);
    if (data.type === "percentage" && numVal > 100) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["value"],
        message: "El porcentaje máximo permitido es 100%.",
      });
    }
    if (data.type === "fixed" && numVal > 9999) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["value"],
        message: "El monto fijo no puede superar S/ 9,999.",
      });
    }
    if (data.commissionType !== "none") {
      const commVal = Number(data.commissionValue);
      if (
        !data.commissionValue?.trim() ||
        Number.isNaN(commVal) ||
        commVal <= 0
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["commissionValue"],
          message: "Ingresa una comisión mayor a 0.",
        });
      } else if (data.commissionType === "percentage" && commVal > 100) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["commissionValue"],
          message: "La comisión porcentual máxima es 100%.",
        });
      } else if (data.commissionType === "fixed" && commVal > 9999) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["commissionValue"],
          message: "La comisión fija no puede superar S/ 9,999.",
        });
      }
    }
  });

type CouponFormValues = z.infer<typeof couponFormSchema>;

interface AdminCouponsTabProps {
  coupons: DiscountCoupon[];
  orders?: OrderRecord[];
  onCouponsChange: (coupons: DiscountCoupon[]) => void;
  showToast: (type: "success" | "error", text: string) => void;
}

export function AdminCouponsTab({
  coupons,
  orders = [],
  onCouponsChange,
  showToast,
}: AdminCouponsTabProps) {
  const [showModal, setShowModal] = useState(false);
  const [editingCoupon, setEditingCoupon] = useState<DiscountCoupon | null>(
    null,
  );
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [payouts, setPayouts] = useState<CouponPayoutRecord[]>([]);
  const [conversionsCoupon, setConversionsCoupon] =
    useState<DiscountCoupon | null>(null);
  const [previewLightbox, setPreviewLightbox] = useState<{
    url: string;
    code: string;
  } | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    "all" | "active" | "paused" | "expired"
  >("all");
  const [page, setPage] = useState(1);
  const COUPONS_PAGE_SIZE = 10;
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setPage(1);
  }, [searchQuery, statusFilter]);

  const couponStatusCounts = useMemo(() => {
    const now = Date.now();
    let active = 0;
    let paused = 0;
    let expired = 0;
    for (const c of coupons) {
      const isExp = Boolean(c.expiresAt && new Date(c.expiresAt).getTime() < now);
      const isExh = Boolean(c.maxUses && c.usedCount >= c.maxUses);
      if (isExp || isExh) expired += 1;
      else if (c.isActive) active += 1;
      else paused += 1;
    }
    return { all: coupons.length, active, paused, expired };
  }, [coupons]);

  const filteredCoupons = useMemo(() => {
    const now = Date.now();
    const q = searchQuery.trim().toLowerCase();
    return coupons.filter((c) => {
      const isExp = Boolean(c.expiresAt && new Date(c.expiresAt).getTime() < now);
      const isExh = Boolean(c.maxUses && c.usedCount >= c.maxUses);
      if (statusFilter === "active" && (!c.isActive || isExp || isExh)) {
        return false;
      }
      if (statusFilter === "paused" && (c.isActive || isExp || isExh)) {
        return false;
      }
      if (statusFilter === "expired" && !isExp && !isExh) {
        return false;
      }
      if (!q) return true;
      return (
        c.code.toLowerCase().includes(q) ||
        (c.description || "").toLowerCase().includes(q) ||
        (c.partnerName || "").toLowerCase().includes(q)
      );
    });
  }, [coupons, searchQuery, statusFilter]);

  const totalCouponPages = Math.max(
    1,
    Math.ceil(filteredCoupons.length / COUPONS_PAGE_SIZE),
  );
  const safeCouponPage = Math.min(page, totalCouponPages);
  const paginatedCoupons = useMemo(
    () =>
      filteredCoupons.slice(
        (safeCouponPage - 1) * COUPONS_PAGE_SIZE,
        safeCouponPage * COUPONS_PAGE_SIZE,
      ),
    [filteredCoupons, safeCouponPage],
  );

  useEffect(() => {
    fetch("/api/admin/coupons/payouts", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (Array.isArray(data?.payouts)) {
          setPayouts(data.payouts);
        }
      })
      .catch(() => {});
  }, []);

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    setError,
    clearErrors,
    formState: { errors, isSubmitting },
  } = useForm<CouponFormValues>({
    resolver: zodResolver(couponFormSchema),
    defaultValues: {
      code: "",
      type: "percentage",
      applyScope: "single_unit",
      value: "15",
      description: "",
      imageUrl: null,
      minOrderAmount: "",
      maxUses: "",
      expiresAt: "",
      isActive: true,
      partnerName: "",
      partnerContact: "",
      commissionType: "none",
      commissionValue: "",
    },
  });

  const watchedType = watch("type");
  const watchedApplyScope = watch("applyScope");
  const watchedValue = watch("value");
  const watchedImageUrl = watch("imageUrl");
  const watchedCommissionType = watch("commissionType");
  const isFullCourtesyPercent =
    watchedType === "percentage" && Number(watchedValue) === 100;

  const handleImageFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    clearErrors("imageUrl");
    const file = e.target.files?.[0];
    if (!file) return;

    if (!/^image\/(jpeg|jpg|png|webp)$/i.test(file.type)) {
      setError("imageUrl", {
        type: "manual",
        message: "Formato no soportado. Usa JPG, PNG o WEBP.",
      });
      e.target.value = "";
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("imageUrl", {
        type: "manual",
        message: "La imagen no debe superar los 5 MB.",
      });
      e.target.value = "";
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setValue("imageUrl", reader.result, {
          shouldDirty: true,
          shouldValidate: true,
        });
      }
    };
    reader.onerror = () => {
      setError("imageUrl", {
        type: "manual",
        message: "No se pudo leer el archivo seleccionado.",
      });
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const openCreateModal = () => {
    setEditingCoupon(null);
    clearErrors();
    reset({
      code: "",
      type: "percentage",
      applyScope: "single_unit",
      value: "15",
      description: "",
      imageUrl: null,
      minOrderAmount: "",
      maxUses: "",
      expiresAt: "",
      isActive: true,
      partnerName: "",
      partnerContact: "",
      commissionType: "none",
      commissionValue: "",
    });
    setShowModal(true);
  };

  const openEditModal = (coupon: DiscountCoupon) => {
    setEditingCoupon(coupon);
    clearErrors();
    reset({
      code: coupon.code,
      type: coupon.type,
      applyScope:
        coupon.applyScope === "entire_order" ? "entire_order" : "single_unit",
      value: String(coupon.value),
      description: coupon.description || "",
      imageUrl: coupon.imageUrl || null,
      minOrderAmount:
        coupon.minOrderAmount > 0 ? String(coupon.minOrderAmount) : "",
      maxUses: coupon.maxUses ? String(coupon.maxUses) : "",
      expiresAt: coupon.expiresAt ? coupon.expiresAt.slice(0, 10) : "",
      isActive: coupon.isActive,
      partnerName: coupon.partnerName || "",
      partnerContact: coupon.partnerContact || "",
      commissionType: coupon.commissionType || "none",
      commissionValue:
        coupon.commissionValue && coupon.commissionValue > 0
          ? String(coupon.commissionValue)
          : "",
    });
    setShowModal(true);
  };

  const onSubmitCoupon = async (values: CouponFormValues) => {
    try {
      const payload = {
        ...(editingCoupon ? { id: editingCoupon.id } : {}),
        code: values.code.trim().toUpperCase(),
        type: values.type,
        applyScope: values.applyScope,
        value: Number(values.value),
        description: values.description?.trim() || null,
        imageUrl: values.imageUrl || null,
        partnerName: values.partnerName?.trim() || null,
        partnerContact: values.partnerContact?.trim() || null,
        commissionType: values.commissionType,
        commissionValue:
          values.commissionType === "none"
            ? 0
            : Number(values.commissionValue || 0),
        minOrderAmount: values.minOrderAmount
          ? Number(values.minOrderAmount)
          : 0,
        maxUses: values.maxUses ? Number(values.maxUses) : null,
        expiresAt: values.expiresAt ? `${values.expiresAt}T23:59:59.000Z` : null,
        isActive: values.isActive,
      };

      const res = await fetch("/api/admin/coupons", {
        method: editingCoupon ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 409) {
          setError("code", {
            type: "server",
            message: data.error || "Este código ya está registrado.",
          });
          return;
        }
        showToast("error", data.error || "No se pudo guardar el cupón.");
        return;
      }

      if (Array.isArray(data.coupons)) {
        onCouponsChange(data.coupons);
      }
      setShowModal(false);
      showToast(
        "success",
        editingCoupon
          ? `Cupón "${payload.code}" actualizado.`
          : `Cupón "${payload.code}" creado y listo para campañas.`,
      );
    } catch {
      showToast("error", "Error de conexión al guardar el cupón.");
    }
  };

  const handleToggleActive = async (coupon: DiscountCoupon) => {
    setBusyId(coupon.id);
    try {
      const res = await fetch("/api/admin/coupons", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: coupon.id, isActive: !coupon.isActive }),
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data.coupons)) {
        onCouponsChange(data.coupons);
        showToast(
          "success",
          !coupon.isActive
            ? `Cupón "${coupon.code}" activado.`
            : `Cupón "${coupon.code}" pausado.`,
        );
      } else {
        showToast("error", data.error || "No se pudo actualizar el estado.");
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (coupon: DiscountCoupon) => {
    setBusyId(coupon.id);
    try {
      const res = await fetch("/api/admin/coupons", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: coupon.id }),
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data.coupons)) {
        onCouponsChange(data.coupons);
        showToast("success", `Cupón "${coupon.code}" eliminado.`);
      } else {
        showToast("error", data.error || "No se pudo eliminar el cupón.");
      }
    } finally {
      setBusyId(null);
      setConfirmDeleteId(null);
    }
  };

  const handleCopyCode = (coupon: DiscountCoupon) => {
    navigator.clipboard?.writeText(coupon.code);
    setCopiedId(coupon.id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const handleCopyCampaignLink = (coupon: DiscountCoupon) => {
    const origin =
      typeof window !== "undefined"
        ? window.location.origin
        : "https://www.apolena.shop";
    const url = `${origin}/?coupon=${encodeURIComponent(coupon.code)}`;
    navigator.clipboard?.writeText(url);
    showToast(
      "success",
      `Link con cupón auto-aplicado copiado: /?coupon=${coupon.code}`,
    );
  };

  const handleCopyPartnerPortalLink = (coupon: DiscountCoupon) => {
    const origin =
      typeof window !== "undefined"
        ? window.location.origin
        : "https://www.apolena.shop";
    const token = coupon.partnerToken || "";
    const url = `${origin}/partner/${encodeURIComponent(coupon.code)}?key=${encodeURIComponent(token)}`;
    navigator.clipboard?.writeText(url);
    showToast(
      "success",
      `Enlace privado del portal de socio copiado para ${coupon.partnerName || coupon.code}.`,
    );
  };

  const activeCount = coupons.filter((c) => c.isActive).length;
  const totalUses = coupons.reduce((sum, c) => sum + (c.usedCount || 0), 0);

  return (
    <div className="space-y-5">
      {/* Header + Stats */}
      <div className="bg-white border border-cream-200 rounded-3xl p-5 sm:p-6 shadow-soft flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-terracotta-600 text-[11px] font-bold uppercase tracking-wider">
            <Ticket className="w-3.5 h-3.5" />
            <span>Campañas y Colaboraciones</span>
          </div>
          <h2 className="font-serif text-xl sm:text-2xl font-bold text-stone-900">
            Cupones de Descuento
          </h2>
          <p className="text-xs text-stone-500">
            Crea códigos en porcentaje (%) o monto fijo (S/) para influencers,
            lanzamientos y promociones. {activeCount} activos · {totalUses}{" "}
            canjes totales.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="px-4 py-2.5 rounded-full bg-[#174B3D] hover:bg-[#123B30] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-soft self-start sm:self-auto cursor-pointer transition-colors"
        >
          <Plus className="w-4 h-4 text-[#c6a26c]" />
          <span>Nuevo Cupón</span>
        </button>
      </div>

      {/* Coupons List */}
      {coupons.length === 0 ? (
        <div className="bg-white border border-cream-200 rounded-3xl p-10 text-center space-y-2 shadow-soft">
          <Ticket className="w-8 h-8 text-stone-300 mx-auto" />
          <p className="font-serif text-lg font-semibold text-stone-900">
            Aún no hay cupones creados
          </p>
          <p className="text-xs text-stone-500 max-w-md mx-auto">
            Crea tu primer cupón (por ejemplo, APOLENA15 o un código de
            influencer) para que tus clientes lo apliquen en el Estudio o en el
            Checkout.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Barra de búsqueda y filtro rápido por estado */}
          <div className="bg-white border border-cream-200 rounded-2xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar por código, descripción o socio..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-cream-200 bg-cream-50/60 text-xs text-stone-800 placeholder:text-stone-400 focus:outline-none focus:border-[#174B3D] focus:bg-white transition-colors"
              />
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: "all", label: "Todos", count: couponStatusCounts.all },
                  { id: "active", label: "Activos", count: couponStatusCounts.active },
                  { id: "paused", label: "Pausados", count: couponStatusCounts.paused },
                  { id: "expired", label: "Vencidos", count: couponStatusCounts.expired },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                    statusFilter === tab.id
                      ? "bg-[#174B3D] text-white"
                      : "bg-cream-50 text-stone-600 hover:bg-cream-100 border border-cream-200"
                  }`}
                >
                  {tab.label}{" "}
                  <span className="opacity-75">({tab.count})</span>
                </button>
              ))}
            </div>
          </div>

          {filteredCoupons.length === 0 ? (
            <div className="bg-white border border-cream-200 rounded-3xl p-8 text-center space-y-1.5 shadow-soft">
              <p className="text-sm font-semibold text-stone-800">
                No se encontraron cupones con ese filtro
              </p>
              <p className="text-xs text-stone-500">
                Prueba con otro término de búsqueda o selecciona &quot;Todos&quot;.
              </p>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {paginatedCoupons.map((coupon) => {
            const isExpired = Boolean(
              coupon.expiresAt &&
                new Date(coupon.expiresAt).getTime() < Date.now(),
            );
            const isExhausted = Boolean(
              coupon.maxUses && coupon.usedCount >= coupon.maxUses,
            );
            const isBusy = busyId === coupon.id;
            const convReport = buildCouponConversionReport(
              coupon,
              orders,
              payouts,
            );
            const hasCommission =
              coupon.commissionType &&
              coupon.commissionType !== "none" &&
              Number(coupon.commissionValue || 0) > 0;

            return (
              <div
                key={coupon.id}
                className={`bg-white border rounded-3xl p-5 shadow-soft flex flex-col justify-between gap-4 transition-all ${
                  coupon.isActive && !isExpired && !isExhausted
                    ? "border-cream-200"
                    : "border-stone-200 opacity-75"
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {coupon.imageUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewLightbox({
                              url: coupon.imageUrl!,
                              code: coupon.code,
                            })
                          }
                          title="Ver imagen del cupón"
                          className="group relative w-11 h-11 rounded-xl overflow-hidden border border-cream-200 bg-cream-50 shrink-0 cursor-pointer"
                        >
                          <img
                            src={coupon.imageUrl}
                            alt={`Imagen de ${coupon.code}`}
                            loading="lazy"
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                          />
                          <span className="absolute inset-0 bg-black/0 group-hover:bg-black/35 transition-colors flex items-center justify-center">
                            <Eye className="w-3.5 h-3.5 text-white opacity-0 group-hover:opacity-100 transition-opacity" />
                          </span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleCopyCode(coupon)}
                        title="Copiar código"
                        className="px-3 py-1.5 rounded-xl bg-[#174B3D]/10 hover:bg-[#174B3D]/15 border border-[#174B3D]/25 font-mono text-sm font-bold text-[#174B3D] inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <span>{coupon.code}</span>
                        {copiedId === coupon.id ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3 h-3 text-[#94713F]" />
                        )}
                      </button>
                      <span className="px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-900 text-xs font-bold">
                        {coupon.type === "percentage"
                          ? `-${coupon.value}%`
                          : `-S/ ${coupon.value.toFixed(2)}`}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-cream-100 border border-cream-200 text-stone-700 text-[10px] font-semibold">
                        {coupon.applyScope === "entire_order"
                          ? "Todo el carrito"
                          : "1 unidad"}
                      </span>
                    </div>

                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase shrink-0 ${
                        isExpired
                          ? "bg-rose-100 text-rose-700"
                          : isExhausted
                            ? "bg-amber-100 text-amber-800"
                            : coupon.isActive
                              ? "bg-sage-100 text-sage-800"
                              : "bg-stone-200 text-stone-600"
                      }`}
                    >
                      {isExpired
                        ? "Vencido"
                        : isExhausted
                          ? "Agotado"
                          : coupon.isActive
                            ? "Activo"
                            : "Pausado"}
                    </span>
                  </div>

                  {coupon.description && (
                    <p className="text-xs text-stone-600">
                      {coupon.description}
                    </p>
                  )}

                  {/* Resumen de Socio / Influencer y Saldo por Pagar */}
                  {(coupon.partnerName || hasCommission) && (
                    <div className="p-3 rounded-2xl bg-[#FFFBF2] border border-[#E8DEC8] space-y-1.5 text-[11px]">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-[#174B3D] inline-flex items-center gap-1.5">
                          <UserCheck className="w-3.5 h-3.5 text-[#94713F]" />
                          <span>{coupon.partnerName || "Socio / Influencer"}</span>
                        </span>
                        {hasCommission && (
                          <span className="px-2 py-0.5 rounded-full bg-white border border-[#E8DEC8] font-mono font-bold text-[#174B3D] text-[10px]">
                            Comisión:{" "}
                            {coupon.commissionType === "percentage"
                              ? `${coupon.commissionValue}%`
                              : `S/ ${Number(coupon.commissionValue).toFixed(2)} / venta`}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-stone-600 pt-0.5">
                        <span>
                          Válidas:{" "}
                          <strong className="text-stone-900">
                            {convReport.validConversions}
                          </strong>{" "}
                          · Ventas:{" "}
                          <strong className="font-mono text-stone-900">
                            S/ {convReport.netSalesPen.toFixed(0)}
                          </strong>
                        </span>
                        {hasCommission && (
                          <span
                            className={`font-mono font-bold ${
                              convReport.balanceDuePen > 0
                                ? "text-amber-800"
                                : "text-emerald-700"
                            }`}
                          >
                            Por pagar: S/ {convReport.balanceDuePen.toFixed(2)}
                          </span>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Accesos rápidos de enlaces para compartir con el influencer */}
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => handleCopyCampaignLink(coupon)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-cream-50 hover:bg-cream-100 border border-cream-200 text-stone-700 font-semibold cursor-pointer transition-colors"
                      title={`Copiar enlace /?coupon=${coupon.code}`}
                    >
                      <Link2 className="w-3 h-3 text-[#174B3D]" />
                      <span>Copiar link campaña</span>
                    </button>
                    {coupon.partnerToken && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleCopyPartnerPortalLink(coupon)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-cream-50 hover:bg-cream-100 border border-cream-200 text-[#174B3D] font-semibold cursor-pointer transition-colors"
                          title="Copiar enlace privado de solo lectura para el influencer"
                        >
                          <Copy className="w-3 h-3 text-[#94713F]" />
                          <span>Copiar portal socio</span>
                        </button>
                        <a
                          href={`/partner/${encodeURIComponent(coupon.code)}?key=${encodeURIComponent(coupon.partnerToken)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white hover:bg-cream-50 border border-cream-200 text-stone-600 font-semibold transition-colors"
                          title="Abrir vista de solo lectura del socio"
                        >
                          <ExternalLink className="w-3 h-3 text-[#94713F]" />
                          <span>Abrir</span>
                        </a>
                      </>
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-[11px] bg-cream-50 border border-cream-200 rounded-2xl p-3">
                    <div>
                      <span className="text-stone-400 block">Canjes</span>
                      <span className="font-mono font-bold text-stone-900">
                        {coupon.usedCount}
                        {coupon.maxUses ? ` / ${coupon.maxUses}` : " / ∞"}
                      </span>
                    </div>
                    <div>
                      <span className="text-stone-400 block">Mínimo</span>
                      <span className="font-mono font-bold text-stone-900">
                        {coupon.minOrderAmount > 0
                          ? `S/ ${coupon.minOrderAmount.toFixed(0)}`
                          : "Sin mín."}
                      </span>
                    </div>
                    <div>
                      <span className="text-stone-400 block">Vence</span>
                      <span className="font-semibold text-stone-800">
                        {coupon.expiresAt
                          ? new Date(coupon.expiresAt).toLocaleDateString(
                              "es-PE",
                              { day: "2-digit", month: "short" },
                            )
                          : "Sin fecha"}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setConversionsCoupon(coupon)}
                      className="px-3.5 py-1.5 rounded-full bg-[#174B3D] hover:bg-[#123B30] text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <TrendingUp className="w-3 h-3 text-[#c6a26c]" />
                      <span>Conversiones y Pagos</span>
                      {convReport.balanceDuePen > 0 && (
                        <span className="px-1.5 py-0.2 rounded-full bg-amber-400 text-stone-950 text-[10px] font-bold">
                          S/ {convReport.balanceDuePen.toFixed(0)}
                        </span>
                      )}
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => openEditModal(coupon)}
                      className="px-3.5 py-1.5 rounded-full bg-stone-900 hover:bg-stone-800 text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Pencil className="w-3 h-3" />
                      <span>Editar</span>
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleToggleActive(coupon)}
                      className="px-3.5 py-1.5 rounded-full bg-cream-100 hover:bg-cream-200 text-stone-700 font-semibold cursor-pointer"
                    >
                      {coupon.isActive ? "Pausar" : "Activar"}
                    </button>
                  </div>

                  {confirmDeleteId === coupon.id ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleDelete(coupon)}
                        className="px-3 py-1 rounded-full bg-red-600 hover:bg-red-700 text-white text-[11px] font-bold cursor-pointer"
                      >
                        Confirmar
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2.5 py-1 rounded-full bg-stone-100 text-stone-600 text-[11px] font-semibold cursor-pointer"
                      >
                        Cancelar
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => setConfirmDeleteId(coupon.id)}
                      className="px-3 py-1.5 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-700 font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Eliminar</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
              </div>
              <PaginationBar
                page={safeCouponPage}
                totalPages={totalCouponPages}
                totalItems={filteredCoupons.length}
                pageSize={COUPONS_PAGE_SIZE}
                onPageChange={setPage}
                itemLabel="cupones"
              />
            </>
          )}
        </div>
      )}

      {/* Modal Crear / Editar Cupón (React Hook Form + Zod + Componentes Genéricos) */}
      {showModal && (
        <div
          className="fixed inset-0 z-[75] bg-black/65 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => !isSubmitting && setShowModal(false)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-cream-200 overflow-hidden max-h-[92vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 bg-[#174B3D] text-white flex items-center justify-between shrink-0">
              <div>
                <p className="text-[10px] uppercase tracking-widest text-[#c6a26c] font-bold">
                  Gestión de Campañas
                </p>
                <h3 className="font-serif text-lg font-bold">
                  {editingCoupon ? "Editar Cupón" : "Nuevo Cupón de Descuento"}
                </h3>
              </div>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => setShowModal(false)}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              noValidate
              onSubmit={handleSubmit(onSubmitCoupon)}
              className="p-6 space-y-4 text-xs overflow-y-auto"
            >
              <FormInput
                label="Código del Cupón"
                required
                placeholder="Ej. APOLENA15 o PETLOVER20"
                maxLength={32}
                className="font-mono uppercase tracking-wider"
                error={errors.code?.message}
                {...register("code", {
                  onChange: (e) => {
                    const cleaned = e.target.value
                      .toUpperCase()
                      .replace(/[^A-Z0-9_-]/g, "");
                    setValue("code", cleaned, { shouldValidate: true });
                  },
                })}
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
                <div className="space-y-1">
                  <label className="font-bold text-stone-800 text-xs block">
                    Tipo de Descuento <span className="text-red-600">*</span>
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setValue("type", "percentage", { shouldValidate: true })
                      }
                      className={`py-2.5 px-2.5 rounded-xl border font-bold inline-flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                        watchedType === "percentage"
                          ? "bg-[#174B3D] text-white border-[#174B3D]"
                          : "bg-cream-50 text-stone-700 border-cream-300 hover:bg-cream-100"
                      }`}
                    >
                      <Percent className="w-3.5 h-3.5" />
                      <span>Porcentaje</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setValue("type", "fixed", { shouldValidate: true })
                      }
                      className={`py-2.5 px-2.5 rounded-xl border font-bold inline-flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                        watchedType === "fixed"
                          ? "bg-[#174B3D] text-white border-[#174B3D]"
                          : "bg-cream-50 text-stone-700 border-cream-300 hover:bg-cream-100"
                      }`}
                    >
                      <BadgeDollarSign className="w-3.5 h-3.5" />
                      <span>S/ Fijo</span>
                    </button>
                  </div>
                  <FormFieldError message={errors.type?.message} />
                </div>

                <FormInput
                  label={
                    watchedType === "percentage"
                      ? "Porcentaje (1% - 100%)"
                      : "Monto Fijo en Soles (S/)"
                  }
                  required
                  type="number"
                  step={watchedType === "percentage" ? 1 : 0.5}
                  className="font-mono"
                  error={errors.value?.message}
                  {...register("value")}
                />
              </div>

              <FormSelect
                label="Alcance del cupón"
                helperText="Por defecto aplica a 1 sola unidad de 1 producto (protege contra compras múltiples con 1 cupón). Usa 'Todo el pedido' solo para campañas corporativas o especiales."
                error={errors.applyScope?.message}
                {...register("applyScope")}
              >
                <option value="single_unit">
                  1 unidad de 1 producto (Recomendado)
                </option>
                <option value="entire_order">
                  Todo el pedido / carrito completo
                </option>
              </FormSelect>

              {isFullCourtesyPercent && (
                <div className="px-3.5 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-900 leading-relaxed">
                  <strong>Cupón de cortesía (100%):</strong>{" "}
                  {watchedApplyScope === "entire_order" ? (
                    <>
                      Con alcance <strong>Todo el pedido</strong>, cubrirá el
                      100% de todas las unidades del carrito (ideal solo para
                      pedidos corporativos o canjes múltiples controlados).
                    </>
                  ) : (
                    <>
                      Cubrirá el 100% de <strong>1 sola unidad</strong> (si el
                      cliente agrega más unidades, pagará las adicionales). Con
                      1 unidad y envío gratis en Lima quedará en{" "}
                      <strong>S/ 0.00</strong> sin exigir voucher.
                    </>
                  )}{" "}
                  Recomendamos definir un <strong>Límite de usos</strong> (por
                  ejemplo, 1).
                </div>
              )}

              <FormInput
                label="Campaña / Nota interna (opcional)"
                placeholder="Ej. Colaboración Instagram @huellitas · Navidad"
                maxLength={140}
                error={errors.description?.message}
                {...register("description")}
              />

              {/* Comisión para Influencer / Empresa (opcional, 100% validado con RHF + Zod) */}
              <div className="p-4 rounded-2xl bg-[#FFFBF2] border border-[#E8DEC8] space-y-3">
                <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#174B3D]">
                  <Wallet className="w-3.5 h-3.5 text-[#94713F]" />
                  <span>Comisión para Influencer / Empresa (opcional)</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <FormInput
                    label="Nombre del influencer o empresa"
                    placeholder="Ej. @huellitasperu o Vet. San Borja"
                    maxLength={100}
                    error={errors.partnerName?.message}
                    {...register("partnerName")}
                  />
                  <FormInput
                    label="Yape / Plin / CCI de pago"
                    placeholder="Ej. Yape 999 888 777"
                    maxLength={120}
                    error={errors.partnerContact?.message}
                    {...register("partnerContact")}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-start">
                  <div className="space-y-1">
                    <label className="font-bold text-stone-800 text-xs block">
                      Esquema de comisión por conversión
                    </label>
                    <div className="grid grid-cols-3 gap-1">
                      {(
                        [
                          { id: "none", label: "Sin com." },
                          { id: "percentage", label: "% Neto" },
                          { id: "fixed", label: "S/ Fijo" },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            setValue("commissionType", opt.id, {
                              shouldValidate: true,
                            });
                            if (opt.id === "none") {
                              setValue("commissionValue", "", {
                                shouldValidate: true,
                              });
                              clearErrors("commissionValue");
                            }
                          }}
                          className={`py-2 px-2 rounded-xl border text-[11px] font-bold cursor-pointer transition-colors ${
                            watchedCommissionType === opt.id
                              ? "bg-[#174B3D] text-white border-[#174B3D]"
                              : "bg-white text-stone-700 border-cream-300 hover:bg-cream-100"
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {watchedCommissionType !== "none" && (
                    <FormInput
                      label={
                        watchedCommissionType === "percentage"
                          ? "Comisión (% sobre venta neta)"
                          : "Comisión fija (S/ por venta)"
                      }
                      required
                      type="number"
                      step={watchedCommissionType === "percentage" ? 0.5 : 1}
                      placeholder={
                        watchedCommissionType === "percentage" ? "10" : "20"
                      }
                      className="font-mono"
                      error={errors.commissionValue?.message}
                      {...register("commissionValue")}
                    />
                  )}
                </div>

                {watchedCommissionType !== "none" && (
                  <p className="text-[10px] text-stone-500 leading-relaxed">
                    Solo generan comisión las órdenes con{" "}
                    <strong>pago 100% verificado</strong>, no canceladas y monto
                    neto mayor a S/ 0.00.
                  </p>
                )}
              </div>

              {/* Imagen opcional del cupón / campaña */}
              <div className="space-y-1.5">
                <label className="font-bold text-stone-800 text-xs block">
                  Imagen de campaña / cupón{" "}
                  <span className="font-normal text-stone-400">(opcional)</span>
                </label>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleImageFileChange}
                  className="hidden"
                />

                {watchedImageUrl ? (
                  <div className="flex items-center gap-3 p-3 rounded-2xl bg-cream-50 border border-cream-200">
                    <div className="w-16 h-16 rounded-xl overflow-hidden border border-cream-300 bg-white shrink-0">
                      <img
                        src={watchedImageUrl}
                        alt="Vista previa del cupón"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="flex-1 min-w-0 space-y-1.5">
                      <p className="text-[11px] font-semibold text-stone-700 truncate">
                        Imagen adjunta lista para guardar
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-white hover:bg-cream-100 border border-cream-300 text-[11px] font-semibold text-stone-700 cursor-pointer"
                        >
                          <Upload className="w-3 h-3 text-[#174B3D]" />
                          <span>Cambiar</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setValue("imageUrl", null, {
                              shouldDirty: true,
                              shouldValidate: true,
                            });
                            clearErrors("imageUrl");
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-rose-50 hover:bg-rose-100 text-[11px] font-semibold text-rose-700 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Quitar</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className={`w-full p-4 rounded-2xl border-2 border-dashed transition-colors flex flex-col items-center justify-center gap-1.5 text-center cursor-pointer ${
                      errors.imageUrl
                        ? "border-red-400 bg-red-50/40"
                        : "border-cream-300 hover:border-[#174B3D]/50 bg-cream-50/70 hover:bg-cream-100/60"
                    }`}
                  >
                    <span className="w-9 h-9 rounded-xl bg-white border border-cream-200 flex items-center justify-center text-[#174B3D] shadow-2xs">
                      <ImagePlus className="w-4 h-4" />
                    </span>
                    <span className="text-xs font-bold text-stone-800">
                      Subir imagen del cupón o campaña
                    </span>
                    <span className="text-[11px] text-stone-500">
                      JPG, PNG o WEBP · Máx. 5 MB (opcional)
                    </span>
                  </button>
                )}

                <FormFieldError message={errors.imageUrl?.message} />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-start">
                <FormInput
                  label="Pedido mín. (S/)"
                  type="number"
                  step={1}
                  placeholder="0"
                  className="font-mono"
                  error={errors.minOrderAmount?.message}
                  {...register("minOrderAmount")}
                />
                <FormInput
                  label="Límite de usos"
                  type="number"
                  step={1}
                  placeholder="Ilimitado"
                  className="font-mono"
                  error={errors.maxUses?.message}
                  {...register("maxUses")}
                />
                <FormInput
                  label="Vence"
                  type="date"
                  icon={<Calendar className="w-3 h-3" />}
                  error={errors.expiresAt?.message}
                  {...register("expiresAt")}
                />
              </div>

              <FormCheckbox
                label="Cupón activo inmediatamente"
                error={errors.isActive?.message}
                {...register("isActive")}
              />

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-cream-200">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 rounded-full bg-cream-100 hover:bg-cream-200 text-stone-700 font-bold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2 rounded-full bg-[#174B3D] hover:bg-[#123B30] disabled:opacity-50 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {isSubmitting && (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  )}
                  <span>
                    {editingCoupon ? "Guardar Cambios" : "Crear Cupón"}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal de Conversiones y Liquidación de Pagos al Influencer */}
      {conversionsCoupon && (
        <CouponConversionsModal
          coupon={conversionsCoupon}
          orders={orders}
          payouts={payouts}
          onPayoutsChange={setPayouts}
          showToast={showToast}
          onClose={() => setConversionsCoupon(null)}
        />
      )}

      {/* Lightbox Vista Previa de Imagen de Cupón */}
      {previewLightbox && (
        <div
          className="fixed inset-0 z-[80] bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setPreviewLightbox(null)}
          role="dialog"
          aria-modal="true"
          aria-label={`Imagen del cupón ${previewLightbox.code}`}
        >
          <div
            className="relative max-w-xl w-full bg-white rounded-3xl overflow-hidden border border-cream-200 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3 bg-[#174B3D] text-white flex items-center justify-between">
              <span className="font-mono text-xs font-bold tracking-wider">
                Cupón {previewLightbox.code}
              </span>
              <button
                type="button"
                onClick={() => setPreviewLightbox(null)}
                className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 bg-cream-50 flex items-center justify-center">
              <img
                src={previewLightbox.url}
                alt={`Imagen de ${previewLightbox.code}`}
                className="max-h-[70vh] w-auto max-w-full object-contain rounded-xl shadow-sm"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
