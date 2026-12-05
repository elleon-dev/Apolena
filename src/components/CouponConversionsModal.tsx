"use client";

import React, { useMemo, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  X,
  TrendingUp,
  Wallet,
  CheckCircle2,
  Clock,
  Receipt,
  Calendar,
  Loader2,
  Upload,
  Trash2,
  Eye,
  ExternalLink,
} from "lucide-react";
import type { DiscountCoupon } from "@/lib/coupons";
import type { OrderRecord } from "@/lib/db-service";
import {
  buildCouponConversionReport,
  type CouponPayoutRecord,
} from "@/lib/coupon-commissions";
import { OrderProductBadge } from "@/components/admin/orders/shared/OrderProductBadge";
import {
  FormFieldError,
  FormInput,
  FormSelect,
} from "@/components/ui/FormFields";

const payoutFormSchema = z.object({
  paymentMethod: z.enum(["yape", "plin", "bank_transfer", "other"]),
  operationNumber: z
    .string()
    .trim()
    .max(60, "Máximo 60 caracteres.")
    .optional(),
  notes: z.string().trim().max(200, "Máximo 200 caracteres.").optional(),
  proofImageUrl: z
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
      "El comprobante debe ser una imagen JPG, PNG o WEBP válida.",
    ),
});

type PayoutFormValues = z.infer<typeof payoutFormSchema>;

interface CouponConversionsModalProps {
  coupon: DiscountCoupon;
  orders: OrderRecord[];
  payouts: CouponPayoutRecord[];
  onPayoutsChange: (payouts: CouponPayoutRecord[]) => void;
  showToast: (type: "success" | "error", text: string) => void;
  onClose: () => void;
}

const PAYOUT_METHOD_LABELS: Record<string, string> = {
  yape: "Yape",
  plin: "Plin",
  bank_transfer: "Transferencia Bancaria",
  other: "Otro",
};

export function CouponConversionsModal({
  coupon,
  orders,
  payouts,
  onPayoutsChange,
  showToast,
  onClose,
}: CouponConversionsModalProps) {
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [showPayoutForm, setShowPayoutForm] = useState(false);
  const [deletingPayoutId, setDeletingPayoutId] = useState<string | null>(null);
  const [voucherUrlPreview, setVoucherUrlPreview] = useState<string | null>(
    null,
  );
  const proofInputRef = useRef<HTMLInputElement | null>(null);

  const report = useMemo(
    () =>
      buildCouponConversionReport(coupon, orders, payouts, {
        from: dateFrom || undefined,
        to: dateTo || undefined,
      }),
    [coupon, orders, payouts, dateFrom, dateTo],
  );

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    setError,
    clearErrors,
    formState: { errors, isSubmitting },
  } = useForm<PayoutFormValues>({
    resolver: zodResolver(payoutFormSchema),
    defaultValues: {
      paymentMethod: "yape",
      operationNumber: "",
      notes: "",
      proofImageUrl: null,
    },
  });

  const watchedProofUrl = watch("proofImageUrl");

  const handleProofFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    clearErrors("proofImageUrl");
    const file = e.target.files?.[0];
    if (!file) return;
    if (!/^image\/(jpeg|jpg|png|webp)$/i.test(file.type)) {
      setError("proofImageUrl", {
        type: "manual",
        message: "Usa una imagen JPG, PNG o WEBP.",
      });
      e.target.value = "";
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("proofImageUrl", {
        type: "manual",
        message: "El comprobante no debe superar los 5 MB.",
      });
      e.target.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setValue("proofImageUrl", reader.result, {
          shouldDirty: true,
          shouldValidate: true,
        });
      }
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const onSubmitPayout = async (values: PayoutFormValues) => {
    if (report.payableOrderIds.length === 0 || report.balanceDuePen <= 0) {
      showToast("error", "No hay conversiones pendientes por liquidar.");
      return;
    }

    try {
      const res = await fetch("/api/admin/coupons/payouts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          couponId: coupon.id,
          partnerName: coupon.partnerName || coupon.code,
          orderIds: report.payableOrderIds,
          amountPaid: report.balanceDuePen,
          paymentMethod: values.paymentMethod,
          operationNumber: values.operationNumber?.trim() || null,
          proofImageUrl: values.proofImageUrl || null,
          notes: values.notes?.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast("error", data.error || "No se pudo registrar el pago.");
        return;
      }
      if (Array.isArray(data.payouts)) {
        onPayoutsChange(data.payouts);
      }
      reset();
      setShowPayoutForm(false);
      showToast(
        "success",
        `Pago de S/ ${report.balanceDuePen.toFixed(2)} registrado para ${coupon.partnerName || coupon.code}.`,
      );
    } catch {
      showToast("error", "Error de conexión al registrar la liquidación.");
    }
  };

  const handleDeletePayout = async (payoutId: string) => {
    setDeletingPayoutId(payoutId);
    try {
      const res = await fetch("/api/admin/coupons/payouts", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: payoutId }),
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data.payouts)) {
        onPayoutsChange(data.payouts);
        showToast(
          "success",
          "Liquidación anulada. Las órdenes volvieron a estado Por pagar.",
        );
      } else {
        showToast("error", data.error || "No se pudo anular el pago.");
      }
    } finally {
      setDeletingPayoutId(null);
    }
  };

  const commissionRuleLabel =
    coupon.commissionType === "percentage" && coupon.commissionValue
      ? `${coupon.commissionValue}% sobre venta neta`
      : coupon.commissionType === "fixed" && coupon.commissionValue
        ? `S/ ${Number(coupon.commissionValue).toFixed(2)} fijo por conversión`
        : "Sin comisión configurada";

  return (
    <div
      className="fixed inset-0 z-[78] bg-black/65 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Conversiones y pagos de ${coupon.code}`}
    >
      <div
        className="w-full max-w-5xl bg-white rounded-3xl shadow-2xl border border-cream-200 overflow-hidden max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 bg-[#174B3D] text-white flex items-center justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10px] uppercase tracking-widest text-[#c6a26c] font-bold">
                Conversiones y Liquidación
              </span>
              <span className="px-2 py-0.5 rounded-full bg-white/15 font-mono text-[11px] font-bold">
                {coupon.code}
              </span>
              <span className="px-2 py-0.5 rounded-full bg-[#c6a26c]/25 text-[#f4dfb6] text-[10px] font-bold">
                {commissionRuleLabel}
              </span>
            </div>
            <h3 className="font-serif text-lg sm:text-xl font-bold truncate mt-0.5">
              {coupon.partnerName || `Campaña ${coupon.code}`}
            </h3>
            {coupon.partnerContact && (
              <p className="text-[11px] text-white/80 truncate">
                Datos de pago / contacto: {coupon.partnerContact}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5 overflow-y-auto text-xs">
          {/* KPIs Financieros */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            <div className="p-3.5 rounded-2xl bg-cream-50 border border-cream-200">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-stone-500 block">
                Conversiones válidas
              </span>
              <p className="font-serif text-2xl font-bold text-stone-900 mt-1">
                {report.validConversions}
              </p>
              {report.pendingVerificationCount > 0 && (
                <span className="text-[10px] text-amber-700 font-semibold">
                  +{report.pendingVerificationCount} por verificar
                </span>
              )}
            </div>

            <div className="p-3.5 rounded-2xl bg-cream-50 border border-cream-200">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-stone-500 block">
                Ventas netas
              </span>
              <p className="font-serif text-2xl font-bold text-stone-900 mt-1">
                S/ {report.netSalesPen.toFixed(2)}
              </p>
            </div>

            <div className="p-3.5 rounded-2xl bg-cream-50 border border-cream-200">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-stone-500 block">
                Comisión total
              </span>
              <p className="font-serif text-2xl font-bold text-[#174B3D] mt-1">
                S/ {report.totalCommissionEarnedPen.toFixed(2)}
              </p>
            </div>

            <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-emerald-800 block">
                Ya pagado
              </span>
              <p className="font-serif text-2xl font-bold text-emerald-800 mt-1">
                S/ {report.totalPaidToPartnerPen.toFixed(2)}
              </p>
            </div>

            <div className="col-span-2 sm:col-span-1 p-3.5 rounded-2xl bg-amber-50 border border-amber-300">
              <span className="text-[10px] font-bold uppercase tracking-wider text-amber-900 block">
                Saldo por pagar
              </span>
              <p className="font-serif text-2xl font-bold text-amber-800 mt-1">
                S/ {report.balanceDuePen.toFixed(2)}
              </p>
            </div>
          </div>

          {/* Barra de filtro por fecha + CTA Liquidar */}
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 p-4 rounded-2xl bg-cream-50/80 border border-cream-200">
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
                  className="px-3 py-1.5 rounded-xl bg-white border border-cream-300 text-xs text-stone-800"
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
                  className="px-3 py-1.5 rounded-xl bg-white border border-cream-300 text-xs text-stone-800"
                />
              </div>
              {(dateFrom || dateTo) && (
                <button
                  type="button"
                  onClick={() => {
                    setDateFrom("");
                    setDateTo("");
                  }}
                  className="px-3 py-1.5 rounded-xl bg-white hover:bg-cream-100 border border-cream-200 text-stone-600 font-semibold cursor-pointer"
                >
                  Limpiar fechas
                </button>
              )}
            </div>

            {report.balanceDuePen > 0 && report.payableOrderIds.length > 0 && (
              <button
                type="button"
                onClick={() => setShowPayoutForm((prev) => !prev)}
                className="px-4 py-2.5 rounded-full bg-[#174B3D] hover:bg-[#123B30] text-white font-bold inline-flex items-center gap-1.5 shadow-soft cursor-pointer self-start sm:self-auto"
              >
                <Wallet className="w-3.5 h-3.5 text-[#c6a26c]" />
                <span>
                  {showPayoutForm
                    ? "Ocultar formulario de pago"
                    : `Registrar pago (S/ ${report.balanceDuePen.toFixed(2)})`}
                </span>
              </button>
            )}
          </div>

          {/* Formulario Registrar Pago al Socio (RHF + Zod) */}
          {showPayoutForm && report.balanceDuePen > 0 && (
            <form
              noValidate
              onSubmit={handleSubmit(onSubmitPayout)}
              className="p-5 rounded-2xl bg-[#FFFBF2] border-2 border-[#c6a26c]/60 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#E8DEC8]">
                <div>
                  <h4 className="font-serif text-base font-bold text-[#174B3D]">
                    Liquidar {report.payableOrderIds.length} conversión
                    {report.payableOrderIds.length === 1 ? "" : "es"} válida
                    {report.payableOrderIds.length === 1 ? "" : "s"}
                  </h4>
                  <p className="text-[11px] text-stone-600">
                    Total a pagar a{" "}
                    <strong>{coupon.partnerName || coupon.code}</strong>:{" "}
                    <strong className="text-[#174B3D]">
                      S/ {report.balanceDuePen.toFixed(2)}
                    </strong>
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <FormSelect
                  label="Método de pago"
                  required
                  error={errors.paymentMethod?.message}
                  {...register("paymentMethod")}
                >
                  <option value="yape">Yape</option>
                  <option value="plin">Plin</option>
                  <option value="bank_transfer">Transferencia Bancaria</option>
                  <option value="other">Otro</option>
                </FormSelect>

                <FormInput
                  label="N° de operación (opcional)"
                  placeholder="Ej. 4592018"
                  className="font-mono"
                  error={errors.operationNumber?.message}
                  {...register("operationNumber")}
                />

                <FormInput
                  label="Nota interna (opcional)"
                  placeholder="Ej. Liquidación 1ra quincena"
                  error={errors.notes?.message}
                  {...register("notes")}
                />
              </div>

              <div className="space-y-1.5">
                <label className="font-bold text-stone-800 text-xs block">
                  Comprobante de pago al socio{" "}
                  <span className="font-normal text-stone-400">(opcional)</span>
                </label>
                <input
                  ref={proofInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleProofFileChange}
                  className="hidden"
                />
                {watchedProofUrl ? (
                  <div className="flex items-center gap-3 p-2.5 rounded-xl bg-white border border-cream-200">
                    <img
                      src={watchedProofUrl}
                      alt="Comprobante de liquidación"
                      className="w-12 h-12 rounded-lg object-cover border border-cream-200"
                    />
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => proofInputRef.current?.click()}
                        className="px-3 py-1 rounded-full bg-cream-100 text-stone-700 font-semibold cursor-pointer"
                      >
                        Cambiar
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setValue("proofImageUrl", null, {
                            shouldValidate: true,
                          });
                          clearErrors("proofImageUrl");
                        }}
                        className="px-3 py-1 rounded-full bg-rose-50 text-rose-700 font-semibold cursor-pointer"
                      >
                        Quitar
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => proofInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white hover:bg-cream-100 border border-cream-300 text-stone-700 font-semibold cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5 text-[#174B3D]" />
                    <span>Adjuntar voucher de pago (opcional)</span>
                  </button>
                )}
                <FormFieldError message={errors.proofImageUrl?.message} />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E8DEC8]">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setShowPayoutForm(false)}
                  className="px-4 py-2 rounded-full bg-white border border-cream-200 text-stone-700 font-semibold cursor-pointer"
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
                  <span>Confirmar Pago S/ {report.balanceDuePen.toFixed(2)}</span>
                </button>
              </div>
            </form>
          )}

          {/* Tabla de Órdenes Convertidas */}
          <div className="space-y-2">
            <h4 className="font-bold text-stone-800 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
              <TrendingUp className="w-3.5 h-3.5 text-[#94713F]" />
              <span>Órdenes con cupón {coupon.code} ({report.rows.length})</span>
            </h4>

            {report.rows.length === 0 ? (
              <div className="p-8 rounded-2xl bg-cream-50 border border-cream-200 text-center text-stone-500">
                No hay órdenes registradas con el código{" "}
                <strong className="font-mono">{coupon.code}</strong> en este
                rango de fechas.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-2xl border border-cream-200">
                <table className="w-full text-left border-collapse">
                  <thead className="bg-cream-50 text-[10px] uppercase tracking-wider text-stone-500 border-b border-cream-200">
                    <tr>
                      <th className="py-2.5 px-3 font-bold">Orden / Fecha</th>
                      <th className="py-2.5 px-3 font-bold">Producto</th>
                      <th className="py-2.5 px-3 font-bold">Cliente</th>
                      <th className="py-2.5 px-3 font-bold text-right">
                        Venta Neta
                      </th>
                      <th className="py-2.5 px-3 font-bold text-right">
                        Comisión
                      </th>
                      <th className="py-2.5 px-3 font-bold">Estado Comisión</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-cream-200 bg-white">
                    {report.rows.map((row) => (
                      <tr key={row.orderId} className="hover:bg-cream-50/50">
                        <td className="py-2.5 px-3">
                          <span className="font-mono font-bold text-stone-900 block">
                            {row.orderCode}
                          </span>
                          <span className="text-[10px] text-stone-400">
                            {new Date(row.createdAt).toLocaleDateString(
                              "es-PE",
                              { day: "2-digit", month: "short", year: "numeric" },
                            )}
                          </span>
                        </td>
                        <td className="py-2.5 px-3">
                          <OrderProductBadge
                            productType={row.productType}
                            compact
                          />
                        </td>
                        <td className="py-2.5 px-3 text-stone-700 font-medium">
                          {row.customerName}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-semibold text-stone-800">
                          S/ {row.netSalePen.toFixed(2)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold text-[#174B3D]">
                          S/ {row.commissionPen.toFixed(2)}
                        </td>
                        <td className="py-2.5 px-3">
                          {row.payoutStatus === "paid_to_partner" ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                              <CheckCircle2 className="w-3 h-3" />
                              <span>Liquidado</span>
                            </span>
                          ) : row.payoutStatus === "payable" ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10px] font-bold">
                              <Wallet className="w-3 h-3" />
                              <span>Por pagar</span>
                            </span>
                          ) : row.payoutStatus === "pending_verification" ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-stone-100 text-stone-600 text-[10px] font-semibold">
                              <Clock className="w-3 h-3" />
                              <span>Pago cliente por verificar</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 text-[10px] font-semibold">
                              Excluida (S/ 0 o cancelada)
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

          {/* Historial de Liquidaciones al Socio */}
          {report.payouts.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-cream-200">
              <h4 className="font-bold text-stone-800 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                <Receipt className="w-3.5 h-3.5 text-[#94713F]" />
                <span>Historial de pagos realizados ({report.payouts.length})</span>
              </h4>
              <div className="space-y-2">
                {report.payouts.map((p) => (
                  <div
                    key={p.id}
                    className="p-3.5 rounded-2xl bg-cream-50 border border-cream-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-bold text-sm text-[#174B3D]">
                          S/ {p.amountPaid.toFixed(2)}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-white border border-cream-200 text-[10px] font-semibold text-stone-700">
                          {PAYOUT_METHOD_LABELS[p.paymentMethod] || p.paymentMethod}
                        </span>
                        <span className="text-[11px] text-stone-500">
                          {p.orderIds.length} orden
                          {p.orderIds.length === 1 ? "" : "es"} ·{" "}
                          {new Date(p.paidAt).toLocaleString("es-PE")}
                        </span>
                      </div>
                      <p className="text-[11px] text-stone-600">
                        {p.operationNumber ? `Op: ${p.operationNumber}` : "Sin N° de operación"}
                        {p.notes ? ` · ${p.notes}` : ""}
                        {p.paidBy ? ` · Por ${p.paidBy}` : ""}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {p.proofImageUrl && (
                        <button
                          type="button"
                          onClick={() => setVoucherUrlPreview(p.proofImageUrl!)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white hover:bg-cream-100 border border-cream-300 text-[11px] font-semibold text-[#174B3D] cursor-pointer"
                        >
                          <Eye className="w-3 h-3" />
                          <span>Ver voucher</span>
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={deletingPayoutId === p.id}
                        onClick={() => void handleDeletePayout(p.id)}
                        title="Anular este registro de pago"
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-50 hover:bg-rose-100 text-[11px] font-semibold text-rose-700 cursor-pointer disabled:opacity-50"
                      >
                        {deletingPayoutId === p.id ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Trash2 className="w-3 h-3" />
                        )}
                        <span>Anular</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Lightbox voucher de pago al socio */}
      {voucherUrlPreview && (
        <div
          className="fixed inset-0 z-[85] bg-black/80 flex items-center justify-center p-4"
          onClick={() => setVoucherUrlPreview(null)}
        >
          <div
            className="bg-white rounded-3xl overflow-hidden max-w-lg w-full p-4 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-stone-800">
                Comprobante de pago al socio
              </span>
              <div className="flex items-center gap-2">
                <a
                  href={voucherUrlPreview}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[11px] font-semibold text-[#174B3D] inline-flex items-center gap-1 hover:underline"
                >
                  <span>Abrir</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
                <button
                  type="button"
                  onClick={() => setVoucherUrlPreview(null)}
                  className="w-7 h-7 rounded-full bg-cream-100 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <img
              src={voucherUrlPreview}
              alt="Comprobante de pago"
              className="max-h-[70vh] w-auto max-w-full mx-auto rounded-xl object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
}
