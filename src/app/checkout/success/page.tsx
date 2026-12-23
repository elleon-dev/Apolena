"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  CheckCircle2,
  Copy,
  Check,
  MapPin,
  Mail,
  PackageSearch,
  ArrowRight,
  Loader2,
} from "lucide-react";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { trackPurchase } from "@/lib/analytics";
import { parseDeliveryPinFromOrder } from "@/lib/delivery-location";
import { formatMoney } from "@/lib/payments/currencies";
import { getPaymentMethodDisplayLabel } from "@/lib/payments/display";

const CHECKOUT_SUCCESS_STORAGE_KEY = "apolena_checkout_success";

interface StoredPurchaseTrack {
  transactionId: string;
  value: number;
  shipping: number;
  paymentMethod: string;
  itemName: string;
  itemVariant?: string;
  metaEventId?: string | null;
  contentId?: string;
}

interface StoredCheckoutSuccess {
  order: any;
  isGuestOrder?: boolean;
  purchaseTrack?: StoredPurchaseTrack;
  savedAt?: number;
}

function CheckoutSuccessContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryOrderCode = searchParams.get("order")?.trim() || "";

  const [ready, setReady] = useState(false);
  const [order, setOrder] = useState<any | null>(null);
  const [isGuestOrder, setIsGuestOrder] = useState<boolean>(false);
  const [copiedText, setCopiedText] = useState<string | null>(null);

  useEffect(() => {
    let stored: StoredCheckoutSuccess | null = null;
    try {
      const raw = sessionStorage.getItem(CHECKOUT_SUCCESS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as StoredCheckoutSuccess;
        if (parsed?.order) {
          // Usar el payload guardado si coincide con ?order= o si no vino ?order=
          const storedCode = parsed.order.order_code || parsed.order.id || "";
          if (!queryOrderCode || storedCode === queryOrderCode) {
            stored = parsed;
          }
        }
      }
    } catch {
      // Ignorar errores de almacenamiento
    }

    if (stored?.order) {
      setOrder(stored.order);
      setIsGuestOrder(
        typeof stored.isGuestOrder === "boolean"
          ? stored.isGuestOrder
          : !stored.order.buyer_id,
      );
      setReady(true);

      // Disparar evento de conversión Purchase (GA4 + Meta Pixel navegador con mismo event_id de CAPI)
      // Una sola vez por orden usando bandera en sessionStorage (0% duplicidad al recargar)
      const pt = stored.purchaseTrack;
      if (pt?.transactionId) {
        const trackGuardKey = `apolena_purchase_tracked_${pt.transactionId}`;
        let alreadyTracked = false;
        try {
          alreadyTracked = sessionStorage.getItem(trackGuardKey) === "1";
        } catch {}

        if (!alreadyTracked) {
          try {
            sessionStorage.setItem(trackGuardKey, "1");
          } catch {}
          trackPurchase({
            transactionId: pt.transactionId,
            value: pt.value,
            shipping: pt.shipping,
            paymentMethod: pt.paymentMethod,
            itemName: pt.itemName,
            itemVariant: pt.itemVariant,
            metaEventId: pt.metaEventId || null,
            contentId: pt.contentId,
          });
        }
      }
      return;
    }

    if (queryOrderCode) {
      // Recarga o acceso directo con ?order=ORD-... sin sessionStorage
      setOrder(null);
      fetch("/api/auth/me")
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          setIsGuestOrder(!d?.user);
        })
        .catch(() => {
          setIsGuestOrder(true);
        })
        .finally(() => {
          setReady(true);
        });
      return;
    }

    // Acceso directo sin orden ni query param -> redirigir a Tracking
    router.replace("/track");
  }, [queryOrderCode, router]);

  const copyToClipboard = (text: string) => {
    if (!text) return;
    navigator.clipboard.writeText(text).catch(() => {});
    setCopiedText(text);
    setTimeout(() => setCopiedText(null), 2000);
  };

  if (!ready) {
    return (
      <div className="min-h-[50vh] flex items-center justify-center text-xs text-stone-500">
        <Loader2 className="w-4 h-4 animate-spin mr-2 text-[#174B3D]" />
        <span>Cargando confirmación de tu orden...</span>
      </div>
    );
  }

  const displayOrderCode = order?.order_code || queryOrderCode;

  return (
    <div className="max-w-2xl mx-auto bg-white border border-cream-200 rounded-3xl p-8 sm:p-10 shadow-card space-y-6 animate-in fade-in duration-300">
      <div className="text-center space-y-3">
        <div className="w-16 h-16 rounded-full bg-sage-50 border border-sage-200 text-sage-600 flex items-center justify-center mx-auto">
          <CheckCircle2 className="w-8 h-8" />
        </div>
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sage-50 text-sage-700 border border-sage-100 text-xs font-medium">
          {order?.payment_status === "paid_full"
            ? "Orden Generada · Verificada"
            : "Orden Generada · Paso 1: Pendiente"}
        </span>
        <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-stone-900">
          {order?.shipping?.name
            ? `¡Gracias por tu compra, ${order.shipping.name}!`
            : "¡Gracias por tu compra en Apolena!"}
        </h1>
        <p className="text-xs sm:text-sm text-stone-600 max-w-lg mx-auto">
          {order?.shipping?.email ? (
            <>
              Hemos enviado un correo de confirmación a{" "}
              <strong className="text-stone-900">{order.shipping.email}</strong>{" "}
              y notificado a nuestro equipo para preparar tu cuadro personalizado.
            </>
          ) : (
            "Tu pedido fue registrado correctamente. Hemos enviado el resumen a tu correo y nuestro equipo ya está preparando tu cuadro personalizado."
          )}
        </p>
      </div>

      {/* Order ID Card */}
      {displayOrderCode && (
        <div className="p-6 rounded-2xl bg-cream-50 border border-cream-200 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
              Tu Código de Orden (Order ID)
            </p>
            <p className="font-mono text-2xl font-bold text-terracotta-600 mt-1">
              {displayOrderCode}
            </p>
            <p className="text-xs text-stone-500 mt-1">
              Usa este código para rastrear tu pedido en vivo. Al despachar tu
              cuadro, recibirás el Tracking ID definitivo y los datos del courier
              por correo.
            </p>
          </div>
          <button
            type="button"
            onClick={() => copyToClipboard(displayOrderCode)}
            className="px-4 py-2.5 rounded-full bg-white border border-cream-200 hover:border-stone-300 text-xs font-medium text-stone-800 flex items-center gap-2 shadow-soft shrink-0 cursor-pointer"
          >
            {copiedText === displayOrderCode ? (
              <>
                <Check className="w-3.5 h-3.5 text-sage-600" />
                <span>Copiado</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>Copiar Order ID</span>
              </>
            )}
          </button>
        </div>
      )}

      {/* Payment Summary (100%) */}
      {order && typeof order.total_amount === "number" && (() => {
        const primaryTx = order.paymentTransactions?.[0];
        const meta = (primaryTx?.raw_metadata || null) as Record<string, any> | null;
        const txCurrency = primaryTx?.currency || "PEN";
        const cardDescriptor =
          meta?.cardBrand && meta?.cardLast4
            ? `${String(meta.cardBrand)} •••• ${String(meta.cardLast4)}`
            : meta?.paymentSubtype === "yape"
              ? "Yape Automático"
              : null;
        return (
          <div className="p-4 rounded-2xl bg-sage-50/60 border border-sage-100 space-y-1.5 text-xs text-center">
            <span className="text-sage-700 font-semibold block">
              {order.payment_status === "paid_full"
                ? "Pago Total Verificado (100%)"
                : "Pago Total Registrado (100%)"}
            </span>
            <p className="text-2xl font-bold text-stone-900">
              {formatMoney(
                Number(primaryTx?.amount ?? order.total_amount),
                txCurrency,
              )}
            </p>
            <p className="text-stone-600">
              Método: <strong>{getPaymentMethodDisplayLabel(order.payment_method)}</strong>
              {cardDescriptor ? ` · ${cardDescriptor}` : ""}
              {primaryTx?.operation_number
                ? ` · Op: ${primaryTx.operation_number}`
                : ""}
              {meta?.authorizationCode
                ? ` · Aut: ${String(meta.authorizationCode)}`
                : ""}
              {" · Sin saldos pendientes al recibir tu cuadro."}
            </p>
          </div>
        );
      })()}

      {/* Dirección y Pin GPS Guardados */}
      {order?.shipping &&
        (() => {
          const savedLoc = parseDeliveryPinFromOrder(
            order.shipping?.reference,
            order.packages?.[0]?.items?.[0]?.customizations?.delivery_location,
            order.shipping,
          );
          return (
            <div className="p-4 rounded-2xl bg-cream-50 border border-cream-200 space-y-2 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div className="space-y-0.5">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-stone-500 flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-terracotta-500" />
                    <span>Dirección de Entrega Registrada</span>
                  </span>
                  <p className="font-semibold text-stone-900">
                    {order.shipping.address}, {order.shipping.district} (
                    {order.shipping.department})
                  </p>
                  {savedLoc.cleanReference && (
                    <p className="text-stone-600 text-[11px]">
                      Referencia: {savedLoc.cleanReference}
                    </p>
                  )}
                </div>
                {savedLoc.pin && (
                  <a
                    href={savedLoc.pin.googleMapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-1.5 rounded-xl bg-[#174B3D] hover:bg-[#123B30] text-white text-[11px] font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors"
                  >
                    <MapPin className="w-3 h-3 text-[#c6a26c]" />
                    <span>Ver Pin GPS en Mapa</span>
                  </a>
                )}
              </div>
            </div>
          );
        })()}

      <div className="p-4 rounded-2xl bg-cream-50 border border-cream-200 flex items-center gap-3 text-xs text-stone-600">
        <Mail className="w-4 h-4 text-terracotta-500 flex-shrink-0" />
        <span>
          {isGuestOrder
            ? "Guarda tu código de orden (Order ID): también lo enviamos a tu correo para que puedas rastrear tu pedido en cualquier momento desde la sección Tracking."
            : "Te hemos enviado el resumen oficial a tu correo y te notificaremos apenas tu cuadro pase a fabricación y despacho."}
        </span>
      </div>

      <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
        {displayOrderCode && (
          <Link
            href={`/track/${displayOrderCode}`}
            className="w-full sm:w-auto px-6 py-3.5 rounded-full bg-terracotta-500 hover:bg-terracotta-600 text-white text-xs font-semibold flex items-center justify-center gap-2 shadow-soft transition-all"
          >
            <PackageSearch className="w-4 h-4" />
            <span>Rastrear Orden en Vivo</span>
          </Link>
        )}
        {isGuestOrder ? (
          <Link
            href="/"
            className="w-full sm:w-auto px-6 py-3.5 rounded-full bg-stone-900 hover:bg-stone-800 text-white text-xs font-semibold flex items-center justify-center gap-2 shadow-soft transition-all"
          >
            <span>Volver al Inicio</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        ) : (
          <Link
            href="/orders"
            className="w-full sm:w-auto px-6 py-3.5 rounded-full bg-stone-900 hover:bg-stone-800 text-white text-xs font-semibold flex items-center justify-center gap-2 shadow-soft transition-all"
          >
            <span>Ver Mis Órdenes y Steps</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        )}
      </div>
    </div>
  );
}

export default function CheckoutSuccessPage() {
  return (
    <div className="min-h-screen flex flex-col bg-cream-50 text-stone-900">
      <Header />
      <main className="flex-1 max-w-6xl mx-auto px-4 sm:px-8 py-10 w-full">
        <Suspense
          fallback={
            <div className="min-h-[50vh] flex items-center justify-center text-xs text-stone-500">
              <Loader2 className="w-4 h-4 animate-spin mr-2 text-[#174B3D]" />
              <span>Cargando confirmación...</span>
            </div>
          }
        >
          <CheckoutSuccessContent />
        </Suspense>
      </main>
      <Footer />
    </div>
  );
}
