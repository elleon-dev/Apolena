"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Check,
  Clock,
  Copy,
  Loader2,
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
  refreshKey?: number;
}

export function AdminAbandonedRecoveryPanel({
  onDispatched,
  refreshKey = 0,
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
  }, [loadPreview, refreshKey]);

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
    <div className="bg-white border border-[#E8DEC8] rounded-3xl p-5 sm:p-6 shadow-2xs space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-serif text-lg sm:text-xl font-bold text-stone-900">
              Envío Automático de Recordatorios
            </h3>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
              <Clock className="w-3 h-3" />
              <span>Cron diario · 6:00 p. m. Perú</span>
            </span>
            {statusData?.promo?.badge && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                <Tag className="w-3 h-3" />
                <span>
                  {statusData.promo.badge}
                  {statusData.promo.startingPricePen !== null
                    ? ` · Desde S/ ${statusData.promo.startingPricePen.toFixed(0)}`
                    : ""}
                </span>
              </span>
            )}
          </div>
          <p className="text-xs text-stone-500">
            Envía automáticamente a abandonos de{" "}
            <strong className="text-stone-700">
              {statusData?.minAgeHours ?? 2} h a{" "}
              {Math.round((statusData?.maxAgeHours ?? 168) / 24)} días
            </strong>{" "}
            (máx. 1 correo cada {statusData?.cooldownHours ?? 72} h).{" "}
            {!isLoading && eligibleCount === 0 && (
              <span className="text-emerald-700 font-semibold">
                · Al día (0 pendientes en esta ventana).
              </span>
            )}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={isLoading || isDispatching || eligibleCount === 0}
            onClick={() => setConfirmOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#174B3D] hover:bg-[#123b30] text-white text-xs font-bold shadow-xs transition-all cursor-pointer disabled:opacity-50"
          >
            {isLoading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Send className="w-3.5 h-3.5" />
            )}
            <span>
              Enviar lote ahora ({isLoading ? "..." : eligibleCount})
            </span>
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`px-4 py-2.5 rounded-2xl border text-xs font-medium flex items-center justify-between gap-2 ${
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

      {!isLoading && candidates.length > 0 && (
        <div className="pt-3 border-t border-[#EFE7D8] space-y-2.5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
            Listos para el próximo envío automático ({candidates.length})
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {candidates.slice(0, 6).map((cand) => (
              <div
                key={cand.jobId}
                className="flex items-center gap-3 p-2.5 rounded-2xl bg-[#FAF8F5] border border-[#E8DEC8]"
              >
                {cand.previewImageUrl ? (
                  <img
                    src={cand.previewImageUrl}
                    alt={cand.themeName}
                    className="w-11 h-12 object-cover rounded-xl border border-[#E8DEC8] shrink-0"
                  />
                ) : (
                  <div className="w-11 h-12 rounded-xl bg-cream-100 border border-[#E8DEC8] shrink-0" />
                )}
                <div className="min-w-0 flex-1 text-xs">
                  <p className="font-semibold text-stone-900 truncate">
                    {cand.recipientName} · {cand.themeName}
                  </p>
                  <p className="text-[11px] text-stone-500 truncate">
                    {cand.recipientEmail} · Hace {cand.hoursAgo} h
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    handleCopyResumeUrl(cand.jobId, cand.resumeUrl)
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white border border-[#E8DEC8] text-[#174B3D] text-[11px] font-semibold hover:bg-[#FAF5EB] cursor-pointer shrink-0"
                >
                  {copiedJobId === cand.jobId ? (
                    <>
                      <Check className="w-3 h-3" />
                      <span>Copiado</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      <span>Link</span>
                    </>
                  )}
                </button>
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
            previa protegida a clientes que no completaron la compra (regla
            anti-spam: <strong>{statusData?.cooldownHours ?? 72} h</strong>).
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
