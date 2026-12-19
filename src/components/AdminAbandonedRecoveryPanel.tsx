"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Check,
  Clock,
  Copy,
  Loader2,
  MailCheck,
  RefreshCw,
  Send,
  Tag,
} from "lucide-react";
import { ConfirmModal } from "@/components/ConfirmModal";

interface AbandonedCandidatePreview {
  jobId: string;
  recipientEmail: string;
  recipientName: string;
  petName: string;
  themeName: string;
  previewImageUrl: string | null;
  resumeUrl: string;
  createdAt: string;
  hoursAgo: number;
}

interface AbandonedDryRunResponse {
  success: boolean;
  configured: boolean;
  resendConfigured: boolean;
  minAgeHours: number;
  maxAgeHours: number;
  cooldownHours: number;
  scannedJobs: number;
  eligibleCount: number;
  dispatchedCount?: number;
  sentCount?: number;
  queuedCount?: number;
  failedCount?: number;
  skippedAlreadyOrdered: number;
  skippedAlreadyNotifiedJob: number;
  skippedCooldown: number;
  funnelMetrics?: {
    anonymousCompletedLast7d: number;
    anonymousCompletedLast30d: number;
    registeredCompletedLast7d: number;
  };
  promo: {
    badge: string | null;
    startingPricePen: number | null;
    originalPricePen: number | null;
    endsLabel: string | null;
  };
  candidates: AbandonedCandidatePreview[];
  errors?: string[];
}

export interface AdminAbandonedRecoveryPanelProps {
  onDispatched?: () => void | Promise<void>;
}

export function AdminAbandonedRecoveryPanel({
  onDispatched,
}: AdminAbandonedRecoveryPanelProps) {
  const [statusData, setStatusData] = useState<AbandonedDryRunResponse | null>(
    null,
  );
  const [isLoading, setIsLoading] = useState(true);
  const [isDispatching, setIsDispatching] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [copiedJobId, setCopiedJobId] = useState<string | null>(null);

  const handleCopyResumeUrl = (jobId: string, resumeUrl: string) => {
    try {
      navigator.clipboard.writeText(resumeUrl);
      setCopiedJobId(jobId);
      setTimeout(() => {
        setCopiedJobId((prev) => (prev === jobId ? null : prev));
      }, 2000);
    } catch {}
  };
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const loadPreview = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await fetch("/api/cron/abandoned-portraits?dryRun=1", {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          data?.error || "No se pudo consultar la cola de recuperación.",
        );
      }
      setStatusData(data);
    } catch (err: any) {
      setFeedback({
        type: "error",
        text: err?.message || "Error al revisar retratos abandonados.",
      });
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPreview();
  }, [loadPreview]);

  const handleDispatchNow = async () => {
    setIsDispatching(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/cron/abandoned-portraits", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dryRun: false }),
      });
      const data: AbandonedDryRunResponse = await res.json();
      if (!res.ok) {
        throw new Error(
          (data as any)?.error || "No se pudo ejecutar el envío de recuperación.",
        );
      }

      const sent = data.sentCount ?? 0;
      const queued = data.queuedCount ?? 0;
      const failed = data.failedCount ?? 0;

      if ((data.eligibleCount ?? 0) === 0) {
        setFeedback({
          type: "success",
          text: "No hubo nuevos retratos abandonados elegibles para notificar.",
        });
      } else {
        setFeedback({
          type: failed > 0 && sent === 0 ? "error" : "success",
          text: `Proceso completado: ${sent} enviados, ${queued} encolados, ${failed} con error.`,
        });
      }

      setConfirmOpen(false);
      await loadPreview();
      if (onDispatched) {
        await onDispatched();
      }
    } catch (err: any) {
      setFeedback({
        type: "error",
        text: err?.message || "Error al despachar recordatorios.",
      });
      setConfirmOpen(false);
    } finally {
      setIsDispatching(false);
    }
  };

  const eligibleCount = statusData?.eligibleCount ?? 0;
  const candidates = statusData?.candidates ?? [];

  return (
    <div className="bg-white border border-cream-200 rounded-3xl p-6 sm:p-8 shadow-soft space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-cream-200">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="font-serif text-xl sm:text-2xl font-semibold text-stone-900">
              Recuperación Automática de Retratos Abandonados
            </h2>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
              <Clock className="w-3.5 h-3.5" />
              <span>Cron diario · 6:00 p. m. Perú</span>
            </span>
          </div>
          <p className="text-xs text-stone-500 leading-relaxed">
            Envía automáticamente un correo con su vista previa protegida y
            enlace directo para retomar donde lo dejó a clientes registrados y
            visitantes con correo capturado (Estilos Personalizados y
            Fotolienzo, excluye cuentas admin) entre{" "}
            {statusData?.minAgeHours ?? 2} h y{" "}
            {Math.round((statusData?.maxAgeHours ?? 168) / 24)} días sin orden.
            Anti-spam: máximo 1 envío cada{" "}
            {statusData?.cooldownHours ?? 72} h por correo.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={isLoading || isDispatching}
            onClick={() => loadPreview()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-cream-50 hover:bg-cream-100 border border-cream-200 text-stone-700 text-xs font-semibold transition-all cursor-pointer disabled:opacity-60"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${isLoading ? "animate-spin" : ""}`}
            />
            <span>Actualizar</span>
          </button>
          <button
            type="button"
            disabled={isLoading || isDispatching || eligibleCount === 0}
            onClick={() => setConfirmOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#174B3D] hover:bg-[#123b30] text-white text-xs font-semibold shadow-soft transition-all cursor-pointer disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" />
            <span>
              Enviar recordatorios ({isLoading ? "..." : eligibleCount})
            </span>
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`px-4 py-3 rounded-2xl border text-xs font-medium flex items-center justify-between gap-2 ${
            feedback.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-900"
              : "bg-rose-50 border-rose-200 text-rose-900"
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-[11px] font-bold underline cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-2xl bg-[#FAF8F5] border border-cream-200 p-3.5">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-stone-500">
            Elegibles ahora
          </p>
          <p className="text-2xl font-serif font-bold text-[#174B3D] mt-1">
            {isLoading ? "..." : eligibleCount}
          </p>
        </div>
        <div className="rounded-2xl bg-[#FAF8F5] border border-cream-200 p-3.5">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-stone-500">
            Ya compraron
          </p>
          <p className="text-2xl font-serif font-bold text-stone-800 mt-1">
            {isLoading ? "..." : statusData?.skippedAlreadyOrdered ?? 0}
          </p>
        </div>
        <div className="rounded-2xl bg-[#FAF8F5] border border-cream-200 p-3.5">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-stone-500">
            En pausa / ya avisados
          </p>
          <p className="text-2xl font-serif font-bold text-stone-800 mt-1">
            {isLoading
              ? "..."
              : (statusData?.skippedAlreadyNotifiedJob ?? 0) +
                (statusData?.skippedCooldown ?? 0)}
          </p>
        </div>
        <div className="rounded-2xl bg-[#FAF8F5] border border-cream-200 p-3.5">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-stone-500">
            Promo incluida
          </p>
          {statusData?.promo?.badge ? (
            <div className="mt-1 space-y-0.5">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                <Tag className="w-3 h-3" />
                {statusData.promo.badge}
              </span>
              {statusData.promo.startingPricePen !== null && (
                <p className="text-[11px] text-stone-600">
                  Desde S/ {statusData.promo.startingPricePen.toFixed(0)}
                </p>
              )}
            </div>
          ) : (
            <p className="text-xs text-stone-500 mt-2">Precio regular activo</p>
          )}
        </div>
      </div>

      {/* Visibilidad del embudo completo: retratos de visitantes anónimos vs clientes registrados */}
      {!isLoading && statusData?.funnelMetrics && (
        <div className="rounded-2xl bg-amber-50/60 border border-amber-200/80 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <div className="space-y-0.5">
            <p className="font-semibold text-stone-900">
              Actividad real del Estudio IA (visitantes anónimos vs registrados)
            </p>
            <p className="text-[11px] text-stone-600">
              Los retratos generados sin sesión no reciben correo de recuperación, pero reflejan el interés real de campañas (Meta Ads / orgánico).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <span className="px-2.5 py-1 rounded-full bg-white border border-amber-200 text-stone-800 text-[11px] font-semibold">
              Anónimos 7d:{" "}
              <strong className="text-[#174B3D]">
                {statusData.funnelMetrics.anonymousCompletedLast7d}
              </strong>
            </span>
            <span className="px-2.5 py-1 rounded-full bg-white border border-amber-200 text-stone-800 text-[11px] font-semibold">
              Anónimos 30d:{" "}
              <strong className="text-[#174B3D]">
                {statusData.funnelMetrics.anonymousCompletedLast30d}
              </strong>
            </span>
            <span className="px-2.5 py-1 rounded-full bg-white border border-emerald-200 text-stone-800 text-[11px] font-semibold">
              Clientes registrados 7d:{" "}
              <strong className="text-[#174B3D]">
                {statusData.funnelMetrics.registeredCompletedLast7d}
              </strong>
            </span>
          </div>
        </div>
      )}

      {isLoading ? (
        <div className="flex items-center justify-center py-6 gap-2 text-xs text-stone-500">
          <Loader2 className="w-4 h-4 animate-spin text-[#174B3D]" />
          <span>Analizando retratos abandonados...</span>
        </div>
      ) : candidates.length === 0 ? (
        <div className="rounded-2xl bg-[#FAF8F5] border border-cream-200 p-5 flex items-center gap-3 text-xs text-stone-600">
          <MailCheck className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>
            Todos los retratos completados recientes ya fueron notificados,
            convertidos en orden o aún están dentro del margen inicial de{" "}
            {statusData?.minAgeHours ?? 2} horas.
          </span>
        </div>
      ) : (
        <div className="space-y-2.5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
            Próximos destinatarios elegibles ({candidates.length})
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {candidates.slice(0, 6).map((cand) => (
              <div
                key={cand.jobId}
                className="flex items-center gap-3 p-3 rounded-2xl bg-[#FAF8F5] border border-cream-200"
              >
                {cand.previewImageUrl ? (
                  <img
                    src={cand.previewImageUrl}
                    alt={cand.themeName}
                    className="w-12 h-14 object-cover rounded-xl border border-cream-200 shrink-0"
                  />
                ) : (
                  <div className="w-12 h-14 rounded-xl bg-cream-100 border border-cream-200 shrink-0" />
                )}
                <div className="min-w-0 flex-1 space-y-0.5 text-xs">
                  <p className="font-semibold text-stone-900 truncate">
                    {cand.petName} · {cand.themeName}
                  </p>
                  <p className="text-stone-600 truncate">
                    {cand.recipientName} ({cand.recipientEmail})
                  </p>
                  <div className="flex items-center gap-3 text-[11px] text-stone-400">
                    <span>Hace {cand.hoursAgo} h</span>
                    <button
                      type="button"
                      onClick={() =>
                        handleCopyResumeUrl(cand.jobId, cand.resumeUrl)
                      }
                      title="Copiar enlace privado del cliente (solo el dueño de la cuenta puede abrirlo)"
                      className="inline-flex items-center gap-1 text-[#174B3D] font-semibold hover:underline cursor-pointer"
                    >
                      {copiedJobId === cand.jobId ? (
                        <>
                          <Check className="w-3 h-3" />
                          <span>Link copiado</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          <span>Copiar link</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <ConfirmModal
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Enviar correos de recuperación"
        description={
          <span>
            Se enviarán <strong>{eligibleCount}</strong> correo(s) con vista
            previa protegida a clientes que generaron un retrato y no
            completaron la compra. El sistema respeta la regla anti-spam de{" "}
            <strong>{statusData?.cooldownHours ?? 72} horas</strong>.
          </span>
        }
        confirmLabel="Sí, enviar recordatorios"
        variant="success"
        isLoading={isDispatching}
        onConfirm={handleDispatchNow}
      />
    </div>
  );
}
