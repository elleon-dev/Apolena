"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  X,
  Send,
  Loader2,
  Paperclip,
  CheckCircle2,
  AlertCircle,
  Mail,
  FileImage,
  Upload,
  Check,
  Package,
  RefreshCw,
} from "lucide-react";
import type { OrderRecord } from "@/lib/db-service";
import {
  CANVAS_WRAP_BLEED_CM,
  exportPrintReadyImage,
  resolvePrintBleedSpec,
} from "@/lib/print-export";
import { resolvePetInscriptionColor } from "@/lib/pet-inscription";
import { parseDeliveryPinFromOrder } from "@/lib/delivery-location";
import { resolveOrderProductEntry } from "@/components/admin/orders/orderProductRegistry";
import { supabaseBrowser } from "@/lib/supabase-browser";
import {
  getAllOrderItems,
  getItemProductType,
  getOrderItemStatusMeta,
  ORDER_PRODUCT_META,
  type OrderPackageItem,
} from "@/components/admin/orders/types";

export const DEFAULT_SUPPLIER_EMAIL = "mariano260996@gmail.com";

interface SendToSupplierModalProps {
  order: OrderRecord | null;
  targetItem?: OrderPackageItem | null;
  defaultSupplierEmail?: string;
  onClose: () => void;
  onSentSuccess: (message: string) => void;
}

interface PreparedItemAttachment {
  itemId: string;
  filename: string;
  url?: string;
  base64?: string;
  previewUrl: string;
  sizeKb: number;
  dimensionsLabel: string;
  fingerprint?: string;
  reusedFromStorage?: boolean;
  status: "preparing" | "ready" | "error";
  error?: string;
}

// Caché en memoria de sesión para reutilizar instantáneamente archivos HD ya subidos al cerrar/reabrir el modal
const sessionPrintCache = new Map<string, PreparedItemAttachment>();

function buildItemPrintFingerprint(item: OrderPackageItem): string {
  const cust = (item.customizations || {}) as Record<string, any>;
  const inscriptionName =
    cust.pet_inscription?.enabled && cust.pet_inscription?.pet_name?.trim()
      ? cust.pet_inscription.pet_name.trim()
      : "";
  const inscriptionColor = inscriptionName
    ? String(cust.pet_inscription?.color || "white")
    : "";
  return [
    cust.size_id || "",
    cust.cm_dimensions || cust.size_label || "",
    cust.finish_mode || "full-bleed",
    inscriptionName,
    inscriptionColor,
    cust.master_art_url || item.generated_art_url || "",
  ].join("|");
}

function buildSupplierContentForItems(
  order: OrderRecord,
  selectedItems: OrderPackageItem[],
  allItems: OrderPackageItem[],
) {
  const allItemsCount = allItems.length;
  const isMultiSelected = selectedItems.length > 1;
  const isMultiOrder = allItemsCount > 1;
  const totalSelectedUnits = selectedItems.reduce(
    (sum, it) => sum + Math.max(1, Number(it.quantity) || 1),
    0,
  );

  const firstItem = selectedItems[0];
  const firstCust = firstItem?.customizations || {};
  const firstEntry = resolveOrderProductEntry(getItemProductType(firstItem));
  const firstBleed = resolvePrintBleedSpec(
    {
      sizeId: firstCust.size_id,
      cmDimensions: firstCust.cm_dimensions || firstCust.size_label,
    },
    CANVAS_WRAP_BLEED_CM,
  );
  const firstFrameName =
    firstCust.frame_name || "Canvas - Estilo 3D (Sin marco)";

  const subject = isMultiSelected
    ? `[ORDEN DE FABRICACIÓN APOLENA] ${order.order_code} (${selectedItems.length} productos · ${totalSelectedUnits} unid.) · Consolidación en Oficina`
    : `[ORDEN DE FABRICACIÓN APOLENA] ${order.order_code}${isMultiOrder ? ` (1 de ${allItemsCount})` : ""} · ${firstEntry.meta.supplierProductLabel} ${firstBleed.faceCmLabel} (Impresión ${firstBleed.totalCmLabel}) · ${firstFrameName}`;

  const shipping = order.shipping;
  const locationParts = [
    shipping?.district,
    shipping?.province,
    shipping?.department,
  ]
    .filter(Boolean)
    .join(", ");
  const { cleanReference, pin } = parseDeliveryPinFromOrder(
    shipping?.reference,
    firstCust.delivery_location,
    shipping,
  );

  const lines: string[] = [
    `Hola equipo de producción,`,
    ``,
    `Se confirma PAGO 100% VERIFICADO para iniciar la fabricación de la orden ${order.order_code} (${selectedItems.length} ${selectedItems.length === 1 ? "producto" : "productos"} · ${totalSelectedUnits} ${totalSelectedUnits === 1 ? "unidad" : "unidades"}):`,
    ...(isMultiOrder
      ? [
          ``,
          `IMPORTANTE (CONSOLIDACIÓN EN OFICINA APOLENA): Esta orden corresponde a un carrito multi-producto. Enviar los productos terminados a la oficina de Apolena para consolidarlos en un solo envío final al cliente.`,
        ]
      : []),
    ``,
    `=== 1. IDENTIFICACIÓN DE LA ORDEN ===`,
    `- Código de Orden: ${order.order_code}`,
    `- Total productos en este despacho: ${selectedItems.length} (${totalSelectedUnits} unidad/es)`,
    ``,
  ];

  selectedItems.forEach((item, idx) => {
    const globalIdx = Math.max(
      0,
      allItems.findIndex((it) => it.id === item.id),
    );
    const cust = item.customizations || {};
    const productEntry = resolveOrderProductEntry(getItemProductType(item));
    const bleedSpec = resolvePrintBleedSpec(
      {
        sizeId: cust.size_id,
        cmDimensions: cust.cm_dimensions || cust.size_label,
      },
      CANVAS_WRAP_BLEED_CM,
    );
    const itemTypeSlug =
      getItemProductType(item) === "fotolienzo" ? "fotolienzo" : "cuadro";
    const itemRefCode = isMultiOrder
      ? `${order.order_code}-item${globalIdx + 1}`
      : order.order_code;
    const expectedFilename = `Orden-${itemRefCode}-${itemTypeSlug}-${bleedSpec.faceWidthCm}x${bleedSpec.faceHeightCm}cm-impresion-${bleedSpec.totalWidthCm}x${bleedSpec.totalHeightCm}cm-300DPI`;
    const frameName = cust.frame_name || "Canvas - Estilo 3D (Sin marco)";
    const finishLabel =
      cust.finish_label ||
      (cust.finish_mode === "museum-matte"
        ? "Con Borde Blanco (Passepartout)"
        : "Lienzo Completo (Full Screen)");
    const hasInscription = Boolean(
      cust.pet_inscription?.enabled && cust.pet_inscription?.pet_name?.trim(),
    );
    const inscriptionText = hasInscription
      ? `SÍ — "${cust.pet_inscription!.pet_name.trim()}" en color ${resolvePetInscriptionColor(cust.pet_inscription?.color).label} (ya viene impreso en el archivo HD)`
      : "NO (Solo imagen, sin texto en el lienzo)";
    const dedication = cust.dedication_note?.trim() || null;
    const productSpecLines = productEntry.buildSupplierHeaderLines(item);

    lines.push(
      isMultiSelected
        ? `=== ÍTEM #${globalIdx + 1} (${idx + 1} de ${selectedItems.length}) · ${productEntry.meta.supplierProductLabel} ===`
        : `=== 2. ESPECIFICACIONES TÉCNICAS DE IMPRESIÓN Y ARMADO ===`,
      `- Código de Ítem / Imagen: ${itemRefCode} (archivo: ${expectedFilename}.jpg)`,
      `- Cantidad: ${item.quantity || 1} unidad(es)`,
      ...productSpecLines,
      `- Medida visible (bastidor frontal): ${bleedSpec.faceCmLabel}`,
      `- Medida TOTAL de impresión (+${CANVAS_WRAP_BLEED_CM} cm por los 4 lados para remangado): ${bleedSpec.totalCmLabel} a 300 DPI`,
      `- Presentación / Marco: ${frameName}`,
      `- Acabado de lienzo: ${finishLabel}`,
      `- Nombre en lienzo: ${inscriptionText}`,
      ...(dedication
        ? [`- Dedicatoria para tarjeta de regalo: "${dedication}"`]
        : []),
      ``,
    );
  });

  lines.push(
    `=== DATOS DE REFERENCIA DEL CLIENTE FINAL ===`,
    `- Destinatario: ${shipping?.name || "No registrado"}`,
    `- Teléfono / WhatsApp: ${shipping?.phone || "No registrado"}`,
    ...(locationParts ? [`- Ubicación: ${locationParts}`] : []),
    `- Dirección exacta: ${shipping?.address || "No registrada"}`,
    ...(cleanReference ? [`- Referencia: ${cleanReference}`] : []),
    ...(pin
      ? [
          `- Pin GPS Google Maps: ${pin.googleMapsUrl || `https://www.google.com/maps?q=${pin.lat},${pin.lng}`}`,
        ]
      : []),
    ``,
    `Los enlaces directos de descarga HD (300 DPI con margen de +${CANVAS_WRAP_BLEED_CM} cm por lado) para cada ítem se encuentran al final de este correo.`,
    `Por favor confirmar recepción y fecha estimada de entrega.`,
    ``,
    `Saludos,`,
    `Equipo Apolena`,
  );

  return { subject, message: lines.join("\n") };
}

async function dataUrlToBlob(dataUrl: string): Promise<Blob> {
  const res = await fetch(dataUrl);
  return await res.blob();
}

async function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || "");
      resolve(result.replace(/^data:[^;]+;base64,/, ""));
    };
    reader.onerror = () => reject(new Error("No se pudo leer el archivo."));
    reader.readAsDataURL(blob);
  });
}

/**
 * Sube el archivo HD directamente a Supabase Storage mediante URL firmada oficial
 * (`uploadToSignedUrl` con fallback FormData PUT) para eliminar límites de peso.
 */
async function uploadPrintFileToStorage(
  orderId: string,
  filename: string,
  blob: Blob,
): Promise<{ url?: string; base64?: string }> {
  try {
    const signRes = await fetch(
      `/api/admin/orders/${orderId}/print-upload-url`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filename,
          contentType: blob.type || "image/jpeg",
        }),
      },
    );
    const signData = await signRes.json().catch(() => null);
    if (
      signRes.ok &&
      signData?.configured &&
      signData?.path &&
      signData?.token &&
      signData?.publicUrl
    ) {
      // 1. Método oficial de Supabase JS SDK (uploadToSignedUrl)
      if (supabaseBrowser) {
        const { error: uploadErr } = await supabaseBrowser.storage
          .from("apolena-media")
          .uploadToSignedUrl(signData.path, signData.token, blob, {
            contentType: blob.type || "image/jpeg",
            upsert: true,
          });
        if (!uploadErr) {
          return { url: signData.publicUrl };
        }
      }

      // 2. Fallback FormData PUT directo al signedUrl
      if (signData.signedUrl) {
        const fd = new FormData();
        fd.append("cacheControl", "3600");
        fd.append("", blob, filename);
        const putRes = await fetch(signData.signedUrl, {
          method: "PUT",
          headers: { "x-upsert": "true" },
          body: fd,
        });
        if (putRes.ok) {
          return { url: signData.publicUrl };
        }
      }
    }
  } catch {
    // Fallback controlado si Storage no está configurado en local
  }

  const base64 = await blobToBase64(blob);
  return { base64 };
}

export function SendToSupplierModal({
  order,
  targetItem,
  defaultSupplierEmail,
  onClose,
  onSentSuccess,
}: SendToSupplierModalProps) {
  const fileInputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const activeOrderIdRef = useRef<string | null>(null);

  useEffect(() => {
    activeOrderIdRef.current = order?.id || null;
    return () => {
      activeOrderIdRef.current = null;
    };
  }, [order?.id]);

  const allItems = useMemo(() => (order ? getAllOrderItems(order) : []), [order]);
  const isMultiItemOrder = allItems.length > 1;

  const resolvedDefaultEmail =
    defaultSupplierEmail?.trim() || DEFAULT_SUPPLIER_EMAIL;

  const [selectedItemIds, setSelectedItemIds] = useState<string[]>([]);
  const [toEmail, setToEmail] = useState(resolvedDefaultEmail);
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [attachmentsByItemId, setAttachmentsByItemId] = useState<
    Record<string, PreparedItemAttachment>
  >({});
  const [isSending, setIsSending] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Inicializar selección al abrir el modal
  useEffect(() => {
    if (!order) return;
    const items = getAllOrderItems(order);
    let initialIds: string[] = [];
    if (targetItem?.id) {
      initialIds = [targetItem.id];
    } else {
      const pendingIds = items
        .filter((it) => it.status === "pending")
        .map((it) => it.id);
      initialIds =
        pendingIds.length > 0 ? pendingIds : items.map((it) => it.id);
    }

    const firstSelected =
      items.find((it) => it.id === initialIds[0]) || items[0];
    const prevDispatch = (firstSelected?.customizations as any)
      ?.production_dispatch;

    setSelectedItemIds(initialIds);
    setToEmail(prevDispatch?.supplier_email || resolvedDefaultEmail);
    setAttachmentsByItemId({});
    setSubmitError(null);
  }, [order, targetItem, resolvedDefaultEmail]);

  const selectedItems = useMemo(
    () => allItems.filter((it) => selectedItemIds.includes(it.id)),
    [allItems, selectedItemIds],
  );

  // Reconstruir asunto y ficha técnica cuando cambia la selección de productos
  useEffect(() => {
    if (!order || selectedItems.length === 0) return;
    const defaults = buildSupplierContentForItems(
      order,
      selectedItems,
      allItems,
    );
    setSubject(defaults.subject);
    setMessage(defaults.message);
  }, [order, selectedItems, allItems]);

  const prepareItemRef = useRef<
    ((item: OrderPackageItem, idx: number, forceRegenerate?: boolean) => Promise<void>) | null
  >(null);

  // Preparar y subir automáticamente los archivos HD (+5 cm) para cada ítem seleccionado
  useEffect(() => {
    if (!order || selectedItems.length === 0) return;
    const currentOrderId = order.id;

    const prepareItem = async (
      item: OrderPackageItem,
      idx: number,
      forceRegenerate = false,
    ) => {
      const cust = (item.customizations || {}) as Record<string, any>;
      const bleedSpec = resolvePrintBleedSpec(
        {
          sizeId: cust.size_id,
          cmDimensions: cust.cm_dimensions || cust.size_label,
        },
        CANVAS_WRAP_BLEED_CM,
      );
      const fingerprint = buildItemPrintFingerprint(item);
      const cacheKey = `${order.id}:${item.id}:${fingerprint}`;
      const previewThumb =
        item.generated_art_url || cust.master_art_url || "/samples/cat-suit.jpg";

      // 1. Reutilización instantánea (0 s) si ya existe el archivo HD 300 DPI (+5 cm)
      //    en caché de sesión o guardado en production_dispatch con la misma configuración
      if (!forceRegenerate) {
        const memCached = sessionPrintCache.get(cacheKey);
        if (memCached && memCached.url) {
          setAttachmentsByItemId((prev) => ({
            ...prev,
            [item.id]: { ...memCached, reusedFromStorage: true },
          }));
          return;
        }

        const prevDispatch = cust.production_dispatch;
        if (
          prevDispatch?.print_ready_url &&
          prevDispatch?.print_ready_filename &&
          (!prevDispatch.print_ready_fingerprint ||
            prevDispatch.print_ready_fingerprint === fingerprint)
        ) {
          const restored: PreparedItemAttachment = {
            itemId: item.id,
            filename: String(prevDispatch.print_ready_filename),
            url: String(prevDispatch.print_ready_url),
            previewUrl: previewThumb,
            sizeKb: Number(prevDispatch.print_ready_size_kb || 0),
            dimensionsLabel:
              prevDispatch.print_ready_dimensions ||
              `${bleedSpec.totalCmLabel} (+${CANVAS_WRAP_BLEED_CM} cm por lado)`,
            fingerprint,
            reusedFromStorage: true,
            status: "ready",
          };
          sessionPrintCache.set(cacheKey, restored);
          setAttachmentsByItemId((prev) => ({
            ...prev,
            [item.id]: restored,
          }));
          return;
        }
      }

      setAttachmentsByItemId((prev) => {
        if (
          !forceRegenerate &&
          (prev[item.id]?.status === "ready" ||
            prev[item.id]?.status === "preparing")
        ) {
          return prev;
        }
        return {
          ...prev,
          [item.id]: {
            itemId: item.id,
            filename: "",
            previewUrl: previewThumb,
            sizeKb: 0,
            dimensionsLabel: "",
            status: "preparing",
          },
        };
      });

      try {
        const inscriptionName =
          cust.pet_inscription?.enabled && cust.pet_inscription?.pet_name?.trim()
            ? cust.pet_inscription.pet_name.trim()
            : null;

        let imageSrc = cust.master_art_url || null;
        if (!imageSrc || imageSrc.includes("/previews/")) {
          const res = await fetch(
            `/api/admin/orders/${order.id}?itemId=${encodeURIComponent(item.id)}`,
          );
          if (res.ok) {
            const data = await res.json();
            if (data?.masterArtUrl) {
              imageSrc = data.masterArtUrl;
            }
          }
        }
        if (!imageSrc) {
          imageSrc = item.generated_art_url || "/samples/cat-suit.jpg";
        }

        // Exportación directa de una sola pasada a JPEG 97% (calidad máxima 300 DPI +5 cm,
        // sin paso intermedio PNG gigante -> segundo canvas que duplicaba el tiempo).
        const isPencilItem =
          getItemProductType(item) === "retrato_lapiz" ||
          (cust as any).inscription_layout === "bottom-centered";
        const exported = await exportPrintReadyImage(
          imageSrc,
          bleedSpec.preset,
          cust.finish_mode === "museum-matte" ? "museum-matte" : "full-bleed",
          CANVAS_WRAP_BLEED_CM,
          inscriptionName,
          isPencilItem ? "dark" : cust.pet_inscription?.color || "white",
          {
            format: "jpeg",
            quality: 0.97,
            skipDataUrl: true,
            cropPosition: cust.crop_position || null,
            orientation: cust.orientation || null,
            dedicationQuote:
              typeof (cust as any).dedication_quote === "string"
                ? (cust as any).dedication_quote
                : null,
            inscriptionLayout: isPencilItem
              ? "bottom-centered"
              : "corner-diagonal",
          },
        );

        const finalBlob =
          exported.blob ||
          (exported.dataUrl ? await dataUrlToBlob(exported.dataUrl) : null);
        if (!finalBlob) {
          throw new Error("No se pudo generar el archivo de impresión.");
        }
        const ext = finalBlob.type === "image/png" ? "png" : "jpg";
        const itemProdType = getItemProductType(item);
        const itemTypeSlug =
          itemProdType === "fotolienzo"
            ? "fotolienzo"
            : itemProdType === "retrato_lapiz"
              ? "retrato-lapiz"
              : "cuadro";
        const itemTag = allItems.length > 1 ? `-item${idx + 1}` : "";
        const filename = `Orden-${order.order_code}${itemTag}-${itemTypeSlug}-${bleedSpec.faceWidthCm}x${bleedSpec.faceHeightCm}cm-impresion-${bleedSpec.totalWidthCm}x${bleedSpec.totalHeightCm}cm-300DPI.${ext}`;

        const uploaded = await uploadPrintFileToStorage(
          order.id,
          filename,
          finalBlob,
        );

        if (activeOrderIdRef.current !== currentOrderId) return;

        const prepared: PreparedItemAttachment = {
          itemId: item.id,
          filename,
          url: uploaded.url,
          base64: uploaded.base64,
          previewUrl: previewThumb,
          sizeKb: Math.round(finalBlob.size / 1024),
          dimensionsLabel: `${bleedSpec.totalCmLabel} (+${CANVAS_WRAP_BLEED_CM} cm por lado)`,
          fingerprint,
          reusedFromStorage: false,
          status: "ready",
        };
        if (prepared.url) {
          sessionPrintCache.set(cacheKey, prepared);
        }

        setAttachmentsByItemId((prev) => ({
          ...prev,
          [item.id]: prepared,
        }));
      } catch {
        if (activeOrderIdRef.current !== currentOrderId) return;
        setAttachmentsByItemId((prev) => ({
          ...prev,
          [item.id]: {
            itemId: item.id,
            filename: "",
            previewUrl: previewThumb,
            sizeKb: 0,
            dimensionsLabel: "",
            status: "error",
            error:
              "No se pudo generar automáticamente el archivo maestro. Puedes adjuntarlo manualmente.",
          },
        }));
      }
    };

    prepareItemRef.current = prepareItem;

    selectedItems.forEach((item) => {
      const existing = attachmentsByItemId[item.id];
      if (!existing) {
        const globalIdx = Math.max(
          0,
          allItems.findIndex((it) => it.id === item.id),
        );
        void prepareItem(item, globalIdx, false);
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [order, selectedItems]);

  if (!order) return null;

  const toggleItemSelection = (itemId: string) => {
    setSelectedItemIds((prev) => {
      if (prev.includes(itemId)) {
        if (prev.length === 1) return prev; // Siempre mantener al menos 1 seleccionado
        return prev.filter((id) => id !== itemId);
      }
      return [...prev, itemId];
    });
  };

  const handleCustomFileForItem = async (
    item: OrderPackageItem,
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const previewUrl = URL.createObjectURL(file);
    setAttachmentsByItemId((prev) => ({
      ...prev,
      [item.id]: {
        itemId: item.id,
        filename: file.name,
        previewUrl,
        sizeKb: Math.round(file.size / 1024),
        dimensionsLabel: "Archivo personalizado (sin límite)",
        status: "preparing",
      },
    }));

    try {
      const uploaded = await uploadPrintFileToStorage(order.id, file.name, file);
      const fingerprint = buildItemPrintFingerprint(item);
      const customPrepared: PreparedItemAttachment = {
        itemId: item.id,
        filename: file.name,
        url: uploaded.url,
        base64: uploaded.base64,
        previewUrl,
        sizeKb: Math.round(file.size / 1024),
        dimensionsLabel: "Archivo personalizado",
        fingerprint,
        reusedFromStorage: false,
        status: "ready",
      };
      if (customPrepared.url) {
        sessionPrintCache.set(
          `${order.id}:${item.id}:${fingerprint}`,
          customPrepared,
        );
      }
      setAttachmentsByItemId((prev) => ({
        ...prev,
        [item.id]: customPrepared,
      }));
    } catch {
      setAttachmentsByItemId((prev) => ({
        ...prev,
        [item.id]: {
          itemId: item.id,
          filename: file.name,
          previewUrl,
          sizeKb: Math.round(file.size / 1024),
          dimensionsLabel: "",
          status: "error",
          error: "Error al subir el archivo personalizado.",
        },
      }));
    }
  };

  const isAnyPreparing = selectedItems.some(
    (it) => attachmentsByItemId[it.id]?.status === "preparing",
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    if (selectedItems.length === 0) {
      setSubmitError("Selecciona al menos un producto para enviar al taller.");
      return;
    }
    if (!toEmail.trim()) {
      setSubmitError("Ingresa el correo del proveedor.");
      return;
    }
    if (!subject.trim() || !message.trim()) {
      setSubmitError("Completa el asunto y el mensaje detallado.");
      return;
    }

    const readyAttachments = selectedItems
      .map((it) => {
        const att = attachmentsByItemId[it.id];
        if (!att || att.status !== "ready" || !att.filename) return null;
        const globalIdx = Math.max(
          0,
          allItems.findIndex((x) => x.id === it.id),
        );
        return {
          itemId: att.itemId,
          itemLabel: allItems.length > 1 ? `Ítem #${globalIdx + 1}` : undefined,
          filename: att.filename,
          url: att.url,
          base64: att.url ? undefined : att.base64,
          sizeKb: att.sizeKb,
          dimensionsLabel: att.dimensionsLabel,
          fingerprint: att.fingerprint,
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    setIsSending(true);
    try {
      const res = await fetch(`/api/admin/orders/${order.id}/send-to-supplier`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          itemIds: selectedItems.map((it) => it.id),
          toEmail: toEmail.trim(),
          subject: subject.trim(),
          message: message.trim(),
          attachments: readyAttachments,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSubmitError(
          data?.error || "No se pudo enviar el correo al proveedor.",
        );
        return;
      }
      onSentSuccess(
        data?.message || `Orden enviada al proveedor (${toEmail.trim()}).`,
      );
      onClose();
    } catch {
      setSubmitError("Error de conexión al enviar el correo al proveedor.");
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[75] bg-black/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 animate-in fade-in duration-150"
      onClick={() => !isSending && onClose()}
      role="dialog"
      aria-modal="true"
      aria-label="Enviar orden de fabricación al proveedor"
    >
      <div
        className="w-full max-w-2xl bg-[#FFFBF2] border border-[#E8DEC8] rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 bg-[#174B3D] text-white flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-widest text-[#e6c88e]">
              Despacho a Taller / Proveedor
            </p>
            <h3 className="font-serif text-lg sm:text-xl font-bold truncate">
              Enviar Orden {order.order_code} a Fabricación
            </h3>
          </div>
          <button
            type="button"
            disabled={isSending}
            onClick={onClose}
            aria-label="Cerrar modal"
            className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <form
          onSubmit={handleSubmit}
          className="p-5 sm:p-6 space-y-4 overflow-y-auto flex-1 text-xs"
        >
          {submitError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{submitError}</span>
            </div>
          )}

          {/* Selector de Productos (solo si la orden tiene 2+ ítems) */}
          {isMultiItemOrder && (
            <div className="p-3.5 rounded-2xl bg-white border border-[#E8DEC8] space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-bold text-[#174B3D]">
                  <Package className="w-3.5 h-3.5 text-[#94713F]" />
                  <span>
                    Productos a incluir en este correo ({selectedItems.length}{" "}
                    de {allItems.length})
                  </span>
                </span>
                <div className="flex items-center gap-2 text-[11px]">
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedItemIds(allItems.map((it) => it.id))
                    }
                    className="font-bold text-[#174B3D] hover:underline cursor-pointer"
                  >
                    Seleccionar todos
                  </button>
                  <span className="text-stone-300">|</span>
                  <button
                    type="button"
                    onClick={() => {
                      const pend = allItems
                        .filter((it) => it.status === "pending")
                        .map((it) => it.id);
                      if (pend.length > 0) setSelectedItemIds(pend);
                    }}
                    className="font-semibold text-stone-600 hover:underline cursor-pointer"
                  >
                    Solo pendientes
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                {allItems.map((it, idx) => {
                  const isChecked = selectedItemIds.includes(it.id);
                  const pt = getItemProductType(it);
                  const meta = ORDER_PRODUCT_META[pt];
                  const stMeta = getOrderItemStatusMeta(it.status);
                  return (
                    <button
                      key={it.id}
                      type="button"
                      onClick={() => toggleItemSelection(it.id)}
                      className={`w-full flex items-center gap-3 p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                        isChecked
                          ? "bg-[#174B3D]/5 border-[#174B3D] ring-1 ring-[#174B3D]/20"
                          : "bg-[#FAF8F5] border-[#E8DEC8] hover:border-stone-300"
                      }`}
                    >
                      <span
                        className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                          isChecked
                            ? "bg-[#174B3D] border-[#174B3D] text-white"
                            : "bg-white border-stone-300"
                        }`}
                      >
                        {isChecked && <Check className="w-3.5 h-3.5" />}
                      </span>
                      <img
                        src={
                          it.generated_art_url ||
                          it.pet_photo_url ||
                          "/samples/cat-suit.jpg"
                        }
                        alt=""
                        className="w-10 h-12 rounded-lg object-cover border border-[#E8DEC8] shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-bold text-stone-900">
                            #{idx + 1} · {it.quantity}x{" "}
                            {pt === "fotolienzo"
                              ? "Fotolienzo"
                              : it.customizations?.theme_name || "Cuadro Personalizado"}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[9px] font-bold border ${meta.badgeClassName}`}
                          >
                            {meta.shortLabel}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[9px] font-bold border ${stMeta.badgeClass}`}
                          >
                            {stMeta.shortLabel}
                          </span>
                        </div>
                        <p className="text-[11px] text-stone-500 truncate mt-0.5">
                          {it.customizations?.cm_dimensions ||
                            it.customizations?.size_label}{" "}
                          · {it.customizations?.frame_name || "Bastidor 3D"}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Correo destino */}
          <div className="space-y-1.5">
            <label className="font-bold text-stone-800 flex items-center gap-1.5">
              <Mail className="w-3.5 h-3.5 text-[#94713F]" />
              <span>Correo del Proveedor / Fabricador *</span>
            </label>
            <input
              type="email"
              required
              value={toEmail}
              onChange={(e) => setToEmail(e.target.value)}
              placeholder="proveedor@taller.com"
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E8DEC8] focus:border-[#174B3D] focus:outline-none text-stone-900 font-medium"
            />
          </div>

          {/* Asunto */}
          <div className="space-y-1.5">
            <label className="font-bold text-stone-800 block">Asunto *</label>
            <input
              type="text"
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E8DEC8] focus:border-[#174B3D] focus:outline-none text-stone-900 font-medium"
            />
          </div>

          {/* Mensaje / Ficha técnica */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label className="font-bold text-stone-800">
                Mensaje y Ficha Técnica Detallada *
              </label>
              <span className="text-[10px] text-stone-500">
                Editable antes de enviar
              </span>
            </div>
            <textarea
              required
              rows={9}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="w-full px-3.5 py-3 rounded-xl bg-white border border-[#E8DEC8] focus:border-[#174B3D] focus:outline-none text-stone-800 font-mono text-[11px] leading-relaxed resize-y"
            />
          </div>

          {/* Archivos Adjuntos HD (+5 cm) — Sin límite de peso vía Storage */}
          <div className="p-4 rounded-2xl bg-white border border-[#E8DEC8] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-stone-800 flex items-center gap-1.5">
                <Paperclip className="w-3.5 h-3.5 text-[#174B3D]" />
                <span>
                  Archivos Adjuntos para Imprenta HD (+{CANVAS_WRAP_BLEED_CM} cm · sin límite de
                  peso)
                </span>
              </span>
            </div>

            <div className="space-y-2.5">
              {selectedItems.map((item) => {
                const att = attachmentsByItemId[item.id];
                const globalIdx = Math.max(
                  0,
                  allItems.findIndex((it) => it.id === item.id),
                );
                return (
                  <div
                    key={item.id}
                    className="p-2.5 rounded-xl bg-[#FAF8F5] border border-[#E8DEC8]"
                  >
                    <input
                      ref={(el) => {
                        fileInputRefs.current[item.id] = el;
                      }}
                      type="file"
                      accept="image/png,image/jpeg,image/webp,application/pdf"
                      className="hidden"
                      onChange={(e) => handleCustomFileForItem(item, e)}
                    />

                    {!att || att.status === "preparing" ? (
                      <div className="flex items-center gap-2.5 text-stone-600 py-1">
                        <Loader2 className="w-4 h-4 animate-spin text-[#174B3D] shrink-0" />
                        <span>
                          Generando y subiendo arte HD (+{CANVAS_WRAP_BLEED_CM} cm) para Producto #
                          {globalIdx + 1}...
                        </span>
                      </div>
                    ) : att.status === "error" ? (
                      <div className="flex items-center justify-between gap-2 text-amber-800">
                        <span className="text-[11px]">{att.error}</span>
                        <button
                          type="button"
                          onClick={() =>
                            fileInputRefs.current[item.id]?.click()
                          }
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-[#174B3D] hover:underline shrink-0 cursor-pointer"
                        >
                          <Upload className="w-3 h-3" />
                          <span>Adjuntar archivo</span>
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-3">
                        <img
                          src={att.previewUrl}
                          alt={att.filename}
                          className="w-12 h-14 object-cover rounded-lg border border-[#E8DEC8] shrink-0"
                        />
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <p className="font-semibold text-stone-900 truncate flex items-center gap-1.5">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            <span className="truncate">{att.filename}</span>
                          </p>
                          <p className="text-[11px] text-stone-500">
                            {att.dimensionsLabel}
                            {att.sizeKb > 0
                              ? ` · ${
                                  att.sizeKb >= 1024
                                    ? `${(att.sizeKb / 1024).toFixed(2)} MB`
                                    : `${att.sizeKb} KB`
                                }`
                              : ""}
                            {att.url
                              ? att.reusedFromStorage
                                ? " · Listo en Storage HD (instantáneo)"
                                : " · Alojado en Storage HD (300 DPI · 97%)"
                              : ""}
                          </p>
                        </div>
                        <div className="flex items-center gap-2.5 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              void prepareItemRef.current?.(item, globalIdx, true)
                            }
                            title={`Volver a renderizar el archivo maestro 300 DPI (+${CANVAS_WRAP_BLEED_CM} cm)`}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-stone-500 hover:text-[#174B3D] cursor-pointer"
                          >
                            <RefreshCw className="w-3 h-3" />
                            <span>Regenerar</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              fileInputRefs.current[item.id]?.click()
                            }
                            className="inline-flex items-center gap-1 text-[11px] font-bold text-[#174B3D] hover:underline cursor-pointer"
                          >
                            <FileImage className="w-3.5 h-3.5" />
                            <span>Cambiar</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Footer Buttons */}
          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              disabled={isSending}
              onClick={onClose}
              className="px-5 py-2.5 rounded-full bg-white hover:bg-stone-50 border border-[#E8DEC8] text-stone-700 font-semibold transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSending || isAnyPreparing || selectedItems.length === 0}
              className="px-6 py-2.5 rounded-full bg-[#174B3D] hover:bg-[#123b30] text-white font-bold flex items-center gap-2 shadow-soft transition-all disabled:opacity-60 cursor-pointer"
            >
              {isSending ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Enviando al taller...</span>
                </>
              ) : (
                <>
                  <Send className="w-4 h-4 text-[#e6c88e]" />
                  <span>
                    Enviar{" "}
                    {selectedItems.length > 1
                      ? `${selectedItems.length} productos`
                      : "orden"}{" "}
                    a fabricación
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
