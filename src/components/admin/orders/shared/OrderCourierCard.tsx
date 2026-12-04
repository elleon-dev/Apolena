"use client";

import React from "react";
import { Truck, Pencil, ExternalLink } from "lucide-react";
import type { OrderRecord } from "@/lib/db-service";

interface OrderCourierCardProps {
  order: OrderRecord;
  onEditTracking: (order: OrderRecord) => void;
}

export function OrderCourierCard({
  order,
  onEditTracking,
}: OrderCourierCardProps) {
  const canEditCourier =
    order.status === "manufacturing" ||
    order.status === "in_transit" ||
    order.status === "delivered" ||
    order.status === "completed";

  const pkg = order.packages?.[0];

  return (
    <div
      className={`p-5 rounded-2xl border space-y-3 flex flex-col justify-between ${
        canEditCourier
          ? "bg-[#FFFBF2] border-[#E8DEC8]"
          : "bg-cream-50/70 border-cream-200 opacity-75"
      }`}
    >
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#174B3D] flex items-center gap-1.5">
            <Truck className="w-3.5 h-3.5 text-[#c6a26c]" />
            <span>Empresa Courier y Despacho</span>
          </span>
          <button
            type="button"
            disabled={!canEditCourier}
            onClick={() => canEditCourier && onEditTracking(order)}
            title={
              canEditCourier
                ? "Completar datos de Courier y pasar a En Camino"
                : "Se habilita cuando la orden pase a En Fabricación"
            }
            className={`px-3 py-1 rounded-full text-[11px] font-bold flex items-center gap-1 transition-all shadow-2xs ${
              canEditCourier
                ? "bg-[#174B3D] text-white hover:bg-[#134034] cursor-pointer"
                : "bg-stone-200 text-stone-500 cursor-not-allowed"
            }`}
          >
            <Pencil className="w-3 h-3 text-[#c6a26c]" />
            <span>Editar</span>
          </button>
        </div>

        {!canEditCourier ? (
          <div className="p-3 rounded-xl bg-white border border-cream-200 text-stone-600 text-xs leading-relaxed">
            Envía primero la orden al proveedor para pasarla a{" "}
            <strong>En Fabricación</strong>. Una vez en fabricación, podrás
            completar los datos del courier y cambiar el estado a{" "}
            <strong>En Camino</strong>.
          </div>
        ) : (
          <div className="space-y-1.5 text-stone-700 text-xs">
            <p className="flex items-center gap-2">
              <strong>Operador:</strong>{" "}
              <span className="font-bold text-[#174B3D]">
                {pkg?.courier || "Apolena (Transporte Propio)"}
              </span>
            </p>
            <p>
              <strong>Tracking ID Oficial:</strong>{" "}
              <span className="font-mono font-bold text-stone-900">
                {order.tracking_id}
              </span>
            </p>
            {pkg?.tracking_number && (
              <p>
                <strong>Nro. de Guía / Código Courier:</strong>{" "}
                <span className="font-mono font-semibold text-stone-800">
                  {pkg.tracking_number}
                </span>
              </p>
            )}
            {pkg?.carrier_phone && (
              <p>
                <strong>Teléfono del Chofer / Courier:</strong>{" "}
                <span>{pkg.carrier_phone}</span>
              </p>
            )}
            {pkg?.estimated_delivery && (
              <p>
                <strong>Entrega Estimada:</strong>{" "}
                <span>
                  {new Date(pkg.estimated_delivery).toLocaleDateString(
                    "es-PE",
                    {
                      dateStyle: "long",
                    },
                  )}
                </span>
              </p>
            )}
            {pkg?.tracking_url && (
              <p className="pt-1">
                <a
                  href={pkg.tracking_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-[#174B3D] hover:underline"
                >
                  <span>Rastrear en página web del Courier</span>
                  <ExternalLink className="w-3 h-3 text-[#c6a26c]" />
                </a>
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
