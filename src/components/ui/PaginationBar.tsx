"use client";

import React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

interface PaginationBarProps {
  page: number;
  totalPages: number;
  totalItems: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  itemLabel?: string;
  isLoading?: boolean;
}

function buildPageNumbers(current: number, total: number): Array<number | "ellipsis"> {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const pages: Array<number | "ellipsis"> = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);
  if (start > 2) pages.push("ellipsis");
  for (let p = start; p <= end; p++) pages.push(p);
  if (end < total - 1) pages.push("ellipsis");
  pages.push(total);
  return pages;
}

export function PaginationBar({
  page,
  totalPages,
  totalItems,
  pageSize,
  onPageChange,
  itemLabel = "registros",
  isLoading = false,
}: PaginationBarProps) {
  if (totalItems === 0 || totalPages <= 1) return null;

  const safePage = Math.min(Math.max(1, page), totalPages);
  const from = (safePage - 1) * pageSize + 1;
  const to = Math.min(totalItems, safePage * pageSize);
  const pageNumbers = buildPageNumbers(safePage, totalPages);

  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-4 border-t border-cream-200 text-xs">
      <p className="text-stone-500">
        Mostrando{" "}
        <strong className="text-stone-900">
          {from}–{to}
        </strong>{" "}
        de <strong className="text-stone-900">{totalItems}</strong> {itemLabel}
      </p>

      <div className="flex items-center gap-1.5 flex-wrap">
        <button
          type="button"
          disabled={safePage <= 1 || isLoading}
          onClick={() => onPageChange(safePage - 1)}
          aria-label="Página anterior"
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white hover:bg-cream-100 border border-cream-200 text-stone-700 font-semibold disabled:opacity-40 transition-colors cursor-pointer"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          <span>Anterior</span>
        </button>

        {pageNumbers.map((p, idx) =>
          p === "ellipsis" ? (
            <span
              key={`ellipsis-${idx}`}
              className="px-1.5 text-stone-400 select-none"
            >
              …
            </span>
          ) : (
            <button
              key={`page-${p}`}
              type="button"
              disabled={isLoading}
              onClick={() => onPageChange(p)}
              aria-current={p === safePage ? "page" : undefined}
              className={`min-w-[32px] h-8 px-2.5 rounded-full font-bold transition-colors cursor-pointer ${
                p === safePage
                  ? "bg-[#174B3D] text-white shadow-2xs"
                  : "bg-white hover:bg-cream-100 border border-cream-200 text-stone-700"
              }`}
            >
              {p}
            </button>
          ),
        )}

        <button
          type="button"
          disabled={safePage >= totalPages || isLoading}
          onClick={() => onPageChange(safePage + 1)}
          aria-label="Página siguiente"
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white hover:bg-cream-100 border border-cream-200 text-stone-700 font-semibold disabled:opacity-40 transition-colors cursor-pointer"
        >
          <span>Siguiente</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
