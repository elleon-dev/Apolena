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
        <Loader2 className="w-4 h-4 animate-spin mr-2 text-primary" />
        <span>Cargando confirmación de tu orden...</span>
      </div>
    );
  }

  const displayOrderCode = order?.order_code || queryOrderCode;

  return (
    <div className="max-w-xl mx-auto bg-white border border-[#E6ECE9] rounded-3xl p-6 sm:p-9 shadow-sm space-y-6 animate-in fade-in duration-300">
      <div className="text-center space-y-3">
        <div className="w-14 h-14 rounded-full bg-primary/10 border border-primary/15 text-primary flex items-center justify-center mx-auto">
          <CheckCircle2 className="w-7 h-7" />
        </div>
        <div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary/10 text-primary text-[11px] font-bold">
            {order?.payment_status === "paid_full"
              ? "Pedido confirmado · Pago verificado"
              : "Pedido registrado · En verificación"}
          </span>
        </div>
        <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-[#111816] leading-tight">
          {order?.shipping?.name
            ? `¡Gracias por tu compra, ${order.shipping.name}!`
            : "¡Gracias por tu compra en Apolena!"}
        </h1>
        <p className="text-xs sm:text-sm text-stone-600 max-w-md mx-auto leading-relaxed">
          {order?.shipping?.email ? (
            <>
              Enviamos el resumen a{" "}
              <strong className="text-[#111816]">{order.shipping.email}</strong>{" "}
              y ya notificamos a nuestro equipo para preparar tu pedido
              personalizado.
            </>
          ) : (
            "Tu pedido fue registrado correctamente. Enviamos el resumen a tu correo y nuestro equipo ya comenzó a prepararlo."
          )}
        </p>
      </div>

      {/* Order ID Card */}
      {displayOrderCode && (
        <div className="p-5 rounded-2xl bg-[#F6F8F7] border border-[#E6ECE9] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-0.5">
            <p className="text-[10.5px] font-bold uppercase tracking-wider text-stone-500">
              Código de orden
            </p>
            <p className="font-mono text-2xl font-bold text-primary">
              {displayOrderCode}
            </p>
            <p className="text-xs text-stone-500">
              Guárdalo para rastrear tu envío en vivo desde cualquier dispositivo.
            </p>
          </div>
          <button
            type="button"
            onClick={() => copyToClipboard(displayOrderCode)}
            className="px-4 py-2 rounded-full bg-white border border-[#E6ECE9] hover:border-primary/40 text-xs font-semibold text-[#111816] flex items-center justify-center gap-1.5 shrink-0 cursor-pointer transition-colors"
          >
            {copiedText === displayOrderCode ? (
              <>
                <Check className="w-3.5 h-3.5 text-primary" />
                <span>Copiado</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 text-stone-500" />
                <span>Copiar código</span>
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
          <div className="p-4 rounded-2xl bg-primary/5 border border-primary/15 space-y-1 text-xs text-center">
            <span className="text-primary font-bold block">
              {order.payment_status === "paid_full"
                ? "Pago total verificado (100%)"
                : "Pago total registrado (100%)"}
            </span>
            <p className="text-2xl font-bold text-[#111816]">
              {formatMoney(
                Number(primaryTx?.amount ?? order.total_amount),
                txCurrency,
              )}
            </p>
            <p className="text-stone-600">
              {getPaymentMethodDisplayLabel(order.payment_method)}
              {cardDescriptor ? ` · ${cardDescriptor}` : ""}
              {primaryTx?.operation_number
                ? ` · Op: ${primaryTx.operation_number}`
                : ""}
              {meta?.authorizationCode
                ? ` · Aut: ${String(meta.authorizationCode)}`
                : ""}
              {" · Sin saldos pendientes contraentrega."}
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
            <div className="p-4 rounded-2xl bg-[#F6F8F7] border border-[#E6ECE9] text-xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <span className="text-[10.5px] font-bold uppercase tracking-wider text-stone-500 flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-primary" />
                    <span>Dirección de entrega</span>
                  </span>
                  <p className="font-semibold text-[#111816]">
                    {order.shipping.address}, {order.shipping.district} (
                    {order.shipping.department})
                  </p>
                  {savedLoc.cleanReference && (
                    <p className="text-stone-500 text-[11px]">
                      Referencia: {savedLoc.cleanReference}
                    </p>
                  )}
                </div>
                {savedLoc.pin && (
                  <a
                    href={savedLoc.pin.googleMapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3.5 py-2 rounded-full bg-white hover:bg-primary hover:text-white border border-[#E6ECE9] text-primary text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors"
                  >
                    <MapPin className="w-3.5 h-3.5" />
                    <span>Ver mapa</span>
                  </a>
                )}
              </div>
            </div>
          );
        })()}

      <div className="px-4 py-3 rounded-2xl bg-white border border-[#E6ECE9] flex items-center gap-3 text-xs text-stone-600">
        <Mail className="w-4 h-4 text-primary flex-shrink-0" />
        <span>
          {isGuestOrder
            ? "Te enviaremos actualizaciones automáticas por correo en cada etapa de tu pedido."
            : "Te avisaremos por correo apenas tu pedido pase a fabricación y despacho."}
        </span>
      </div>

      <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1">
        {displayOrderCode && (
          <Link
            href={`/track/${displayOrderCode}`}
            className="w-full sm:w-auto px-6 py-3 rounded-full bg-primary hover:bg-primary-600 text-white text-xs font-semibold flex items-center justify-center gap-2 shadow-sm transition-colors"
          >
            <PackageSearch className="w-4 h-4" />
            <span>Rastrear pedido en vivo</span>
          </Link>
        )}
        {isGuestOrder ? (
          <Link
            href="/productos"
            className="w-full sm:w-auto px-6 py-3 rounded-full bg-white hover:bg-[#F6F8F7] border border-[#E6ECE9] text-[#111816] text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
          >
            <span>Seguir explorando</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        ) : (
          <Link
            href="/orders"
            className="w-full sm:w-auto px-6 py-3 rounded-full bg-[#111816] hover:bg-stone-800 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
          >
            <span>Ver mis órdenes</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        )}
      </div>
    </div>
  );
}

export default function CheckoutSuccessPage() {
  return (
    <div className="min-h-screen flex flex-col bg-[#F6F8F7] text-[#111816]">
      <Header />
      <main className="flex-1 max-w-5xl mx-auto px-4 sm:px-6 pt-10 sm:pt-14 pb-16 w-full">
        <Suspense
          fallback={
            <div className="min-h-[50vh] flex items-center justify-center text-xs text-stone-500">
              <Loader2 className="w-4 h-4 animate-spin mr-2 text-primary" />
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
