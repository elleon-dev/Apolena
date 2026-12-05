"use client";

import React, { useEffect, useState } from "react";
import { Ticket, X } from "lucide-react";
import { savePendingCoupon } from "@/lib/pending-coupon";

/**
 * Escucha parámetros ?coupon=CODIGO (o ?cupon= / ?ref=) en cualquier página
 * para atribución automática de campañas con influencers y empresas.
 */
export function CouponUrlListener() {
  const [activatedCode, setActivatedCode] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const raw =
      params.get("coupon") || params.get("cupon") || params.get("ref");
    if (!raw) return;

    const saved = savePendingCoupon(raw);
    if (!saved) return;

    setActivatedCode(saved);
    const timer = setTimeout(() => setActivatedCode(null), 6500);
    return () => clearTimeout(timer);
  }, []);

  if (!activatedCode) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[70] max-w-[92vw] bg-[#174B3D] text-white border border-[#c6a26c]/60 rounded-full pl-4 pr-2.5 py-2.5 shadow-2xl flex items-center gap-2.5 text-xs animate-in fade-in slide-in-from-bottom-3 duration-200"
    >
      <Ticket className="w-4 h-4 text-[#c6a26c] shrink-0" />
      <span className="truncate">
        Cupón <strong className="font-mono text-[#f4dfb6]">{activatedCode}</strong>{" "}
        activado — se aplicará automáticamente a tu pedido.
      </span>
      <button
        type="button"
        onClick={() => setActivatedCode(null)}
        aria-label="Cerrar aviso"
        className="w-6 h-6 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center shrink-0 cursor-pointer"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}
