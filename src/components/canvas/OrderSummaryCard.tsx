"use client";

import React from "react";
import { ArrowRight, FileText, Truck } from "lucide-react";
import {
  AppliedCouponClient,
  CouponInputBox,
} from "@/components/CouponInputBox";

interface OrderSummaryCardProps {
  productPriceLabel?: string;
  unitPrice: number;
  compareAtPricePen?: number | null;
  frameModifierPen?: number;
  basePricePen?: number;
  promoBadgeLabel?: string | null;
  promoCampaignLabel?: string | null;
  couponDisabledReason?: string | null;
  nonStackablePromoSavings?: number;
  couponValidationSubtotal?: number;
  couponReplacedPromo?: boolean;
  extraSavingsOverPromo?: number;
  appliedCoupon: AppliedCouponClient | null;
  couponDiscountPen: number;
  onApplyCoupon: (coupon: AppliedCouponClient) => void;
  onRemoveCoupon: () => void;
  onContinue: () => void;
  continueLabel?: string;
  extraActions?: React.ReactNode;
}

export function OrderSummaryCard({
  productPriceLabel = "Precio del cuadro personalizado:",
  unitPrice,
  compareAtPricePen,
  frameModifierPen = 0,
  basePricePen,
  promoBadgeLabel = null,
  promoCampaignLabel = null,
  couponDisabledReason = null,
  nonStackablePromoSavings = 0,
  couponValidationSubtotal,
  couponReplacedPromo = false,
  extraSavingsOverPromo = 0,
  appliedCoupon,
  couponDiscountPen,
  onApplyCoupon,
  onRemoveCoupon,
  onContinue,
  continueLabel = "Continuar",
  extraActions,
}: OrderSummaryCardProps) {
  const effectiveBase = basePricePen ?? Math.max(0, unitPrice - frameModifierPen);
  const hasCompareAt = Boolean(
    !couponReplacedPromo &&
      compareAtPricePen &&
      compareAtPricePen > effectiveBase,
  );
  const savingsPen = hasCompareAt ? compareAtPricePen! - effectiveBase : 0;
  const finalTotal = Number(
    Math.max(0, unitPrice - couponDiscountPen).toFixed(2),
  );
  const nonStackableLabel =
    promoCampaignLabel && promoBadgeLabel
      ? `${promoCampaignLabel} (${promoBadgeLabel})`
      : promoCampaignLabel || promoBadgeLabel || null;

  return (
    <div className="bg-white border border-cream-200 rounded-3xl p-5 sm:p-6 shadow-soft space-y-4">
      <div className="space-y-1">
        <h3 className="font-serif text-lg font-bold text-stone-900 flex items-center gap-2">
          <FileText className="w-4 h-4 text-[#c6a26c]" />
          <span>Detalles de la orden</span>
        </h3>
      </div>

      {/* Tiempos de Entrega */}
      <div className="p-3.5 rounded-2xl border border-[#c6a26c]/35 bg-[#FFFBF2] text-xs space-y-1.5 shadow-2xs">
        <div className="flex items-center gap-2 font-bold text-[#174B3D]">
          <Truck className="w-4 h-4 text-[#c6a26c] shrink-0" />
          <span>Tiempos de Entrega</span>
        </div>
        <ul className="text-[11px] text-stone-700 space-y-1 pl-1">
          <li className="flex items-start gap-1.5">
            <span className="text-[#c6a26c] font-bold">•</span>
            <span>
              <strong>Envíos a Lima Metropolitana:</strong> Tu pedido llegará en
              3 a 5 días hábiles luego de realizada la compra.
            </span>
          </li>
          <li className="flex items-start gap-1.5">
            <span className="text-[#c6a26c] font-bold">•</span>
            <span>
              <strong>Envíos a provincia y otros distritos:</strong> Tu pedido
              llegará en 5 a 7 días hábiles luego de realizada la compra.
            </span>
          </li>
        </ul>
      </div>

      {/* Price & 100% Payment Summary Box */}
      <div className="p-4 rounded-2xl bg-cream-50 border border-cream-200 space-y-2 text-xs">
        <div className="flex items-center justify-between text-stone-600">
          <span>{productPriceLabel}</span>
          <div className="text-right">
            <span className="font-bold text-stone-900 text-sm block">
              S/ {unitPrice.toFixed(2)}
            </span>
            {hasCompareAt && (
              <div className="flex items-center gap-1.5 justify-end text-[10px] mt-0.5">
                <span className="text-stone-400 line-through">
                  Antes S/ {(compareAtPricePen! + frameModifierPen).toFixed(2)}
                </span>
                <span className="text-emerald-700 font-bold bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                  {promoBadgeLabel
                    ? `${promoBadgeLabel}${promoCampaignLabel ? ` · ${promoCampaignLabel}` : ""}`
                    : `Ahorras S/ ${savingsPen.toFixed(2)}`}
                </span>
              </div>
            )}
          </div>
        </div>

        {appliedCoupon && couponDiscountPen > 0 && (
          <div className="flex items-center justify-between text-emerald-700 font-semibold">
            <span>
              Cupón <span className="font-mono">{appliedCoupon.code}</span>
              {couponReplacedPromo ? " (sobre precio base)" : ""}:
            </span>
            <span>- S/ {couponDiscountPen.toFixed(2)}</span>
          </div>
        )}

        <div className="flex items-baseline justify-between gap-2 text-[#174B3D] pt-2.5 mt-1 border-t border-cream-200/90">
          <span className="font-bold text-sm">
            Total a abonar al ordenar (100%):
          </span>
          <span className="font-extrabold text-lg sm:text-xl tracking-tight whitespace-nowrap">
            S/ {finalTotal.toFixed(2)}
          </span>
        </div>
      </div>

      {/* Cupón de Descuento (opcional) */}
      <CouponInputBox
        subtotal={couponValidationSubtotal ?? unitPrice}
        appliedCoupon={
          appliedCoupon
            ? { ...appliedCoupon, discountAmount: couponDiscountPen }
            : null
        }
        onApply={onApplyCoupon}
        onRemove={onRemoveCoupon}
        compact
        disabledReason={couponDisabledReason}
        nonStackablePromoSavings={nonStackablePromoSavings}
        nonStackablePromoLabel={nonStackableLabel}
        replacedPromoExtraSavings={
          couponReplacedPromo ? extraSavingsOverPromo : 0
        }
      />

      {/* Primary Order & Checkout CTA */}
      <button
        type="button"
        onClick={onContinue}
        className="w-full py-4 px-5 rounded-full bg-[#174B3D] hover:bg-[#134034] text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-soft transition-all cursor-pointer"
      >
        <span>{continueLabel}</span>
        <ArrowRight className="w-4 h-4 text-[#c6a26c]" />
      </button>

      {extraActions}
    </div>
  );
}
