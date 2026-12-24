"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Loader2,
  MessageCircle,
  RefreshCw,
  ShieldAlert,
} from "lucide-react";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { formatMoney } from "@/lib/payments/currencies";
import { getPaymentMethodDisplayLabel } from "@/lib/payments/display";
import { getPaymentFailureGuidance } from "@/lib/payments/failure-guidance";

const CHECKOUT_FAILED_STORAGE_KEY = "apolena_checkout_failed";

interface StoredCheckoutFailure {
  provider?: string;
  code?: string | null;
  reason?: string;
  amount?: number;
  currency?: string;
  timestamp?: string;
}

function CheckoutFailedContent() {
  const searchParams = useSearchParams();
  const [failure, setFailure] = useState<StoredCheckoutFailure | null>(null);
  const [supportWhatsapp, setSupportWhatsapp] = useState<string>("51993920853");

  useEffect(() => {
    let parsed: StoredCheckoutFailure | null = null;
    try {
      const raw = sessionStorage.getItem(CHECKOUT_FAILED_STORAGE_KEY);
      if (raw) {
        parsed = JSON.parse(raw) as StoredCheckoutFailure;
      }
    } catch {}

    const queryProvider = searchParams.get("provider")?.trim();
    const queryCode =
      searchParams.get("declineCode")?.trim() || searchParams.get("code")?.trim();
    const queryReason = searchParams.get("reason")?.trim();

    setFailure({
      provider: parsed?.provider || queryProvider || "culqi",
      code: parsed?.code || queryCode || null,
      reason:
        parsed?.reason ||
        queryReason ||
        "Tu banco no autorizó el cobro. Verifica tus datos o intenta con otra tarjeta o Yape.",
      amount: typeof parsed?.amount === "number" ? parsed.amount : undefined,
      currency: parsed?.currency || "PEN",
      timestamp: parsed?.timestamp,
    });

    fetch("/api/settings")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.supportWhatsapp) {
          const digits = String(data.supportWhatsapp).replace(/\D/g, "");
          if (digits) {
            setSupportWhatsapp(digits.startsWith("51") ? digits : `51${digits}`);
          }
        }
      })
      .catch(() => {});
  }, [searchParams]);

  const providerLabel = getPaymentMethodDisplayLabel(failure?.provider);
  const reasonText =
    failure?.reason ||
    "Tu banco no autorizó la transacción. Verifica tus datos o intenta con otro medio de pago.";
  const suggestion = getPaymentFailureGuidance(failure?.code);

  const whatsappText = encodeURIComponent(
    `Hola Apolena, intenté pagar mi cuadro vía ${providerLabel}${
      typeof failure?.amount === "number"
        ? ` (${formatMoney(failure.amount, failure.currency)})`
        : ""
    } y apareció este mensaje: "${reasonText}"${
      failure?.code ? ` [Ref: ${failure.code}]` : ""
    }. ¿Me pueden ayudar a completar mi compra?`,
  );

  return (
    <div className="max-w-lg mx-auto bg-white border border-cream-200 rounded-3xl p-5 sm:p-8 shadow-card space-y-5 animate-in fade-in duration-300">
      <div className="text-center space-y-2.5">
        <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center mx-auto">
          <AlertTriangle className="w-6 h-6 sm:w-7 sm:h-7" />
        </div>
        <span className="inline-flex items-center px-3 py-1 rounded-full bg-rose-50 text-rose-700 border border-rose-200 text-[11px] font-semibold">
          No se realizó ningún cobro
        </span>
        <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-stone-900 leading-tight">
          No pudimos procesar tu pago
        </h1>
        <p className="text-xs sm:text-sm text-stone-600">
          Tu carrito y datos de entrega siguen guardados.
        </p>
      </div>

      {/* Motivo real reportado por el banco/pasarela */}
      <div className="p-4 rounded-2xl bg-rose-50/70 border border-rose-200 space-y-2 text-xs">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 font-bold text-rose-900 uppercase tracking-wider text-[11px]">
            <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />
            <span>Motivo</span>
          </span>
          {typeof failure?.amount === "number" && (
            <span className="font-bold text-stone-900">
              {formatMoney(failure.amount, failure.currency)}
            </span>
          )}
        </div>
        <p className="text-xs sm:text-sm font-medium text-stone-900 leading-relaxed">
          {reasonText}
        </p>
      </div>

      {/* CTAs principales visibles sin scroll en mobile */}
      <div className="flex flex-col sm:flex-row items-center gap-2.5">
        <Link
          href="/checkout?retry=1"
          className="w-full sm:flex-1 px-6 py-3.5 rounded-full bg-[#174B3D] hover:bg-[#123B30] text-white text-sm font-bold flex items-center justify-center gap-2 shadow-soft transition-all"
        >
          <RefreshCw className="w-4 h-4 text-[#f0d59c]" />
          <span>Reintentar pago ahora</span>
        </Link>

        <a
          href={`https://wa.me/${supportWhatsapp}?text=${whatsappText}`}
          target="_blank"
          rel="noopener noreferrer"
          className="w-full sm:w-auto px-5 py-3.5 rounded-full bg-white hover:bg-cream-100 border border-cream-300 text-stone-800 text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-all"
        >
          <MessageCircle className="w-4 h-4 text-emerald-700" />
          <span>Ayuda por WhatsApp</span>
        </a>
      </div>

      {/* Recomendación contextual breve según el motivo */}
      <div className="p-4 rounded-2xl bg-cream-50 border border-cream-200 space-y-1.5 text-xs text-stone-700">
        <p className="font-semibold text-stone-900">{suggestion.title}</p>
        <ul className="space-y-1 list-disc pl-4 text-stone-600 leading-relaxed">
          {suggestion.tips.map((tip) => (
            <li key={tip}>{tip}</li>
          ))}
        </ul>
      </div>

      <div className="text-center">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-500 hover:text-stone-900"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Volver a la tienda</span>
        </Link>
      </div>
    </div>
  );
}

export default function CheckoutFailedPage() {
  return (
    <div className="min-h-screen flex flex-col bg-cream-50 text-stone-900">
      <Header />
      <main className="flex-1 max-w-6xl mx-auto px-4 sm:px-8 py-6 sm:py-10 w-full">
        <Suspense
          fallback={
            <div className="min-h-[50vh] flex items-center justify-center text-xs text-stone-500">
              <Loader2 className="w-4 h-4 animate-spin mr-2 text-[#174B3D]" />
              <span>Cargando detalle del intento...</span>
            </div>
          }
        >
          <CheckoutFailedContent />
        </Suspense>
      </main>
      <Footer />
    </div>
  );
}
