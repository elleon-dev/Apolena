"use client";

import React, { useMemo, useState } from "react";
import { Globe, Plus, Search, X } from "lucide-react";
import {
  getCountryNameEs,
  getWorldCountriesCatalog,
} from "@/lib/geo-access";

export interface WorldCountryMultiSelectProps {
  value: string[];
  onChange: (nextCountries: string[]) => void;
  disabled?: boolean;
}

const QUICK_MARKETS = ["PE", "CL", "CO", "MX", "EC", "AR", "ES", "US"];

function normalizeSearch(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

export function WorldCountryMultiSelect({
  value,
  onChange,
  disabled = false,
}: WorldCountryMultiSelectProps) {
  const [query, setQuery] = useState("");
  const [dropdownOpen, setDropdownOpen] = useState(false);

  const worldCatalog = useMemo(() => getWorldCountriesCatalog(), []);
  const selectedCodes = useMemo(
    () =>
      Array.from(
        new Set(
          (value || [])
            .map((c) => c.trim().toUpperCase())
            .filter((c) => /^[A-Z]{2}$/.test(c)),
        ),
      ),
    [value],
  );
  const selectedSet = useMemo(() => new Set(selectedCodes), [selectedCodes]);

  const filteredOptions = useMemo(() => {
    const q = normalizeSearch(query);
    return worldCatalog
      .filter((item) => {
        if (selectedSet.has(item.code)) return false;
        if (!q) return true;
        return (
          normalizeSearch(item.name).includes(q) ||
          item.code.toLowerCase().includes(q)
        );
      })
      .slice(0, 40);
  }, [worldCatalog, selectedSet, query]);

  const handleAdd = (code: string) => {
    if (disabled || selectedSet.has(code)) return;
    onChange([...selectedCodes, code]);
    setQuery("");
  };

  const handleRemove = (code: string) => {
    if (disabled || selectedCodes.length <= 1) return;
    onChange(selectedCodes.filter((c) => c !== code));
  };

  return (
    <div className="space-y-2.5">
      {/* Chips de países activos */}
      <div className="flex flex-wrap items-center gap-1.5 min-h-[34px] p-2.5 rounded-2xl bg-cream-50 border border-cream-200">
        {selectedCodes.map((code) => (
          <span
            key={code}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#174B3D] text-white text-xs font-semibold"
          >
            <span>
              {getCountryNameEs(code)} ({code})
            </span>
            {!disabled && selectedCodes.length > 1 && (
              <button
                type="button"
                onClick={() => handleRemove(code)}
                className="hover:bg-white/20 rounded-full p-0.5 transition-colors cursor-pointer"
                aria-label={`Quitar ${getCountryNameEs(code)}`}
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </span>
        ))}
        <span className="ml-auto text-[10px] font-mono text-stone-400 pr-1">
          {selectedCodes.length} activo{selectedCodes.length === 1 ? "" : "s"}
        </span>
      </div>

      {/* Buscador de cualquier país del mundo (~195 países ISO-2) */}
      {!disabled && (
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onFocus={() => setDropdownOpen(true)}
            onBlur={() => {
              setTimeout(() => setDropdownOpen(false), 160);
            }}
            onChange={(e) => {
              setQuery(e.target.value);
              setDropdownOpen(true);
            }}
            placeholder="Buscar y agregar cualquier país del mundo (ej. Brasil, Japón, Alemania, FR)..."
            className="w-full pl-8 pr-3 py-2 rounded-xl bg-white border border-cream-300 text-xs text-stone-800 focus:outline-none focus:border-[#174B3D]"
          />

          {dropdownOpen && (
            <div className="absolute z-30 mt-1 w-full max-h-52 overflow-y-auto rounded-2xl bg-white border border-cream-300 shadow-lg divide-y divide-cream-100">
              {filteredOptions.length === 0 ? (
                <div className="px-3.5 py-3 text-xs text-stone-500 flex items-center gap-2">
                  <Globe className="w-3.5 h-3.5 text-stone-400" />
                  <span>
                    {query.trim()
                      ? "No se encontraron países disponibles con ese filtro."
                      : "Todos los países sugeridos ya están activos."}
                  </span>
                </div>
              ) : (
                filteredOptions.map((item) => (
                  <button
                    key={item.code}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      handleAdd(item.code);
                    }}
                    className="w-full px-3.5 py-2 text-left text-xs hover:bg-cream-50 flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <span className="font-medium text-stone-800">
                      {item.name}
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#174B3D] font-semibold">
                      <span>{item.code}</span>
                      <Plus className="w-3 h-3" />
                    </span>
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      )}

      {/* Accesos rápidos para mercados frecuentes */}
      {!disabled && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-stone-400 mr-1">
            Rápidos:
          </span>
          {QUICK_MARKETS.filter((code) => !selectedSet.has(code)).map((code) => (
            <button
              key={code}
              type="button"
              onClick={() => handleAdd(code)}
              className="px-2.5 py-1 rounded-full bg-cream-50 hover:bg-cream-100 border border-cream-300 text-[11px] font-semibold text-stone-700 inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-2.5 h-2.5 text-[#174B3D]" />
              <span>
                {getCountryNameEs(code)} ({code})
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
