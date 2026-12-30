"use client";

import React, { useEffect, useState } from "react";
import {
  Building2,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  Gift,
  Hammer,
  Loader2,
  Mail,
  Package,
  PenTool,
  Sparkles,
} from "lucide-react";
import type { OrderRecord } from "@/lib/db-service";
import type { CharacterShowcaseMap } from "@/lib/character-showcase";
import {
  CANVAS_WRAP_BLEED_CM,
  resolvePrintBleedSpec,
} from "@/lib/print-export";
import { resolvePetInscriptionColor } from "@/lib/pet-inscription";
import {
  getAllOrderItems,
  getItemProductType,
  getOrderConsolidationProgress,
  getOrderItemOrientationLabel,
  getOrderItemSourceDimensions,
  getOrderItemStatusMeta,
  getOrderProductMeta,
  isWallArtProductType,
  type ImagePreviewPayload,
  type OrderPackageItem,
} from "../types";

export interface OrderMultiItemPanelProps {
  order: OrderRecord;
  downloadingMasterOrderId: string | null;
  copiedDedicationId: string | null;
  updatingItemId: string | null;
  onDownloadMasterWithBleed: (
    order: OrderRecord,
    item?: OrderPackageItem,
  ) => void;
  onCopyDedication: (
    text: string,
    key: string,
    e?: React.MouseEvent,
  ) => void;
  onPreviewImage: (payload: ImagePreviewPayload) => void;
  onOpenSupplierModalForItem: (
    order: OrderRecord,
    item: OrderPackageItem | null,
  ) => void;
  onUpdateItemStatus: (
    orderId: string,
    itemId: string,
    itemStatus: "pending" | "manufacturing" | "ready_at_hub",
  ) => void;
  onShowcaseChanged?: (payload: {
    characterSlug: string;
    themeName?: string | null;
    isFeatured: boolean;
    syncedVariantUrls?: string[] | null;
    variantsLimitReached?: boolean;
  }) => void;
}

export function OrderMultiItemPanel({
  order,
  downloadingMasterOrderId,
  copiedDedicationId,
  updatingItemId,
  onDownloadMasterWithBleed,
  onCopyDedication,
  onPreviewImage,
  onOpenSupplierModalForItem,
  onUpdateItemStatus,
  onShowcaseChanged,
}: OrderMultiItemPanelProps) {
  const [showcaseMap, setShowcaseMap] = useState<CharacterShowcaseMap>({});
  const [togglingShowcaseKey, setTogglingShowcaseKey] = useState<string | null>(
    null,
  );

  useEffect(() => {
    let active = true;
    fetch("/api/admin/characters/showcase", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data?.map) {
          setShowcaseMap(data.map as CharacterShowcaseMap);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [order.id]);

  const handleToggleShowcase = async (params: {
    characterSlug: string;
    itemKey: string;
    imageUrl: string;
    petName?: string | null;
    themeName?: string | null;
  }) => {
    if (togglingShowcaseKey) return;
    setTogglingShowcaseKey(params.itemKey);
    try {
      const res = await fetch("/api/admin/characters/showcase", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          characterSlug: params.characterSlug,
          itemKey: params.itemKey,
          orderCode: order.order_code,
          imageUrl: params.imageUrl,
          petName: params.petName || null,
          themeName: params.themeName || null,
        }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.map) {
        setShowcaseMap(data.map as CharacterShowcaseMap);
        onShowcaseChanged?.({
          characterSlug: params.characterSlug,
          themeName: params.themeName || null,
          isFeatured: Boolean(data.isFeatured),
          syncedVariantUrls: Array.isArray(data.syncedVariantUrls)
            ? data.syncedVariantUrls
            : null,
          variantsLimitReached: Boolean(data.variantsLimitReached),
        });
      }
    } finally {
      setTogglingShowcaseKey(null);
    }
  };
  const allItems = getAllOrderItems(order);
  const progress = getOrderConsolidationProgress(order);
  const isPaidFull = order.payment_status === "paid_full";
  const isLockedForHub =
    order.status === "in_transit" ||
    order.status === "delivered" ||
    order.status === "completed" ||
    order.status === "cancelled";

  return (
    <div className="space-y-3.5">
      {/* Cabecera compacta de Consolidación en Oficina Apolena */}
      <div className="px-4 py-3 rounded-2xl bg-[#F6F8F7] border border-cream-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-primary">
            <Package className="w-4 h-4 text-[#B87D14]" />
            <span>
              Productos de la Orden ({progress.totalItems}{" "}
              {progress.totalItems === 1 ? "ítem" : "ítems"} ·{" "}
              {progress.totalUnits}{" "}
              {progress.totalUnits === 1 ? "unidad" : "unidades"})
            </span>
          </span>
          {progress.allReadyAtHub && !isLockedForHub && (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
              <CheckCircle2 className="w-3 h-3" />
              <span>Listos para consolidar</span>
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0 text-[11px]">
          <span className="px-2.5 py-1 rounded-full bg-white border border-cream-200 font-semibold text-stone-700">
            En oficina Apolena:{" "}
            <strong className="text-primary">
              {progress.readyAtHubCount}/{progress.totalItems}
            </strong>
          </span>
          {!isLockedForHub && allItems.length > 1 && (
            <button
              type="button"
              disabled={!isPaidFull}
              onClick={() => onOpenSupplierModalForItem(order, null)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-primary hover:bg-primary-600 text-white text-[11px] font-bold shadow-xs transition-colors disabled:opacity-50 cursor-pointer"
            >
              <Mail className="w-3.5 h-3.5 text-[#D99B26]" />
              <span>Enviar varios a Taller</span>
            </button>
          )}
        </div>
      </div>

      {/* Grid compacto en 2 columnas aprovechando todo el ancho en desktop */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
        {allItems.map((item, idx) => {
          const itemType = getItemProductType(item);
          const isFotolienzo = itemType === "fotolienzo";
          const isWallArt = isWallArtProductType(itemType);
          const productMeta = getOrderProductMeta(itemType);
          const statusMeta = getOrderItemStatusMeta(item.status);
          const cust = item.customizations || {};
          const itemCust = cust as unknown as Record<string, unknown>;
          const isDigitalOnly =
            itemCust?.fulfillment_type === "digital_only" ||
            itemType === "digital" ||
            itemType.includes("digital");
          const selectedOptions = Array.isArray(itemCust?.selected_options)
            ? (itemCust.selected_options as Array<{
                group_name?: string;
                value_label?: string;
              }>)
            : [];
          const prevDispatch = itemCust?.production_dispatch as
            | { sent_at?: string; supplier_email?: string }
            | undefined;
          const hubInfo = itemCust?.hub_consolidation as
            | { received_at?: string; received_by?: string }
            | undefined;

          const bleedSpec = resolvePrintBleedSpec(
            {
              sizeId: cust.size_id,
              cmDimensions: cust.cm_dimensions || cust.size_label,
            },
            CANVAS_WRAP_BLEED_CM,
          );
          const orientLabel = getOrderItemOrientationLabel(item);
          const sourceDims = getOrderItemSourceDimensions(item);
          const artPreviewUrl =
            cust.master_art_url ||
            item.generated_art_url ||
            item.pet_photo_url ||
            "/samples/cat-suit.jpg";
          const hasCustomArtImage = Boolean(
            cust.master_art_url || item.generated_art_url || item.pet_photo_url,
          );
          const previewSubtitle = isWallArt
            ? `${bleedSpec.faceCmLabel} · ${cust.frame_name || "Canvas 3D"}`
            : selectedOptions
                .map((o) => o.value_label)
                .filter(Boolean)
                .join(" · ") || productMeta.label;
          const hasPetInscription = Boolean(
            cust.pet_inscription?.enabled &&
              cust.pet_inscription?.pet_name?.trim(),
          );
          const inscriptionColorPreset = hasPetInscription
            ? resolvePetInscriptionColor(cust.pet_inscription?.color)
            : null;
          const isUpdatingThis = updatingItemId === item.id;
          const isReadyAtHub = item.status === "ready_at_hub";
          const dedicationKey = `${order.id}-${item.id}-dedication`;

          return (
            <div
              key={item.id}
              className="rounded-2xl border border-cream-200 bg-white shadow-2xs flex flex-col justify-between overflow-hidden"
            >
              {/* Header del ítem */}
              <div className="px-3.5 py-2.5 bg-cream-50/90 border-b border-cream-200 flex items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                  <span className="w-5 h-5 rounded-full bg-primary text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                    {idx + 1}
                  </span>
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border ${productMeta.badgeClassName}`}
                  >
                    {productMeta.shortLabel}
                  </span>
                  <span className="text-[11px] font-bold text-stone-900">
                    {item.quantity}x · S/ {Number(item.subtotal || 0).toFixed(2)}
                  </span>
                </div>
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${statusMeta.badgeClass}`}
                >
                  {statusMeta.label}
                </span>
              </div>

              {/* Cuerpo compacto: Miniaturas + Especificaciones clave */}
              <div className="p-3.5 space-y-3 flex-1">
                <div className="flex items-start gap-3">
                  {/* Miniaturas clicables */}
                  <div className="flex flex-col gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        onPreviewImage({
                          url: artPreviewUrl,
                          title: `Ítem #${idx + 1} · ${
                            isFotolienzo
                              ? "Fotolienzo HD"
                              : cust.theme_name || productMeta.label
                          }`,
                          subtitle: previewSubtitle,
                          petInscriptionName: hasPetInscription
                            ? cust.pet_inscription?.pet_name
                            : null,
                          petInscriptionColor:
                            (cust.pet_inscription?.color as
                              | "white"
                              | "gold"
                              | "green"
                              | "dark"
                              | undefined) || "white",
                        })
                      }
                      title="Ampliar arte"
                      className="group relative w-16 h-20 rounded-xl overflow-hidden border border-cream-200 bg-cream-100 cursor-pointer"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={artPreviewUrl}
                        alt={`Ítem ${idx + 1}`}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                      />
                      <span className="absolute inset-0 bg-black/0 group-hover:bg-black/35 flex items-center justify-center transition-colors">
                        <Eye className="w-4 h-4 text-white opacity-0 group-hover:opacity-100 transition-opacity" />
                      </span>
                    </button>

                    {!isFotolienzo && item.pet_photo_url && (
                      <button
                        type="button"
                        onClick={() =>
                          onPreviewImage({
                            url: item.pet_photo_url!,
                            title: `Foto original mascota · Ítem #${idx + 1}`,
                            subtitle: order.order_code,
                          })
                        }
                        title="Ver foto original de mascota"
                        className="w-16 h-10 rounded-lg overflow-hidden border border-cream-200 bg-cream-50 cursor-pointer hover:opacity-90 transition-opacity"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={item.pet_photo_url}
                          alt="Mascota original"
                          className="w-full h-full object-cover"
                        />
                      </button>
                    )}
                  </div>

                  {/* Specs densas en 2 columnas */}
                  <div className="min-w-0 flex-1 space-y-2 text-[11px]">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-bold text-stone-900 text-xs truncate">
                        {isFotolienzo
                          ? `Fotolienzo${orientLabel ? ` · ${orientLabel}` : ""}`
                          : cust.theme_name || productMeta.label}
                      </span>
                      {isFotolienzo && sourceDims && (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 font-mono text-[10px] font-semibold">
                          {sourceDims.width}×{sourceDims.height} px
                        </span>
                      )}
                      {isDigitalOnly && (
                        <span className="px-1.5 py-0.5 rounded bg-sky-50 border border-sky-200 text-sky-800 text-[10px] font-semibold">
                          Entrega digital
                        </span>
                      )}
                    </div>

                    {isWallArt ? (
                      <div className="grid grid-cols-2 gap-x-2.5 gap-y-1 text-[11px]">
                        <div>
                          <span className="text-stone-400 block text-[10px]">
                            Medida visible
                          </span>
                          <strong className="text-stone-900">
                            {bleedSpec.faceCmLabel}
                          </strong>
                        </div>
                        <div>
                          <span className="text-stone-400 block text-[10px]">
                            Impresión (+{CANVAS_WRAP_BLEED_CM} cm)
                          </span>
                          <strong className="text-primary">
                            {bleedSpec.totalCmLabel}
                          </strong>
                        </div>
                        <div className="col-span-2">
                          <span className="text-stone-400 text-[10px]">
                            Marco:{" "}
                          </span>
                          <strong className="text-stone-800">
                            {cust.frame_name || "Canvas - Estilo 3D"}
                          </strong>
                        </div>
                      </div>
                    ) : selectedOptions.length > 0 ? (
                      <div className="grid grid-cols-2 gap-x-2.5 gap-y-1 text-[11px]">
                        {selectedOptions.map((opt, optIdx) => (
                          <div key={`${opt.group_name || "opt"}-${optIdx}`}>
                            <span className="text-stone-400 block text-[10px]">
                              {opt.group_name || "Opción"}
                            </span>
                            <strong className="text-stone-900">
                              {opt.value_label || "Estándar"}
                            </strong>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-[11px] text-stone-600">
                        {productMeta.supplierProductLabel}
                      </p>
                    )}

                    {hasPetInscription && (
                      <div className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-950 text-[10px] font-semibold">
                        <PenTool className="w-3 h-3 text-[#B87D14] shrink-0" />
                        <span>
                          Nombre: &ldquo;{cust.pet_inscription?.pet_name}&rdquo; (
                          {inscriptionColorPreset?.label})
                        </span>
                      </div>
                    )}

                    {cust.dedication_note && (
                      <div className="flex items-start justify-between gap-1.5 px-2 py-1 rounded-lg bg-cream-50 border border-cream-200 text-[10px] text-stone-700">
                        <span className="flex items-start gap-1 min-w-0">
                          <Gift className="w-3 h-3 text-[#D99B26] shrink-0 mt-0.5" />
                          <span className="truncate italic">
                            &ldquo;{cust.dedication_note}&rdquo;
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={(e) =>
                            onCopyDedication(
                              cust.dedication_note!,
                              dedicationKey,
                              e,
                            )
                          }
                          className="text-primary font-bold shrink-0 cursor-pointer"
                          title="Copiar dedicatoria"
                        >
                          {copiedDedicationId === dedicationKey ? (
                            "Copiado"
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                        </button>
                      </div>
                    )}

                    {(prevDispatch?.supplier_email ||
                      (hubInfo?.received_at && isReadyAtHub)) && (
                      <div className="text-[10px] text-stone-500 flex flex-wrap gap-x-2.5 gap-y-0.5 pt-0.5">
                        {prevDispatch?.supplier_email && (
                          <span className="truncate">
                            Taller: {prevDispatch.supplier_email}
                          </span>
                        )}
                        {hubInfo?.received_at && isReadyAtHub && (
                          <span className="text-emerald-700 font-semibold">
                            Recibido:{" "}
                            {new Date(hubInfo.received_at).toLocaleString(
                              "es-PE",
                            )}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Barra inferior compacta de acciones operativas */}
              <div className="px-3.5 py-2.5 bg-cream-50/60 border-t border-cream-200 flex flex-wrap items-center gap-1.5">
                {isWallArt ? (
                  <button
                    type="button"
                    disabled={downloadingMasterOrderId === order.id}
                    onClick={() => onDownloadMasterWithBleed(order, item)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-stone-900 hover:bg-stone-800 text-white text-[10px] font-bold transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    {downloadingMasterOrderId === order.id ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <Download className="w-3 h-3" />
                    )}
                    <span>HD ({bleedSpec.totalCmLabel})</span>
                  </button>
                ) : hasCustomArtImage ? (
                  <a
                    href={artPreviewUrl}
                    download={`apolena-${order.order_code}-item-${idx + 1}.jpg`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-stone-900 hover:bg-stone-800 text-white text-[10px] font-bold transition-colors"
                  >
                    <Download className="w-3 h-3" />
                    <span>Arte HD</span>
                  </a>
                ) : null}

                {!isFotolienzo &&
                  isWallArt &&
                  order.status !== "cancelled" &&
                  (() => {
                    const characterSlug = (cust.theme_id || "")
                      .trim()
                      .toLowerCase();
                    const cleanSourceUrl =
                      artPreviewUrl &&
                      !artPreviewUrl.startsWith("data:") &&
                      artPreviewUrl !== "/samples/cat-suit.jpg"
                        ? artPreviewUrl.trim()
                        : null;
                    if (
                      !characterSlug ||
                      characterSlug === "custom-reference" ||
                      !cleanSourceUrl
                    ) {
                      return null;
                    }
                    const itemKey = `${order.id}:${item.id || idx}`;
                    const entries = showcaseMap[characterSlug] || [];
                    const isFeatured = entries.some((e) => e.id === itemKey);
                    const isToggling = togglingShowcaseKey === itemKey;
                    return (
                      <button
                        type="button"
                        disabled={isToggling}
                        onClick={() =>
                          handleToggleShowcase({
                            characterSlug,
                            itemKey,
                            imageUrl: cleanSourceUrl,
                            petName: hasPetInscription
                              ? cust.pet_inscription?.pet_name?.trim() || null
                              : null,
                            themeName: cust.theme_name || null,
                          })
                        }
                        title={
                          isFeatured
                            ? "Quitar este retrato real de las variantes y galería de este estilo"
                            : "Adjuntar este retrato real como última variante de este estilo"
                        }
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-[10px] font-bold border transition-colors cursor-pointer disabled:opacity-50 ${
                          isFeatured
                            ? "bg-emerald-50 hover:bg-emerald-100 border-emerald-300 text-emerald-800"
                            : "bg-white hover:bg-[#F6F8F7] border-[#D1DBD6] text-primary"
                        }`}
                      >
                        {isToggling ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : isFeatured ? (
                          <Check className="w-3 h-3 text-emerald-700" />
                        ) : (
                          <Sparkles className="w-3 h-3 text-[#D99B26]" />
                        )}
                        <span>
                          {isFeatured ? "En galería ✓" : "Mostrar en galería"}
                        </span>
                      </button>
                    );
                  })()}

                {!isLockedForHub && !isDigitalOnly && (
                  <>
                    <button
                      type="button"
                      disabled={!isPaidFull || isUpdatingThis}
                      onClick={() => onOpenSupplierModalForItem(order, item)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-white hover:bg-cream-100 border border-cream-300 text-stone-800 text-[10px] font-semibold transition-colors disabled:opacity-50 cursor-pointer"
                    >
                      <Mail className="w-3 h-3 text-[#B87D14]" />
                      <span>
                        {prevDispatch?.sent_at ? "Reenviar" : "Enviar a Taller"}
                      </span>
                    </button>

                    {isReadyAtHub ? (
                      <button
                        type="button"
                        disabled={isUpdatingThis}
                        onClick={() =>
                          onUpdateItemStatus(order.id, item.id, "manufacturing")
                        }
                        className="ml-auto inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 text-[10px] font-semibold transition-colors disabled:opacity-50 cursor-pointer"
                      >
                        {isUpdatingThis ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Hammer className="w-3 h-3" />
                        )}
                        <span>Volver a Taller</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={!isPaidFull || isUpdatingThis}
                        onClick={() =>
                          onUpdateItemStatus(order.id, item.id, "ready_at_hub")
                        }
                        className="ml-auto inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-primary hover:bg-primary-600 text-white text-[10px] font-bold transition-colors disabled:opacity-50 cursor-pointer"
                      >
                        {isUpdatingThis ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Building2 className="w-3 h-3 text-[#D99B26]" />
                        )}
                        <span>Recibido en Oficina</span>
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
