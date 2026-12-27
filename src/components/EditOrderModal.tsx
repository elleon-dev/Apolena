"use client";

import React, { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  X,
  Save,
  Upload,
  Loader2,
  AlertCircle,
  FileText,
  CheckCircle2,
} from "lucide-react";
import type { OrderRecord } from "@/lib/db-service";
import { DeliveryMapPicker } from "@/components/DeliveryMapPicker";
import { FormInput, FormSelect } from "@/components/ui/FormFields";
import { formatMoney } from "@/lib/payments/currencies";
import { getPaymentMethodDisplayLabel } from "@/lib/payments/display";
import {
  buildGoogleMapsUrl,
  DeliveryPinLocation,
  formatReferenceWithPin,
  parseDeliveryPinFromOrder,
} from "@/lib/delivery-location";

function TxProofThumb({ url }: { url?: string | null }) {
  const [failed, setFailed] = useState(false);
  if (!url || failed) {
    return (
      <div className="w-14 h-14 bg-cream-200 rounded-xl flex items-center justify-center shrink-0">
        <FileText className="w-6 h-6 text-stone-400" />
      </div>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={url}
      alt="Comprobante"
      onError={() => setFailed(true)}
      className="w-14 h-14 object-cover rounded-xl border border-cream-200 shrink-0"
    />
  );
}

const editOrderSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Ingresa el nombre del destinatario (mínimo 2 caracteres)."),
  document_type: z.enum(["DNI", "RUC", "CE"]),
  document_number: z.string().trim().max(20, "Máximo 20 caracteres.").optional(),
  email: z
    .string()
    .trim()
    .email("Ingresa un correo electrónico válido."),
  phone: z
    .string()
    .trim()
    .min(7, "Ingresa un teléfono / WhatsApp válido."),
  department: z.string().trim().min(2, "Ingresa el departamento."),
  province: z.string().trim().optional(),
  district: z.string().trim().min(2, "Ingresa el distrito."),
  address: z.string().trim().min(4, "Ingresa la dirección exacta de entrega."),
  reference: z.string().trim().max(240, "Máximo 240 caracteres.").optional(),
  payment_method: z.enum(["yape", "plin", "bank_transfer"]),
  operation_number: z.string().trim().max(40, "Máximo 40 caracteres.").optional(),
});

type EditOrderFormValues = z.infer<typeof editOrderSchema>;

interface EditOrderModalProps {
  order: OrderRecord | null;
  open: boolean;
  mode?: "admin" | "buyer";
  onClose: () => void;
  onOrderUpdated: (updatedOrder: OrderRecord) => void;
}

export function EditOrderModal({
  order,
  open,
  mode = "admin",
  onClose,
  onOrderUpdated,
}: EditOrderModalProps) {
  const [deliveryPin, setDeliveryPin] = useState<DeliveryPinLocation | null>(
    null,
  );
  const [proofImageUrl, setProofImageUrl] = useState<string>("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<EditOrderFormValues>({
    resolver: zodResolver(editOrderSchema),
    defaultValues: {
      name: "",
      document_type: "DNI",
      document_number: "",
      email: "",
      phone: "",
      department: "Lima",
      province: "Lima",
      district: "",
      address: "",
      reference: "",
      payment_method: "yape",
      operation_number: "",
    },
  });

  const watchedAddress = watch("address");
  const watchedDistrict = watch("district");
  const watchedDepartment = watch("department");

  useEffect(() => {
    if (!open || !order) return;
    const parsedLoc = parseDeliveryPinFromOrder(
      order.shipping?.reference,
      order.packages?.[0]?.items?.[0]?.customizations?.delivery_location,
      order.shipping,
    );
    const rawDocType = order.shipping?.document_type || "DNI";
    const docType = (
      ["DNI", "RUC", "CE"].includes(rawDocType) ? rawDocType : "DNI"
    ) as "DNI" | "RUC" | "CE";
    const rawPayMethod = order.payment_method || "yape";
    const payMethod = (
      ["yape", "plin", "bank_transfer"].includes(rawPayMethod)
        ? rawPayMethod
        : "yape"
    ) as "yape" | "plin" | "bank_transfer";

    reset({
      name: order.shipping?.name || "",
      document_type: docType,
      document_number: order.shipping?.document_number || "",
      email: order.shipping?.email || "",
      phone: order.shipping?.phone || "",
      department: order.shipping?.department || "Lima",
      province: order.shipping?.province || "Lima",
      district: order.shipping?.district || "",
      address: order.shipping?.address || "",
      reference: parsedLoc.cleanReference || "",
      payment_method: payMethod,
      operation_number: "",
    });

    setDeliveryPin(
      parsedLoc.pin
        ? {
            lat: parsedLoc.pin.lat,
            lng: parsedLoc.pin.lng,
            label: parsedLoc.pin.label,
            google_maps_url: parsedLoc.pin.googleMapsUrl,
          }
        : null,
    );
    setProofImageUrl("");
    setErrorMessage(null);
  }, [open, order, reset]);

  if (!open || !order) return null;

  const isBuyerMode = mode === "buyer";
  // Regla estricta: el cliente SOLO puede editar mientras la orden está en `pending`
  const isEditable = isBuyerMode
    ? order.status === "pending"
    : order.status === "pending" || order.status === "manufacturing";
  const canUploadVoucher =
    isEditable && order.payment_status !== "paid_full";

  const handleImageUpload = (file: File) => {
    if (!file.type.startsWith("image/")) {
      setErrorMessage("Selecciona una imagen válida (JPG, PNG o WebP).");
      return;
    }
    if (file.size > 6 * 1024 * 1024) {
      setErrorMessage("La captura del comprobante no debe superar 6 MB.");
      return;
    }
    setErrorMessage(null);
    const reader = new FileReader();
    reader.onload = (ev) => {
      setProofImageUrl((ev.target?.result as string) || "");
    };
    reader.readAsDataURL(file);
  };

  const onSubmit = async (values: EditOrderFormValues) => {
    if (!isEditable) return;
    setErrorMessage(null);

    const shippingPayload = {
      name: values.name,
      document_type: values.document_type,
      document_number: values.document_number || "",
      email: values.email,
      phone: values.phone,
      department: values.department || "Lima",
      province: values.province || values.department || "Lima",
      district: values.district,
      address: values.address,
      reference: formatReferenceWithPin(values.reference || "", deliveryPin),
      latitude: deliveryPin ? deliveryPin.lat : null,
      longitude: deliveryPin ? deliveryPin.lng : null,
      map_url: deliveryPin
        ? deliveryPin.google_maps_url ||
          buildGoogleMapsUrl(deliveryPin.lat, deliveryPin.lng)
        : null,
      map_label: deliveryPin?.label || null,
    };

    const paymentPayload =
      canUploadVoucher && proofImageUrl
        ? {
            payment_method: values.payment_method,
            operation_number: values.operation_number || "",
            proof_image_url: proofImageUrl,
          }
        : undefined;

    try {
      const endpoint = isBuyerMode
        ? `/api/orders/${order.id}`
        : `/api/admin/orders/${order.id}`;

      const res = await fetch(endpoint, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(isBuyerMode ? {} : { action: "edit_order_details" }),
          shipping: shippingPayload,
          ...(paymentPayload ? { paymentUpdate: paymentPayload } : {}),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Error al actualizar la orden.");
      }

      onOrderUpdated(data.order);
      onClose();
    } catch (err: any) {
      setErrorMessage(
        err?.message || "Ocurrió un error al guardar los cambios.",
      );
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-stone-950/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
      onClick={() => !isSubmitting && onClose()}
      role="dialog"
      aria-modal="true"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white border border-cream-200 rounded-3xl max-w-3xl w-full p-6 sm:p-8 shadow-hover space-y-6 my-auto max-h-[90vh] overflow-y-auto"
      >
        {/* Cabecera */}
        <div className="flex items-center justify-between pb-4 border-b border-cream-200">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-terracotta-600 block">
              {isBuyerMode ? "Actualizar mi Pedido" : "Edición de Expediente"}
            </span>
            <h3 className="font-serif text-2xl font-bold text-stone-900">
              Editar Orden {order.order_code}
            </h3>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-cream-100 hover:bg-cream-200 flex items-center justify-center text-stone-600 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Alerta de Estado Logístico */}
        {!isEditable ? (
          <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 flex items-center gap-3 text-amber-900 text-xs font-semibold">
            <AlertCircle className="w-5 h-5 text-amber-600 shrink-0" />
            <span>
              {isBuyerMode
                ? "Tu orden ya salió de estado Pendiente y no puede modificarse directamente. Si necesitas un cambio urgente, contáctanos por WhatsApp."
                : `Esta orden se encuentra en estado ${order.status} (fuera de fabricación). No se pueden modificar los datos de entrega ni comprobantes.`}
            </span>
          </div>
        ) : (
          <div className="p-3.5 rounded-2xl bg-cream-50 border border-cream-200 flex items-center gap-2.5 text-stone-700 text-xs">
            <CheckCircle2 className="w-4 h-4 text-sage-600 shrink-0" />
            <span>
              {isBuyerMode ? (
                <>
                  Tu orden está en estado <strong>Pendiente</strong>. Puedes
                  corregir tus datos de entrega
                  {canUploadVoucher
                    ? " o adjuntar otro comprobante de pago"
                    : ""}{" "}
                  antes de que pase a fabricación.
                </>
              ) : (
                <>
                  Orden en fase editable (<strong>Pendiente</strong> /{" "}
                  <strong>En Fabricación</strong>). Los cambios se guardarán
                  en el historial.
                </>
              )}
            </span>
          </div>
        )}

        {errorMessage && (
          <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
            {errorMessage}
          </div>
        )}

        <form
          noValidate
          onSubmit={handleSubmit(onSubmit)}
          className="space-y-6 text-xs"
        >
          {/* SECCIÓN 1: DATOS DEL CLIENTE Y ENVÍO */}
          <div className="space-y-4">
            <h4 className="font-serif text-lg font-bold text-stone-900 border-b pb-2">
              1. Datos de Contacto y Entrega
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-start">
              <FormInput
                label="Nombre del Destinatario"
                required
                disabled={!isEditable}
                error={errors.name?.message}
                {...register("name")}
              />

              <div className="grid grid-cols-3 gap-2 items-start">
                <div className="col-span-1">
                  <FormSelect
                    label="Doc"
                    disabled={!isEditable}
                    error={errors.document_type?.message}
                    {...register("document_type")}
                  >
                    <option value="DNI">DNI</option>
                    <option value="RUC">RUC</option>
                    <option value="CE">CE</option>
                  </FormSelect>
                </div>
                <div className="col-span-2">
                  <FormInput
                    label="N° Documento"
                    disabled={!isEditable}
                    error={errors.document_number?.message}
                    {...register("document_number")}
                  />
                </div>
              </div>

              <FormInput
                label="Correo Electrónico"
                type="email"
                required
                disabled={!isEditable}
                error={errors.email?.message}
                {...register("email")}
              />

              <FormInput
                label="Teléfono / WhatsApp"
                required
                disabled={!isEditable}
                error={errors.phone?.message}
                {...register("phone")}
              />

              <FormInput
                label="Distrito"
                required
                disabled={!isEditable}
                error={errors.district?.message}
                {...register("district")}
              />

              <FormInput
                label="Dirección Exacta"
                required
                disabled={!isEditable}
                error={errors.address?.message}
                {...register("address")}
              />
            </div>

            <FormInput
              label="Referencia de Entrega"
              disabled={!isEditable}
              placeholder="Ej. Frente al parque, puerta color blanca"
              error={errors.reference?.message}
              {...register("reference")}
            />

            {isEditable && (
              <DeliveryMapPicker
                address={watchedAddress}
                district={watchedDistrict}
                department={watchedDepartment}
                value={deliveryPin}
                onChange={setDeliveryPin}
                onAutoFillLocation={(detected) => {
                  if (detected.source === "gps") {
                    if (detected.department) {
                      setValue("department", detected.department, { shouldDirty: true, shouldValidate: true });
                    }
                    if (detected.province) {
                      setValue("province", detected.province, { shouldDirty: true, shouldValidate: true });
                    }
                    if (detected.district) {
                      setValue("district", detected.district, { shouldDirty: true, shouldValidate: true });
                    }
                    if (detected.address) {
                      setValue("address", detected.address, { shouldDirty: true, shouldValidate: true });
                    }
                  }
                }}
              />
            )}
          </div>

          {/* SECCIÓN 2: HISTORIAL DE COMPROBANTES Y NUEVA FOTO */}
          <div className="space-y-4 pt-2">
            <h4 className="font-serif text-lg font-bold text-stone-900 border-b pb-2">
              2. Comprobantes de Pago e Historial
            </h4>

            {/* Muestra Comprobantes Anteriores */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-stone-800 block">
                  Pagos y Comprobantes Registrados (
                  {order.paymentTransactions?.length || 0}):
                </span>
                <span className="text-[11px] font-semibold text-stone-600">
                  Pagado:{" "}
                  <strong className="text-[#174B3D]">
                    S/ {Number(order.advance_amount || 0).toFixed(2)}
                  </strong>
                  {Number(order.remaining_amount || 0) > 0.05 && (
                    <>
                      {" · "}Saldo:{" "}
                      <strong className="text-amber-700">
                        S/ {Number(order.remaining_amount || 0).toFixed(2)}
                      </strong>
                    </>
                  )}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {order.paymentTransactions?.map((tx, idx) => (
                  <div
                    key={tx.id || idx}
                    className="p-3 rounded-2xl bg-cream-50 border border-cream-200 flex items-center gap-3"
                  >
                    <TxProofThumb url={tx.proof_image_url} />
                    <div className="min-w-0 flex-1 text-[11px] space-y-0.5">
                      <div className="flex items-center justify-between gap-1.5">
                        <p className="font-bold text-stone-900 truncate">
                          Pago #{idx + 1} · {formatMoney(tx.amount, tx.currency)}
                        </p>
                        <span
                          className={`px-1.5 py-0.5 rounded-full text-[9px] font-bold shrink-0 ${
                            tx.status === "verified"
                              ? "bg-emerald-100 text-emerald-800"
                              : tx.status === "refunded"
                                ? "bg-rose-100 text-rose-800"
                                : "bg-amber-100 text-amber-800"
                          }`}
                        >
                          {tx.status === "verified"
                            ? "Verificado"
                            : tx.status === "refunded"
                              ? "Reembolsado"
                              : "Por verificar"}
                        </span>
                      </div>
                      <p className="text-stone-600 truncate">
                        Método: {getPaymentMethodDisplayLabel(tx.payment_method)}
                      </p>
                      <p className="text-stone-500 font-mono truncate">
                        Op: {tx.operation_number || "Sin código"}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Subir Nuevo Comprobante */}
            {canUploadVoucher ? (
              <div className="p-4 rounded-2xl bg-amber-50/50 border border-amber-200 space-y-3">
                <span className="font-semibold text-stone-900 block text-xs">
                  Adjuntar Nuevo Comprobante / Voucher (Opcional):
                </span>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
                  <FormSelect
                    label="Método de Pago"
                    className="bg-white"
                    error={errors.payment_method?.message}
                    {...register("payment_method")}
                  >
                    <option value="yape">Yape</option>
                    <option value="plin">Plin</option>
                    <option value="bank_transfer">Transferencia Bancaria</option>
                  </FormSelect>

                  <FormInput
                    label="N° de Operación (Opcional)"
                    placeholder="Ej. 1849204"
                    className="bg-white font-mono"
                    error={errors.operation_number?.message}
                    {...register("operation_number")}
                  />
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  {proofImageUrl ? (
                    <div className="flex items-center gap-3">
                      <div className="relative w-16 h-16 rounded-xl overflow-hidden border border-cream-200 shrink-0">
                        <img
                          src={proofImageUrl}
                          alt="Nuevo Comprobante"
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="space-y-1">
                        <span className="text-sage-700 font-semibold text-xs block">
                          Nueva captura lista para agregar al historial.
                        </span>
                        <button
                          type="button"
                          onClick={() => setProofImageUrl("")}
                          className="text-[11px] font-semibold text-rose-600 hover:underline cursor-pointer"
                        >
                          Quitar imagen
                        </button>
                      </div>
                    </div>
                  ) : (
                    <label className="px-4 py-2.5 rounded-full bg-white hover:bg-cream-100 text-stone-800 font-semibold text-xs border border-cream-200 cursor-pointer flex items-center gap-2 shadow-xs">
                      <Upload className="w-3.5 h-3.5 text-terracotta-500" />
                      <span>Subir Foto de Comprobante</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => {
                          if (e.target.files?.[0]) {
                            handleImageUpload(e.target.files[0]);
                          }
                        }}
                        className="hidden"
                      />
                    </label>
                  )}
                </div>
              </div>
            ) : (
              isEditable &&
              order.payment_status === "paid_full" && (
                <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs">
                  {isBuyerMode
                    ? "Tu pago del 100% ya se encuentra verificado. No necesitas adjuntar otro voucher; aún puedes actualizar tus datos de entrega mientras tu orden siga en Pendiente."
                    : "El pago del 100% de esta orden ya se encuentra verificado."}
                </div>
              )
            )}
          </div>

          {/* Botones de Acción */}
          <div className="flex items-center justify-end gap-2 pt-4 border-t border-cream-200">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
              className="px-4 py-2.5 rounded-full bg-cream-100 hover:bg-cream-200 text-stone-700 font-semibold cursor-pointer"
            >
              Cancelar
            </button>
            {isEditable && (
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-6 py-2.5 rounded-full bg-[#174B3D] hover:bg-[#123B30] disabled:opacity-50 text-white font-semibold shadow-soft flex items-center gap-2 cursor-pointer"
              >
                {isSubmitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Save className="w-4 h-4 text-[#c6a26c]" />
                )}
                <span>Guardar Cambios</span>
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
