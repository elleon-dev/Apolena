"use client";

import React from "react";
import { Frame } from "lucide-react";
import type { PrintPreset } from "@/lib/print-export";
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
}

export function SizeSelectorGrid({
  sizes,
  selectedSize,
  onSelect,
  orientation = "portrait",
  photoDimensions = null,
}: SizeSelectorGridProps) {
  const availableSizes = sizes.filter((preset) => preset.isAvailable !== false);

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
      {availableSizes.map((preset, idx, arr) => {
        const isSelected = selectedSize.id === preset.id;
        const isLastOdd = idx === arr.length - 1 && arr.length % 2 !== 0;
        const hasDiscount =
          preset.compareAtPricePen && preset.compareAtPricePen > preset.pricePen;
        const savings = hasDiscount
          ? preset.compareAtPricePen! - preset.pricePen
          : 0;
        const oriented = formatOrientedDimensions(preset, orientation);
        const quality =
          photoDimensions && photoDimensions.width > 0 && photoDimensions.height > 0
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
                    S/ {preset.pricePen.toFixed(2)}
                  </span>
                  {hasDiscount && (
                    <span className="text-[10px] line-through text-red-500 font-semibold block">
                      Antes S/ {preset.compareAtPricePen!.toFixed(2)}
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
