"use client";

import React from "react";
import {
  MapPin,
  UserCheck,
  Phone,
  Check,
  Copy,
  ExternalLink,
} from "lucide-react";
import type { OrderRecord } from "@/lib/db-service";
import { parseDeliveryPinFromOrder } from "@/lib/delivery-location";

interface OrderCustomerShippingCardProps {
  order: OrderRecord;
  copiedKey: string | null;
  onCopyText: (text: string, key: string, e?: React.MouseEvent) => void;
}

export function OrderCustomerShippingCard({
  order,
  copiedKey,
  onCopyText,
}: OrderCustomerShippingCardProps) {
  const parsedLoc = parseDeliveryPinFromOrder(
    order.shipping?.reference,
    order.packages?.[0]?.items?.[0]?.customizations?.delivery_location,
    order.shipping,
  );

  return (
    <div className="p-5 rounded-2xl bg-cream-50 border border-cream-200 space-y-3">
      <span className="text-[11px] font-bold uppercase tracking-wider text-terracotta-600 flex items-center gap-1.5">
        <MapPin className="w-3.5 h-3.5" />
        <span>Cliente y Dirección de Entrega</span>
      </span>

      <div className="space-y-1.5 text-stone-700">
        <p className="flex flex-wrap items-center gap-1.5 font-bold text-stone-900 text-sm">
          <UserCheck className="w-4 h-4 text-terracotta-500" />
          <span>{order.shipping?.name}</span>
          {!order.buyer_id && (
            <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-stone-100 text-stone-700 border border-stone-300 text-[10px] font-semibold">
              Invitado
            </span>
          )}
        </p>
        <p>
          <strong>Documento:</strong>{" "}
          {order.shipping?.document_type || "DNI"}{" "}
          {order.shipping?.document_number || "—"}
        </p>
        <p>
          <strong>Correo:</strong> {order.shipping?.email}
        </p>
        <p className="flex items-center gap-1">
          <Phone className="w-3.5 h-3.5 text-terracotta-500" />
          <strong>Teléfono / WhatsApp:</strong>{" "}
          <a
            href={`https://wa.me/51${(order.shipping?.phone || "").replace(/\D/g, "")}`}
            target="_blank"
            rel="noreferrer"
            className="text-terracotta-600 font-semibold hover:underline"
          >
            {order.shipping?.phone}
          </a>
        </p>
      </div>

      <div className="pt-2 border-t border-cream-200 space-y-1.5 text-stone-700">
        <p>
          <strong>Ubicación:</strong> {order.shipping?.district},{" "}
          {order.shipping?.province}, {order.shipping?.department}
        </p>
        <p>
          <strong>Dirección exacta:</strong> {order.shipping?.address}
        </p>

        {parsedLoc.cleanReference && (
          <p className="text-stone-600 bg-white p-2 rounded-xl border border-cream-200">
            <strong>Referencia:</strong> {parsedLoc.cleanReference}
          </p>
        )}

        {parsedLoc.pin && (
          <div className="p-2.5 rounded-xl bg-[#174B3D]/5 border border-[#174B3D]/20 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="min-w-0">
              <span className="text-[11px] font-bold text-[#174B3D] flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-terracotta-500 shrink-0" />
                <span>Pin Exacto en Mapa (GPS)</span>
              </span>
              <span className="font-mono text-[11px] text-stone-600 block">
                {parsedLoc.pin.lat.toFixed(6)}, {parsedLoc.pin.lng.toFixed(6)}
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={(e) =>
                  onCopyText(
                    parsedLoc.pin!.googleMapsUrl,
                    `gps-modal-${order.id}`,
                    e,
                  )
                }
                className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-cream-100 text-stone-800 border border-cream-200 text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
              >
                {copiedKey === `gps-modal-${order.id}` ? (
                  <>
                    <Check className="w-3 h-3 text-sage-600" />
                    <span>Copiado</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3 text-stone-500" />
                    <span>Copiar GPS</span>
                  </>
                )}
              </button>
              <a
                href={parsedLoc.pin.googleMapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 rounded-lg bg-[#174B3D] hover:bg-[#123B30] text-white text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
              >
                <ExternalLink className="w-3 h-3 text-[#c6a26c]" />
                <span>Abrir en Google Maps</span>
              </a>
            </div>
          </div>
        )}

        {order.notes && (
          <p className="text-stone-600 bg-white p-2 rounded-xl border border-cream-200">
            <strong>Notas del pedido:</strong> {order.notes}
          </p>
        )}
      </div>
    </div>
  );
}
