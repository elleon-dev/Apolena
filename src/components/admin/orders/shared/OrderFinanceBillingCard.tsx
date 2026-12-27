"use client";

import React, { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  CreditCard,
  Maximize2,
  Eye,
  Download,
  Check,
  FileText,
  Plus,
  Upload,
  Loader2,
  X,
} from "lucide-react";
import type { OrderRecord } from "@/lib/db-service";
import { formatMoney } from "@/lib/payments/currencies";
import {
  getPaymentMethodDisplayLabel,
  isOnlinePaymentMethod,
} from "@/lib/payments/display";
import { FormInput } from "@/components/ui/FormFields";
import type { ImagePreviewPayload, OrderPackageItem } from "../types";

export interface AddManualPaymentPayload {
  method: "yape" | "plin" | "bank_transfer";
  amount: number;
  operation_number: string;
  proof_image_url?: string | null;
  notes?: string | null;
}

const extraPaymentSchema = z.object({
  method: z.enum(["yape", "plin", "bank_transfer"]).default("yape"),
  amount: z
    .string()
    .trim()
    .refine((v) => {
      const n = Number(v.replace(",", "."));
      return Number.isFinite(n) && n > 0;
    }, "Ingresa un monto mayor a 0."),
  operationNumber: z
    .string()
    .trim()
    .min(2, "Ingresa el N° de operación.")
    .max(100),
  notes: z.string().trim().max(300).optional().default(""),
});

type ExtraPaymentFormValues = z.infer<typeof extraPaymentSchema>;

async function compressExtraVoucher(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("No se pudo leer el archivo."));
    reader.onload = () => {
      const img = new window.Image();
      img.onerror = () => reject(new Error("Imagen inválida."));
      img.onload = () => {
        const maxSide = 1400;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(String(reader.result || ""));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.85));
      };
      img.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
  });
}

interface OrderFinanceBillingCardProps {
  order: OrderRecord;
  item: OrderPackageItem | undefined;
  isUpdating: boolean;
  onVerifyAdvance: (orderId: string) => void;
  onAddManualPayment?: (
    orderId: string,
    payload: AddManualPaymentPayload,
  ) => Promise<void>;
  onPreviewImage: (payload: ImagePreviewPayload) => void;
}

export function OrderFinanceBillingCard({
  order,
  item,
  isUpdating,
  onVerifyAdvance,
  onAddManualPayment,
  onPreviewImage,
}: OrderFinanceBillingCardProps) {
  const [showAddForm, setShowAddForm] = useState(false);
  const [proofDataUrl, setProofDataUrl] = useState<string | null>(null);
  const [proofFileName, setProofFileName] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ExtraPaymentFormValues>({
    resolver: zodResolver(extraPaymentSchema) as any,
    mode: "onTouched",
    defaultValues: {
      method: "yape",
      amount: order.remaining_amount > 0 ? order.remaining_amount.toFixed(2) : "",
      operationNumber: "",
      notes: "",
    },
  });

  const watchedMethod = watch("method");
  const canAddAdditionalPayment = Boolean(
    onAddManualPayment &&
      order.remaining_amount > 0.05 &&
      order.payment_status !== "paid_full" &&
      order.payment_status !== "refunded" &&
      order.status !== "cancelled",
  );

  const openExtraPaymentForm = () => {
    setFormError(null);
    setProofDataUrl(null);
    setProofFileName(null);
    reset({
      method: "yape",
      amount: order.remaining_amount.toFixed(2),
      operationNumber: "",
      notes: "",
    });
    setShowAddForm(true);
  };

  const handleSubmitExtraPayment = async (vals: ExtraPaymentFormValues) => {
    if (!onAddManualPayment) return;
    setFormError(null);
    const amountNum = Number(vals.amount.replace(",", "."));
    if (amountNum > order.remaining_amount + 1) {
      setFormError(
        `El monto supera el saldo pendiente (S/ ${order.remaining_amount.toFixed(2)}).`,
      );
      return;
    }
    try {
      await onAddManualPayment(order.id, {
        method: vals.method,
        amount: Math.round(amountNum * 100) / 100,
        operation_number: vals.operationNumber.trim(),
        proof_image_url: proofDataUrl,
        notes: vals.notes?.trim() || null,
      });
      setShowAddForm(false);
      setProofDataUrl(null);
      setProofFileName(null);
    } catch (err: any) {
      setFormError(err?.message || "No se pudo registrar el pago adicional.");
    }
  };

  const couponData = (item?.customizations as Record<string, unknown> | undefined)
    ?.coupon as { code?: string; discount_amount?: number } | undefined;

  return (
    <div className="p-5 rounded-2xl bg-cream-50 border border-cream-200 space-y-3">
      <span className="text-[11px] font-bold uppercase tracking-wider text-terracotta-600 flex items-center gap-1.5">
        <CreditCard className="w-3.5 h-3.5" />
        <span>
          {order.remaining_amount > 0
            ? "Finanzas (Pago en Partes) y Facturación"
            : "Finanzas (Pago 100%) y Facturación"}
        </span>
      </span>

      <div className="p-3 rounded-xl bg-white border border-cream-200 space-y-1">
        <div className="flex justify-between text-stone-600">
          <span>Subtotal producto:</span>
          <span>S/ {order.subtotal.toFixed(2)}</span>
        </div>
        {couponData?.code && (
          <div className="flex justify-between text-emerald-700 font-semibold">
            <span>
              Cupón <span className="font-mono">{couponData.code}</span>:
            </span>
            <span>
              - S/ {Number(couponData.discount_amount || 0).toFixed(2)}
            </span>
          </div>
        )}
        <div className="flex justify-between text-stone-600">
          <span>Costo de envío:</span>
          <span>S/ {order.shipping_cost.toFixed(2)}</span>
        </div>
        <div className="flex justify-between font-bold text-stone-900 pt-1 border-t border-cream-100 text-sm">
          <span>Total Orden:</span>
          <span
            className={
              order.payment_status === "refunded"
                ? "line-through text-stone-400"
                : ""
            }
          >
            S/ {order.total_amount.toFixed(2)}
          </span>
        </div>
        {order.payment_status === "refunded" ? (
          <div className="flex justify-between text-[11px] text-rose-700 font-semibold pt-1">
            <span>Estado Financiero:</span>
            <span>Reembolsado al cliente</span>
          </div>
        ) : order.remaining_amount > 0 ? (
          <>
            <div className="flex justify-between text-[11px] text-sage-700 font-semibold pt-1">
              <span>Pagado hasta ahora:</span>
              <span>S/ {order.advance_amount.toFixed(2)}</span>
            </div>
            <div className="flex justify-between text-[11px] text-terracotta-700 font-semibold">
              <span>Saldo pendiente:</span>
              <span>S/ {order.remaining_amount.toFixed(2)}</span>
            </div>
          </>
        ) : (
          <div className="flex justify-between text-[11px] text-sage-700 font-semibold pt-1">
            <span>Pago Único al Ordenar (100%):</span>
            <span>S/ {order.advance_amount.toFixed(2)}</span>
          </div>
        )}
      </div>

      <div className="space-y-1.5">
        <span className="font-semibold text-stone-800 block">
          Transacciones Registradas:
        </span>
        {order.paymentTransactions.map((tx, txIdx) => {
          const meta = (tx.raw_metadata || null) as Record<string, any> | null;
          const isOnlineGateway = isOnlinePaymentMethod(tx.payment_method);
          const formattedTxAmount = formatMoney(tx.amount, tx.currency);
          const cardLabel =
            meta?.cardBrand && meta?.cardLast4
              ? `${String(meta.cardBrand)} •••• ${String(meta.cardLast4)}`
              : meta?.paymentSubtype === "yape"
                ? "Yape Automático"
                : null;
          const txStageLabel =
            meta?.partIndex || order.paymentTransactions.length > 1
              ? `Pago #${meta?.partIndex || txIdx + 1}`
              : tx.payment_stage === "advance_50"
                ? order.remaining_amount > 0
                  ? "Abono Inicial"
                  : "Pago Total (100%)"
                : "Pago Adicional";
          return (
          <div
            key={tx.id}
            className="p-2.5 rounded-xl bg-white border border-cream-200 space-y-1 text-[11px]"
          >
            <div className="flex items-center justify-between font-semibold text-stone-900">
              <span>
                {txStageLabel} · {getPaymentMethodDisplayLabel(tx.payment_method)}
              </span>
              <span>{formattedTxAmount}</span>
            </div>
            <div className="flex items-center justify-between text-stone-500">
              <span className="truncate pr-2">
                {tx.operation_number
                  ? `Op: ${tx.operation_number}`
                  : "Sin N° de operación"}
                {cardLabel ? ` · ${cardLabel}` : ""}
              </span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                  tx.status === "verified"
                    ? "bg-sage-100 text-sage-800"
                    : tx.status === "refunded"
                      ? "bg-rose-100 text-rose-800"
                      : "bg-amber-100 text-amber-800"
                }`}
              >
                {tx.status === "verified"
                  ? "Verificado"
                  : tx.status === "refunded"
                    ? "Reembolsado"
                    : "Por Verificar"}
              </span>
            </div>

            {tx.proof_image_url ? (
              <div className="pt-2 mt-1.5 border-t border-cream-200 flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() =>
                    onPreviewImage({
                      url: tx.proof_image_url!,
                      title: `Voucher de Pago · ${order.order_code}`,
                      subtitle: `${getPaymentMethodDisplayLabel(tx.payment_method)} · ${formattedTxAmount}${tx.operation_number ? ` · Op: ${tx.operation_number}` : ""}`,
                    })
                  }
                  className="relative w-12 h-12 rounded-lg overflow-hidden border border-cream-300 bg-cream-50 shrink-0 group cursor-pointer"
                  title="Ampliar comprobante de pago"
                >
                  <img
                    src={tx.proof_image_url}
                    alt="Comprobante de pago"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                  />
                  <span className="absolute inset-0 bg-black/0 group-hover:bg-black/30 transition-colors flex items-center justify-center">
                    <Maximize2 className="w-3.5 h-3.5 text-white opacity-0 group-hover:opacity-100 transition-opacity" />
                  </span>
                </button>
                <div className="flex-1 min-w-0 flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      onPreviewImage({
                        url: tx.proof_image_url!,
                        title: `Voucher de Pago · ${order.order_code}`,
                        subtitle: `${getPaymentMethodDisplayLabel(tx.payment_method)} · ${formattedTxAmount}${tx.operation_number ? ` · Op: ${tx.operation_number}` : ""}`,
                      })
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[#174B3D] hover:bg-[#123B30] text-white text-[10px] font-semibold transition-colors cursor-pointer"
                  >
                    <Eye className="w-3 h-3" />
                    <span>Ver voucher</span>
                  </button>
                  <a
                    href={tx.proof_image_url}
                    download={`voucher-${order.order_code}.jpg`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-cream-100 hover:bg-cream-200 border border-cream-300 text-stone-700 text-[10px] font-semibold transition-colors"
                  >
                    <Download className="w-3 h-3" />
                    <span>Descargar</span>
                  </a>
                </div>
              </div>
            ) : isOnlineGateway ? (
              <div
                className={`pt-1.5 mt-1 border-t border-cream-100 flex flex-wrap items-center justify-between gap-2 text-[10px] font-semibold ${
                  tx.status === "refunded"
                    ? "text-rose-700"
                    : "text-emerald-800"
                }`}
              >
                <span>
                  {tx.status === "refunded"
                    ? `Cobro reembolsado / anulado en pasarela (${tx.currency || "PEN"})`
                    : `Cobro verificado automáticamente por pasarela (${tx.currency || "PEN"})`}
                </span>
                {meta?.authorizationCode && (
                  <span className="font-mono text-stone-600">
                    Aut: {String(meta.authorizationCode)}
                  </span>
                )}
              </div>
            ) : tx.payment_method === "courtesy" ? (
              <p className="text-[10px] text-emerald-700 font-semibold pt-1">
                Orden de cortesía 100% cubierta por cupón.
              </p>
            ) : meta?.channel === "whatsapp_admin_assisted" ? (
              <p className="text-[10px] text-emerald-800 font-semibold pt-1">
                Pago manual verificado por administración (venta asistida WhatsApp).
              </p>
            ) : (
              <p className="text-[10px] text-stone-400 italic pt-1">
                Sin voucher adjunto en esta transacción.
              </p>
            )}
          </div>
          );
        })}

        {order.payment_status === "partial_pending" && (
          <button
            type="button"
            disabled={isUpdating}
            onClick={() => onVerifyAdvance(order.id)}
            className="w-full py-2 px-3 rounded-full bg-terracotta-500 hover:bg-terracotta-600 text-white font-semibold text-xs flex items-center justify-center gap-1.5 shadow-soft transition-all mt-1 cursor-pointer"
          >
            <Check className="w-3.5 h-3.5" />
            <span>
              {order.remaining_amount > 0
                ? "Marcar Adelanto como Verificado"
                : "Marcar Pago 100% como Verificado"}
            </span>
          </button>
        )}

        {canAddAdditionalPayment && !showAddForm && (
          <button
            type="button"
            disabled={isUpdating}
            onClick={openExtraPaymentForm}
            className="w-full py-2 px-3 rounded-full bg-[#174B3D] hover:bg-[#0E2F26] text-white font-semibold text-[11px] flex items-center justify-center gap-1.5 shadow-xs transition-all mt-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>
              Registrar pago adicional (faltan S/ {order.remaining_amount.toFixed(2)})
            </span>
          </button>
        )}

        {canAddAdditionalPayment && showAddForm && (
          <form
            onSubmit={handleSubmit(handleSubmitExtraPayment)}
            noValidate
            className="p-3 rounded-xl bg-white border border-emerald-200 space-y-2.5 mt-2"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-[#174B3D]">
                Registrar abono adicional
              </span>
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="text-stone-400 hover:text-stone-700 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: "yape", label: "Yape" },
                  { id: "plin", label: "Plin" },
                  { id: "bank_transfer", label: "BCP" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setValue("method", opt.id)}
                  className={`py-1.5 rounded-lg border text-[10px] font-bold cursor-pointer ${
                    watchedMethod === opt.id
                      ? "bg-[#174B3D] text-white border-[#174B3D]"
                      : "bg-cream-50 text-stone-700 border-cream-300"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <FormInput
                label="Monto (S/)"
                required
                type="number"
                step="0.01"
                min="0.01"
                error={errors.amount?.message}
                {...register("amount")}
              />
              <FormInput
                label="N° operación"
                required
                placeholder="Ej. 08452193"
                error={errors.operationNumber?.message}
                {...register("operationNumber")}
              />
            </div>

            <FormInput
              label="Nota interna (opc.)"
              placeholder="Ej. 2do pago Yape"
              error={errors.notes?.message}
              {...register("notes")}
            />

            <label className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-cream-50 border border-dashed border-[#c6a26c] text-[11px] text-stone-700 cursor-pointer">
              <span className="inline-flex items-center gap-1.5 truncate">
                <Upload className="w-3.5 h-3.5 text-[#174B3D] shrink-0" />
                <span className="truncate">
                  {proofFileName || "Adjuntar voucher (opcional)"}
                </span>
              </span>
              <input
                type="file"
                accept="image/*"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  try {
                    const dataUrl = await compressExtraVoucher(file);
                    setProofDataUrl(dataUrl);
                    setProofFileName(file.name);
                  } catch {
                    setFormError("No se pudo procesar la imagen del voucher.");
                  }
                }}
                className="hidden"
              />
            </label>

            {formError && (
              <p className="text-[11px] font-semibold text-rose-700">
                {formError}
              </p>
            )}

            <button
              type="submit"
              disabled={isSubmitting || isUpdating}
              className="w-full py-2 px-3 rounded-full bg-[#174B3D] hover:bg-[#0E2F26] disabled:opacity-60 text-white font-bold text-[11px] flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {isSubmitting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Check className="w-3.5 h-3.5" />
              )}
              <span>Guardar pago verificado</span>
            </button>
          </form>
        )}
      </div>

      {order.invoice && (
        <div className="pt-2 border-t border-cream-200 space-y-1 text-[11px] text-stone-600">
          <span className="font-semibold text-stone-800 flex items-center gap-1">
            <FileText className="w-3.5 h-3.5 text-terracotta-500" />
            <span>
              Comprobante: {order.invoice.type.toUpperCase()}
              {order.invoice.sunat_status
                ? ` · ${order.invoice.sunat_status}`
                : ""}
            </span>
          </span>
          <p>
            {order.invoice.doc_type}: {order.invoice.number} ·{" "}
            {order.invoice.legal_name}
          </p>
        </div>
      )}
    </div>
  );
}
