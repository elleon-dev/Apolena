"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Header } from "@/components/Header";
import Footer from "@/components/Footer";
import { OrderTrackingStepper } from "@/components/OrderTrackingStepper";
import { OrderItemsProgressList } from "@/components/OrderItemsProgressList";
import {
  resolveOrderFulfillmentMode,
  type OrderPackageItem,
} from "@/components/admin/orders/types";
import {
  ArrowLeft,
  Loader2,
  MapPin,
  CreditCard,
  AlertCircle,
  Search,
  MessageCircle,
  Download,
  Truck,
  ExternalLink,
  Copy,
  Check,
  X,
} from "lucide-react";
import type { OrderRecord } from "@/lib/db-service";
import { parseDeliveryPinFromOrder } from "@/lib/delivery-location";
import {
  exportPrintReadyImage,
  exportWatermarkedPreviewImage,
  resolvePrintBleedSpec,
} from "@/lib/print-export";
import { getPetInscriptionCssStyle } from "@/lib/pet-inscription";
import { formatMoney } from "@/lib/payments/currencies";
import { getPaymentMethodDisplayLabel } from "@/lib/payments/display";

export default function TrackingDetailPage({
  params,
}: {
  params: { trackingId: string };
}) {
  const [order, setOrder] = useState<OrderRecord | null>(null);
  const [canDownloadHdMaster, setCanDownloadHdMaster] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [downloadingOrderId, setDownloadingOrderId] = useState<string | null>(null);
  const [downloadingPreview, setDownloadingPreview] = useState<boolean>(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [previewModalItem, setPreviewModalItem] =
    useState<OrderPackageItem | null>(null);

  useEffect(() => {
    if (!previewModalItem) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPreviewModalItem(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [previewModalItem]);

  const handleCopyCode = (code: string) => {
    navigator.clipboard?.writeText(code);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1800);
  };

  const handleDownloadWatermarkedPreview = async (
    targetOrder: OrderRecord,
    explicitItem?: OrderPackageItem,
  ) => {
    const item = explicitItem || targetOrder.packages?.[0]?.items?.[0];
    if (!item) return;
    const previewSrc = item.generated_art_url || "/samples/cat-suit.jpg";
    const themeName = item.customizations?.theme_name || "Apolena";
    const petName =
      (item.customizations?.pet_inscription?.enabled &&
        item.customizations?.pet_inscription?.pet_name?.trim()) ||
      item.customizations?.pet_name?.trim() ||
      null;
    const petNameColor = item.customizations?.pet_inscription?.color || "white";

    setDownloadingPreview(true);
    try {
      const exported = await exportWatermarkedPreviewImage(
        previewSrc,
        themeName,
        petName,
        petNameColor,
      );
      const link = document.createElement("a");
      link.href = exported.dataUrl;
      link.download = `Apolena-Muestra-${targetOrder.order_code}.jpg`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch {
      window.open(previewSrc, "_blank", "noopener,noreferrer");
    } finally {
      setDownloadingPreview(false);
    }
  };

  const handleDownloadMemoryHd = async (
    targetOrder: OrderRecord,
    explicitItem?: OrderPackageItem,
  ) => {
    const item = explicitItem || targetOrder.packages?.[0]?.items?.[0];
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

    setDownloadingOrderId(targetOrder.id);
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
      link.download = `Apolena-Recuerdo-Digital-HD-${targetOrder.order_code}-${bleedSpec.faceWidthCm}x${bleedSpec.faceHeightCm}cm.png`;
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
    setIsLoading(true);
    setError(null);
    fetch(`/api/orders/track/${encodeURIComponent(params.trackingId)}`)
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) {
          const clean = params.trackingId.trim().toUpperCase();
          if (clean.includes("849201") || clean.includes("0001")) {
            setOrder({
              id: "ord_demo_1",
              order_code: "ORD-2026-0001",
              tracking_id: "APO-2026-849201",
              status: "completed",
              payment_status: "paid_full",
              subtotal: 160,
              shipping_cost: 0,
              tax_amount: 0,
              total_amount: 160,
              advance_amount: 160,
              remaining_amount: 0,
              payment_method: "bank_transfer",
              buyer_id: "demo_buyer",
              notes: null,
              manufacturing_started_at: "2026-11-04T10:00:00Z",
              shipped_at: "2026-11-05T14:30:00Z",
              delivered_at: "2026-11-06T11:15:00Z",
              completed_at: "2026-11-06T11:20:00Z",
              created_at: "2026-11-04T09:30:00Z",
              updated_at: "2026-11-06T11:20:00Z",
              shipping: {
                id: "ship_1",
                order_id: "ord_demo_1",
                name: "Valeria Mendoza",
                phone: "999888777",
                email: "valeria@gmail.com",
                document_type: "DNI",
                document_number: "72849102",
                department: "Lima",
                province: "Lima",
                district: "Miraflores",
                address: "Av. José Larco 812, Dpto 402",
                reference: "Frente al parque Kennedy",
              },
              invoice: null,
              paymentTransactions: [],
              reviews: [],
              packages: [
                {
                  id: "pkg_1",
                  order_id: "ord_demo_1",
                  package_number: 1,
                  total_packages: 1,
                  status: "completed",
                  courier: "Olva Courier",
                  tracking_number: "TRK-01",
                  tracking_url: null,
                  carrier_phone: "987654321",
                  estimated_delivery: "2026-11-06T12:00:00Z",
                  destination_address: "Av. José Larco 812",
                  subtotal: 160,
                  items: [
                    {
                      id: "item_1",
                      package_id: "pkg_1",
                      product_id: "prod_wallart",
                      generation_job_id: null,
                      pet_photo_url: "/samples/cat-sample.jpg",
                      generated_art_url: "/samples/cat-suit.jpg",
                      unit_price: 160,
                      quantity: 1,
                      subtotal: 160,
                      status: "delivered",
                      customizations: {
                        theme_id: "inca-emperor",
                        theme_name: "Sapa Inca Imperial",
                        size_id: "size-20x30",
                        size_label: "Pequeño (S) · 20 × 30 cm",
                        cm_dimensions: "20 × 30 cm",
                        dpi: 300,
                        finish_mode: "full-bleed",
                        finish_label: "Lienzo 3D",
                        frame_id: "canvas-bastidor",
                        frame_name: "Lienzo 3D",
                        frame_price_pen: 0,
                        pet_count: 1,
                        notes: null,
                      },
                    },
                  ],
                },
              ],
            });
          } else {
            setError(data.error || "Orden no encontrada.");
          }
        } else {
          setOrder(data.order);
          setCanDownloadHdMaster(Boolean(data.canDownloadHdMaster));
        }
      })
      .catch(() => setError("Error consultando el seguimiento."))
      .finally(() => setIsLoading(false));
  }, [params.trackingId]);

  const item = order?.packages?.[0]?.items?.[0];
  const isShippedOrDone =
    order?.status === "in_transit" ||
    order?.status === "delivered" ||
    order?.status === "completed";
  const primaryCode = order
    ? isShippedOrDone
      ? order.tracking_id
      : order.order_code
    : params.trackingId;

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F8F7] text-[#111816]">
      <Header />

      <main className="flex-1 max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 w-full space-y-5">
        <div className="flex items-center justify-between gap-3">
          <Link
            href="/track"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white border border-[#E6ECE9] text-xs font-semibold text-[#111816] hover:border-primary/40 hover:text-primary transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Buscar otro pedido</span>
          </Link>
          <Link
            href="/orders"
            className="text-xs font-semibold text-primary hover:underline"
          >
            Mis pedidos
          </Link>
        </div>

        {isLoading ? (
          <div className="bg-white border border-[#E6ECE9] rounded-3xl p-12 text-center space-y-3 shadow-xs">
            <Loader2 className="w-6 h-6 animate-spin text-primary mx-auto" />
            <p className="text-xs sm:text-sm text-[#52605B]">
              Consultando estado para{" "}
              <strong className="font-mono text-[#111816]">
                {params.trackingId}
              </strong>
              ...
            </p>
          </div>
        ) : error || !order ? (
          <div className="bg-white border border-[#E6ECE9] rounded-3xl p-8 sm:p-12 text-center space-y-4 shadow-xs max-w-lg mx-auto">
            <div className="w-12 h-12 rounded-2xl bg-[#F6F8F7] border border-[#E6ECE9] text-primary flex items-center justify-center mx-auto">
              <AlertCircle className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <h1 className="font-serif text-2xl font-bold text-[#111816]">
                No encontramos el pedido
              </h1>
              <p className="text-xs sm:text-sm text-[#52605B]">
                {error ||
                  "Verifica el código ingresado o escríbenos por WhatsApp para ayudarte."}
              </p>
            </div>
            <div className="pt-2 flex flex-wrap items-center justify-center gap-2.5">
              <Link
                href="/track"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-primary hover:bg-primary-600 text-white font-semibold text-xs transition-colors"
              >
                <Search className="w-3.5 h-3.5" />
                <span>Intentar con otro código</span>
              </Link>
              <a
                href="https://wa.me/51993920853?text=Hola%20Apolena%2C%20necesito%20ayuda%20para%20rastrear%20mi%20pedido"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-white border border-[#E6ECE9] hover:border-primary/40 text-xs font-semibold text-[#111816] transition-colors"
              >
                <MessageCircle className="w-3.5 h-3.5 text-primary" />
                <span>WhatsApp</span>
              </a>
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            {/* Tarjeta principal de seguimiento */}
            <section className="bg-white border border-[#E6ECE9] rounded-3xl p-5 sm:p-8 shadow-xs space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-[#E6ECE9]">
                <div className="space-y-1.5">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-primary">
                    {isShippedOrDone
                      ? `Tracking oficial · Orden ${order.order_code}`
                      : "Seguimiento de pedido"}
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="font-mono text-2xl sm:text-3xl font-bold tracking-tight text-[#111816]">
                      {primaryCode}
                    </h1>
                    <button
                      type="button"
                      onClick={() => handleCopyCode(primaryCode)}
                      aria-label="Copiar código"
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#F6F8F7] hover:bg-[#EBF2EE] border border-[#E6ECE9] text-[11px] font-semibold text-[#52605B] hover:text-primary transition-colors cursor-pointer"
                    >
                      {copiedCode ? (
                        <>
                          <Check className="w-3 h-3 text-primary" />
                          <span>Copiado</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          <span>Copiar</span>
                        </>
                      )}
                    </button>
                  </div>
                  {(order.status === "pending" ||
                    order.status === "manufacturing") && (
                    <p className="text-xs text-[#52605B]">
                      El Tracking ID del courier se activará aquí cuando tu pedido
                      pase a <strong>En Camino</strong>.
                    </p>
                  )}
                </div>

                {order.shipping?.name && (
                  <div className="sm:text-right text-xs space-y-0.5 shrink-0">
                    <span className="text-[#7E8B86] block">Destinatario</span>
                    <p className="font-semibold text-sm text-[#111816]">
                      {order.shipping.name}
                    </p>
                    <p className="text-[#52605B]">
                      {[order.shipping.district, order.shipping.department]
                        .filter(Boolean)
                        .join(", ")}
                    </p>
                  </div>
                )}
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

              {/* Lista de productos del pedido */}
              <OrderItemsProgressList
                order={order}
                onPreviewItem={(it) => setPreviewModalItem(it)}
                onDownloadWatermarked={(it) =>
                  handleDownloadWatermarkedPreview(order, it)
                }
                onDownloadCleanHd={(it) => handleDownloadMemoryHd(order, it)}
                canDownloadCleanHd={canDownloadHdMaster}
                isDownloadingPreview={downloadingPreview}
                isDownloadingCleanHd={downloadingOrderId === order.id}
              />
            </section>

            {/* Despacho + Pago y Entrega en 2 columnas */}
            <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {/* Courier / Despacho */}
              <div className="bg-white border border-[#E6ECE9] rounded-3xl p-5 sm:p-6 shadow-xs flex flex-col justify-between gap-4">
                <div className="space-y-3">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-[#52605B]">
                    <Truck className="w-4 h-4 text-primary" />
                    <span>Despacho y courier</span>
                  </div>

                  {isShippedOrDone && order.packages?.[0]?.courier ? (
                    <div className="space-y-2 text-xs">
                      <p className="text-base font-bold text-[#111816]">
                        {order.packages[0].courier}
                      </p>
                      {order.packages[0].tracking_number && (
                        <p className="text-[#52605B]">
                          Guía:{" "}
                          <span className="font-mono font-semibold text-[#111816]">
                            {order.packages[0].tracking_number}
                          </span>
                        </p>
                      )}
                      {order.packages[0].carrier_phone && (
                        <p className="text-[#52605B]">
                          Contacto:{" "}
                          <span className="font-medium text-[#111816]">
                            {order.packages[0].carrier_phone}
                          </span>
                        </p>
                      )}
                      {order.packages[0].estimated_delivery && (
                        <p className="text-[#52605B]">
                          Entrega estimada:{" "}
                          <span className="font-medium text-[#111816]">
                            {new Date(
                              order.packages[0].estimated_delivery,
                            ).toLocaleDateString("es-PE", {
                              day: "numeric",
                              month: "long",
                            })}
                          </span>
                        </p>
                      )}
                    </div>
                  ) : order.status === "cancelled" ? (
                    <p className="text-xs text-[#52605B]">
                      Este pedido fue cancelado y no registra despacho.
                    </p>
                  ) : (
                    <p className="text-xs text-[#52605B] leading-relaxed">
                      <strong className="text-[#111816]">
                        Pendiente de asignación.
                      </strong>{" "}
                      Los datos del courier y la fecha estimada aparecerán aquí
                      apenas despachemos tu pedido.
                    </p>
                  )}
                </div>

                {isShippedOrDone && order.packages?.[0]?.tracking_url && (
                  <div>
                    <a
                      href={order.packages[0].tracking_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-primary hover:bg-primary-600 text-white text-xs font-semibold transition-colors"
                    >
                      <span>Rastrear en courier</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                )}
              </div>

              {/* Pago y dirección */}
              <div className="bg-white border border-[#E6ECE9] rounded-3xl p-5 sm:p-6 shadow-xs space-y-4 text-xs">
                <div className="flex items-center gap-2 font-semibold uppercase tracking-[0.12em] text-[#52605B]">
                  <CreditCard className="w-4 h-4 text-primary" />
                  <span>Pago y entrega</span>
                </div>

                {order.remaining_amount > 0 ? (
                  <div className="space-y-1.5">
                    <div className="flex justify-between gap-2 text-[#52605B]">
                      <span>
                        Adelanto (
                        {getPaymentMethodDisplayLabel(order.payment_method)})
                      </span>
                      <span className="font-semibold text-[#111816]">
                        S/ {order.advance_amount.toFixed(2)}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2 text-[#52605B]">
                      <span>Saldo contraentrega</span>
                      <span className="font-semibold text-[#111816]">
                        S/ {order.remaining_amount.toFixed(2)} ·{" "}
                        {order.payment_status === "paid_full"
                          ? "Pagado"
                          : "Pendiente"}
                      </span>
                    </div>
                  </div>
                ) : (
                  (() => {
                    const primaryTx = order.paymentTransactions?.[0];
                    const txCurrency = primaryTx?.currency || "PEN";
                    const displayAmount = Number(
                      primaryTx?.amount ?? order.total_amount,
                    );
                    return (
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[#52605B]">
                          {getPaymentMethodDisplayLabel(order.payment_method)}
                        </span>
                        <span className="font-semibold text-[#111816]">
                          {formatMoney(displayAmount, txCurrency)} ·{" "}
                          <span className="text-primary">
                            {order.payment_status === "paid_full"
                              ? "Verificado"
                              : order.payment_status === "refunded"
                                ? "Reembolsado"
                                : "En verificación"}
                          </span>
                        </span>
                      </div>
                    );
                  })()
                )}

                {(() => {
                  const parsedLoc = parseDeliveryPinFromOrder(
                    order.shipping?.reference,
                    item?.customizations?.delivery_location,
                    order.shipping,
                  );
                  return (
                    <div className="pt-3 border-t border-[#E6ECE9] space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2 min-w-0 text-[#111816]">
                          <MapPin className="w-3.5 h-3.5 mt-0.5 shrink-0 text-primary" />
                          <span className="leading-snug">
                            {[order.shipping?.address, order.shipping?.district]
                              .filter(Boolean)
                              .join(", ")}
                          </span>
                        </div>
                        {parsedLoc.pin && (
                          <a
                            href={parsedLoc.pin.googleMapsUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#F6F8F7] hover:bg-[#EBF2EE] border border-[#E6ECE9] text-primary font-semibold text-[11px] shrink-0 transition-colors"
                          >
                            <span>Mapa</span>
                            <ExternalLink className="w-2.5 h-2.5" />
                          </a>
                        )}
                      </div>
                      {parsedLoc.cleanReference && (
                        <p className="text-[11px] text-[#52605B] pl-5">
                          Ref: {parsedLoc.cleanReference}
                        </p>
                      )}
                    </div>
                  );
                })()}
              </div>
            </section>

            {/* Soporte */}
            <div className="px-5 py-4 rounded-2xl bg-white border border-[#E6ECE9] flex flex-wrap items-center justify-between gap-3 text-xs text-[#52605B]">
              <span>
                ¿Necesitas coordinar tu entrega o tienes una consulta sobre tu
                pedido?
              </span>
              <a
                href={`https://wa.me/51993920853?text=${encodeURIComponent(`Hola Apolena, tengo una consulta sobre mi pedido ${order.order_code}`)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 font-semibold text-primary hover:underline"
              >
                <MessageCircle className="w-4 h-4" />
                <span>Escribir por WhatsApp</span>
              </a>
            </div>
          </div>
        )}

        {/* Modal de Vista Previa */}
        {previewModalItem && order && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-4"
            onClick={() => setPreviewModalItem(null)}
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
                  <h2 className="font-serif text-base sm:text-lg font-bold text-[#111816] truncate">
                    {previewModalItem.customizations?.theme_name ||
                      "Arte Personalizado"}{" "}
                    · {order.order_code}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewModalItem(null)}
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
                    src={
                      previewModalItem.generated_art_url || "/samples/cat-suit.jpg"
                    }
                    alt="Muestra protegida"
                    draggable={false}
                    onContextMenu={(e) => e.preventDefault()}
                    className="max-h-[65vh] w-auto object-contain select-none block"
                  />
                  {previewModalItem.customizations?.pet_inscription?.enabled &&
                    previewModalItem.customizations.pet_inscription.pet_name && (
                      <span
                        className="font-brush pointer-events-none select-none absolute bottom-7 right-7 -rotate-[6.5deg] text-2xl sm:text-4xl tracking-wide leading-none"
                        style={getPetInscriptionCssStyle(
                          previewModalItem.customizations.pet_inscription.color,
                        )}
                      >
                        {previewModalItem.customizations.pet_inscription.pet_name}
                      </span>
                    )}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() =>
                    handleDownloadWatermarkedPreview(order, previewModalItem)
                  }
                  disabled={downloadingPreview}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-primary hover:bg-primary-600 disabled:opacity-60 text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  {downloadingPreview ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {downloadingPreview
                      ? "Preparando muestra..."
                      : "Descargar muestra"}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewModalItem(null)}
                  className="px-4 py-2 rounded-full bg-white hover:bg-[#F6F8F7] border border-[#E6ECE9] text-[#52605B] text-xs font-semibold transition-colors cursor-pointer"
                >
                  Cerrar
                </button>
              </div>
            </div>
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
}
