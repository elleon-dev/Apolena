"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { OrderTrackingStepper } from "@/components/OrderTrackingStepper";
import { OrderItemsProgressList } from "@/components/OrderItemsProgressList";
import { OrderProductBadge } from "@/components/admin/orders/shared/OrderProductBadge";
import {
  resolveOrderFulfillmentMode,
  type OrderPackageItem,
} from "@/components/admin/orders/types";
import { EditOrderModal } from "@/components/EditOrderModal";
import { FormFieldError, FormTextarea } from "@/components/ui/FormFields";
import {
  Package,
  Plus,
  ExternalLink,
  CreditCard,
  MapPin,
  Star,
  Loader2,
  CheckCircle2,
  Search,
  Copy,
  Check,
  ShieldCheck,
  Truck,
  AlertCircle,
  Download,
  X,
  Pencil,
} from "lucide-react";
import type { OrderRecord, OrderStatus } from "@/lib/db-service";
import type { SessionUser } from "@/lib/auth";
import { formatMoney } from "@/lib/payments/currencies";
import { getPaymentMethodDisplayLabel } from "@/lib/payments/display";
import { parseDeliveryPinFromOrder } from "@/lib/delivery-location";
import {
  exportPrintReadyImage,
  exportWatermarkedPreviewImage,
  resolvePrintBleedSpec,
} from "@/lib/print-export";
import { getPetInscriptionCssStyle } from "@/lib/pet-inscription";

type StatusFilter = "all" | OrderStatus;

const trackingSearchSchema = z.object({
  query: z.string(),
});
type TrackingSearchFormValues = z.infer<typeof trackingSearchSchema>;

const reviewSchema = z.object({
  comment: z
    .string()
    .trim()
    .min(5, "Cuéntanos brevemente tu experiencia (mínimo 5 caracteres).")
    .max(600, "La reseña no puede superar los 600 caracteres."),
});
type ReviewFormValues = z.infer<typeof reviewSchema>;

function OrderReviewForm({
  orderId,
  onSaved,
  onCancel,
}: {
  orderId: string;
  onSaved: (updatedOrder: OrderRecord) => void;
  onCancel: () => void;
}) {
  const [rating, setRating] = useState(5);
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ReviewFormValues>({
    resolver: zodResolver(reviewSchema),
    defaultValues: { comment: "" },
  });

  const onSubmit = async (values: ReviewFormValues) => {
    setServerError(null);
    try {
      const res = await fetch("/api/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          order_id: orderId,
          rating,
          comment: values.comment.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.order) {
        setServerError(data?.error || "No se pudo guardar tu reseña.");
        return;
      }
      onSaved(data.order);
    } catch {
      setServerError("Error de conexión al publicar tu reseña.");
    }
  };

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      noValidate
      className="p-4 rounded-2xl bg-[#F6F8F7] border border-[#E6ECE9] space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-[#111816]">
          Califica tu pedido de Apolena
        </span>
        <div className="flex items-center gap-0.5" role="radiogroup" aria-label="Calificación">
          {[1, 2, 3, 4, 5].map((num) => (
            <button
              key={num}
              type="button"
              onClick={() => setRating(num)}
              aria-label={`${num} estrellas`}
              className="p-1 text-amber-500 cursor-pointer transition-transform hover:scale-110"
            >
              <Star
                className={`w-4 h-4 ${num <= rating ? "fill-current" : "text-[#CBD5D0]"}`}
              />
            </button>
          ))}
        </div>
      </div>

      <FormTextarea
        label="Tu comentario"
        required
        rows={2}
        placeholder="¿Qué te pareció la calidad de tu pedido y la entrega?"
        className="!bg-white !border-[#E6ECE9] focus:!border-primary"
        error={errors.comment?.message}
        {...register("comment")}
      />

      {serverError && <FormFieldError message={serverError} />}

      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          disabled={isSubmitting}
          className="px-4 py-2 rounded-full bg-white hover:bg-[#F6F8F7] border border-[#E6ECE9] text-xs font-semibold text-[#52605B] cursor-pointer transition-colors"
        >
          Cancelar
        </button>
        <button
          type="submit"
          disabled={isSubmitting}
          className="px-5 py-2 rounded-full bg-primary hover:bg-primary-600 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer transition-colors"
        >
          {isSubmitting ? "Publicando..." : "Publicar reseña"}
        </button>
      </div>
    </form>
  );
}

export default function CommonUserOrdersPage() {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [isSearchingTracking, setIsSearchingTracking] = useState(false);
  const [trackingLookupError, setTrackingLookupError] = useState<string | null>(
    null,
  );
  const [editingOrder, setEditingOrder] = useState<OrderRecord | null>(null);
  const [orderUpdateToast, setOrderUpdateToast] = useState<string | null>(null);
  const [copiedTrackingId, setCopiedTrackingId] = useState<string | null>(null);
  const [activeReviewOrderId, setActiveReviewOrderId] = useState<string | null>(
    null,
  );
  const [downloadingOrderId, setDownloadingOrderId] = useState<string | null>(
    null,
  );
  const [downloadingPreviewId, setDownloadingPreviewId] = useState<
    string | null
  >(null);
  const [previewArtwork, setPreviewArtwork] = useState<{
    order: OrderRecord;
    item?: OrderPackageItem;
    imageUrl: string;
    themeName: string;
  } | null>(null);

  const searchForm = useForm<TrackingSearchFormValues>({
    resolver: zodResolver(trackingSearchSchema),
    defaultValues: { query: "" },
  });
  const searchQuery = searchForm.watch("query") || "";

  useEffect(() => {
    if (!previewArtwork) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPreviewArtwork(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [previewArtwork]);

  const handleDownloadWatermarkedPreview = async (
    order: OrderRecord,
    explicitItem?: OrderPackageItem,
  ) => {
    const item = explicitItem || order.packages?.[0]?.items?.[0];
    if (!item) return;
    const previewSrc = item.generated_art_url || "/samples/cat-suit.jpg";
    const themeName = item.customizations?.theme_name || "Apolena";
    const petName =
      (item.customizations?.pet_inscription?.enabled &&
        item.customizations?.pet_inscription?.pet_name?.trim()) ||
      item.customizations?.pet_name?.trim() ||
      null;
    const petNameColor = item.customizations?.pet_inscription?.color || "white";

    setDownloadingPreviewId(order.id);
    try {
      const exported = await exportWatermarkedPreviewImage(
        previewSrc,
        themeName,
        petName,
        petNameColor,
      );
      const link = document.createElement("a");
      link.href = exported.dataUrl;
      link.download = `Apolena-Muestra-${order.order_code}.jpg`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch {
      window.open(previewSrc, "_blank", "noopener,noreferrer");
    } finally {
      setDownloadingPreviewId(null);
    }
  };

  const handleDownloadMemoryHd = async (
    order: OrderRecord,
    explicitItem?: OrderPackageItem,
  ) => {
    const item = explicitItem || order.packages?.[0]?.items?.[0];
    if (!item) return;
    const imageSrc =
      item.customizations?.master_art_url ||
      item.generated_art_url ||
      "/samples/cat-suit.jpg";
    const bleedSpec = resolvePrintBleedSpec(
      {
        sizeId: item.customizations?.size_id,
        cmDimensions:
          item.customizations?.cm_dimensions || item.customizations?.size_label,
      },
      0,
    );
    const inscriptionName = item.customizations?.pet_inscription?.enabled
      ? item.customizations?.pet_inscription?.pet_name?.trim() || null
      : null;
    const inscriptionColor =
      item.customizations?.pet_inscription?.color || "white";

    setDownloadingOrderId(order.id);
    try {
      const exported = await exportPrintReadyImage(
        imageSrc,
        bleedSpec.preset,
        item.customizations?.finish_mode === "museum-matte"
          ? "museum-matte"
          : "full-bleed",
        0,
        inscriptionName,
        inscriptionColor,
        {
          cropPosition: item.customizations?.crop_position || null,
          orientation: item.customizations?.orientation || null,
        },
      );
      const link = document.createElement("a");
      link.href = exported.blob
        ? URL.createObjectURL(exported.blob)
        : exported.dataUrl;
      link.download = `Apolena-Recuerdo-Digital-HD-${order.order_code}-${bleedSpec.faceWidthCm}x${bleedSpec.faceHeightCm}cm.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      if (exported.blob) setTimeout(() => URL.revokeObjectURL(link.href), 5000);
    } catch {
      window.open(imageSrc, "_blank", "noopener,noreferrer");
    } finally {
      setDownloadingOrderId(null);
    }
  };

  useEffect(() => {
    let active = true;
    const loadUserOrders = async () => {
      setIsLoading(true);
      try {
        const [meRes, ordersRes] = await Promise.all([
          fetch("/api/auth/me", { cache: "no-store" }),
          fetch("/api/orders", { cache: "no-store" }),
        ]);
        const meData = await meRes.json();
        const ordersData = await ordersRes.json();
        if (!active) return;
        if (meData?.user) setUser(meData.user);
        if (Array.isArray(ordersData?.orders)) setOrders(ordersData.orders);
      } catch {
        // ignore
      } finally {
        if (active) setIsLoading(false);
      }
    };
    loadUserOrders();
    return () => {
      active = false;
    };
  }, []);

  const handleLookupByTrackingId = async (values: TrackingSearchFormValues) => {
    const clean = values.query.trim().toUpperCase();
    setTrackingLookupError(null);
    if (!clean) return;

    const existsLocally = orders.some(
      (o) =>
        o.tracking_id.toUpperCase() === clean ||
        o.order_code.toUpperCase() === clean,
    );
    if (existsLocally) return;

    setIsSearchingTracking(true);
    try {
      const res = await fetch(
        `/api/orders/track/${encodeURIComponent(clean)}`,
        { cache: "no-store" },
      );
      const data = await res.json();
      if (!res.ok || !data?.order) {
        setTrackingLookupError(
          data?.error || `No encontramos una orden con el código "${clean}".`,
        );
        return;
      }
      setOrders((prev) => {
        if (prev.some((o) => o.id === data.order.id)) return prev;
        return [data.order, ...prev];
      });
    } catch {
      setTrackingLookupError("No se pudo consultar el código de seguimiento.");
    } finally {
      setIsSearchingTracking(false);
    }
  };

  const handleCopyTracking = (trackingId: string) => {
    navigator.clipboard?.writeText(trackingId);
    setCopiedTrackingId(trackingId);
    setTimeout(() => setCopiedTrackingId(null), 1800);
  };

  const isAdmin = user?.role === "admin" || user?.role === "super_admin";

  const filteredOrders = orders.filter((order) => {
    const matchesStatus =
      statusFilter === "all" ||
      (statusFilter === "delivered"
        ? order.status === "delivered" || order.status === "completed"
        : order.status === statusFilter);
    const q = searchQuery.trim().toLowerCase();
    const matchesQuery =
      !q ||
      order.tracking_id.toLowerCase().includes(q) ||
      order.order_code.toLowerCase().includes(q) ||
      order.packages?.[0]?.items?.[0]?.customizations?.theme_name
        ?.toLowerCase()
        .includes(q);
    return matchesStatus && matchesQuery;
  });

  const countByStatus = (st: OrderStatus) =>
    st === "delivered"
      ? orders.filter(
          (o) => o.status === "delivered" || o.status === "completed",
        ).length
      : orders.filter((o) => o.status === st).length;

  const filterTabs: Array<{
    key: StatusFilter;
    label: string;
    count: number;
  }> = [
    { key: "all", label: "Todas", count: orders.length },
    { key: "pending", label: "Pendientes", count: countByStatus("pending") },
    {
      key: "manufacturing",
      label: "Fabricación",
      count: countByStatus("manufacturing"),
    },
    {
      key: "in_transit",
      label: "En camino",
      count: countByStatus("in_transit"),
    },
    {
      key: "delivered",
      label: "Entregados",
      count: countByStatus("delivered"),
    },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F8F7] text-[#111816]">
      <Header />

      <main className="flex-1 max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 w-full space-y-6">
        {/* Cabecera editorial limpia */}
        <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[#E6ECE9]">
          <div className="space-y-1">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-primary">
              {user ? `Hola, ${user.name}` : "Seguimiento de pedidos"}
            </p>
            <h1 className="font-serif text-3xl sm:text-4xl font-bold tracking-tight text-[#111816]">
              Mis Pedidos
            </h1>
            <p className="text-xs sm:text-sm text-[#52605B]">
              Revisa el avance de fabricación, envío y entrega de tus pedidos en
              tiempo real.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {isAdmin && (
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-white hover:bg-[#F6F8F7] border border-[#E6ECE9] text-xs font-semibold text-[#111816] transition-colors"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-primary" />
                <span>Dashboard Admin</span>
              </Link>
            )}
            <Link
              href="/productos"
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-primary hover:bg-primary-600 text-white text-xs font-semibold transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Nuevo pedido</span>
            </Link>
          </div>
        </header>

        {/* Buscador + filtros por etapa */}
        <section className="bg-white border border-[#E6ECE9] rounded-3xl p-4 sm:p-5 shadow-xs space-y-4">
          <form
            onSubmit={searchForm.handleSubmit(handleLookupByTrackingId)}
            noValidate
            className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5"
          >
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#7E8B86] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                aria-label="Buscar por código de orden, Tracking ID o diseño"
                placeholder="Buscar por código de orden, Tracking ID o diseño..."
                className="w-full pl-10 pr-4 py-2.5 rounded-full bg-[#F6F8F7] border border-[#E6ECE9] text-xs sm:text-sm text-[#111816] placeholder:text-[#7E8B86] focus:border-primary focus:bg-white focus:outline-none transition-colors"
                {...searchForm.register("query", {
                  onChange: () => setTrackingLookupError(null),
                })}
              />
            </div>
            <button
              type="submit"
              disabled={isSearchingTracking}
              className="px-5 py-2.5 rounded-full bg-primary hover:bg-primary-600 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors shrink-0 cursor-pointer"
            >
              {isSearchingTracking ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Buscando...</span>
                </>
              ) : (
                <>
                  <Search className="w-3.5 h-3.5" />
                  <span>Rastrear código</span>
                </>
              )}
            </button>
          </form>

          {trackingLookupError && (
            <div className="px-3.5 py-2.5 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{trackingLookupError}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-1.5">
            {filterTabs.map((tab) => {
              const active = statusFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setStatusFilter(tab.key)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? "bg-[#111816] text-white"
                      : "bg-[#F6F8F7] text-[#52605B] hover:text-[#111816] border border-[#E6ECE9]"
                  }`}
                >
                  {tab.label}{" "}
                  <span className={active ? "text-white/75" : "text-[#7E8B86]"}>
                    ({tab.count})
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Lista de órdenes */}
        {isLoading ? (
          <div className="bg-white border border-[#E6ECE9] rounded-3xl p-12 text-center space-y-3 shadow-xs">
            <Loader2 className="w-6 h-6 animate-spin text-primary mx-auto" />
            <p className="text-xs sm:text-sm text-[#52605B]">
              Cargando tus pedidos...
            </p>
          </div>
        ) : filteredOrders.length === 0 ? (
          <div className="bg-white border border-[#E6ECE9] rounded-3xl p-10 sm:p-12 text-center space-y-4 shadow-xs">
            <div className="w-12 h-12 rounded-2xl bg-[#F6F8F7] border border-[#E6ECE9] text-primary flex items-center justify-center mx-auto">
              <Package className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <h2 className="font-serif text-2xl font-bold text-[#111816]">
                {orders.length === 0
                  ? "Aún no tienes pedidos registrados"
                  : "No hay pedidos con este filtro"}
              </h2>
              <p className="text-xs sm:text-sm text-[#52605B] max-w-md mx-auto leading-relaxed">
                {orders.length === 0
                  ? "Explora nuestro catálogo y personaliza tu primer cuadro o fotolienzo en minutos."
                  : "Prueba seleccionando 'Todas' o busca otro código de orden."}
              </p>
            </div>
            <div className="pt-1">
              <Link
                href="/productos"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-primary hover:bg-primary-600 text-white text-xs sm:text-sm font-semibold transition-colors"
              >
                <span>Explorar catálogo</span>
              </Link>
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            {filteredOrders.map((order) => {
              const item = order.packages?.[0]?.items?.[0];
              const existingReview = order.reviews?.[0];
              const isDeliveredOrDone =
                order.status === "delivered" || order.status === "completed";
              const isShippedOrDone =
                order.status === "in_transit" || isDeliveredOrDone;
              const canReview = isDeliveredOrDone && !existingReview;
              const isPaidFull = order.payment_status === "paid_full";
              const isOrderOwner = Boolean(
                user && order.buyer_id && user.id === order.buyer_id,
              );
              const canDownloadCleanHd =
                isDeliveredOrDone && isPaidFull && isOrderOwner;
              const codeToCopy = isShippedOrDone
                ? order.tracking_id
                : order.order_code;

              return (
                <article
                  key={order.id}
                  className="bg-white border border-[#E6ECE9] rounded-3xl p-5 sm:p-7 shadow-xs space-y-5"
                >
                  {/* Barra superior de la orden */}
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b border-[#E6ECE9]">
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm sm:text-base font-bold text-[#111816]">
                          {order.order_code}
                        </span>
                        <OrderProductBadge order={order} />

                        {order.status === "cancelled" ||
                        order.payment_status === "refunded" ? (
                          <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-red-50 text-red-700 font-semibold border border-red-200">
                            {order.payment_status === "refunded"
                              ? "Cancelada · Reembolsada"
                              : "Cancelada"}
                          </span>
                        ) : isDeliveredOrDone ? (
                          <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-[#EBF2EE] text-primary font-semibold border border-primary/20 inline-flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Entregado</span>
                          </span>
                        ) : (
                          <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-[#F6F8F7] text-[#52605B] font-semibold border border-[#E6ECE9]">
                            {isPaidFull
                              ? "Pago verificado"
                              : "Pago en verificación"}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5 text-xs text-[#52605B]">
                        <span>
                          {new Date(order.created_at).toLocaleDateString(
                            "es-PE",
                            {
                              day: "2-digit",
                              month: "short",
                              year: "numeric",
                            },
                          )}
                        </span>
                        <span className="text-[#CBD5D0]">•</span>
                        <button
                          type="button"
                          onClick={() => handleCopyTracking(codeToCopy)}
                          className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-primary hover:underline cursor-pointer"
                          title="Copiar código"
                        >
                          <span>
                            {isShippedOrDone ? "Tracking:" : "Código:"}{" "}
                            {codeToCopy}
                          </span>
                          {copiedTrackingId === codeToCopy ? (
                            <Check className="w-3 h-3" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                        </button>

                        {isShippedOrDone && order.packages?.[0]?.courier && (
                          <>
                            <span className="text-[#CBD5D0]">•</span>
                            <span className="inline-flex items-center gap-1 text-[#111816] font-medium">
                              <Truck className="w-3 h-3 text-primary" />
                              <span>{order.packages[0].courier}</span>
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {order.status === "pending" &&
                        order.payment_status !== "refunded" &&
                        isOrderOwner && (
                          <button
                            type="button"
                            onClick={() => setEditingOrder(order)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#F6F8F7] hover:bg-[#EBF2EE] border border-[#E6ECE9] text-xs font-semibold text-[#111816] transition-colors cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5 text-primary" />
                            <span>
                              {order.payment_status === "paid_full"
                                ? "Editar entrega"
                                : "Editar datos"}
                            </span>
                          </button>
                        )}
                      <Link
                        href={`/track/${codeToCopy}`}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white hover:border-primary/40 border border-[#E6ECE9] text-xs font-semibold text-primary transition-colors"
                      >
                        <span>Ver seguimiento</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  </div>

                  {/* Stepper de etapas */}
                  <OrderTrackingStepper
                    status={order.status}
                    paymentStatus={order.payment_status}
                    createdAt={order.created_at}
                    paymentVerifiedAt={
                      order.paymentTransactions?.find((t) => t.verified_at)
                        ?.verified_at || null
                    }
                    manufacturingStartedAt={order.manufacturing_started_at}
                    shippedAt={order.shipped_at}
                    deliveredAt={order.delivered_at}
                    completedAt={order.completed_at}
                    productFulfillmentMode={resolveOrderFulfillmentMode(order)}
                  />

                  {/* Productos del pedido */}
                  <OrderItemsProgressList
                    order={order}
                    onPreviewItem={(it) =>
                      setPreviewArtwork({
                        order,
                        item: it,
                        imageUrl:
                          it.generated_art_url || "/samples/cat-suit.jpg",
                        themeName:
                          it.customizations?.theme_name || "Arte Personalizado",
                      })
                    }
                    onDownloadWatermarked={(it) =>
                      handleDownloadWatermarkedPreview(order, it)
                    }
                    onDownloadCleanHd={(it) =>
                      handleDownloadMemoryHd(order, it)
                    }
                    canDownloadCleanHd={canDownloadCleanHd}
                    isDownloadingPreview={downloadingPreviewId === order.id}
                    isDownloadingCleanHd={downloadingOrderId === order.id}
                  />

                  {/* Resumen compacto de Pago y Entrega */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1 text-xs">
                    <div className="p-4 rounded-2xl bg-[#F6F8F7] border border-[#E6ECE9] space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-[#52605B]">
                          <CreditCard className="w-3.5 h-3.5 text-primary" />
                          <span>Total del pedido</span>
                        </span>
                        <span className="font-bold text-sm text-[#111816]">
                          S/ {order.total_amount.toFixed(2)}
                        </span>
                      </div>

                      <div className="w-full h-1.5 rounded-full bg-[#E6ECE9] overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            isPaidFull
                              ? "w-full bg-primary"
                              : order.remaining_amount > 0
                                ? "w-1/2 bg-amber-500"
                                : "w-full bg-amber-500"
                          }`}
                        />
                      </div>

                      {order.remaining_amount > 0 ? (
                        <div className="flex items-center justify-between text-[11px] text-[#52605B]">
                          <span>
                            Adelanto: S/ {order.advance_amount.toFixed(2)}
                          </span>
                          <span>
                            Saldo: S/ {order.remaining_amount.toFixed(2)} (
                            {isPaidFull ? "Pagado" : "Contraentrega"})
                          </span>
                        </div>
                      ) : (
                        (() => {
                          const primaryTx = order.paymentTransactions?.[0];
                          const txCurrency = primaryTx?.currency || "PEN";
                          const displayAmount = Number(
                            primaryTx?.amount ?? order.total_amount,
                          );
                          return (
                            <div className="flex items-center justify-between text-[11px] text-[#52605B]">
                              <span>
                                {getPaymentMethodDisplayLabel(
                                  order.payment_method,
                                )}
                              </span>
                              <span className="font-semibold text-primary">
                                {formatMoney(displayAmount, txCurrency)} ·{" "}
                                {isPaidFull ? "Verificado" : "En verificación"}
                              </span>
                            </div>
                          );
                        })()
                      )}
                    </div>

                    {(() => {
                      const parsedLoc = parseDeliveryPinFromOrder(
                        order.shipping?.reference,
                        item?.customizations?.delivery_location,
                        order.shipping,
                      );
                      return (
                        <div className="p-4 rounded-2xl bg-[#F6F8F7] border border-[#E6ECE9] flex flex-col justify-between gap-2">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-start gap-2 min-w-0">
                              <MapPin className="w-3.5 h-3.5 text-primary shrink-0 mt-0.5" />
                              <span className="text-[#111816] font-medium leading-snug">
                                {[
                                  order.shipping?.address,
                                  order.shipping?.district,
                                ]
                                  .filter(Boolean)
                                  .join(", ")}
                              </span>
                            </div>
                            {parsedLoc.pin && (
                              <a
                                href={parsedLoc.pin.googleMapsUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white hover:border-primary/40 border border-[#E6ECE9] text-primary font-semibold text-[11px] shrink-0 transition-colors"
                              >
                                <span>Mapa</span>
                                <ExternalLink className="w-2.5 h-2.5" />
                              </a>
                            )}
                          </div>
                          {parsedLoc.cleanReference && (
                            <p className="text-[11px] text-[#52605B] pl-5 truncate">
                              Ref: {parsedLoc.cleanReference}
                            </p>
                          )}
                        </div>
                      );
                    })()}
                  </div>

                  {/* Reseña del cliente */}
                  {existingReview && (
                    <div className="p-4 rounded-2xl bg-[#F6F8F7] border border-[#E6ECE9] text-xs space-y-1">
                      <div className="flex items-center gap-1 text-amber-500">
                        {Array.from({ length: existingReview.rating }).map(
                          (_, i) => (
                            <Star
                              key={i}
                              className="w-3.5 h-3.5 fill-current"
                            />
                          ),
                        )}
                        <span className="text-[#111816] font-semibold ml-1.5">
                          Tu reseña verificada
                        </span>
                      </div>
                      <p className="text-[#52605B] italic">
                        &ldquo;{existingReview.comment}&rdquo;
                      </p>
                    </div>
                  )}

                  {canReview && (
                    <div className="pt-2 border-t border-[#E6ECE9]">
                      {activeReviewOrderId === order.id ? (
                        <OrderReviewForm
                          orderId={order.id}
                          onSaved={(updatedOrder) => {
                            setOrders((prev) =>
                              prev.map((o) =>
                                o.id === order.id ? updatedOrder : o,
                              ),
                            );
                            setActiveReviewOrderId(null);
                          }}
                          onCancel={() => setActiveReviewOrderId(null)}
                        />
                      ) : (
                        <button
                          type="button"
                          onClick={() => setActiveReviewOrderId(order.id)}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline cursor-pointer"
                        >
                          <Star className="w-3.5 h-3.5 text-amber-500" />
                          <span>Dejar una reseña sobre mi pedido</span>
                        </button>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}

        {/* Modal de Vista Previa */}
        {previewArtwork && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-4"
            onClick={() => setPreviewArtwork(null)}
            role="dialog"
            aria-modal="true"
            aria-label="Vista previa de la obra"
          >
            <div
              className="relative w-full max-w-lg rounded-3xl bg-white border border-[#E6ECE9] shadow-2xl p-4 sm:p-5 space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#52605B] block">
                    Muestra protegida con marca de agua
                  </span>
                  <h4 className="font-serif text-base sm:text-lg font-bold text-[#111816] truncate">
                    {previewArtwork.themeName} · {previewArtwork.order.order_code}
                  </h4>
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewArtwork(null)}
                  aria-label="Cerrar vista previa"
                  className="p-2 rounded-full bg-[#F6F8F7] hover:bg-[#E6ECE9] text-[#52605B] hover:text-[#111816] transition-colors shrink-0 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="rounded-2xl overflow-hidden bg-[#111816] border border-[#E6ECE9] max-h-[65vh] flex items-center justify-center">
                <div className="relative inline-block max-w-full">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={previewArtwork.imageUrl}
                    alt={`Muestra de ${previewArtwork.themeName}`}
                    draggable={false}
                    onContextMenu={(e) => e.preventDefault()}
                    className="max-h-[65vh] w-auto object-contain select-none block"
                  />
                  {previewArtwork.item?.customizations?.pet_inscription
                    ?.enabled &&
                    previewArtwork.item.customizations.pet_inscription
                      .pet_name && (
                      <span
                        className="font-brush pointer-events-none select-none absolute bottom-7 right-7 -rotate-[6.5deg] text-2xl sm:text-4xl tracking-wide leading-none"
                        style={getPetInscriptionCssStyle(
                          previewArtwork.item.customizations.pet_inscription
                            .color,
                        )}
                      >
                        {
                          previewArtwork.item.customizations.pet_inscription
                            .pet_name
                        }
                      </span>
                    )}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() =>
                    handleDownloadWatermarkedPreview(
                      previewArtwork.order,
                      previewArtwork.item,
                    )
                  }
                  disabled={downloadingPreviewId === previewArtwork.order.id}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-primary hover:bg-primary-600 disabled:opacity-60 text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  {downloadingPreviewId === previewArtwork.order.id ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {downloadingPreviewId === previewArtwork.order.id
                      ? "Preparando muestra..."
                      : "Descargar muestra"}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewArtwork(null)}
                  className="px-4 py-2 rounded-full bg-white hover:bg-[#F6F8F7] border border-[#E6ECE9] text-[#52605B] text-xs font-semibold transition-colors cursor-pointer"
                >
                  Cerrar
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Toast flotante */}
        {orderUpdateToast && (
          <div className="fixed bottom-6 right-6 z-50 px-5 py-3 rounded-2xl bg-[#111816] text-white text-xs font-semibold shadow-xl flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{orderUpdateToast}</span>
          </div>
        )}

        {/* Modal de Edición de Orden (solo en estado Pendiente) */}
        <EditOrderModal
          mode="buyer"
          order={editingOrder}
          open={Boolean(editingOrder)}
          onClose={() => setEditingOrder(null)}
          onOrderUpdated={(updatedOrder) => {
            setOrders((prev) =>
              prev.map((o) => (o.id === updatedOrder.id ? updatedOrder : o)),
            );
            setOrderUpdateToast(
              `Datos de la orden ${updatedOrder.order_code} actualizados correctamente.`,
            );
            setTimeout(() => setOrderUpdateToast(null), 4000);
          }}
        />
      </main>

      <Footer />
    </div>
  );
}
