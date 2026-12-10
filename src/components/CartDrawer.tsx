"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Minus,
  Pencil,
  PenTool,
  Plus,
  ShoppingBag,
  Sparkles,
  Trash2,
  Truck,
  X,
} from "lucide-react";
import { useCart } from "@/components/CartProvider";
import {
  CART_MAX_ITEM_QUANTITY,
  getCartItemDisplayTitle,
  getCartItemEditHref,
} from "@/lib/cart";
import { resolveBestDiscountOrder } from "@/lib/pricing-discounts";

export function CartDrawer() {
  const router = useRouter();
  const {
    items,
    coupon,
    itemCount,
    catalogSavings,
    isDrawerOpen,
    closeDrawer,
    updateQuantity,
    removeItem,
  } = useCart();

  const discountResolution = resolveBestDiscountOrder(
    items.map((it) => ({
      unitPriceWithPromo: Number(it.unit_price || 0),
      quantity: Math.max(1, it.quantity || 1),
      catalogDiscountUnitPen: Number(
        it.customizations?.catalog_discount_pen || 0,
      ),
      allowCouponStacking: it.customizations?.allow_coupon_stacking !== false,
    })),
    coupon,
  );
  const couponReplacedPromo =
    discountResolution.mode === "coupon_replaced_promo";
  const activeCoupon =
    discountResolution.effectiveCouponDiscount > 0 ? coupon : null;
  const activeCatalogSavings = couponReplacedPromo
    ? Math.max(
        0,
        Number(
          (
            catalogSavings - discountResolution.nonStackablePromoSavings
          ).toFixed(2),
        ),
      )
    : catalogSavings;
  const finalCartTotal = discountResolution.finalProductsTotal;

  useEffect(() => {
    if (!isDrawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeDrawer();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [isDrawerOpen, closeDrawer]);

  if (!isDrawerOpen) return null;

  const handleGoToCheckout = () => {
    closeDrawer();
    router.push("/checkout");
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Carrito de compras"
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-stone-950/55 backdrop-blur-xs animate-in fade-in duration-150"
        onClick={closeDrawer}
      />

      {/* Drawer Panel */}
      <div className="relative z-10 w-full max-w-md bg-[#FFFBF2] text-[#141414] h-full shadow-2xl border-l border-[#E8DEC8] flex flex-col animate-in slide-in-from-right duration-200">
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-[#E8DEC8] bg-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-full bg-[#174B3D] text-[#f0d59c] flex items-center justify-center shrink-0">
              <ShoppingBag className="w-4 h-4" />
            </span>
            <div>
              <h2 className="font-serif text-lg font-bold text-[#174B3D] leading-tight">
                Tu Carrito
              </h2>
              <p className="text-[11px] text-stone-500">
                {itemCount === 0
                  ? "Aún no has agregado productos"
                  : `${itemCount} ${itemCount === 1 ? "producto" : "productos"} listos para tu pedido`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={closeDrawer}
            aria-label="Cerrar carrito"
            className="w-9 h-9 rounded-full border border-[#E8DEC8] bg-[#FFFBF2] hover:bg-[#FAF0E4] text-stone-700 flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        {items.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center px-6 py-12 text-center space-y-5">
            <div className="w-16 h-16 rounded-2xl bg-[#174B3D]/10 text-[#174B3D] flex items-center justify-center">
              <ShoppingBag className="w-7 h-7" />
            </div>
            <div className="space-y-1.5 max-w-xs">
              <h3 className="font-serif text-xl font-bold text-stone-900">
                Tu carrito está vacío
              </h3>
              <p className="text-xs text-stone-600 leading-relaxed">
                Personaliza un cuadro artístico de tu mascota o imprime tu foto
                favorita en Fotolienzo Fine Art 300 DPI.
              </p>
            </div>
            <div className="flex flex-col w-full max-w-xs gap-2.5 pt-2">
              <Link
                href="/products/cuadros-personalizados"
                onClick={closeDrawer}
                className="w-full py-3 px-5 rounded-full bg-[#174B3D] hover:bg-[#123b30] text-white text-xs font-bold flex items-center justify-center gap-2 shadow-soft transition-all"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#c6a26c]" />
                <span>Crear Estilo Personalizado</span>
              </Link>
              <Link
                href="/products/fotolienzo"
                onClick={closeDrawer}
                className="w-full py-3 px-5 rounded-full bg-white hover:bg-[#FAF0E4] border border-[#D9C7AE] text-[#174B3D] text-xs font-bold flex items-center justify-center gap-2 transition-all"
              >
                <span>Crear Fotolienzo Personalizado</span>
              </Link>
            </div>
          </div>
        ) : (
          <>
            <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-4 space-y-3.5">
              {itemCount >= 2 && (
                <div className="p-3 rounded-2xl bg-emerald-50/90 border border-emerald-200 flex items-start gap-2.5 text-[11px] text-emerald-900 leading-relaxed">
                  <Truck className="w-4 h-4 text-[#174B3D] shrink-0 mt-0.5" />
                  <span>
                    <strong>Envío consolidado único:</strong> cada producto pasa
                    por su propio taller y luego los reunimos en nuestra oficina
                    para enviártelos juntos en una sola entrega.
                  </span>
                </div>
              )}

              {items.map((item) => {
                const isFotolienzo =
                  item.customizations?.product_type === "fotolienzo";
                const itemNonStackableDisc =
                  couponReplacedPromo &&
                  Number(item.customizations?.catalog_discount_pen || 0) > 0 &&
                  item.customizations?.allow_coupon_stacking === false
                    ? Number(item.customizations?.catalog_discount_pen || 0)
                    : 0;
                const lineTotal = Number(
                  (
                    (Number(item.unit_price || 0) + itemNonStackableDisc) *
                    item.quantity
                  ).toFixed(2),
                );
                const petName = item.customizations?.pet_inscription?.enabled
                  ? item.customizations.pet_inscription.pet_name
                  : null;
                const promoLabel =
                  itemNonStackableDisc > 0
                    ? null
                    : item.customizations?.catalog_discount_label;

                return (
                  <div
                    key={item.id}
                    className="p-3.5 rounded-2xl bg-white border border-[#E8DEC8] shadow-2xs flex gap-3.5"
                  >
                    <div className="w-20 h-24 rounded-xl overflow-hidden border border-[#E8DEC8] bg-[#F5EFE6] shrink-0">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={item.generated_art_url}
                        alt={getCartItemDisplayTitle(item)}
                        className="w-full h-full object-cover"
                      />
                    </div>

                    <div className="flex-1 min-w-0 flex flex-col justify-between gap-2">
                      <div className="space-y-1">
                        <div className="flex items-start justify-between gap-2">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                              isFotolienzo
                                ? "bg-[#174B3D]/10 text-[#174B3D] border-[#174B3D]/25"
                                : "bg-amber-50 text-amber-900 border-amber-200"
                            }`}
                          >
                            {isFotolienzo ? "Fotolienzo" : "Estilos Personalizados"}
                          </span>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                closeDrawer();
                                router.push(getCartItemEditHref(item));
                                window.dispatchEvent(
                                  new CustomEvent("apolena:edit-cart-item", {
                                    detail: { itemId: item.id },
                                  }),
                                );
                              }}
                              aria-label="Editar producto del carrito"
                              title="Editar medida, marco o nombre"
                              className="p-1 rounded-lg text-stone-400 hover:text-[#174B3D] hover:bg-[#174B3D]/10 transition-colors cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => removeItem(item.id)}
                              aria-label="Eliminar producto del carrito"
                              title="Eliminar del carrito"
                              className="p-1 rounded-lg text-stone-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <p className="text-xs font-bold text-stone-900 leading-snug truncate">
                          {getCartItemDisplayTitle(item)}
                        </p>

                        <p className="text-[11px] text-stone-600 leading-snug">
                          {item.customizations?.cm_dimensions ||
                            item.customizations?.size_label ||
                            "Medida personalizada"}
                          {item.customizations?.frame_name
                            ? ` · ${item.customizations.frame_name}`
                            : ""}
                        </p>

                        {petName && (
                          <p className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-900 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200">
                            <PenTool className="w-2.5 h-2.5 text-[#94713F]" />
                            <span>Nombre: {petName}</span>
                          </p>
                        )}

                        {promoLabel && (
                          <p className="text-[10px] font-bold text-emerald-700">
                            Promo incluida: {promoLabel}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#F2E9D8]">
                        <div className="inline-flex items-center gap-1 rounded-full border border-[#E8DEC8] bg-[#FAF8F5] px-1 py-0.5">
                          <button
                            type="button"
                            disabled={item.quantity <= 1}
                            onClick={() =>
                              updateQuantity(item.id, item.quantity - 1)
                            }
                            aria-label="Disminuir cantidad"
                            className="w-6 h-6 rounded-full hover:bg-white text-stone-700 disabled:opacity-40 flex items-center justify-center cursor-pointer"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="w-6 text-center text-xs font-bold text-stone-900">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            disabled={item.quantity >= CART_MAX_ITEM_QUANTITY}
                            onClick={() =>
                              updateQuantity(item.id, item.quantity + 1)
                            }
                            aria-label="Aumentar cantidad"
                            className="w-6 h-6 rounded-full hover:bg-white text-stone-700 disabled:opacity-40 flex items-center justify-center cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>

                        <span className="text-sm font-bold text-[#174B3D]">
                          S/ {lineTotal.toFixed(2)}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}

              {/* Accesos rápidos para sumar más productos */}
              <div className="pt-2 space-y-2">
                <p className="text-[11px] font-semibold text-stone-500 text-center">
                  ¿Deseas agregar otro producto al mismo envío?
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <Link
                    href="/products/cuadros-personalizados?step=1"
                    onClick={closeDrawer}
                    className="py-2.5 px-3 rounded-xl bg-white hover:bg-[#FAF0E4] border border-[#E8DEC8] text-[11px] font-bold text-[#174B3D] text-center transition-colors"
                  >
                    + Estilo Personalizado
                  </Link>
                  <Link
                    href="/products/fotolienzo"
                    onClick={closeDrawer}
                    className="py-2.5 px-3 rounded-xl bg-white hover:bg-[#FAF0E4] border border-[#E8DEC8] text-[11px] font-bold text-[#174B3D] text-center transition-colors"
                  >
                    + Fotolienzo
                  </Link>
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="px-5 sm:px-6 py-4 border-t border-[#E8DEC8] bg-white space-y-3 shrink-0">
              <div className="space-y-1 text-xs">
                {activeCatalogSavings > 0 && (
                  <div className="flex items-center justify-between text-emerald-700 font-semibold">
                    <span>Ahorro promocional incluido:</span>
                    <span>- S/ {activeCatalogSavings.toFixed(2)}</span>
                  </div>
                )}
                {activeCoupon && discountResolution.effectiveCouponDiscount > 0 && (
                  <div className="flex items-center justify-between text-emerald-700 font-semibold">
                    <span>
                      Cupón{" "}
                      <span className="font-mono">{activeCoupon.code}</span>
                      {couponReplacedPromo ? " (reemplaza promo)" : ""}:
                    </span>
                    <span>
                      - S/{" "}
                      {discountResolution.effectiveCouponDiscount.toFixed(2)}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between text-stone-600">
                  <span>Delivery Lima Metropolitana:</span>
                  <span className="font-semibold text-emerald-700">
                    Incluido
                  </span>
                </div>
                <div className="flex items-center justify-between text-base font-bold text-[#174B3D] pt-1.5 border-t border-[#F2E9D8]">
                  <span>
                    {activeCoupon ? `Total (${itemCount})` : `Subtotal (${itemCount})`}
                  </span>
                  <span>S/ {finalCartTotal.toFixed(2)}</span>
                </div>
              </div>

              <button
                type="button"
                onClick={handleGoToCheckout}
                className="w-full py-3.5 px-6 rounded-full bg-[#174B3D] hover:bg-[#123b30] text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-soft transition-all cursor-pointer"
              >
                <span>Ir a pagar ahora · S/ {finalCartTotal.toFixed(2)}</span>
                <ArrowRight className="w-4 h-4 text-[#c6a26c]" />
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
