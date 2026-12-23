"use client";

import React, { useEffect } from "react";
import { createPortal } from "react-dom";
import {
  ArrowRight,
  CheckCircle2,
  Plus,
  ShoppingBag,
  X,
} from "lucide-react";

export interface PostAddToCartSummary {
  imageUrl: string;
  title: string;
  subtitle: string;
  pricePen: number;
  petName?: string | null;
}

interface PostAddToCartModalProps {
  open: boolean;
  item: PostAddToCartSummary | null;
  cartItemCount: number;
  onClose: () => void;
  onGoToCheckout: () => void;
  onContinueShopping: () => void;
  onOpenCartDrawer: () => void;
}

export function PostAddToCartModal({
  open,
  item,
  cartItemCount,
  onClose,
  onGoToCheckout,
  onContinueShopping,
  onOpenCartDrawer,
}: PostAddToCartModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open || !item || typeof document === "undefined") return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Producto agregado al carrito"
      className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-stone-950/65 backdrop-blur-xs animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] border-t sm:border border-cream-200 shadow-2xl space-y-4 animate-in slide-in-from-bottom-4 sm:zoom-in-95 duration-150"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar"
          className="absolute top-4 right-4 w-8 h-8 rounded-full text-stone-400 hover:text-stone-700 hover:bg-cream-100 flex items-center justify-center transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Encabezado limpio */}
        <div className="space-y-1 pr-8">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
            <span>Agregado a tu carrito</span>
          </span>
          <h3 className="font-serif text-xl font-bold text-stone-900 leading-snug pt-0.5">
            ¿Cómo deseas continuar?
          </h3>
        </div>

        {/* Vista compacta del cuadro recién agregado */}
        <div className="flex items-center gap-3 p-3 rounded-2xl bg-cream-50 border border-cream-200">
          <img
            src={item.imageUrl}
            alt={item.title}
            className="w-14 h-16 rounded-xl object-cover border border-cream-200 shrink-0"
          />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-stone-900 truncate">
              {item.title}
            </p>
            <p className="text-[11px] text-stone-500 truncate mt-0.5">
              {item.subtitle}
              {item.petName ? ` · "${item.petName}"` : ""}
            </p>
            <p className="text-sm font-extrabold text-[#174B3D] mt-1">
              S/ {item.pricePen.toFixed(2)}
            </p>
          </div>
        </div>

        {/* Decisión rápida en 1 clic */}
        <div className="space-y-2.5 pt-0.5">
          <button
            type="button"
            onClick={onGoToCheckout}
            className="w-full py-3.5 px-5 rounded-full bg-[#174B3D] hover:bg-[#134034] active:scale-[0.99] text-white text-sm font-bold flex items-center justify-center gap-2 shadow-soft transition-all cursor-pointer"
          >
            <span>Ir a pagar ahora</span>
            <ArrowRight className="w-4 h-4 text-[#c6a26c]" />
          </button>

          <button
            type="button"
            onClick={onContinueShopping}
            className="w-full py-3 px-5 rounded-full bg-cream-50 hover:bg-cream-100 border border-cream-300 text-stone-800 text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4 text-[#174B3D]" />
            <span>Seguir agregando productos</span>
          </button>

          <button
            type="button"
            onClick={onOpenCartDrawer}
            className="w-full py-1.5 text-center text-xs font-semibold text-stone-500 hover:text-[#174B3D] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            <span>
              Ver mi carrito ({Math.max(1, cartItemCount)})
            </span>
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
