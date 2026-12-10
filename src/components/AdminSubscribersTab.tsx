"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Mail,
  Globe,
  Search,
  Download,
  Copy,
  Check,
  RefreshCw,
  Send,
  Loader2,
  Users,
  MapPin,
  X,
} from "lucide-react";
import type { NewsletterSubscriberRecord } from "@/lib/db-service";
import {
  WAITLIST_SOURCE_PREFIX,
  getCountryNameEs,
  isCountryAllowed,
  parseCountryFromWaitlistSource,
} from "@/lib/geo-access";
import { PaginationBar } from "@/components/ui/PaginationBar";

interface AdminSubscribersTabProps {
  subscribers: NewsletterSubscriberRecord[];
  onRefresh: () => void;
  isRefreshing?: boolean;
  showToast: (type: "success" | "error", text: string) => void;
}

type SegmentFilter = "all" | "newsletter" | "waitlist";

function isWaitlistSubscriber(sub: NewsletterSubscriberRecord): boolean {
  return String(sub.source || "").startsWith(WAITLIST_SOURCE_PREFIX);
}

function getSubscriberCountryCode(sub: NewsletterSubscriberRecord): string | null {
  if (!isWaitlistSubscriber(sub)) return null;
  return parseCountryFromWaitlistSource(sub.source) || "INTL";
}

function formatSourceLabel(sub: NewsletterSubscriberRecord): string {
  if (isWaitlistSubscriber(sub)) {
    const code = getSubscriberCountryCode(sub);
    if (!code || code === "INTL") return "Lista de Espera Internacional";
    return `Lista de Espera · ${getCountryNameEs(code)} (${code})`;
  }
  const src = String(sub.source || "footer").toLowerCase();
  if (src === "footer") return "Newsletter Footer";
  if (src === "checkout") return "Checkout";
  if (src === "popup") return "Popup";
  return `Newsletter (${sub.source})`;
}

function formatPeruDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString("es-PE", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "America/Lima",
  });
}

function escapeCsvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function AdminSubscribersTab({
  subscribers,
  onRefresh,
  isRefreshing = false,
  showToast,
}: AdminSubscribersTabProps) {
  const [segment, setSegment] = useState<SegmentFilter>("all");
  const [selectedCountry, setSelectedCountry] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 15;
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copiedAll, setCopiedAll] = useState(false);
  const [notifyingCountry, setNotifyingCountry] = useState<string | null>(null);
  const [confirmLaunchCountry, setConfirmLaunchCountry] = useState<{
    code: string;
    name: string;
    count: number;
  } | null>(null);

  const stats = useMemo(() => {
    let activeTotal = 0;
    let newsletterCount = 0;
    let waitlistCount = 0;
    const countryMap: Record<string, number> = {};

    for (const sub of subscribers) {
      if (sub.is_active) activeTotal++;
      if (isWaitlistSubscriber(sub)) {
        waitlistCount++;
        const code = getSubscriberCountryCode(sub) || "INTL";
        countryMap[code] = (countryMap[code] || 0) + 1;
      } else {
        newsletterCount++;
      }
    }

    const countries = Object.entries(countryMap)
      .map(([code, count]) => ({
        code,
        name: code === "INTL" ? "Internacional (sin país)" : getCountryNameEs(code),
        count,
        isActive: code !== "INTL" && isCountryAllowed(code),
      }))
      .sort((a, b) => b.count - a.count);

    return {
      total: subscribers.length,
      activeTotal,
      newsletterCount,
      waitlistCount,
      countries,
    };
  }, [subscribers]);

  const filteredSubscribers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return subscribers.filter((sub) => {
      const waitlist = isWaitlistSubscriber(sub);
      if (segment === "newsletter" && waitlist) return false;
      if (segment === "waitlist" && !waitlist) return false;

      if (selectedCountry !== "all") {
        const code = getSubscriberCountryCode(sub);
        if (code !== selectedCountry) return false;
      }

      if (q) {
        const countryCode = getSubscriberCountryCode(sub) || "";
        const countryName =
          countryCode && countryCode !== "INTL"
            ? getCountryNameEs(countryCode).toLowerCase()
            : "";
        const sourceLabel = formatSourceLabel(sub).toLowerCase();
        const matches =
          sub.email.toLowerCase().includes(q) ||
          countryCode.toLowerCase().includes(q) ||
          countryName.includes(q) ||
          sourceLabel.includes(q);
        if (!matches) return false;
      }

      return true;
    });
  }, [subscribers, segment, selectedCountry, searchQuery]);

  useEffect(() => {
    setPage(1);
  }, [segment, selectedCountry, searchQuery]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredSubscribers.length / PAGE_SIZE),
  );
  const paginatedSubscribers = useMemo(() => {
    const safePage = Math.min(page, totalPages);
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredSubscribers.slice(start, start + PAGE_SIZE);
  }, [filteredSubscribers, page, totalPages]);

  const handleCopySingle = (id: string, email: string) => {
    navigator.clipboard?.writeText(email);
    setCopiedId(id);
    setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1600);
  };

  const handleCopyFilteredEmails = () => {
    if (filteredSubscribers.length === 0) return;
    const list = filteredSubscribers.map((s) => s.email).join(", ");
    navigator.clipboard?.writeText(list);
    setCopiedAll(true);
    setTimeout(() => setCopiedAll(false), 2000);
    showToast(
      "success",
      `${filteredSubscribers.length} correo${filteredSubscribers.length === 1 ? "" : "s"} copiado${filteredSubscribers.length === 1 ? "" : "s"} al portapapeles.`,
    );
  };

  const handleExportCsv = () => {
    if (filteredSubscribers.length === 0) return;
    const headers = ["Email", "Tipo", "Origen", "Pais", "Estado", "Fecha Registro (Peru)"];
    const rows = filteredSubscribers.map((sub) => {
      const waitlist = isWaitlistSubscriber(sub);
      const code = getSubscriberCountryCode(sub);
      const country = waitlist
        ? code && code !== "INTL"
          ? `${getCountryNameEs(code)} (${code})`
          : "Internacional"
        : "Perú (PE)";
      return [
        escapeCsvCell(sub.email),
        escapeCsvCell(waitlist ? "Lista de Espera Internacional" : "Newsletter"),
        escapeCsvCell(sub.source || "footer"),
        escapeCsvCell(country),
        escapeCsvCell(sub.is_active ? "Activo" : "Inactivo"),
        escapeCsvCell(formatPeruDateTime(sub.created_at)),
      ].join(",");
    });

    const csv = "\uFEFF" + [headers.map(escapeCsvCell).join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const today = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `apolena-suscriptores-${today}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(
      "success",
      `CSV exportado con ${filteredSubscribers.length} registros.`,
    );
  };

  const handleNotifyCountryLaunch = async (countryCode: string) => {
    setNotifyingCountry(countryCode);
    try {
      const res = await fetch("/api/admin/country-launch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ countryCode }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast("error", data.error || "No se pudo enviar la notificación.");
        return;
      }
      showToast(
        "success",
        data.message || `Notificaciones enviadas para ${countryCode}.`,
      );
      setConfirmLaunchCountry(null);
    } catch {
      showToast("error", "Error de conexión al notificar lanzamiento.");
    } finally {
      setNotifyingCountry(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-cream-200 rounded-2xl p-4 sm:p-5 shadow-soft">
          <div className="flex items-center justify-between text-stone-500 text-xs font-semibold">
            <span>Total Suscriptores</span>
            <Users className="w-4 h-4 text-[#1A3C34]" />
          </div>
          <p className="font-serif text-3xl font-bold text-stone-900 mt-1.5">
            {stats.total}
          </p>
          <p className="text-[11px] text-stone-500 mt-0.5">
            {stats.activeTotal} activos
          </p>
        </div>

        <div className="bg-white border border-cream-200 rounded-2xl p-4 sm:p-5 shadow-soft">
          <div className="flex items-center justify-between text-stone-500 text-xs font-semibold">
            <span>Newsletter Footer</span>
            <Mail className="w-4 h-4 text-[#1A3C34]" />
          </div>
          <p className="font-serif text-3xl font-bold text-[#1A3C34] mt-1.5">
            {stats.newsletterCount}
          </p>
          <p className="text-[11px] text-stone-500 mt-0.5">
            Captados en web (Perú)
          </p>
        </div>

        <div className="bg-white border border-amber-200/80 rounded-2xl p-4 sm:p-5 shadow-soft">
          <div className="flex items-center justify-between text-amber-800 text-xs font-semibold">
            <span>Lista de Espera Intl.</span>
            <Globe className="w-4 h-4 text-amber-600" />
          </div>
          <p className="font-serif text-3xl font-bold text-amber-900 mt-1.5">
            {stats.waitlistCount}
          </p>
          <p className="text-[11px] text-stone-500 mt-0.5">
            Desde pantalla fuera de Perú
          </p>
        </div>

        <div className="bg-white border border-cream-200 rounded-2xl p-4 sm:p-5 shadow-soft">
          <div className="flex items-center justify-between text-stone-500 text-xs font-semibold">
            <span>Países Solicitados</span>
            <MapPin className="w-4 h-4 text-terracotta-500" />
          </div>
          <p className="font-serif text-3xl font-bold text-stone-900 mt-1.5">
            {stats.countries.length}
          </p>
          <p className="text-[11px] text-stone-500 mt-0.5">
            Demanda internacional registrada
          </p>
        </div>
      </div>

      {/* Demanda Internacional por País */}
      {stats.countries.length > 0 && (
        <div className="bg-white border border-cream-200 rounded-3xl p-5 sm:p-6 shadow-soft space-y-3.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-widest text-terracotta-600">
                Expansión Internacional
              </p>
              <h3 className="font-serif text-lg font-bold text-stone-900">
                Interesados por País (Lista de Espera)
              </h3>
            </div>
            <p className="text-[11px] text-stone-500">
              Haz clic en un país para filtrar sus correos. Cuando habilites un país en{" "}
              <code className="px-1.5 py-0.5 rounded bg-cream-100 text-stone-700 font-mono text-[10px]">
                NEXT_PUBLIC_ACTIVE_COUNTRIES
              </code>
              , podrás notificarles en 1 clic.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {stats.countries.map((c) => {
              const isSelected = selectedCountry === c.code;
              return (
                <div
                  key={c.code}
                  className={`inline-flex items-center gap-2 pl-3 pr-2 py-1.5 rounded-2xl border text-xs transition-all ${
                    isSelected
                      ? "bg-[#1A3C34] text-white border-[#1A3C34] shadow-xs"
                      : "bg-cream-50 hover:bg-cream-100 text-stone-800 border-cream-200"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      if (isSelected) {
                        setSelectedCountry("all");
                      } else {
                        setSegment("waitlist");
                        setSelectedCountry(c.code);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 font-semibold cursor-pointer"
                  >
                    <span className="font-mono text-[10px] opacity-75">
                      {c.code}
                    </span>
                    <span>{c.name}</span>
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                        isSelected
                          ? "bg-white/20 text-white"
                          : "bg-white text-stone-700 border border-cream-200"
                      }`}
                    >
                      {c.count}
                    </span>
                  </button>

                  {c.isActive && (
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmLaunchCountry({
                          code: c.code,
                          name: c.name,
                          count: c.count,
                        })
                      }
                      disabled={notifyingCountry === c.code}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold cursor-pointer disabled:opacity-50"
                      title={`Notificar por correo a los ${c.count} interesados de ${c.name}`}
                    >
                      {notifyingCountry === c.code ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Send className="w-3 h-3" />
                      )}
                      <span>Notificar</span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Filtros y Acciones */}
      <div className="bg-white border border-cream-200 rounded-3xl p-4 sm:p-5 shadow-soft space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Buscador */}
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar por correo, país o canal..."
              className="w-full pl-10 pr-9 py-2.5 rounded-2xl bg-cream-50 border border-cream-200 text-xs text-stone-900 placeholder:text-stone-400 focus:border-[#1A3C34] focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Limpiar búsqueda"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Segmentos */}
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: "all", label: `Todos (${stats.total})` },
                { id: "newsletter", label: `Newsletter (${stats.newsletterCount})` },
                { id: "waitlist", label: `Lista de Espera (${stats.waitlistCount})` },
              ] as { id: SegmentFilter; label: string }[]
            ).map((tab) => {
              const active = segment === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setSegment(tab.id);
                    if (tab.id !== "waitlist") setSelectedCountry("all");
                  }}
                  className={`px-3.5 py-2 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? "bg-[#1A3C34] text-white"
                      : "bg-cream-50 hover:bg-cream-100 text-stone-700 border border-cream-200"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Barra secundaria: filtro país activo + acciones de exportación */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-cream-100 text-xs">
          <div className="flex flex-wrap items-center gap-2 text-stone-500">
            <span>
              Mostrando <strong className="text-stone-900">{filteredSubscribers.length}</strong> de{" "}
              {stats.total} registros
            </span>
            {selectedCountry !== "all" && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-900 text-[11px] font-semibold">
                <span>
                  País:{" "}
                  {selectedCountry === "INTL"
                    ? "Internacional"
                    : `${getCountryNameEs(selectedCountry)} (${selectedCountry})`}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedCountry("all")}
                  aria-label="Quitar filtro de país"
                  className="hover:text-amber-700 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopyFilteredEmails}
              disabled={filteredSubscribers.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-cream-50 hover:bg-cream-100 border border-cream-200 text-stone-700 font-semibold disabled:opacity-40 cursor-pointer"
            >
              {copiedAll ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Copiados</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-[#1A3C34]" />
                  <span>Copiar correos</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filteredSubscribers.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#1A3C34] hover:bg-[#132E28] text-white font-semibold disabled:opacity-40 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[#e2c287]" />
              <span>Exportar CSV</span>
            </button>

            <button
              type="button"
              onClick={onRefresh}
              disabled={isRefreshing}
              className="p-2 rounded-full bg-cream-50 hover:bg-cream-100 border border-cream-200 text-stone-600 cursor-pointer disabled:opacity-50"
              title="Actualizar lista"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? "animate-spin" : ""}`} />
            </button>
          </div>
        </div>
      </div>

      {/* Tabla de Suscriptores */}
      <div className="bg-white border border-cream-200 rounded-3xl shadow-soft overflow-hidden">
        {filteredSubscribers.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <Mail className="w-8 h-8 text-stone-300 mx-auto" />
            <p className="text-sm font-semibold text-stone-700">
              No se encontraron suscriptores con estos filtros.
            </p>
            <p className="text-xs text-stone-500">
              Los correos captados en el footer y en la pantalla de países fuera de Perú aparecerán aquí automáticamente.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-cream-50 border-b border-cream-200 text-[10px] uppercase tracking-wider text-stone-500">
                <tr>
                  <th className="py-3 px-4 font-bold">Correo Electrónico</th>
                  <th className="py-3 px-4 font-bold">Canal / Origen</th>
                  <th className="py-3 px-4 font-bold">Estado</th>
                  <th className="py-3 px-4 font-bold">Fecha Registro (Perú)</th>
                  <th className="py-3 px-4 font-bold text-right">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-cream-100">
                {paginatedSubscribers.map((sub) => {
                  const waitlist = isWaitlistSubscriber(sub);
                  return (
                    <tr
                      key={sub.id}
                      className="hover:bg-cream-50/60 transition-colors"
                    >
                      <td className="py-3 px-4 font-mono font-semibold text-stone-900">
                        {sub.email}
                      </td>
                      <td className="py-3 px-4">
                        {waitlist ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-900 text-[11px] font-semibold whitespace-nowrap">
                            <Globe className="w-3 h-3 text-amber-600 shrink-0" />
                            <span>{formatSourceLabel(sub)}</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-900 text-[11px] font-semibold whitespace-nowrap">
                            <Mail className="w-3 h-3 text-emerald-700 shrink-0" />
                            <span>{formatSourceLabel(sub)}</span>
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            sub.is_active
                              ? "bg-sage-100 text-sage-800"
                              : "bg-stone-100 text-stone-500"
                          }`}
                        >
                          {sub.is_active ? "Activo" : "Inactivo"}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-stone-600 whitespace-nowrap">
                        {formatPeruDateTime(sub.created_at)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => handleCopySingle(sub.id, sub.email)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-cream-50 hover:bg-cream-100 border border-cream-200 text-stone-700 text-[11px] font-semibold cursor-pointer"
                        >
                          {copiedId === sub.id ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-600" />
                              <span>Copiado</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3 text-stone-500" />
                              <span>Copiar</span>
                            </>
                          )}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {totalPages > 1 && (
              <div className="px-4 pb-4">
                <PaginationBar
                  page={Math.min(page, totalPages)}
                  totalPages={totalPages}
                  totalItems={filteredSubscribers.length}
                  pageSize={PAGE_SIZE}
                  onPageChange={setPage}
                  itemLabel="suscriptores"
                />
              </div>
            )}
          </div>
        )}
      </div>

      {/* Modal de confirmación para notificar lanzamiento de país */}
      {confirmLaunchCountry && (
        <div
          className="fixed inset-0 z-50 bg-stone-900/50 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => setConfirmLaunchCountry(null)}
        >
          <div
            className="bg-white border border-cream-200 rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-1">
              <p className="text-[10px] font-bold uppercase tracking-widest text-emerald-700">
                Notificación de Lanzamiento
              </p>
              <h3 className="font-serif text-xl font-bold text-stone-900">
                Avisar a interesados de {confirmLaunchCountry.name}
              </h3>
              <p className="text-xs text-stone-600 leading-relaxed">
                Se enviará un correo de lanzamiento a{" "}
                <strong>
                  {confirmLaunchCountry.count} persona
                  {confirmLaunchCountry.count === 1 ? "" : "s"}
                </strong>{" "}
                registrada{confirmLaunchCountry.count === 1 ? "" : "s"} en la lista de espera de{" "}
                <strong>{confirmLaunchCountry.name} ({confirmLaunchCountry.code})</strong>.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmLaunchCountry(null)}
                disabled={notifyingCountry === confirmLaunchCountry.code}
                className="px-4 py-2 rounded-full bg-cream-100 hover:bg-cream-200 text-stone-700 text-xs font-semibold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => void handleNotifyCountryLaunch(confirmLaunchCountry.code)}
                disabled={notifyingCountry === confirmLaunchCountry.code}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#1A3C34] hover:bg-[#132E28] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {notifyingCountry === confirmLaunchCountry.code ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5 text-[#e2c287]" />
                )}
                <span>Enviar aviso ahora</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
