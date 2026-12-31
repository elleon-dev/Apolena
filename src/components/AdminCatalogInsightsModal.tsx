"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  BarChart3,
  Brain,
  Frame,
  Loader2,
  RefreshCw,
  Ruler,
  ShoppingBag,
  Sparkles,
  TrendingUp,
  X,
} from "lucide-react";
import type { CatalogInsightsResponse } from "@/app/api/admin/insights/route";

interface AdminCatalogInsightsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type RangeKey = "7d" | "30d" | "all";
type SortKey = "tested" | "purchased" | "conversion";

const RANGE_OPTIONS: Array<{ id: RangeKey; label: string }> = [
  { id: "7d", label: "Últimos 7 días" },
  { id: "30d", label: "Últimos 30 días" },
  { id: "all", label: "Todo el historial" },
];

export function AdminCatalogInsightsModal({
  isOpen,
  onClose,
}: AdminCatalogInsightsModalProps) {
  const [range, setRange] = useState<RangeKey>("30d");
  const [sortBy, setSortBy] = useState<SortKey>("tested");
  const [data, setData] = useState<CatalogInsightsResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    setIsLoading(true);
    setError(null);

    fetch(`/api/admin/insights?range=${range}`, { cache: "no-store" })
      .then(async (res) => {
        const json = await res.json().catch(() => null);
        if (!res.ok) {
          throw new Error(json?.error || "No se pudieron cargar las métricas.");
        }
        return json as CatalogInsightsResponse;
      })
      .then((payload) => {
        if (!cancelled) setData(payload);
      })
      .catch((err: any) => {
        if (!cancelled) {
          setError(err?.message || "Error de conexión al cargar insights.");
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, range, reloadTick]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  const sortedStyles = useMemo(() => {
    if (!data?.styles) return [];
    const list = [...data.styles];
    if (sortBy === "purchased") {
      list.sort(
        (a, b) =>
          b.purchasedUnits - a.purchasedUnits || b.testedCount - a.testedCount,
      );
    } else if (sortBy === "conversion") {
      list.sort(
        (a, b) =>
          b.conversionRate - a.conversionRate ||
          b.purchasedUnits - a.purchasedUnits,
      );
    } else {
      list.sort(
        (a, b) =>
          b.testedCount - a.testedCount || b.purchasedUnits - a.purchasedUnits,
      );
    }
    return list;
  }, [data?.styles, sortBy]);

  const maxTested = useMemo(
    () => Math.max(1, ...sortedStyles.map((s) => s.testedCount)),
    [sortedStyles],
  );

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="catalog-insights-title"
      onClick={onClose}
      className="fixed inset-0 z-[80] bg-black/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 animate-in fade-in duration-150"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-5xl max-h-[90vh] bg-white border border-[#E6ECE9] rounded-3xl shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Cabecera */}
        <div className="px-5 sm:px-7 py-4 bg-white border-b border-cream-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-primary text-[#F5C451] flex items-center justify-center shrink-0">
              <BarChart3 className="w-5 h-5" />
            </div>
            <div>
              <h2
                id="catalog-insights-title"
                className="font-serif text-lg sm:text-xl font-bold text-stone-900 leading-tight"
              >
                Insights de Catálogo y Conversión
              </h2>
              <p className="text-[11px] sm:text-xs text-stone-500">
                Estilos más probados vs. más comprados, medidas y marcos favoritos en tiempo real.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Selector de rango */}
            <div className="inline-flex items-center p-1 rounded-full bg-cream-100 border border-cream-200">
              {RANGE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setRange(opt.id)}
                  className={`px-3 py-1 rounded-full text-[11px] font-bold transition-all cursor-pointer ${
                    range === opt.id
                      ? "bg-primary text-white shadow-2xs"
                      : "text-stone-600 hover:text-stone-900"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setReloadTick((t) => t + 1)}
              disabled={isLoading}
              title="Actualizar métricas"
              className="w-8 h-8 rounded-full bg-white hover:bg-cream-100 border border-cream-200 text-stone-600 flex items-center justify-center cursor-pointer disabled:opacity-50"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isLoading ? "animate-spin" : ""}`}
              />
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar insights"
              className="w-8 h-8 rounded-full bg-cream-100 hover:bg-cream-200 text-stone-700 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Contenido scrolleable */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-7 space-y-5">
          {error && (
            <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-xs font-medium text-red-700">
              {error}
            </div>
          )}

          {isLoading && !data ? (
            <div className="py-16 flex flex-col items-center justify-center gap-3 text-stone-500">
              <Loader2 className="w-7 h-7 animate-spin text-primary" />
              <span className="text-xs font-semibold">
                Calculando insights reales desde PostgreSQL...
              </span>
            </div>
          ) : data ? (
            <>
              {/* 4 KPIs de Embudo */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="bg-white rounded-2xl border border-cream-200 p-4 shadow-2xs">
                  <div className="flex items-center justify-between text-stone-500 text-[11px] font-semibold">
                    <span>Pruebas generadas</span>
                    <Sparkles className="w-3.5 h-3.5 text-[#D99B26]" />
                  </div>
                  <p className="text-2xl font-extrabold text-stone-900 mt-1 tabular-nums">
                    {data.summary.totalTested}
                  </p>
                  <p className="text-[10.5px] text-stone-400 mt-0.5">
                    Vistas previas completadas
                  </p>
                </div>

                <div className="bg-white rounded-2xl border border-cream-200 p-4 shadow-2xs">
                  <div className="flex items-center justify-between text-stone-500 text-[11px] font-semibold">
                    <span>Órdenes válidas</span>
                    <ShoppingBag className="w-3.5 h-3.5 text-primary" />
                  </div>
                  <p className="text-2xl font-extrabold text-stone-900 mt-1 tabular-nums">
                    {data.summary.totalOrders}
                  </p>
                  <p className="text-[10.5px] text-emerald-700 font-semibold mt-0.5">
                    {data.summary.paidOrders} pagadas 100% ·{" "}
                    {data.summary.totalUnitsSold} und.
                  </p>
                </div>

                <div className="bg-white rounded-2xl border border-cream-200 p-4 shadow-2xs">
                  <div className="flex items-center justify-between text-stone-500 text-[11px] font-semibold">
                    <span>Conversión prueba → orden</span>
                    <TrendingUp className="w-3.5 h-3.5 text-emerald-600" />
                  </div>
                  <p className="text-2xl font-extrabold text-primary mt-1 tabular-nums">
                    {data.summary.overallConversionRate}%
                  </p>
                  <p className="text-[10.5px] text-stone-400 mt-0.5">
                    Órdenes sobre pruebas totales
                  </p>
                </div>

                <div className="bg-white rounded-2xl border border-cream-200 p-4 shadow-2xs">
                  <div className="flex items-center justify-between text-stone-500 text-[11px] font-semibold">
                    <span>Ingresos del periodo</span>
                    <BarChart3 className="w-3.5 h-3.5 text-[#B87D14]" />
                  </div>
                  <p className="text-2xl font-extrabold text-stone-900 mt-1 tabular-nums">
                    S/ {data.summary.totalRevenuePen.toFixed(2)}
                  </p>
                  <p className="text-[10.5px] text-stone-400 mt-0.5">
                    Excluye órdenes canceladas
                  </p>
                </div>
              </div>

              {/* Ranking de Estilos: Más Probados vs Más Comprados */}
              <div className="bg-white rounded-2xl border border-cream-200 p-4 sm:p-5 shadow-2xs space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-stone-900">
                      Rendimiento por Estilo ({sortedStyles.length})
                    </h3>
                    <p className="text-[11px] text-stone-500">
                      Identifica qué estilos prueban más tus clientes y cuáles convierten mejor en venta.
                    </p>
                  </div>

                  <div className="inline-flex items-center gap-1 p-1 rounded-full bg-cream-50 border border-cream-200 text-[11px]">
                    {[
                      { id: "tested" as const, label: "Más probados" },
                      { id: "purchased" as const, label: "Más comprados" },
                      { id: "conversion" as const, label: "% Conversión" },
                    ].map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setSortBy(tab.id)}
                        className={`px-2.5 py-1 rounded-full font-bold transition-colors cursor-pointer ${
                          sortBy === tab.id
                            ? "bg-stone-900 text-white"
                            : "text-stone-600 hover:text-stone-900"
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>

                {sortedStyles.length === 0 ? (
                  <p className="text-xs text-stone-500 py-8 text-center">
                    Aún no hay pruebas ni ventas registradas en este periodo.
                  </p>
                ) : (
                  <div className="divide-y divide-cream-100 max-h-[320px] overflow-y-auto pr-1">
                    {sortedStyles.map((style, idx) => {
                      const barPct = Math.max(
                        4,
                        Math.round((style.testedCount / maxTested) * 100),
                      );
                      return (
                        <div
                          key={style.id}
                          className="py-2.5 flex items-center gap-3 text-xs"
                        >
                          <span className="w-5 text-[11px] font-bold text-stone-400 tabular-nums shrink-0">
                            #{idx + 1}
                          </span>
                          <div className="w-9 h-9 rounded-xl overflow-hidden border border-cream-200 bg-cream-100 shrink-0">
                            {style.imageUrl ? (
                              <img
                                src={style.imageUrl}
                                alt={style.name}
                                className="w-full h-full object-cover object-top"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-stone-400 text-[10px] font-bold">
                                ?
                              </div>
                            )}
                          </div>

                          <div className="flex-1 min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-bold text-stone-900 truncate">
                                {style.name}
                              </span>
                              {style.category && (
                                <span className="hidden sm:inline-block px-1.5 py-0.5 rounded-full bg-cream-100 text-stone-600 text-[10px] font-semibold shrink-0">
                                  {style.category}
                                </span>
                              )}
                              {typeof style.avgQualityScore === "number" && (
                                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200/80 text-[10px] font-bold shrink-0 tabular-nums">
                                  IA {style.avgQualityScore.toFixed(1)}
                                </span>
                              )}
                              {style.activeRules &&
                                style.activeRules.length > 0 && (
                                  <span
                                    title={style.activeRules.join("\n")}
                                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-primary/10 text-primary text-[10px] font-bold shrink-0"
                                  >
                                    <Brain className="w-2.5 h-2.5" />
                                    {style.activeRules.length}{" "}
                                    {style.activeRules.length === 1
                                      ? "regla"
                                      : "reglas"}
                                  </span>
                                )}
                            </div>
                            <div className="w-full h-1.5 rounded-full bg-cream-100 overflow-hidden">
                              <div
                                className="h-full rounded-full bg-primary"
                                style={{ width: `${barPct}%` }}
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-3 gap-3 sm:gap-5 text-right shrink-0 tabular-nums">
                            <div>
                              <span className="block text-[10px] text-stone-400">
                                Probados
                              </span>
                              <span className="font-bold text-stone-900">
                                {style.testedCount}
                              </span>
                            </div>
                            <div>
                              <span className="block text-[10px] text-stone-400">
                                Vendidos
                              </span>
                              <span className="font-bold text-primary">
                                {style.purchasedUnits}
                              </span>
                            </div>
                            <div>
                              <span className="block text-[10px] text-stone-400">
                                Conv.
                              </span>
                              <span
                                className={`font-bold ${
                                  style.conversionRate >= 10
                                    ? "text-emerald-700"
                                    : "text-stone-700"
                                }`}
                              >
                                {style.conversionRate}%
                              </span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Medidas + Marcos + Mix de Productos */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Medidas más vendidas */}
                <div className="bg-white rounded-2xl border border-cream-200 p-4 sm:p-5 shadow-2xs space-y-3">
                  <div className="flex items-center gap-2">
                    <Ruler className="w-4 h-4 text-primary" />
                    <h3 className="text-sm font-bold text-stone-900">
                      Medidas más vendidas
                    </h3>
                  </div>
                  {data.sizes.length === 0 ? (
                    <p className="text-xs text-stone-500">Sin datos en este periodo.</p>
                  ) : (
                    <div className="space-y-2.5">
                      {data.sizes.map((s) => (
                        <div key={s.label} className="space-y-1 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-stone-800 truncate">
                              {s.label}
                            </span>
                            <span className="text-[11px] font-bold text-stone-600 tabular-nums shrink-0">
                              {s.units} und. ({s.sharePct}%) · S/ {s.revenuePen.toFixed(0)}
                            </span>
                          </div>
                          <div className="w-full h-1.5 rounded-full bg-cream-100 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[#D99B26]"
                              style={{ width: `${Math.max(4, s.sharePct)}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Marcos más elegidos + Mix de Producto */}
                <div className="bg-white rounded-2xl border border-cream-200 p-4 sm:p-5 shadow-2xs space-y-4">
                  <div className="space-y-3">
                    <div className="flex items-center gap-2">
                      <Frame className="w-4 h-4 text-primary" />
                      <h3 className="text-sm font-bold text-stone-900">
                        Marcos más elegidos
                      </h3>
                    </div>
                    {data.frames.length === 0 ? (
                      <p className="text-xs text-stone-500">Sin datos en este periodo.</p>
                    ) : (
                      <div className="space-y-2.5">
                        {data.frames.map((f) => (
                          <div key={f.label} className="space-y-1 text-xs">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-stone-800 truncate">
                                {f.label}
                              </span>
                              <span className="text-[11px] font-bold text-stone-600 tabular-nums shrink-0">
                                {f.units} und. ({f.sharePct}%)
                              </span>
                            </div>
                            <div className="w-full h-1.5 rounded-full bg-cream-100 overflow-hidden">
                              <div
                                className="h-full rounded-full bg-primary"
                                style={{ width: `${Math.max(4, f.sharePct)}%` }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {data.products.length > 0 && (
                    <div className="pt-3 border-t border-cream-100 space-y-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
                        Mix de Productos
                      </span>
                      <div className="grid grid-cols-2 gap-2">
                        {data.products.map((p) => (
                          <div
                            key={p.label}
                            className="p-2.5 rounded-xl bg-cream-50 border border-cream-200 text-xs"
                          >
                            <span className="block font-bold text-stone-900 truncate">
                              {p.label}
                            </span>
                            <span className="text-[11px] text-primary font-bold tabular-nums">
                              {p.units} und. ({p.sharePct}%) · S/ {p.revenuePen.toFixed(0)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
