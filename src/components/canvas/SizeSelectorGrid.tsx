"use client";

import React from "react";
import { Frame } from "lucide-react";
import type { ResolvedPrintPreset } from "@/lib/pricing-discounts";
import {
  type CanvasOrientation,
  evaluatePrintResolutionQuality,
  formatOrientedDimensions,
} from "@/lib/canvas-visuals";

interface SizeSelectorGridProps {
  sizes: ResolvedPrintPreset[];
  selectedSize: ResolvedPrintPreset;
  onSelect: (preset: ResolvedPrintPreset) => void;
  orientation?: CanvasOrientation;
  photoDimensions?: { width: number; height: number } | null;
  frameModifierPen?: number;
  variant?: "cards" | "detailed";
  actionLabel?: string;
  onActionClick?: () => void;
}

function formatPenChip(amount: number): string {
  const rounded = Number(amount.toFixed(2));
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2);
}

export function SizeSelectorGrid({
  sizes,
  selectedSize,
  onSelect,
  orientation = "portrait",
  photoDimensions = null,
  frameModifierPen = 0,
  variant = "cards",
  actionLabel,
  onActionClick,
}: SizeSelectorGridProps) {
  const availableSizes = sizes.filter((preset) => preset.isAvailable !== false);
  const selectedOriented = formatOrientedDimensions(selectedSize, orientation);

  if (variant === "detailed") {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {availableSizes.map((preset, idx, arr) => {
          const isSelected = selectedSize.id === preset.id;
          const isLastOdd = idx === arr.length - 1 && arr.length % 2 !== 0;
          const hasDiscount =
            preset.compareAtPricePen &&
            preset.compareAtPricePen > preset.pricePen;
          const savings = hasDiscount
            ? preset.compareAtPricePen! - preset.pricePen
            : 0;
          const oriented = formatOrientedDimensions(preset, orientation);
          const quality =
            photoDimensions &&
            photoDimensions.width > 0 &&
            photoDimensions.height > 0
              ? evaluatePrintResolutionQuality(
                  photoDimensions.width,
                  photoDimensions.height,
                  preset,
                  orientation,
                )
              : null;

          return (
            <div
              key={preset.id}
              role="button"
              tabIndex={0}
              onClick={() => onSelect(preset)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelect(preset);
                }
              }}
              className={`p-3.5 rounded-2xl border cursor-pointer transition-all flex flex-col justify-between ${
                isLastOdd ? "sm:col-span-2" : ""
              } ${
                isSelected
                  ? "border-[#174B3D] bg-[#174B3D]/5 ring-1 ring-[#174B3D]/25 shadow-xs"
                  : "border-cream-200 bg-cream-50/50 hover:border-stone-300 hover:bg-white"
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-1.5">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Frame
                      className={`w-3.5 h-3.5 shrink-0 ${
                        isSelected ? "text-[#174B3D]" : "text-stone-400"
                      }`}
                    />
                    <span className="text-xs font-bold text-stone-900 truncate">
                      {preset.tier}
                    </span>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="text-xs font-bold text-[#174B3D] block">
                      S/ {(preset.pricePen + frameModifierPen).toFixed(2)}
                    </span>
                    {hasDiscount && (
                      <span className="text-[10px] line-through text-red-500 font-semibold block">
                        Antes S/{" "}
                        {(preset.compareAtPricePen! + frameModifierPen).toFixed(
                          2,
                        )}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between text-[11px] font-medium text-stone-500 mt-0.5 gap-1">
                  <span>
                    {oriented.cmDimensions} · {oriented.inchDimensions}
                  </span>
                  {hasDiscount && (
                    <span className="text-[10px] font-bold text-red-600 bg-red-50 px-1.5 py-0.5 rounded border border-red-100 shrink-0">
                      {preset.isPromoApplied && preset.promoBadgeLabel
                        ? `${preset.promoBadgeLabel}${preset.promoCampaignLabel ? ` · ${preset.promoCampaignLabel}` : ""}`
                        : `Ahorras S/ ${savings.toFixed(2)}`}
                    </span>
                  )}
                </div>
              </div>

              <div className="mt-2 space-y-1.5">
                <p className="text-[11px] text-stone-600 leading-relaxed">
                  {preset.recommendedUse}
                </p>

                {quality && (
                  <div className="pt-0.5">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                        quality.tier === "excellent"
                          ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                          : quality.tier === "good"
                            ? "bg-[#174B3D]/8 text-[#174B3D] border-[#174B3D]/20"
                            : "bg-amber-50 text-amber-800 border-amber-200"
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          quality.tier === "excellent"
                            ? "bg-emerald-600"
                            : quality.tier === "good"
                              ? "bg-[#174B3D]"
                              : "bg-amber-500"
                        }`}
                      />
                      <span>{quality.label}</span>
                    </span>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  return (
    <div className="bg-white rounded-2xl border border-cream-200 p-5 shadow-soft space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-bold text-stone-900 truncate">
          1. Medida{" "}
          <span className="font-normal text-stone-500">
            · {selectedOriented.cmDimensions}
          </span>
        </p>
        {actionLabel && onActionClick ? (
          <button
            type="button"
            onClick={onActionClick}
            className="text-xs font-semibold text-[#174B3D] underline underline-offset-2 hover:text-[#123B30] shrink-0 cursor-pointer"
          >
            {actionLabel}
          </button>
        ) : (
          <span className="text-[11px] font-medium text-stone-500 shrink-0">
            {selectedSize.tier}
          </span>
        )}
      </div>

      <div className="grid grid-cols-6 gap-2.5">
        {availableSizes.map((preset, idx) => {
          const isSelected = selectedSize.id === preset.id;
          const oriented = formatOrientedDimensions(preset, orientation);
          const displayPrice = preset.pricePen + frameModifierPen;
          const hasDiscount = Boolean(
            preset.compareAtPricePen &&
              preset.compareAtPricePen > preset.pricePen,
          );
          const compareDisplayPrice = hasDiscount
            ? (preset.compareAtPricePen || 0) + frameModifierPen
            : null;
          const isPopularSize =
            preset.id === "size-40x60" ||
            (oriented.cmDimensions.includes("40") &&
              oriented.cmDimensions.includes("60"));
          const spanCls =
            availableSizes.length === 5 && idx >= 3
              ? "col-span-3"
              : "col-span-2";
          const quality =
            photoDimensions &&
            photoDimensions.width > 0 &&
            photoDimensions.height > 0
              ? evaluatePrintResolutionQuality(
                  photoDimensions.width,
                  photoDimensions.height,
                  preset,
                  orientation,
                )
              : null;

          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => onSelect(preset)}
              className={`${spanCls} relative flex flex-col items-center justify-center px-2 py-3 rounded-xl text-center transition-all cursor-pointer ${
                isSelected
                  ? "border-2 border-[#174B3D] bg-[#174B3D]/[0.05] shadow-2xs"
                  : "border border-cream-200 bg-white hover:border-stone-300 hover:bg-cream-50/40"
              }`}
            >
              {isPopularSize && (
                <span className="absolute -top-2 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-full bg-[#174B3D] text-[#f4dcab] text-[8.5px] font-extrabold uppercase tracking-wider whitespace-nowrap shadow-2xs">
                  Más elegido
                </span>
              )}

              <span
                className={`text-xs font-bold leading-tight whitespace-nowrap ${
                  isSelected ? "text-[#174B3D]" : "text-stone-900"
                }`}
              >
                {oriented.cmDimensions}
              </span>
              <div className="flex items-baseline justify-center gap-1.5 mt-1 leading-none">
                {compareDisplayPrice && (
                  <span className="text-[10.5px] text-stone-400 line-through tabular-nums whitespace-nowrap">
                    S/ {formatPenChip(compareDisplayPrice)}
                  </span>
                )}
                <span
                  className={`text-xs font-extrabold tabular-nums whitespace-nowrap ${
                    isSelected
                      ? "text-[#174B3D]"
                      : compareDisplayPrice
                        ? "text-[#DC2626]"
                        : "text-stone-600"
                  }`}
                >
                  S/ {formatPenChip(displayPrice)}
                </span>
              </div>

              {quality && (
                <span
                  className={`mt-1.5 inline-flex items-center gap-1 text-[9.5px] font-bold ${
                    quality.tier === "excellent"
                      ? "text-emerald-700"
                      : quality.tier === "good"
                        ? "text-[#174B3D]"
                        : "text-amber-700"
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      quality.tier === "excellent"
                        ? "bg-emerald-600"
                        : quality.tier === "good"
                          ? "bg-[#174B3D]"
                          : "bg-amber-500"
                    }`}
                  />
                  <span>{quality.label}</span>
                </span>
              )}
            </button>
          );
        })}
      </div>

      {selectedSize.recommendedUse && (
        <p className="text-[11px] text-stone-500 leading-snug">
          <strong className="text-stone-700">{selectedSize.tier}:</strong>{" "}
          {selectedSize.recommendedUse}
        </p>
      )}
    </div>
  );
}
