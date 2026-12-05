"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Eye,
  Link2,
  Loader2,
  Lock,
  Receipt,
  RefreshCw,
  TrendingUp,
  Wallet,
  X,
  Calendar,
} from "lucide-react";
import type { ProductType } from "@/lib/db-service";
import type { ConversionPayoutStatus } from "@/lib/coupon-commissions";
import { OrderProductBadge } from "@/components/admin/orders/shared/OrderProductBadge";

interface PartnerPortalData {
  coupon: {
    code: string;
    type: "percentage" | "fixed";
    value: number;
    description: string | null;
    imageUrl: string | null;
    partnerName: string;
    commissionType: "none" | "percentage" | "fixed";
    commissionValue: number;
    isActive: boolean;
    expiresAt: string | null;
  };
  summary: {
    validConversions: number;
    pendingVerificationCount: number;
    excludedCount: number;
    netSalesPen: number;
    totalCommissionEarnedPen: number;
    totalPaidToPartnerPen: number;
    balanceDuePen: number;
  };
  conversions: {
    orderCode: string;
    createdAt: string;
    productType: ProductType;
    netSalePen: number;
    commissionPen: number;
    payoutStatus: ConversionPayoutStatus;
    paidAt: string | null;
  }[];
  payouts: {
    id: string;
    amountPaid: number;
    paymentMethod: string;
    operationNumber: string | null;
    proofImageUrl: string | null;
    notes: string | null;
    orderCount: number;
    paidAt: string;
  }[];
}

const PAYOUT_METHOD_LABELS: Record<string, string> = {
  yape: "Yape",
  plin: "Plin",
  bank_transfer: "Transferencia Bancaria",
  other: "Otro",
};

function PartnerPortalContent() {
  const params = useParams<{ code: string }>();
  const searchParams = useSearchParams();
  const code = String(params?.code || "").toUpperCase();
  const key = searchParams.get("key") || "";

  const [data, setData] = useState<PartnerPortalData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [copiedRef, setCopiedRef] = useState(false);
  const [voucherPreview, setVoucherPreview] = useState<string | null>(null);

  const loadPortal = useCallback(async () => {
    if (!code || !key) {
      setError("Enlace privado incompleto. Solicita tu enlace actualizado al equipo de Apolena.");
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ key });
      if (dateFrom) qs.set("from", dateFrom);
      if (dateTo) qs.set("to", dateTo);

      const res = await fetch(
        `/api/partner/${encodeURIComponent(code)}?${qs.toString()}`,
        { cache: "no-store" },
      );
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "No tienes acceso a este portal.");
        setData(null);
        return;
      }
      setData(json as PartnerPortalData);
    } catch {
      setError("Error de conexión al cargar tu portal de socio.");
    } finally {
      setIsLoading(false);
    }
  }, [code, key, dateFrom, dateTo]);

  useEffect(() => {
    void loadPortal();
  }, [loadPortal]);

  const referralUrl =
    typeof window !== "undefined" && data?.coupon?.code
      ? `${window.location.origin}/?coupon=${encodeURIComponent(data.coupon.code)}`
      : `https://www.apolena.shop/?coupon=${encodeURIComponent(code)}`;

  const handleCopyReferralLink = () => {
    navigator.clipboard?.writeText(referralUrl);
    setCopiedRef(true);
    setTimeout(() => setCopiedRef(false), 2000);
  };

  return (
    <div className="min-h-screen bg-[#FFFBF2] text-[#141414]">
      {/* Top Brand Bar */}
      <header className="bg-white/95 backdrop-blur border-b border-[#E8DEC8] sticky top-0 z-30">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <Link href="/" className="relative w-36 h-10 shrink-0">
            <Image
              src="/logo-green.png"
              alt="Apolena"
              fill
              className="object-contain object-left"
              priority
            />
          </Link>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#174B3D]/10 text-[#174B3D] text-[11px] font-bold border border-[#174B3D]/20">
            <Lock className="w-3 h-3 text-[#94713F]" />
            <span>Portal de Socios (Solo Lectura)</span>
          </span>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6">
        {isLoading && !data ? (
          <div className="bg-white border border-[#E8DEC8] rounded-3xl p-12 text-center space-y-3 shadow-soft">
            <Loader2 className="w-7 h-7 animate-spin text-[#174B3D] mx-auto" />
            <p className="text-sm font-semibold text-stone-700">
              Cargando reporte de conversiones...
            </p>
          </div>
        ) : error ? (
          <div className="bg-white border border-rose-200 rounded-3xl p-10 text-center space-y-3 shadow-soft max-w-lg mx-auto">
            <Lock className="w-8 h-8 text-rose-500 mx-auto" />
            <h1 className="font-serif text-xl font-bold text-stone-900">
              Acceso Restringido
            </h1>
            <p className="text-xs text-stone-600 leading-relaxed">{error}</p>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#174B3D] text-white text-xs font-bold mt-2"
            >
              Volver a Apolena
            </Link>
          </div>
        ) : data ? (
          <>
            {/* Hero Partner Card */}
            <div className="bg-white border border-[#E8DEC8] rounded-3xl p-6 shadow-soft flex flex-col md:flex-row md:items-center justify-between gap-5">
              <div className="flex items-center gap-4 min-w-0">
                {data.coupon.imageUrl && (
                  <div className="w-16 h-16 rounded-2xl overflow-hidden border border-[#E8DEC8] bg-cream-50 shrink-0 shadow-xs">
                    <img
                      src={data.coupon.imageUrl}
                      alt={data.coupon.partnerName}
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-full bg-[#174B3D] text-white font-mono text-xs font-bold">
                      {data.coupon.code}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-900 text-[11px] font-bold">
                      Descuento cliente:{" "}
                      {data.coupon.type === "percentage"
                        ? `${data.coupon.value}%`
                        : `S/ ${data.coupon.value.toFixed(2)}`}
                    </span>
                    {data.coupon.commissionType !== "none" && (
                      <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-900 text-[11px] font-bold">
                        Tu comisión:{" "}
                        {data.coupon.commissionType === "percentage"
                          ? `${data.coupon.commissionValue}% por venta neta`
                          : `S/ ${data.coupon.commissionValue.toFixed(2)} por conversión`}
                      </span>
                    )}
                  </div>
                  <h1 className="font-serif text-2xl sm:text-3xl font-bold text-[#174B3D] truncate">
                    {data.coupon.partnerName}
                  </h1>
                  {data.coupon.description && (
                    <p className="text-xs text-stone-500">
                      {data.coupon.description}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleCopyReferralLink}
                  className="px-4 py-2.5 rounded-full bg-[#174B3D] hover:bg-[#123B30] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-soft cursor-pointer transition-colors"
                >
                  {copiedRef ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#c6a26c]" />
                      <span>Link copiado</span>
                    </>
                  ) : (
                    <>
                      <Link2 className="w-3.5 h-3.5 text-[#c6a26c]" />
                      <span>Copiar mi link de campaña</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => void loadPortal()}
                  disabled={isLoading}
                  className="p-2.5 rounded-full bg-cream-50 hover:bg-cream-100 border border-[#E8DEC8] text-[#174B3D] cursor-pointer"
                  title="Actualizar datos"
                >
                  <RefreshCw
                    className={`w-4 h-4 ${isLoading ? "animate-spin" : ""}`}
                  />
                </button>
              </div>
            </div>

            {/* KPIs */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
              <div className="bg-white border border-[#E8DEC8] rounded-2xl p-4 shadow-xs">
                <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500 block">
                  Conversiones válidas
                </span>
                <p className="font-serif text-2xl sm:text-3xl font-bold text-stone-900 mt-1">
                  {data.summary.validConversions}
                </p>
                {data.summary.pendingVerificationCount > 0 && (
                  <span className="text-[10px] text-amber-700 font-semibold">
                    +{data.summary.pendingVerificationCount} por verificar
                  </span>
                )}
              </div>

              <div className="bg-white border border-[#E8DEC8] rounded-2xl p-4 shadow-xs">
                <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500 block">
                  Ventas netas
                </span>
                <p className="font-serif text-2xl sm:text-3xl font-bold text-stone-900 mt-1">
                  S/ {data.summary.netSalesPen.toFixed(2)}
                </p>
              </div>

              <div className="bg-white border border-[#E8DEC8] rounded-2xl p-4 shadow-xs">
                <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500 block">
                  Comisión total
                </span>
                <p className="font-serif text-2xl sm:text-3xl font-bold text-[#174B3D] mt-1">
                  S/ {data.summary.totalCommissionEarnedPen.toFixed(2)}
                </p>
              </div>

              <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-4 shadow-xs">
                <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 block">
                  Ya pagado
                </span>
                <p className="font-serif text-2xl sm:text-3xl font-bold text-emerald-800 mt-1">
                  S/ {data.summary.totalPaidToPartnerPen.toFixed(2)}
                </p>
              </div>

              <div className="col-span-2 sm:col-span-1 bg-amber-50 border border-amber-300 rounded-2xl p-4 shadow-xs">
                <span className="text-[10px] font-bold uppercase tracking-wider text-amber-900 block">
                  Saldo por cobrar
                </span>
                <p className="font-serif text-2xl sm:text-3xl font-bold text-amber-800 mt-1">
                  S/ {data.summary.balanceDuePen.toFixed(2)}
                </p>
              </div>
            </div>

            {/* Filtro por fechas */}
            <div className="bg-white border border-[#E8DEC8] rounded-2xl p-4 flex flex-wrap items-end justify-between gap-3 text-xs">
              <div className="flex flex-wrap items-end gap-2.5">
                <div>
                  <label className="text-[10px] font-bold uppercase tracking-wider text-stone-500 flex items-center gap-1 mb-1">
                    <Calendar className="w-3 h-3" />
                    <span>Desde</span>
                  </label>
                  <input
                    type="date"
                    value={dateFrom}
                    onChange={(e) => setDateFrom(e.target.value)}
                    className="px-3 py-1.5 rounded-xl bg-cream-50 border border-[#E8DEC8] text-xs"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold uppercase tracking-wider text-stone-500 flex items-center gap-1 mb-1">
                    <Calendar className="w-3 h-3" />
                    <span>Hasta</span>
                  </label>
                  <input
                    type="date"
                    value={dateTo}
                    onChange={(e) => setDateTo(e.target.value)}
                    className="px-3 py-1.5 rounded-xl bg-cream-50 border border-[#E8DEC8] text-xs"
                  />
                </div>
                {(dateFrom || dateTo) && (
                  <button
                    type="button"
                    onClick={() => {
                      setDateFrom("");
                      setDateTo("");
                    }}
                    className="px-3 py-1.5 rounded-xl bg-cream-50 hover:bg-cream-100 border border-[#E8DEC8] text-stone-700 font-semibold cursor-pointer"
                  >
                    Ver todo
                  </button>
                )}
              </div>

              <div className="text-[11px] text-stone-500 font-mono truncate max-w-full">
                Link activo:{" "}
                <button
                  type="button"
                  onClick={handleCopyReferralLink}
                  className="text-[#174B3D] font-bold hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>{referralUrl}</span>
                  <Copy className="w-3 h-3" />
                </button>
              </div>
            </div>

            {/* Tabla de Conversiones (Anonimizada, sin PII) */}
            <div className="bg-white border border-[#E8DEC8] rounded-3xl p-5 sm:p-6 shadow-soft space-y-3 text-xs">
              <h2 className="font-serif text-lg font-bold text-[#174B3D] flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-[#94713F]" />
                <span>Detalle de Conversiones ({data.conversions.length})</span>
              </h2>

              {data.conversions.length === 0 ? (
                <p className="text-stone-500 py-8 text-center">
                  Aún no se registran conversiones con el código{" "}
                  <strong className="font-mono">{data.coupon.code}</strong> en
                  este periodo.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-2xl border border-[#E8DEC8]">
                  <table className="w-full text-left border-collapse">
                    <thead className="bg-cream-50 text-[10px] uppercase tracking-wider text-stone-500 border-b border-[#E8DEC8]">
                      <tr>
                        <th className="py-2.5 px-3 font-bold">Pedido</th>
                        <th className="py-2.5 px-3 font-bold">Fecha</th>
                        <th className="py-2.5 px-3 font-bold">Producto</th>
                        <th className="py-2.5 px-3 font-bold text-right">
                          Venta Neta
                        </th>
                        <th className="py-2.5 px-3 font-bold text-right">
                          Comisión
                        </th>
                        <th className="py-2.5 px-3 font-bold">Estado</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E8DEC8]/70">
                      {data.conversions.map((row) => (
                        <tr key={row.orderCode} className="hover:bg-cream-50/50">
                          <td className="py-2.5 px-3 font-mono font-bold text-stone-900">
                            {row.orderCode}
                          </td>
                          <td className="py-2.5 px-3 text-stone-600">
                            {new Date(row.createdAt).toLocaleDateString(
                              "es-PE",
                              {
                                day: "2-digit",
                                month: "short",
                                year: "numeric",
                                timeZone: "America/Lima",
                              },
                            )}
                          </td>
                          <td className="py-2.5 px-3">
                            <OrderProductBadge
                              productType={row.productType}
                              compact
                            />
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-semibold text-stone-800 whitespace-nowrap">
                            S/ {row.netSalePen.toFixed(2)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-bold text-[#174B3D] whitespace-nowrap">
                            S/ {row.commissionPen.toFixed(2)}
                          </td>
                          <td className="py-2.5 px-3">
                            {row.payoutStatus === "paid_to_partner" ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                                <CheckCircle2 className="w-3 h-3" />
                                <span>Pagado</span>
                              </span>
                            ) : row.payoutStatus === "payable" ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10px] font-bold">
                                <Wallet className="w-3 h-3" />
                                <span>Por cobrar</span>
                              </span>
                            ) : row.payoutStatus === "pending_verification" ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-stone-100 text-stone-600 text-[10px] font-semibold">
                                <Clock className="w-3 h-3" />
                                <span>Validando pago</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 text-[10px] font-semibold">
                                Excluida
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Historial de Pagos Recibidos */}
            {data.payouts.length > 0 && (
              <div className="bg-white border border-[#E8DEC8] rounded-3xl p-5 sm:p-6 shadow-soft space-y-3 text-xs">
                <h2 className="font-serif text-lg font-bold text-[#174B3D] flex items-center gap-2">
                  <Receipt className="w-4 h-4 text-[#94713F]" />
                  <span>Historial de Pagos Recibidos ({data.payouts.length})</span>
                </h2>
                <div className="space-y-2">
                  {data.payouts.map((p) => (
                    <div
                      key={p.id}
                      className="p-3.5 rounded-2xl bg-cream-50 border border-[#E8DEC8] flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-bold text-sm text-[#174B3D]">
                            S/ {p.amountPaid.toFixed(2)}
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-white border border-[#E8DEC8] text-[10px] font-semibold text-stone-700">
                            {PAYOUT_METHOD_LABELS[p.paymentMethod] || p.paymentMethod}
                          </span>
                          <span className="text-[11px] text-stone-500">
                            {p.orderCount} orden{p.orderCount === 1 ? "" : "es"} ·{" "}
                            {new Date(p.paidAt).toLocaleDateString("es-PE", {
                              dateStyle: "medium",
                              timeZone: "America/Lima",
                            })}
                          </span>
                        </div>
                        {(p.operationNumber || p.notes) && (
                          <p className="text-[11px] text-stone-600">
                            {p.operationNumber ? `Op: ${p.operationNumber}` : ""}
                            {p.operationNumber && p.notes ? " · " : ""}
                            {p.notes || ""}
                          </p>
                        )}
                      </div>

                      {p.proofImageUrl && (
                        <button
                          type="button"
                          onClick={() => setVoucherPreview(p.proofImageUrl!)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white hover:bg-cream-100 border border-[#E8DEC8] text-[11px] font-semibold text-[#174B3D] self-start sm:self-auto cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Ver comprobante</span>
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        ) : null}
      </main>

      {/* Lightbox comprobante */}
      {voucherPreview && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setVoucherPreview(null)}
        >
          <div
            className="bg-white rounded-3xl overflow-hidden max-w-lg w-full p-4 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-stone-800">
                Comprobante de pago
              </span>
              <div className="flex items-center gap-2">
                <a
                  href={voucherPreview}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[11px] font-semibold text-[#174B3D] inline-flex items-center gap-1 hover:underline"
                >
                  <span>Abrir</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
                <button
                  type="button"
                  onClick={() => setVoucherPreview(null)}
                  className="w-7 h-7 rounded-full bg-cream-100 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <img
              src={voucherPreview}
              alt="Comprobante de pago"
              className="max-h-[70vh] w-auto max-w-full mx-auto rounded-xl object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
}

export default function PartnerPortalPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#FFFBF2] flex items-center justify-center p-6">
          <div className="bg-white border border-[#E8DEC8] rounded-3xl p-10 text-center space-y-3 shadow-soft">
            <Loader2 className="w-7 h-7 animate-spin text-[#174B3D] mx-auto" />
            <p className="text-sm font-semibold text-stone-700">
              Cargando portal de socio...
            </p>
          </div>
        </div>
      }
    >
      <PartnerPortalContent />
    </Suspense>
  );
}
