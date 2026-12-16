"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  CreditCard,
  Loader2,
  MessageCircle,
  RefreshCw,
  ShieldAlert,
} from "lucide-react";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { formatMoney } from "@/lib/payments/currencies";
import { getPaymentMethodDisplayLabel } from "@/lib/payments/registry";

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
    const queryCode = searchParams.get("code")?.trim();
    const queryReason = searchParams.get("reason")?.trim();

    setFailure({
      provider: queryProvider || parsed?.provider || "culqi",
      code: queryCode || parsed?.code || null,
      reason:
        queryReason ||
        parsed?.reason ||
        "No pudimos completar el cobro con tu banco o medio de pago seleccionado.",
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
    "El banco emisor no autorizó la transacción. Verifica tus datos o intenta con otro medio de pago.";
  const whatsappText = encodeURIComponent(
    `Hola Apolena, intenté pagar mi cuadro vía ${providerLabel}${
      typeof failure?.amount === "number"
        ? ` (${formatMoney(failure.amount, failure.currency)})`
        : ""
    } y apareció este mensaje: "${reasonText}"${
      failure?.code ? ` [Código: ${failure.code}]` : ""
    }. ¿Me pueden ayudar a completar mi compra?`,
  );

  return (
    <div className="max-w-2xl mx-auto bg-white border border-cream-200 rounded-3xl p-7 sm:p-10 shadow-card space-y-6 animate-in fade-in duration-300">
      <div className="text-center space-y-3">
        <div className="w-16 h-16 rounded-full bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center mx-auto">
          <AlertTriangle className="w-8 h-8" />
        </div>
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-50 text-rose-700 border border-rose-200 text-xs font-semibold">
          Pago no completado · No se realizó ningún cargo confirmado
        </span>
        <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-stone-900">
          No pudimos procesar tu pago
        </h1>
        <p className="text-xs sm:text-sm text-stone-600 max-w-lg mx-auto">
          Tu carrito y todos tus datos de entrega siguen guardados para que
          puedas reintentar de inmediato con la misma u otra tarjeta.
        </p>
      </div>

      {/* Detalle exacto devuelto por el proveedor */}
      <div className="p-5 rounded-2xl bg-rose-50/70 border border-rose-200 space-y-2.5 text-xs">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <span className="inline-flex items-center gap-1.5 font-bold text-rose-900 uppercase tracking-wider text-[11px]">
            <ShieldAlert className="w-4 h-4 text-rose-600" />
            <span>Detalle reportado por {providerLabel}</span>
          </span>
          {failure?.code && (
            <span className="px-2 py-0.5 rounded-full bg-white border border-rose-200 font-mono text-[10px] font-bold text-rose-800">
              Código: {failure.code}
            </span>
          )}
        </div>
        <p className="text-sm font-semibold text-stone-900 leading-relaxed">
          {reasonText}
        </p>
        {typeof failure?.amount === "number" && (
          <p className="text-[11px] text-stone-600">
            Monto del intento:{" "}
            <strong className="text-stone-900">
              {formatMoney(failure.amount, failure.currency)}
            </strong>
          </p>
        )}
      </div>

      {/* Recomendaciones útiles */}
      <div className="p-5 rounded-2xl bg-cream-50 border border-cream-200 space-y-2.5 text-xs text-stone-700">
        <p className="font-bold text-stone-900 flex items-center gap-1.5">
          <CreditCard className="w-4 h-4 text-[#174B3D]" />
          <span>¿Qué puedes revisar antes de reintentar?</span>
        </p>
        <ul className="space-y-1.5 list-disc pl-5 text-stone-600 leading-relaxed">
          <li>
            Verifica en la app de tu banco que las{" "}
            <strong>compras por internet</strong> estén activadas y dentro de
            tu límite diario.
          </li>
          <li>
            Confirma el código de seguridad (CVV), fecha de vencimiento y saldo
            disponible.
          </li>
          <li>
            Si tu banco abre la ventana de validación{" "}
            <strong>3D Secure / clave SMS</strong>, complétala sin cerrarla
            antes de tiempo.
          </li>
          <li>
            También puedes elegir pago instantáneo con <strong>Yape</strong>{" "}
            dentro de la misma pasarela o probar con otra tarjeta.
          </li>
        </ul>
      </div>

      <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
        <Link
          href="/checkout?retry=1"
          className="w-full sm:w-auto px-7 py-3.5 rounded-full bg-[#174B3D] hover:bg-[#123B30] text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-soft transition-all"
        >
          <RefreshCw className="w-4 h-4 text-[#f0d59c]" />
          <span>Reintentar pago ahora</span>
        </Link>

        <a
          href={`https://wa.me/${supportWhatsapp}?text=${whatsappText}`}
          target="_blank"
          rel="noopener noreferrer"
          className="w-full sm:w-auto px-6 py-3.5 rounded-full bg-white hover:bg-cream-100 border border-cream-300 text-stone-800 text-xs font-semibold flex items-center justify-center gap-2 transition-all"
        >
          <MessageCircle className="w-4 h-4 text-emerald-700" />
          <span>Ayuda por WhatsApp</span>
        </a>
      </div>

      <div className="text-center pt-1">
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
      <main className="flex-1 max-w-6xl mx-auto px-4 sm:px-8 py-10 w-full">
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
