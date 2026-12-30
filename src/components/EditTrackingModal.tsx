"use client";

import React, { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  X,
  Save,
  Truck,
  Phone,
  Calendar,
  Hash,
  ExternalLink,
  AlertCircle,
  CheckCircle2,
  Loader2,
  Building2,
  MapPin,
  FileText,
  Lock,
} from "lucide-react";
import type { OrderRecord } from "@/lib/db-service";
import { getOrderConsolidationProgress } from "@/components/admin/orders/types";
import { FormInput, FormFieldError } from "@/components/ui/FormFields";

interface EditTrackingModalProps {
  order: OrderRecord | null;
  open: boolean;
  onClose: () => void;
  onOrderUpdated: (updatedOrder: OrderRecord) => void;
}

interface CourierPresetInfo {
  name: string;
  hint: string;
  guidePlaceholder: string;
  urlPlaceholder: string;
  phonePlaceholder: string;
}

const COURIER_PRESETS: CourierPresetInfo[] = [
  {
    name: "Shalom",
    hint: "Agencia y reparto a domicilio nacional",
    guidePlaceholder: "Ej. SHA-849201",
    urlPlaceholder: "https://shalom.pe/rastreo",
    phonePlaceholder: "Ej. (01) 500-7878 ó celular agencia",
  },
  {
    name: "DiDi Entrega",
    hint: "Express urbano por aplicativo",
    guidePlaceholder: "Ej. DIDI-4921",
    urlPlaceholder: "https://web.didiglobal.com",
    phonePlaceholder: "Ej. 987 654 321 (Celular motorizado)",
  },
  {
    name: "inDrive",
    hint: "Reparto urbano inmediato",
    guidePlaceholder: "Ej. IND-8921",
    urlPlaceholder: "https://indrive.com",
    phonePlaceholder: "Ej. 987 654 321 (Celular conductor)",
  },
  {
    name: "Olva Courier",
    hint: "Envíos a todo el Perú",
    guidePlaceholder: "Ej. 2026-0048192",
    urlPlaceholder: "https://tracking.olvacourier.com",
    phonePlaceholder: "Ej. (01) 714-0909 ó celular repartidor",
  },
  {
    name: "Uber Flash",
    hint: "Reparto rápido en moto/auto",
    guidePlaceholder: "Ej. UBER-1928",
    urlPlaceholder: "https://m.uber.com",
    phonePlaceholder: "Ej. 987 654 321 (Celular motorizado)",
  },
  {
    name: "Otro Courier",
    hint: "Especificar otro operador",
    guidePlaceholder: "Ej. Nro. de guía o código de despacho",
    urlPlaceholder: "https://...",
    phonePlaceholder: "Ej. 987 654 321",
  },
];

function isInternalApolenaCode(val?: string | null, trackingId?: string) {
  if (!val) return false;
  const clean = val.trim().toUpperCase();
  if (trackingId && clean === trackingId.trim().toUpperCase()) return true;
  return clean.startsWith("APO-") || clean.startsWith("AP0-");
}

function isInternalApolenaUrl(url?: string | null) {
  if (!url) return false;
  return url.startsWith("/track") || url.includes("apolena");
}

const trackingFormSchema = z
  .object({
    trackingId: z
      .string()
      .trim()
      .min(4, "Ingresa el Tracking ID oficial de la orden (mín. 4 caracteres)."),
    transportMode: z.enum(["apolena", "courier"]),
    courierName: z.string().trim(),
    trackingNumber: z.string().trim(),
    trackingUrl: z
      .string()
      .trim()
      .refine(
        (val) => {
          if (!val) return true;
          try {
            const parsed = new URL(val);
            return parsed.protocol === "http:" || parsed.protocol === "https:";
          } catch {
            return false;
          }
        },
        { message: "Ingresa un enlace válido (ej. https://shalom.pe/rastreo)." },
      ),
    carrierPhone: z.string().trim(),
    estimatedDelivery: z
      .string()
      .trim()
      .min(8, "Selecciona la fecha estimada de entrega al cliente."),
    notes: z.string().trim().max(300, "Máximo 300 caracteres."),
    changeStatusToInTransit: z.boolean(),
  })
  .superRefine((vals, ctx) => {
    const phoneDigits = (vals.carrierPhone || "").replace(/\D/g, "");
    if (vals.transportMode === "apolena") {
      if (phoneDigits.length < 7) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["carrierPhone"],
          message: "Ingresa el celular del repartidor / chofer de Apolena.",
        });
      }
    } else {
      if ((vals.courierName || "").trim().length < 2) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["courierName"],
          message: "Ingresa el nombre de la empresa courier.",
        });
      }
      const hasGuide = (vals.trackingNumber || "").trim().length >= 3;
      const hasPhone = phoneDigits.length >= 7;
      if (!hasGuide && !hasPhone) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["trackingNumber"],
          message:
            "Ingresa el Nro. de guía / código de envío o el teléfono del motorizado.",
        });
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["carrierPhone"],
          message:
            "Ingresa el teléfono del chofer o completa el Nro. de guía.",
        });
      }
    }
  });

type TrackingFormValues = z.infer<typeof trackingFormSchema>;

function buildDefaultValues(order: OrderRecord): TrackingFormValues {
  const pkg = order.packages?.[0];
  const isApo = Boolean(
    !pkg?.courier ||
      pkg.courier.toLowerCase().includes("apolena") ||
      pkg.courier.toLowerCase().includes("propio"),
  );
  return {
    trackingId: order.tracking_id || "",
    transportMode: isApo ? "apolena" : "courier",
    courierName: pkg?.courier && !isApo ? pkg.courier : "Shalom",
    trackingNumber: isInternalApolenaCode(pkg?.tracking_number, order.tracking_id)
      ? ""
      : pkg?.tracking_number || "",
    trackingUrl: isInternalApolenaUrl(pkg?.tracking_url)
      ? ""
      : pkg?.tracking_url || "",
    carrierPhone: pkg?.carrier_phone || "",
    estimatedDelivery: pkg?.estimated_delivery
      ? pkg.estimated_delivery.split("T")[0]
      : "",
    notes: order.notes || "",
    changeStatusToInTransit: order.status === "manufacturing",
  };
}

export function EditTrackingModal({
  order,
  open,
  onClose,
  onOrderUpdated,
}: EditTrackingModalProps) {
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<TrackingFormValues>({
    resolver: zodResolver(trackingFormSchema),
    defaultValues: order
      ? buildDefaultValues(order)
      : {
          trackingId: "",
          transportMode: "apolena",
          courierName: "Shalom",
          trackingNumber: "",
          trackingUrl: "",
          carrierPhone: "",
          estimatedDelivery: "",
          notes: "",
          changeStatusToInTransit: true,
        },
  });

  useEffect(() => {
    if (order && open) {
      reset(buildDefaultValues(order));
      setServerError(null);
    }
  }, [order, open, reset]);

  if (!open || !order) return null;

  const transportMode = watch("transportMode");
  const courierName = watch("courierName") || "";
  const changeStatusToInTransit = watch("changeStatusToInTransit");

  const currentPreset =
    COURIER_PRESETS.find(
      (c) => c.name.toLowerCase() === courierName.trim().toLowerCase(),
    ) || COURIER_PRESETS[COURIER_PRESETS.length - 1];

  const isPendingBlocked = order.status === "pending";
  const isStepAdvanceable = order.status === "manufacturing";
  const consolidation = getOrderConsolidationProgress(order);
  const needsHubReceptionFirst =
    isStepAdvanceable && !consolidation.allReadyAtHub;
  const isFormBlocked = isPendingBlocked || needsHubReceptionFirst;

  const onSubmit = async (vals: TrackingFormValues) => {
    if (isFormBlocked) return;
    setServerError(null);

    const effectiveCourier =
      vals.transportMode === "apolena"
        ? "Apolena (Transporte Propio)"
        : vals.courierName.trim() || "Courier Externo";

    try {
      const res = await fetch(`/api/admin/orders/${order.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "edit_tracking_courier",
          tracking_id: vals.trackingId.trim().toUpperCase(),
          courier: effectiveCourier,
          tracking_number: vals.trackingNumber.trim() || null,
          tracking_url: vals.trackingUrl.trim() || null,
          carrierPhone: vals.carrierPhone.trim() || null,
          estimated_delivery: vals.estimatedDelivery || null,
          notes: vals.notes.trim() || null,
          changeStatusToInTransit:
            isStepAdvanceable && Boolean(vals.changeStatusToInTransit),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          data.error || "Error al actualizar los datos de tracking y courier.",
        );
      }

      onOrderUpdated(data.order);
      onClose();
    } catch (err: any) {
      setServerError(
        err?.message || "Ocurrió un error al guardar los cambios.",
      );
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-stone-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="bg-white border border-[#E6ECE9] rounded-3xl max-w-2xl w-full p-5 sm:p-8 shadow-2xl space-y-5 my-auto max-h-[92vh] overflow-y-auto animate-in fade-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabecera */}
        <div className="flex items-start justify-between pb-4 border-b border-[#E6ECE9] gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary/10 text-primary text-[10px] font-bold tracking-wider uppercase border border-primary/20">
              <Truck className="w-3.5 h-3.5 text-[#D99B26]" />
              <span>Paso 3 · Despacho y Courier · {order.order_code}</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-serif font-bold text-[#111816]">
              Registrar Envío y Courier
            </h2>
            <p className="text-xs text-stone-600 flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-stone-400 shrink-0" />
              <span>
                Cliente: <strong>{order.shipping?.name}</strong> ·{" "}
                {order.shipping?.district || "Lima"},{" "}
                {order.shipping?.department || "Lima"}
              </span>
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-cream-100 hover:bg-cream-200 text-stone-700 flex items-center justify-center transition-colors shrink-0 cursor-pointer"
            aria-label="Cerrar modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Bloqueo secuencial si falta completar el paso anterior */}
        {isPendingBlocked && (
          <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 flex items-start gap-2.5 text-xs text-amber-950 leading-relaxed">
            <Lock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Completa primero el paso anterior</p>
              <p className="mt-0.5 text-amber-900">
                Esta orden aún está en <strong>Pendiente</strong>. Envía primero
                la orden a fabricación (Taller) antes de registrar el courier y
                despacho.
              </p>
            </div>
          </div>
        )}

        {needsHubReceptionFirst && (
          <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 flex items-start gap-2.5 text-xs text-amber-950 leading-relaxed">
            <Lock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">
                Confirma recepción en oficina Apolena ({consolidation.readyAtHubCount}/
                {consolidation.totalItems})
              </p>
              <p className="mt-0.5 text-amber-900">
                Antes de despachar al cliente, marca todos los productos como{" "}
                <strong>Recibido en Oficina</strong> en la sección Productos de
                la Orden.
              </p>
            </div>
          </div>
        )}

        {/* Formulario validado con react-hook-form + zod */}
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
          {/* SECCIÓN 1: TRACKING ID */}
          <div className="p-4 rounded-2xl bg-[#F6F8F7]/70 border border-[#E6ECE9] space-y-2">
            <FormInput
              label="Tracking ID Oficial (Apolena)"
              required
              placeholder="Ej. APO-2026-123456"
              helperText="Código público con el que el cliente consulta su pedido en la página de rastreo."
              className="font-mono font-bold uppercase text-primary bg-white"
              error={errors.trackingId?.message}
              disabled={isFormBlocked}
              {...register("trackingId", {
                onChange: (e) => {
                  e.target.value = e.target.value.toUpperCase();
                },
              })}
            />
          </div>

          {/* SECCIÓN 2: MODALIDAD DE TRANSPORTE */}
          <div className="space-y-2.5">
            <label className="block text-xs font-bold text-primary uppercase tracking-wider">
              Modalidad de Transporte y Entrega *
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                disabled={isFormBlocked}
                onClick={() =>
                  setValue("transportMode", "apolena", { shouldValidate: true })
                }
                className={`p-4 rounded-2xl border text-left transition-all flex items-start gap-3 cursor-pointer disabled:opacity-50 ${
                  transportMode === "apolena"
                    ? "bg-primary text-white border-primary shadow-sm"
                    : "bg-white text-stone-800 border-[#E6ECE9] hover:border-primary/40"
                }`}
              >
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                    transportMode === "apolena"
                      ? "bg-white/15 text-[#D99B26]"
                      : "bg-primary/10 text-primary"
                  }`}
                >
                  <Truck className="w-5 h-5" />
                </div>
                <div className="space-y-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-xs">
                      Transporte Propio Apolena
                    </span>
                    {transportMode === "apolena" && (
                      <CheckCircle2 className="w-4 h-4 text-[#D99B26] shrink-0" />
                    )}
                  </div>
                  <p
                    className={`text-[11px] leading-snug ${
                      transportMode === "apolena"
                        ? "text-white/80"
                        : "text-stone-500"
                    }`}
                  >
                    Entrega directa a cargo del equipo o chofer interno.
                  </p>
                </div>
              </button>

              <button
                type="button"
                disabled={isFormBlocked}
                onClick={() =>
                  setValue("transportMode", "courier", { shouldValidate: true })
                }
                className={`p-4 rounded-2xl border text-left transition-all flex items-start gap-3 cursor-pointer disabled:opacity-50 ${
                  transportMode === "courier"
                    ? "bg-primary text-white border-primary shadow-sm"
                    : "bg-white text-stone-800 border-[#E6ECE9] hover:border-primary/40"
                }`}
              >
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                    transportMode === "courier"
                      ? "bg-white/15 text-[#D99B26]"
                      : "bg-primary/10 text-primary"
                  }`}
                >
                  <Building2 className="w-5 h-5" />
                </div>
                <div className="space-y-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-xs">
                      Empresa Courier Externa
                    </span>
                    {transportMode === "courier" && (
                      <CheckCircle2 className="w-4 h-4 text-[#D99B26] shrink-0" />
                    )}
                  </div>
                  <p
                    className={`text-[11px] leading-snug ${
                      transportMode === "courier"
                        ? "text-white/80"
                        : "text-stone-500"
                    }`}
                  >
                    Envío mediante Shalom, DiDi, inDrive, Olva u otro operador.
                  </p>
                </div>
              </button>
            </div>
          </div>

          {/* SECCIÓN 3: CAMPOS OBLIGATORIOS SEGÚN MODALIDAD */}
          {transportMode === "courier" ? (
            <div className="space-y-4 p-4 rounded-2xl bg-white border border-[#E6ECE9]">
              <div className="space-y-2">
                <label className="block text-[11px] font-bold text-stone-700 uppercase tracking-wider">
                  Seleccionar Empresa Courier
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {COURIER_PRESETS.map((item) => {
                    const isSelected =
                      courierName.toLowerCase() === item.name.toLowerCase() ||
                      (item.name === "Otro Courier" &&
                        !COURIER_PRESETS.slice(0, 5).some(
                          (c) =>
                            c.name.toLowerCase() === courierName.toLowerCase(),
                        ));

                    return (
                      <button
                        key={item.name}
                        type="button"
                        disabled={isFormBlocked}
                        onClick={() =>
                          setValue(
                            "courierName",
                            item.name === "Otro Courier" ? "" : item.name,
                            { shouldValidate: true },
                          )
                        }
                        className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-all cursor-pointer disabled:opacity-50 ${
                          isSelected
                            ? "bg-primary text-white border-primary shadow-2xs"
                            : "bg-white text-stone-700 border-[#E6ECE9] hover:bg-stone-50"
                        }`}
                      >
                        {item.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <FormInput
                  label="Nombre del Operador Courier"
                  required
                  placeholder="Ej. Shalom, DiDi Entrega, Olva..."
                  className="bg-white"
                  disabled={isFormBlocked}
                  error={errors.courierName?.message}
                  {...register("courierName")}
                />

                <FormInput
                  label="Nro. de Guía / Código de Envío"
                  icon={<Hash className="w-3.5 h-3.5 text-primary" />}
                  placeholder={currentPreset.guidePlaceholder}
                  helperText="Obligatorio si no ingresas teléfono del motorizado."
                  className="font-mono bg-white"
                  disabled={isFormBlocked}
                  error={errors.trackingNumber?.message}
                  {...register("trackingNumber")}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <FormInput
                  label="Teléfono del Motorizado / Agencia"
                  type="tel"
                  icon={<Phone className="w-3.5 h-3.5 text-primary" />}
                  placeholder={currentPreset.phonePlaceholder}
                  className="bg-white"
                  disabled={isFormBlocked}
                  error={errors.carrierPhone?.message}
                  {...register("carrierPhone")}
                />

                <FormInput
                  label="Fecha Estimada de Entrega"
                  type="date"
                  required
                  icon={<Calendar className="w-3.5 h-3.5 text-primary" />}
                  className="bg-white"
                  disabled={isFormBlocked}
                  error={errors.estimatedDelivery?.message}
                  {...register("estimatedDelivery")}
                />
              </div>

              <FormInput
                label="Enlace de Seguimiento Courier (URL opcional)"
                type="url"
                icon={<ExternalLink className="w-3.5 h-3.5 text-primary" />}
                placeholder={currentPreset.urlPlaceholder}
                className="bg-white"
                disabled={isFormBlocked}
                error={errors.trackingUrl?.message}
                {...register("trackingUrl")}
              />
            </div>
          ) : (
            <div className="space-y-4 p-4 rounded-2xl bg-white border border-[#E6ECE9]">
              <div className="flex items-center gap-2 text-xs font-bold text-primary">
                <Truck className="w-4 h-4 text-[#D99B26]" />
                <span>Despacho Directo por Apolena</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <FormInput
                  label="Celular del Repartidor / Chofer"
                  type="tel"
                  required
                  icon={<Phone className="w-3.5 h-3.5 text-primary" />}
                  placeholder="Ej. 987 654 321 - Juan Carlos"
                  className="bg-white"
                  disabled={isFormBlocked}
                  error={errors.carrierPhone?.message}
                  {...register("carrierPhone")}
                />

                <FormInput
                  label="Fecha Estimada de Entrega"
                  type="date"
                  required
                  icon={<Calendar className="w-3.5 h-3.5 text-primary" />}
                  className="bg-white"
                  disabled={isFormBlocked}
                  error={errors.estimatedDelivery?.message}
                  {...register("estimatedDelivery")}
                />
              </div>
            </div>
          )}

          {/* NOTAS OPCIONALES */}
          <FormInput
            label="Instrucciones / Notas de Entrega (Opcional)"
            icon={<FileText className="w-3.5 h-3.5 text-primary" />}
            placeholder="Ej. Dejar en recepción de conserjería, llamar 10 min antes..."
            className="bg-white"
            disabled={isFormBlocked}
            error={errors.notes?.message}
            {...register("notes")}
          />

          {/* AVANCE DE PASO */}
          {isStepAdvanceable && !isFormBlocked && (
            <label className="p-3.5 rounded-2xl bg-amber-50/80 border border-amber-200/80 flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={changeStatusToInTransit}
                onChange={(e) =>
                  setValue("changeStatusToInTransit", e.target.checked)
                }
                className="mt-0.5 w-4 h-4 text-primary rounded border-[#E6ECE9] focus:ring-primary"
              />
              <div className="text-xs">
                <span className="font-bold text-stone-900 block">
                  Pasar orden a &quot;En Camino&quot; y notificar al cliente
                </span>
                <p className="text-stone-600 text-[11px]">
                  Al guardar, la orden avanzará al Paso 3 (En Camino) y el
                  cliente recibirá un correo con los datos de despacho.
                </p>
              </div>
            </label>
          )}

          {serverError && <FormFieldError message={serverError} />}

          {/* Botones */}
          <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#E6ECE9]">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
              className="px-5 py-2.5 rounded-full border border-stone-200 text-stone-700 text-xs font-semibold hover:bg-stone-50 transition-colors cursor-pointer"
            >
              Cancelar
            </button>

            <button
              type="submit"
              disabled={isSubmitting || isFormBlocked}
              className="px-6 py-2.5 rounded-full bg-primary hover:bg-primary-600 text-white text-xs font-bold shadow-md transition-all flex items-center gap-2 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Guardando...</span>
                </>
              ) : (
                <>
                  <Save className="w-4 h-4 text-[#D99B26]" />
                  <span>
                    {isStepAdvanceable && changeStatusToInTransit
                      ? "Guardar y Pasar a En Camino"
                      : "Guardar Datos de Envío"}
                  </span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
