"use client";

import React from "react";
import { Hammer, CheckCircle2, Mail } from "lucide-react";
import type { OrderRecord } from "@/lib/db-service";
import type { OrderPackageItem } from "../types";

interface OrderSupplierDispatchCardProps {
  order: OrderRecord;
  item: OrderPackageItem | undefined;
  defaultSupplierEmail: string;
  onOpenSupplierModal: (order: OrderRecord) => void;
}

export function OrderSupplierDispatchCard({
  order,
  item,
  defaultSupplierEmail,
  onOpenSupplierModal,
}: OrderSupplierDispatchCardProps) {
  const prevDispatch = (
    item?.customizations as Record<string, unknown> | undefined
  )?.production_dispatch as
    | {
        sent_at?: string;
        supplier_email?: string;
        attachment_filename?: string;
      }
    | undefined;

  const isPaidFull = order.payment_status === "paid_full";

  return (
    <div className="p-5 rounded-2xl bg-cream-50 border border-cream-200 space-y-3 flex flex-col justify-between">
      <div className="space-y-3">
        <span className="text-[11px] font-bold uppercase tracking-wider text-terracotta-600 flex items-center gap-1.5">
          <Hammer className="w-3.5 h-3.5" />
          <span>Despacho a Fabricación (Proveedor)</span>
        </span>

        <div className="p-3 rounded-xl bg-white border border-cream-200 space-y-1.5 text-[11px]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-stone-500">Proveedor por defecto:</span>
            <span className="font-semibold text-stone-900 truncate">
              {defaultSupplierEmail}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-stone-500">Estado:</span>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                prevDispatch?.sent_at
                  ? "bg-emerald-100 text-emerald-800"
                  : isPaidFull
                    ? "bg-amber-100 text-amber-800"
                    : "bg-stone-200 text-stone-600"
              }`}
            >
              {prevDispatch?.sent_at
                ? "Enviado al proveedor"
                : isPaidFull
                  ? "Listo para enviar"
                  : "Esperando pago 100%"}
            </span>
          </div>
        </div>

        {prevDispatch?.sent_at ? (
          <div className="p-3 rounded-xl bg-emerald-50/80 border border-emerald-200 text-[11px] text-emerald-900 space-y-1">
            <p className="font-bold flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>Orden despachada al taller</span>
            </p>
            <p>
              <strong>Destino:</strong> {prevDispatch.supplier_email}
            </p>
            <p>
              <strong>Fecha:</strong>{" "}
              {new Date(prevDispatch.sent_at).toLocaleString("es-PE")}
            </p>
            {prevDispatch.attachment_filename && (
              <p className="truncate">
                <strong>Adjunto:</strong> {prevDispatch.attachment_filename}
              </p>
            )}
          </div>
        ) : (
          <p className="text-[11px] text-stone-600 leading-relaxed">
            {isPaidFull
              ? "El pago del 100% ya está confirmado. Envía la ficha técnica completa y el Archivo Maestro HD (+4 cm) al taller para iniciar la fabricación."
              : "Confirma primero el pago del 100% en Finanzas para habilitar el envío de la orden al taller."}
          </p>
        )}
      </div>

      <button
        type="button"
        disabled={!isPaidFull}
        onClick={() => onOpenSupplierModal(order)}
        className={`w-full py-2.5 px-4 rounded-full font-semibold text-xs flex items-center justify-center gap-1.5 shadow-soft transition-all ${
          isPaidFull
            ? "bg-[#174B3D] hover:bg-[#123B30] text-white cursor-pointer"
            : "bg-stone-200 text-stone-500 cursor-not-allowed"
        }`}
      >
        <Mail className="w-3.5 h-3.5 text-[#c6a26c]" />
        <span>
          {isPaidFull
            ? prevDispatch?.sent_at
              ? "Reenviar Orden al Proveedor"
              : "Enviar a Fabricación (Proveedor)"
            : "Verifica el pago 100% para habilitar"}
        </span>
      </button>
    </div>
  );
}
