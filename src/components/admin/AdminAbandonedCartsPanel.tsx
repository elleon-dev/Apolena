"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  ExternalLink,
  Image as ImageIcon,
  Loader2,
  MailCheck,
  MessageCircle,
  Phone,
  RefreshCw,
  Search,
  Send,
  ShoppingCart,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import type {
  AbandonedCartsFunnelResponse,
  FunnelRangeKey,
  LeadJourneyItem,
  LeadJourneyStage,
} from "@/app/api/admin/abandoned-carts/route";
import { AdminAbandonedRecoveryPanel } from "@/components/AdminAbandonedRecoveryPanel";
import { AdminCompleteManualOrderModal } from "@/components/admin/AdminCompleteManualOrderModal";

export interface AdminAbandonedCartsPanelProps {
  onRecoverableCountChange?: (count: number) => void;
  onOpenOrder?: (orderCode: string) => void;
  onOrderCreated?: (orderCode: string) => void;
  onEmailDispatched?: () => void;
}

const RANGE_OPTIONS: Array<{ key: FunnelRangeKey; label: string }> = [
  { key: "7d", label: "7 días" },
  { key: "30d", label: "30 días" },
  { key: "90d", label: "90 días" },
  { key: "all", label: "Todo" },
];

const STAGE_META: Record<
  LeadJourneyStage,
  {
    label: string;
    shortLabel: string;
    badgeClass: string;
  }
> = {
  whatsapp_requested: {
    label: "Pidió por WhatsApp",
    shortLabel: "WhatsApp",
    badgeClass:
      "bg-emerald-100 text-emerald-900 border-emerald-300",
  },
  in_checkout: {
    label: "Abandonó en Checkout",
    shortLabel: "En checkout",
    badgeClass:
      "bg-rose-50 text-rose-700 border-rose-200",
  },
  in_cart: {
    label: "Dejó en Carrito",
    shortLabel: "En carrito",
    badgeClass:
      "bg-amber-50 text-amber-800 border-amber-200",
  },
  preview_generated: {
    label: "Solo generó vista previa",
    shortLabel: "Vista previa",
    badgeClass:
      "bg-sky-50 text-sky-800 border-sky-200",
  },
  converted: {
    label: "Completó compra",
    shortLabel: "Compró",
    badgeClass:
      "bg-emerald-50 text-emerald-800 border-emerald-200",
  },
};

function formatRelativeTime(iso: string): string {
  const diffMs = Math.max(0, Date.now() - new Date(iso).getTime());
  const mins = Math.floor(diffMs / 60000);
  if (mins < 2) return "Hace instantes";
  if (mins < 60) return `Hace ${mins} min`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `Hace ${hours} h`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "Hace 1 día";
  return `Hace ${days} días`;
}

function buildLeadWhatsappRecoveryUrl(lead: LeadJourneyItem): string | null {
  const digits = (lead.phone || "").replace(/\D/g, "");
  if (digits.length < 9) return null;
  const fullNumber =
    digits.length === 9 && digits.startsWith("9") ? `51${digits}` : digits;

  const firstName = lead.name?.trim().split(/\s+/)[0] || "";
  const greeting = firstName ? `¡Hola ${firstName}!` : "¡Hola!";
  const subject =
    lead.productType === "fotolienzo"
      ? "tu Fotolienzo personalizado"
      : lead.productType === "retratos_artisticos"
        ? `tu retrato "${lead.styleName}"${lead.petName ? ` de ${lead.petName}` : ""}`
        : lead.productType === "mixto"
          ? "tu carrito personalizado"
          : `tu ${lead.productLabel || "producto"} "${lead.styleName}"${lead.petName ? ` de ${lead.petName}` : ""}`;

  const stagePrompt =
    lead.stage === "in_checkout"
      ? "Vimos que estuviste a un paso de confirmar tu pedido y quedó increíble."
      : lead.stage === "in_cart"
        ? "Vimos que guardaste tu diseño en tu carrito y quedó increíble."
        : "Vimos que creaste tu vista previa y quedó increíble.";

  const message = [
    `${greeting} Somos de Apolena Studio 🐾`,
    `${stagePrompt} Aquí puedes retomar ${subject} cuando quieras:`,
    lead.resumeUrl,
    "",
    "¿Te ayudamos a pedirlo por tarjeta, Yape, Plin o transferencia?",
  ].join("\n");

  return `https://wa.me/${fullNumber}?text=${encodeURIComponent(message)}`;
}

function LeadPreviewThumb({
  primaryUrl,
  fallbackUrls,
  alt,
}: {
  primaryUrl: string | null;
  fallbackUrls?: string[];
  alt: string;
}) {
  const candidates = useMemo(() => {
    const list: string[] = [];
    if (primaryUrl) list.push(primaryUrl);
    if (Array.isArray(fallbackUrls)) {
      for (const u of fallbackUrls) {
        if (u && !list.includes(u)) list.push(u);
      }
    }
    return list;
  }, [primaryUrl, fallbackUrls]);

  const [urlIndex, setUrlIndex] = useState(0);

  useEffect(() => {
    setUrlIndex(0);
  }, [primaryUrl]);

  const activeSrc = candidates[urlIndex] || null;

  return (
    <div className="w-14 h-16 rounded-xl overflow-hidden bg-[#F6F8F7] border border-[#E6ECE9] shrink-0 flex items-center justify-center">
      {activeSrc ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={activeSrc}
          alt={alt}
          className="w-full h-full object-cover"
          loading="lazy"
          onError={() => setUrlIndex((prev) => prev + 1)}
        />
      ) : (
        <ImageIcon className="w-5 h-5 text-stone-400" />
      )}
    </div>
  );
}

export function AdminAbandonedCartsPanel({
  onRecoverableCountChange,
  onOpenOrder,
  onOrderCreated,
  onEmailDispatched,
}: AdminAbandonedCartsPanelProps) {
  const [range, setRange] = useState<FunnelRangeKey>("30d");
  const [includeAdmins, setIncludeAdmins] = useState(false);
  const [data, setData] = useState<AbandonedCartsFunnelResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [stageFilter, setStageFilter] = useState<"all" | LeadJourneyStage>(
    "all",
  );
  const [productFilter, setProductFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [completingLead, setCompletingLead] = useState<LeadJourneyItem | null>(
    null,
  );
  const [cronRefreshKey, setCronRefreshKey] = useState(0);
  const [toast, setToast] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const loadData = useCallback(
    async (selectedRange: FunnelRangeKey, withAdmins: boolean) => {
      setIsLoading(true);
      setError(null);
      try {
        const res = await fetch(
          `/api/admin/abandoned-carts?range=${selectedRange}${withAdmins ? "&includeAdmins=1" : ""}`,
          { cache: "no-store" },
        );
        const json = await res.json();
        if (!res.ok) {
          throw new Error(
            json?.error || "No se pudo cargar el embudo de carritos.",
          );
        }
        setData(json);
        if (onRecoverableCountChange) {
          onRecoverableCountChange(json.funnel?.recoverableCount || 0);
        }
      } catch (err: any) {
        setError(err?.message || "Error al consultar carritos abandonados.");
      } finally {
        setIsLoading(false);
      }
    },
    [onRecoverableCountChange],
  );

  useEffect(() => {
    void loadData(range, includeAdmins);
  }, [range, includeAdmins, loadData]);

  const productFilterOptions = useMemo(() => {
    const leads = data?.leads || [];
    const counts = new Map<string, { label: string; count: number }>();
    counts.set("retratos_artisticos", {
      label: "Retratos Artísticos",
      count: 0,
    });
    counts.set("fotolienzo", { label: "Fotolienzo", count: 0 });
    for (const lead of leads) {
      const key = lead.productType || "retratos_artisticos";
      const existing = counts.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        counts.set(key, {
          label: lead.productLabel || key,
          count: 1,
        });
      }
    }
    return [
      { id: "all", label: "Todos los productos", count: leads.length },
      ...Array.from(counts.entries()).map(([id, info]) => ({
        id,
        label: info.label,
        count: info.count,
      })),
    ];
  }, [data]);

  const filteredLeads = useMemo(() => {
    const leads = data?.leads || [];
    const q = searchQuery.trim().toLowerCase();
    return leads.filter((lead) => {
      if (stageFilter !== "all" && lead.stage !== stageFilter) return false;
      if (productFilter !== "all" && lead.productType !== productFilter) {
        return false;
      }
      if (!q) return true;
      return (
        lead.email.toLowerCase().includes(q) ||
        (lead.cartId || "").toLowerCase().includes(q.replace(/^#/, "")) ||
        (lead.name || "").toLowerCase().includes(q) ||
        (lead.phone || "").toLowerCase().includes(q) ||
        (lead.petName || "").toLowerCase().includes(q) ||
        (lead.productLabel || "").toLowerCase().includes(q) ||
        (lead.variantSummary || "").toLowerCase().includes(q) ||
        lead.styleName.toLowerCase().includes(q)
      );
    });
  }, [data, stageFilter, productFilter, searchQuery]);

  const handleCopyResumeUrl = (lead: LeadJourneyItem) => {
    try {
      navigator.clipboard.writeText(lead.resumeUrl);
      setCopiedId(lead.id);
      setTimeout(() => {
        setCopiedId((prev) => (prev === lead.id ? null : prev));
      }, 2000);
    } catch {
      setToast({
        type: "error",
        text: "No se pudo copiar el enlace al portapapeles.",
      });
    }
  };

  const handleSendRecoveryEmail = async (lead: LeadJourneyItem) => {
    setSendingId(lead.id);
    setToast(null);
    try {
      const res = await fetch("/api/admin/abandoned-carts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: lead.email,
          name: lead.name,
          petName: lead.petName,
          themeName: lead.styleName,
          previewImageUrl: lead.previewImageUrl,
          resumeUrl: lead.resumeUrl,
          referenceId: lead.id,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error || "No se pudo enviar el correo.");
      }
      setToast({
        type: "success",
        text: json.message || `Correo enviado a ${lead.email}.`,
      });
      setData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          leads: prev.leads.map((item) =>
            item.id === lead.id
              ? {
                  ...item,
                  recoveryEmailStatus:
                    json.status === "sent" ? "sent" : "queued",
                  recoveryEmailAt: new Date().toISOString(),
                }
              : item,
          ),
        };
      });
      setCronRefreshKey((k) => k + 1);
      onEmailDispatched?.();
    } catch (err: any) {
      setToast({
        type: "error",
        text: err?.message || "Error al enviar correo de recuperación.",
      });
    } finally {
      setSendingId(null);
    }
  };

  const funnel = data?.funnel;

  return (
    <div className="space-y-6">
      {/* Barra superior: periodo + actualizar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 rounded-full bg-white border border-[#E6ECE9] shadow-2xs">
          {RANGE_OPTIONS.map((opt) => (
            <button
              key={opt.key}
              type="button"
              onClick={() => setRange(opt.key)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer ${
                range === opt.key
                  ? "bg-primary text-white shadow-xs"
                  : "text-stone-600 hover:text-stone-900"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-white border border-[#E6ECE9] text-[11px] font-semibold text-stone-700 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={includeAdmins}
              onChange={(e) => setIncludeAdmins(e.target.checked)}
              className="rounded border-stone-300 text-primary focus:ring-primary"
            />
            <span>Incluir pruebas admin</span>
          </label>

          <button
            type="button"
            onClick={() => {
              void loadData(range, includeAdmins);
              setCronRefreshKey((k) => k + 1);
            }}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white border border-[#E6ECE9] text-xs font-semibold text-stone-700 hover:bg-stone-50 transition-colors cursor-pointer disabled:opacity-60"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${isLoading ? "animate-spin" : ""}`}
            />
            <span>Actualizar</span>
          </button>
        </div>
      </div>

      {/* Feedback inline */}
      {toast && (
        <div
          className={`rounded-2xl border px-4 py-3 text-xs font-semibold flex items-center justify-between gap-3 ${
            toast.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-rose-50 border-rose-200 text-rose-800"
          }`}
        >
          <span>{toast.text}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-[11px] underline cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      )}

      {error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800">
          {error}
        </div>
      )}

      {/* KPIs del Embudo */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E6ECE9] rounded-3xl p-5 shadow-2xs">
          <div className="flex items-center justify-between text-stone-500 text-xs font-semibold">
            <span>Vistas Previas IA</span>
            <Sparkles className="w-4 h-4 text-primary" />
          </div>
          <p className="mt-2 font-serif text-3xl font-bold text-stone-900">
            {isLoading && !funnel ? "—" : funnel?.totalPortraitsGenerated ?? 0}
          </p>
          <p className="mt-1.5 text-[11px] text-stone-500">
            {funnel
              ? `${funnel.identifiedCreators} personas con correo · ${funnel.anonymousPortraits} anónimos`
              : "Cargando actividad..."}
          </p>
        </div>

        <div className="bg-white border border-[#E6ECE9] rounded-3xl p-5 shadow-2xs">
          <div className="flex items-center justify-between text-amber-700 text-xs font-semibold">
            <span>En Carrito (pendientes)</span>
            <ShoppingCart className="w-4 h-4 text-amber-600" />
          </div>
          <p className="mt-2 font-serif text-3xl font-bold text-stone-900">
            {isLoading && !funnel ? "—" : funnel?.inCartCount ?? 0}
          </p>
          <p className="mt-1.5 text-[11px] text-stone-500">
            {funnel
              ? `${funnel.previewToCartPct}% de creadores pasó al carrito`
              : "—"}
          </p>
        </div>

        <div className="bg-white border border-rose-200/80 rounded-3xl p-5 shadow-2xs">
          <div className="flex items-center justify-between text-rose-700 text-xs font-semibold">
            <span>Abandonaron en Checkout</span>
            <CreditCard className="w-4 h-4 text-rose-600" />
          </div>
          <p className="mt-2 font-serif text-3xl font-bold text-stone-900">
            {isLoading && !funnel ? "—" : funnel?.inCheckoutCount ?? 0}
          </p>
          <p className="mt-1.5 text-[11px] text-rose-700/80 font-medium">
            {funnel
              ? `S/ ${funnel.potentialRevenuePen.toFixed(0)} en carritos recuperables`
              : "—"}
          </p>
        </div>

        <div className="bg-white border border-emerald-200/80 rounded-3xl p-5 shadow-2xs">
          <div className="flex items-center justify-between text-emerald-800 text-xs font-semibold">
            <span>Compraron</span>
            <TrendingUp className="w-4 h-4 text-emerald-700" />
          </div>
          <p className="mt-2 font-serif text-3xl font-bold text-primary">
            {isLoading && !funnel ? "—" : funnel?.convertedCount ?? 0}
          </p>
          <p className="mt-1.5 text-[11px] text-emerald-700 font-medium">
            {funnel
              ? `${funnel.overallConversionPct}% conversión total · ${funnel.cartToOrderPct}% desde carrito`
              : "—"}
          </p>
        </div>
      </div>

      {/* Filtros y búsqueda */}
      <div className="bg-white border border-[#E6ECE9] rounded-3xl p-4 sm:p-5 shadow-2xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar por #ref, correo, WhatsApp, nombre, mascota o producto..."
              className="w-full pl-10 pr-4 py-2 rounded-full bg-[#F6F8F7]/70 border border-[#E6ECE9] text-xs text-stone-800 placeholder:text-stone-400 focus:outline-none focus:border-primary"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                {
                  id: "all",
                  label: `Todos (${data?.leads.length ?? 0})`,
                },
                {
                  id: "whatsapp_requested",
                  label: `WhatsApp (${funnel?.whatsappRequestedCount ?? 0})`,
                },
                {
                  id: "in_checkout",
                  label: `En checkout (${funnel?.inCheckoutCount ?? 0})`,
                },
                {
                  id: "in_cart",
                  label: `En carrito (${funnel?.inCartCount ?? 0})`,
                },
                {
                  id: "preview_generated",
                  label: `Vista previa (${funnel?.previewOnlyCount ?? 0})`,
                },
                {
                  id: "converted",
                  label: `Compró (${funnel?.convertedCount ?? 0})`,
                },
              ] as const
            ).map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={() => setStageFilter(chip.id)}
                className={`px-3 py-1.5 rounded-full text-[11px] font-bold transition-all cursor-pointer border ${
                  stageFilter === chip.id
                    ? "bg-primary text-white border-primary"
                    : "bg-white text-stone-600 border-[#E6ECE9] hover:border-stone-400"
                }`}
              >
                {chip.label}
              </button>
            ))}
          </div>
        </div>

        {/* Filtro dinámico por tipo de producto (actuales y futuros) */}
        <div className="pt-3 border-t border-[#E6ECE9] flex flex-wrap items-center gap-1.5 text-xs">
          <span className="text-[11px] font-bold uppercase tracking-wider text-stone-400 mr-1">
            Producto:
          </span>
          {productFilterOptions.map((opt) => {
            const isSelected = productFilter === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setProductFilter(opt.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold transition-all cursor-pointer border ${
                  isSelected
                    ? "bg-[#111816] text-white border-[#111816]"
                    : "bg-[#F6F8F7] text-stone-600 border-[#E6ECE9] hover:border-stone-300"
                }`}
              >
                <span>{opt.label}</span>
                <span
                  className={`px-1.5 rounded-full text-[10px] font-bold ${
                    isSelected
                      ? "bg-white/20 text-white"
                      : "bg-white text-stone-600 border border-[#E6ECE9]"
                  }`}
                >
                  {opt.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Lista de recorridos de usuarios */}
        {isLoading && !data ? (
          <div className="py-12 flex flex-col items-center justify-center gap-2 text-stone-500 text-xs">
            <Loader2 className="w-5 h-5 animate-spin text-primary" />
            <span>Analizando carritos y actividad del embudo...</span>
          </div>
        ) : filteredLeads.length === 0 ? (
          <div className="py-12 text-center text-xs text-stone-500">
            No hay registros en esta etapa para el periodo seleccionado.
          </div>
        ) : (
          <div className="divide-y divide-[#EFE7D8]">
            {filteredLeads.map((lead) => {
              const stageMeta = STAGE_META[lead.stage];
              const isRecoverable = lead.stage !== "converted";

              return (
                <div
                  key={lead.id}
                  className="py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  {/* Izquierda: miniatura + datos del usuario y dónde se quedó */}
                  <div className="flex items-start gap-3.5 min-w-0">
                    <LeadPreviewThumb
                      primaryUrl={lead.previewImageUrl}
                      fallbackUrls={lead.previewFallbackUrls}
                      alt={lead.styleName}
                    />

                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-stone-900 truncate">
                          {lead.name ||
                            (lead.isPlaceholderEmail
                              ? lead.phone || "Cliente por WhatsApp"
                              : lead.email)}
                        </span>
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[10px] font-bold ${stageMeta.badgeClass}`}
                        >
                          {stageMeta.label}
                        </span>
                        {lead.cartId && (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-stone-100 border border-stone-200 font-mono text-[10px] font-semibold text-stone-600">
                            #{lead.cartId.slice(0, 8).toUpperCase()}
                          </span>
                        )}
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#F6F8F7] border border-[#E6ECE9] text-[10px] font-semibold text-stone-700">
                          {lead.productLabel || "Retratos Artísticos"}
                        </span>
                        {lead.isGuest && (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-stone-100 border border-stone-200 text-[10px] font-semibold text-stone-600">
                            Invitado
                          </span>
                        )}
                      </div>

                      {(lead.name || lead.phone || lead.isPlaceholderEmail) && (
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-stone-500">
                          {lead.isPlaceholderEmail ? (
                            <span className="italic text-amber-700">
                              Sin correo aún (ingresar al completar orden)
                            </span>
                          ) : lead.name ? (
                            <span className="truncate">{lead.email}</span>
                          ) : null}
                          {lead.phone && (
                            <span className="inline-flex items-center gap-1 font-semibold text-emerald-800">
                              <Phone className="w-3 h-3 text-emerald-600 shrink-0" />
                              <span className="tabular-nums">{lead.phone}</span>
                            </span>
                          )}
                          {lead.shippingDraft?.district && (
                            <span className="text-[11px] text-stone-500">
                              · {String(lead.shippingDraft.district)}
                              {lead.shippingDraft?.department
                                ? `, ${String(lead.shippingDraft.department)}`
                                : ""}
                            </span>
                          )}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-stone-600">
                        <span className="font-semibold text-stone-800">
                          {lead.styleName}
                        </span>
                        {lead.petName && (
                          <span>· Mascota: {lead.petName}</span>
                        )}
                        {lead.sizeLabel && <span>· {lead.sizeLabel}</span>}
                        {lead.frameLabel && <span>· {lead.frameLabel}</span>}
                        {!lead.sizeLabel && lead.variantSummary && (
                          <span>· {lead.variantSummary}</span>
                        )}
                        {lead.portraitsGeneratedCount > 0 && (
                          <span className="text-stone-500">
                            · {lead.portraitsGeneratedCount}{" "}
                            {lead.portraitsGeneratedCount === 1
                              ? "retrato generado"
                              : "retratos generados"}
                          </span>
                        )}
                        {lead.itemCount > 0 && (
                          <span className="font-bold text-primary">
                            · S/ {lead.estimatedTotalPen.toFixed(0)} (
                            {lead.itemCount}{" "}
                            {lead.itemCount === 1 ? "ítem" : "ítems"})
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-stone-400">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {formatRelativeTime(lead.lastActivityAt)}
                        </span>

                        {lead.recoveryEmailStatus === "sent" && (
                          <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                            <MailCheck className="w-3.5 h-3.5" />
                            Correo enviado{" "}
                            {lead.recoveryEmailAt
                              ? `(${formatRelativeTime(lead.recoveryEmailAt)})`
                              : ""}
                          </span>
                        )}
                        {lead.recoveryEmailStatus === "queued" && (
                          <span className="inline-flex items-center gap-1 text-amber-700 font-semibold">
                            <Clock className="w-3 h-3" />
                            Correo en cola
                          </span>
                        )}
                        {lead.unsubscribed && (
                          <span className="text-rose-600 font-semibold">
                            · Solicitó baja de correos
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Derecha: acciones de recuperación */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {lead.stage === "converted" ? (
                      lead.orderCode && onOpenOrder ? (
                        <button
                          type="button"
                          onClick={() => onOpenOrder(lead.orderCode!)}
                          title="Ver esta orden en Gestión de Órdenes"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold border border-emerald-200 hover:border-emerald-300 transition-colors cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          <span>Venta cerrada · {lead.orderCode}</span>
                          <ExternalLink className="w-3 h-3 opacity-75 shrink-0" />
                        </button>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-50 text-emerald-700 text-xs font-bold border border-emerald-200">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {lead.orderCode
                            ? `Venta cerrada · ${lead.orderCode}`
                            : "Venta cerrada"}
                        </span>
                      )
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => handleCopyResumeUrl(lead)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-[#D1DBD6] text-stone-700 hover:bg-[#F6F8F7] text-[11px] font-bold transition-colors cursor-pointer"
                        >
                          {copiedId === lead.id ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                              <span className="text-emerald-700">Copiado</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>Copiar link</span>
                            </>
                          )}
                        </button>

                        <a
                          href={lead.resumeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-white border border-[#E6ECE9] text-stone-600 hover:text-stone-900 text-[11px] font-semibold transition-colors"
                          title="Abrir enlace de recuperación"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>

                        {isRecoverable && (() => {
                          const whatsappHref = buildLeadWhatsappRecoveryUrl(lead);
                          if (!whatsappHref) return null;
                          return (
                            <a
                              href={whatsappHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              title={`Escribir por WhatsApp a ${lead.phone}`}
                              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#25D366] hover:bg-[#1EBE5D] text-white text-[11px] font-bold shadow-xs transition-colors"
                            >
                              <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                              <span>WhatsApp</span>
                            </a>
                          );
                        })()}

                        {isRecoverable && (
                          <button
                            type="button"
                            onClick={() => setCompletingLead(lead)}
                            title="Registrar pago manual (Yape, Plin o Transferencia) y generar orden oficial"
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold shadow-xs transition-colors cursor-pointer"
                          >
                            <CreditCard className="w-3.5 h-3.5 shrink-0" />
                            <span>Registrar pago</span>
                          </button>
                        )}

                        {isRecoverable && !lead.unsubscribed && !lead.isPlaceholderEmail && (
                          <button
                            type="button"
                            onClick={() => void handleSendRecoveryEmail(lead)}
                            disabled={sendingId === lead.id}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-primary hover:bg-primary-600 text-white text-[11px] font-bold shadow-xs transition-colors cursor-pointer disabled:opacity-60"
                          >
                            {sendingId === lead.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Send className="w-3.5 h-3.5" />
                            )}
                            <span>
                              {lead.recoveryEmailStatus === "sent"
                                ? "Reenviar correo"
                                : "Enviar correo"}
                            </span>
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Recuperación Automática en lote (Cron diario 6:00 p.m. Perú) sincronizada en vivo */}
      <AdminAbandonedRecoveryPanel
        refreshKey={cronRefreshKey}
        onDispatched={() => {
          void loadData(range, includeAdmins);
          onEmailDispatched?.();
        }}
      />

      {/* Modal de Cierre Asistido / Pago Manual (Yape, Plin, Transferencia) */}
      <AdminCompleteManualOrderModal
        lead={completingLead}
        onClose={() => setCompletingLead(null)}
        onOpenOrder={onOpenOrder}
        onOrderCreated={(orderCode) => {
          setToast({
            type: "success",
            text: `Orden ${orderCode} creada con pago manual 100% verificado.`,
          });
          void loadData(range, includeAdmins);
          onOrderCreated?.(orderCode);
          onEmailDispatched?.();
        }}
      />
    </div>
  );
}
