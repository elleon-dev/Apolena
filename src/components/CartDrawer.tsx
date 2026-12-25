"use client";

import React, { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowRight,
  Loader2,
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
import {
  computeCouponDiscountAmount,
  resolveBestDiscountOrder,
} from "@/lib/pricing-discounts";

export function CartDrawer() {
  const router = useRouter();
  const pathname = usePathname();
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

  const [navigatingTarget, setNavigatingTarget] = useState<
    | "checkout"
    | "cuadros-personalizados"
    | "cuadros-duo"
    | "retrato-a-lapiz"
    | "fotolienzo"
    | "edit"
    | null
  >(null);
  const navigationOriginPathRef = useRef<string | null>(null);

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
            catalogSavings - discountResolution.replacedPromoSavings
          ).toFixed(2),
        ),
      )
    : catalogSavings;
  const activePromoSummary = (() => {
    let units = 0;
    const labels = new Set<string>();
    const pcts = new Set<number>();
    items.forEach((it, idx) => {
      const unitDisc = Math.max(
        0,
        Number(it.customizations?.catalog_discount_pen || 0),
      );
      if (unitDisc <= 0) return;
      const isNonStackable = it.customizations?.allow_coupon_stacking === false;
      const isTarget =
        Boolean(activeCoupon) &&
        couponReplacedPromo &&
        isNonStackable &&
        (discountResolution.appliedScope === "entire_order" ||
          discountResolution.appliedItemIndex === idx);
      const replaced = isTarget
        ? discountResolution.appliedScope === "entire_order"
          ? it.quantity
          : 1
        : 0;
      const remaining = Math.max(0, it.quantity - replaced);
      if (remaining > 0) {
        units += remaining;
        if (it.customizations?.catalog_discount_label) {
          labels.add(String(it.customizations.catalog_discount_label));
        }
        const origSizePrice = Number(
          it.customizations?.original_size_price_pen || 0,
        );
        if (origSizePrice > 0) {
          pcts.add(Math.round((unitDisc / origSizePrice) * 100));
        }
      }
    });
    const label = labels.size === 1 ? Array.from(labels)[0] : "Promo catálogo";
    const pctLabel =
      pcts.size === 1 && !label.includes("%") && !label.includes("S/")
        ? `-${Array.from(pcts)[0]}%`
        : null;
    const detailParts = [
      pctLabel,
      units > 0 && itemCount > 1 ? `${units} und.` : null,
    ].filter(Boolean);
    return detailParts.length > 0
      ? `${label} (${detailParts.join(" · ")})`
      : label;
  })();
  const grossListSubtotal = Number(
    (discountResolution.effectiveSubtotal + activeCatalogSavings).toFixed(2),
  );
  const hasAnyDiscount =
    activeCatalogSavings > 0 ||
    (Boolean(activeCoupon) && discountResolution.effectiveCouponDiscount > 0);
  const finalCartTotal = discountResolution.finalProductsTotal;

  useEffect(() => {
    if (!isDrawerOpen) {
      setNavigatingTarget(null);
      navigationOriginPathRef.current = null;
      return;
    }

    // Precargar rutas destino para acelerar la transición desde el carrito
    router.prefetch("/checkout");
    router.prefetch("/products/cuadros-personalizados");
    router.prefetch("/products/fotolienzo");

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
  }, [isDrawerOpen, closeDrawer, router]);

  // Cerrar el drawer justo cuando la ruta destino ya montó (evita mostrar la pantalla anterior mientras carga)
  useEffect(() => {
    if (
      navigatingTarget &&
      navigationOriginPathRef.current &&
      pathname !== navigationOriginPathRef.current
    ) {
      navigationOriginPathRef.current = null;
      setNavigatingTarget(null);
      closeDrawer();
    }
  }, [pathname, navigatingTarget, closeDrawer]);

  if (!isDrawerOpen) return null;

  const isNavigating = navigatingTarget !== null;

  const handleGoToCheckout = () => {
    if (isNavigating) return;
    if (pathname === "/checkout") {
      closeDrawer();
      return;
    }
    navigationOriginPathRef.current = pathname;
    setNavigatingTarget("checkout");
    router.push("/checkout");
  };

  const handleAddProduct = (
    product:
      | "cuadros-personalizados"
      | "cuadros-duo"
      | "retrato-a-lapiz"
      | "fotolienzo",
  ) => {
    if (isNavigating) return;
    try {
      if (product === "cuadros-personalizados") {
        sessionStorage.removeItem("apolena_studio_state");
      } else if (product === "cuadros-duo") {
        sessionStorage.removeItem("apolena_duo_wall_art_state_v1");
      } else if (product === "retrato-a-lapiz") {
        sessionStorage.removeItem("apolena_pencil_portrait_state_v1");
      } else {
        sessionStorage.removeItem("apolena_fotolienzo_state");
      }
    } catch {}

    const targetPath = `/products/${product}`;

    if (pathname === targetPath) {
      closeDrawer();
      window.dispatchEvent(
        new CustomEvent("apolena:new-product", { detail: { product } }),
      );
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    navigationOriginPathRef.current = pathname;
    setNavigatingTarget(product);
    router.push(`${targetPath}?step=1`);
  };

  const handleEditItem = (item: (typeof items)[number]) => {
    if (isNavigating) return;
    const editHref = getCartItemEditHref(item);
    const editBasePath = editHref.split("?")[0];
    if (pathname === editBasePath) {
      closeDrawer();
      router.push(editHref);
      window.dispatchEvent(
        new CustomEvent("apolena:edit-cart-item", {
          detail: { itemId: item.id },
        }),
      );
      return;
    }
    navigationOriginPathRef.current = pathname;
    setNavigatingTarget("edit");
    router.push(editHref);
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
              <button
                type="button"
                disabled={isNavigating}
                onClick={() => handleAddProduct("cuadros-personalizados")}
                className="w-full py-3 px-5 rounded-full bg-[#174B3D] hover:bg-[#123b30] disabled:opacity-70 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-soft transition-all cursor-pointer"
              >
                {navigatingTarget === "cuadros-personalizados" ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#c6a26c]" />
                    <span>Abriendo Estilos Personalizados...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5 text-[#c6a26c]" />
                    <span>Crear Estilo Personalizado</span>
                  </>
                )}
              </button>
              <button
                type="button"
                disabled={isNavigating}
                onClick={() => handleAddProduct("cuadros-duo")}
                className="w-full py-2.5 px-5 rounded-full bg-white hover:bg-[#FAF0E4] disabled:opacity-70 border border-[#D9C7AE] text-[#174B3D] text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer"
              >
                {navigatingTarget === "cuadros-duo" ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#174B3D]" />
                    <span>Abriendo Cuadros Dúo...</span>
                  </>
                ) : (
                  <span>Crear Cuadro Dúo (2 Mascotas)</span>
                )}
              </button>
              <button
                type="button"
                disabled={isNavigating}
                onClick={() => handleAddProduct("retrato-a-lapiz")}
                className="w-full py-2.5 px-5 rounded-full bg-white hover:bg-[#FAF0E4] disabled:opacity-70 border border-[#D9C7AE] text-[#174B3D] text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer"
              >
                {navigatingTarget === "retrato-a-lapiz" ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#174B3D]" />
                    <span>Abriendo Retrato a Lápiz...</span>
                  </>
                ) : (
                  <span>Crear Retrato a Lápiz</span>
                )}
              </button>
              <button
                type="button"
                disabled={isNavigating}
                onClick={() => handleAddProduct("fotolienzo")}
                className="w-full py-2.5 px-5 rounded-full bg-white hover:bg-[#FAF0E4] disabled:opacity-70 border border-[#D9C7AE] text-[#174B3D] text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer"
              >
                {navigatingTarget === "fotolienzo" ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#174B3D]" />
                    <span>Abriendo Fotolienzo...</span>
                  </>
                ) : (
                  <span>Crear Fotolienzo Personalizado</span>
                )}
              </button>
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

              {items.map((item, idx) => {
                const itemProductType = item.customizations?.product_type;
                const isFotolienzo = itemProductType === "fotolienzo";
                const isPencilPortrait = itemProductType === "retrato_lapiz";
                const isDuoWallArt = itemProductType === "cuadros_duo";
                const badgeLabel = isFotolienzo
                  ? "Fotolienzo"
                  : isPencilPortrait
                    ? "Retrato a Lápiz"
                    : isDuoWallArt
                      ? "Cuadros Dúo"
                      : "Estilos Personalizados";
                const badgeClass = isFotolienzo
                  ? "bg-[#174B3D]/10 text-[#174B3D] border-[#174B3D]/25"
                  : isPencilPortrait
                    ? "bg-stone-100 text-stone-800 border-stone-300"
                    : isDuoWallArt
                      ? "bg-[#9B1C24]/10 text-[#9B1C24] border-[#9B1C24]/25"
                      : "bg-amber-50 text-amber-900 border-amber-200";
                const itemCatalogDiscAny = Math.max(
                  0,
                  Number(item.customizations?.catalog_discount_pen || 0),
                );
                const itemUnitPromoDisc =
                  itemCatalogDiscAny > 0 &&
                  item.customizations?.allow_coupon_stacking === false
                    ? itemCatalogDiscAny
                    : 0;
                const isCouponTargetItem =
                  Boolean(activeCoupon) &&
                  (discountResolution.appliedScope === "entire_order" ||
                    discountResolution.appliedItemIndex === idx);
                const replacedUnitsOnThisItem =
                  couponReplacedPromo && itemUnitPromoDisc > 0 && isCouponTargetItem
                    ? discountResolution.appliedScope === "entire_order"
                      ? item.quantity
                      : 1
                    : 0;
                const linePreCouponTotal = Number(
                  (
                    Number(item.unit_price || 0) * item.quantity +
                    itemUnitPromoDisc * replacedUnitsOnThisItem
                  ).toFixed(2),
                );
                const lineGrossListTotal = Number(
                  (
                    (Number(item.unit_price || 0) + itemCatalogDiscAny) *
                    item.quantity
                  ).toFixed(2),
                );
                const itemCouponDisc =
                  activeCoupon && discountResolution.effectiveCouponDiscount > 0
                    ? discountResolution.appliedScope === "single_unit"
                      ? discountResolution.appliedItemIndex === idx
                        ? discountResolution.effectiveCouponDiscount
                        : 0
                      : items.length === 1
                        ? discountResolution.effectiveCouponDiscount
                        : activeCoupon.type === "percentage"
                          ? computeCouponDiscountAmount(
                              linePreCouponTotal,
                              activeCoupon,
                            )
                          : 0
                    : 0;
                const lineTotal = Number(
                  Math.max(0, linePreCouponTotal - itemCouponDisc).toFixed(2),
                );
                const showLineStrikethrough =
                  lineGrossListTotal > lineTotal + 0.005;
                const petName = item.customizations?.pet_inscription?.enabled
                  ? item.customizations.pet_inscription.pet_name
                  : null;
                const remainingPromoUnits = Math.max(
                  0,
                  item.quantity - replacedUnitsOnThisItem,
                );
                const promoLabel =
                  itemUnitPromoDisc > 0 && remainingPromoUnits === 0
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
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border ${badgeClass}`}
                          >
                            {badgeLabel}
                          </span>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              disabled={isNavigating}
                              onClick={() => handleEditItem(item)}
                              aria-label="Editar producto del carrito"
                              title="Editar medida, marco o nombre"
                              className="p-1 rounded-lg text-stone-400 hover:text-[#174B3D] hover:bg-[#174B3D]/10 disabled:opacity-50 transition-colors cursor-pointer"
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

                        {isCouponTargetItem &&
                          activeCoupon &&
                          discountResolution.appliedScope === "single_unit" &&
                          itemCount > 1 && (
                            <p className="text-[10px] font-bold text-[#174B3D]">
                              Cupón {activeCoupon.code} aplicado a 1 unidad
                              {replacedUnitsOnThisItem > 0 &&
                              remainingPromoUnits > 0
                                ? ` · ${remainingPromoUnits} con promo`
                                : ""}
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

                        <div className="text-right">
                          {showLineStrikethrough && (
                            <span className="block text-[10px] text-stone-400 line-through leading-none mb-0.5">
                              S/ {lineGrossListTotal.toFixed(2)}
                            </span>
                          )}
                          <span className="text-sm font-bold text-[#174B3D]">
                            S/ {lineTotal.toFixed(2)}
                          </span>
                        </div>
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
                  <button
                    type="button"
                    disabled={isNavigating}
                    onClick={() => handleAddProduct("cuadros-personalizados")}
                    className="py-2.5 px-3 rounded-xl bg-white hover:bg-[#FAF0E4] disabled:opacity-70 border border-[#E8DEC8] text-[11px] font-bold text-[#174B3D] text-center inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    {navigatingTarget === "cuadros-personalizados" ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                        <span>Abriendo...</span>
                      </>
                    ) : (
                      <span>+ Estilo Personalizado</span>
                    )}
                  </button>
                  <button
                    type="button"
                    disabled={isNavigating}
                    onClick={() => handleAddProduct("cuadros-duo")}
                    className="py-2.5 px-3 rounded-xl bg-white hover:bg-[#FAF0E4] disabled:opacity-70 border border-[#E8DEC8] text-[11px] font-bold text-[#174B3D] text-center inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    {navigatingTarget === "cuadros-duo" ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                        <span>Abriendo...</span>
                      </>
                    ) : (
                      <span>+ Cuadro Dúo (2 Masc.)</span>
                    )}
                  </button>
                  <button
                    type="button"
                    disabled={isNavigating}
                    onClick={() => handleAddProduct("retrato-a-lapiz")}
                    className="py-2.5 px-3 rounded-xl bg-white hover:bg-[#FAF0E4] disabled:opacity-70 border border-[#E8DEC8] text-[11px] font-bold text-[#174B3D] text-center inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    {navigatingTarget === "retrato-a-lapiz" ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                        <span>Abriendo...</span>
                      </>
                    ) : (
                      <span>+ Retrato a Lápiz</span>
                    )}
                  </button>
                  <button
                    type="button"
                    disabled={isNavigating}
                    onClick={() => handleAddProduct("fotolienzo")}
                    className="py-2.5 px-3 rounded-xl bg-white hover:bg-[#FAF0E4] disabled:opacity-70 border border-[#E8DEC8] text-[11px] font-bold text-[#174B3D] text-center inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    {navigatingTarget === "fotolienzo" ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                        <span>Abriendo...</span>
                      </>
                    ) : (
                      <span>+ Fotolienzo</span>
                    )}
                  </button>
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="px-5 sm:px-6 py-4 border-t border-[#E8DEC8] bg-white space-y-3 shrink-0">
              <div className="space-y-1 text-xs">
                {hasAnyDiscount && (
                  <div className="flex items-center justify-between text-stone-600">
                    <span>
                      Precio lista ({itemCount}{" "}
                      {itemCount === 1 ? "producto" : "productos"}):
                    </span>
                    <span className="font-semibold text-stone-800">
                      S/ {grossListSubtotal.toFixed(2)}
                    </span>
                  </div>
                )}
                {activeCatalogSavings > 0 && (
                  <div className="flex items-center justify-between text-emerald-700 font-semibold">
                    <span>{activePromoSummary}:</span>
                    <span>- S/ {activeCatalogSavings.toFixed(2)}</span>
                  </div>
                )}
                {activeCoupon && discountResolution.effectiveCouponDiscount > 0 && (
                  <div className="flex items-center justify-between text-emerald-700 font-semibold">
                    <span>
                      Cupón{" "}
                      <span className="font-mono">{activeCoupon.code}</span> (
                      {activeCoupon.type === "percentage"
                        ? `-${activeCoupon.value}%`
                        : `-S/ ${activeCoupon.value.toFixed(2)}`}
                      {discountResolution.appliedScope === "single_unit" &&
                      itemCount > 1
                        ? " · 1 und."
                        : ""}
                      ):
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
                    {hasAnyDiscount
                      ? `Total (${itemCount})`
                      : `Subtotal (${itemCount})`}
                  </span>
                  <span>S/ {finalCartTotal.toFixed(2)}</span>
                </div>
              </div>

              <button
                type="button"
                disabled={isNavigating}
                onClick={handleGoToCheckout}
                className="w-full py-3.5 px-6 rounded-full bg-[#174B3D] hover:bg-[#123b30] disabled:opacity-75 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-soft transition-all cursor-pointer"
              >
                {navigatingTarget === "checkout" ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-[#c6a26c]" />
                    <span>Abriendo checkout...</span>
                  </>
                ) : (
                  <>
                    <span>Ir a pagar ahora · S/ {finalCartTotal.toFixed(2)}</span>
                    <ArrowRight className="w-4 h-4 text-[#c6a26c]" />
                  </>
                )}
              </button>
            </div>
          </>
        )}

        {isNavigating && (
          <div
            className="absolute inset-0 z-20 bg-[#FFFBF2]/75 backdrop-blur-[2px] flex flex-col items-center justify-center gap-3 px-6 text-center animate-in fade-in duration-150"
            aria-live="polite"
          >
            <div className="w-12 h-12 rounded-2xl bg-[#174B3D] text-[#f0d59c] flex items-center justify-center shadow-lg">
              <Loader2 className="w-6 h-6 animate-spin" />
            </div>
            <div className="space-y-0.5">
              <p className="font-serif text-base font-bold text-[#174B3D]">
                {navigatingTarget === "checkout"
                  ? "Preparando tu checkout..."
                  : navigatingTarget === "fotolienzo"
                    ? "Abriendo Fotolienzo..."
                    : navigatingTarget === "cuadros-duo"
                      ? "Abriendo Cuadros Dúo..."
                      : navigatingTarget === "retrato-a-lapiz"
                        ? "Abriendo Retrato a Lápiz..."
                        : navigatingTarget === "cuadros-personalizados"
                          ? "Abriendo Estilos Personalizados..."
                          : "Cargando producto para editar..."}
              </p>
              <p className="text-[11px] text-stone-600">
                Tu carrito sigue guardado de forma segura.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
