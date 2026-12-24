"use client";

import React from "react";
import {
  CheckCircle2,
  CreditCard,
  Loader2,
  Lock,
  ShieldCheck,
} from "lucide-react";
import type { PublicPaymentProviderInfo } from "@/lib/payments/types";
import { formatMoney } from "@/lib/payments/currencies";
import { IntegrationBrandLogo } from "@/components/admin/integrations/integrationBrandCatalog";
import {
  CulqiWordmark,
  PaymentBrandBadge,
  resolvePaymentBrandFromBadge,
  type PaymentBrandId,
} from "@/components/payments/PaymentBrandBadges";

interface OnlinePaymentSectionProps {
  providers: PublicPaymentProviderInfo[];
  selectedProviderId: string;
  onSelectProvider: (providerId: string) => void;
  isLoading: boolean;
  totalAmount: number;
  currency?: string;
}

export function OnlinePaymentSection({
  providers,
  selectedProviderId,
  onSelectProvider,
  isLoading,
  totalAmount,
  currency = "PEN",
}: OnlinePaymentSectionProps) {
  if (isLoading) {
    return (
      <div className="p-6 rounded-2xl bg-cream-50/70 border border-cream-200 flex items-center justify-center gap-2.5 text-xs text-stone-600">
        <Loader2 className="w-4 h-4 animate-spin text-[#174B3D]" />
        <span>Cargando pasarelas de pago seguras...</span>
      </div>
    );
  }

  if (providers.length === 0) {
    return (
      <div className="p-5 rounded-2xl bg-amber-50/80 border border-amber-200 space-y-2 text-xs text-amber-950">
        <div className="flex items-center gap-2 font-bold">
          <CreditCard className="w-4 h-4 text-amber-700 shrink-0" />
          <span>Pasarela de pagos en configuración</span>
        </div>
        <p className="leading-relaxed text-amber-900">
          En este momento no hay un proveedor de pago online activo en la
          plataforma. Si eres administrador, actívalo en{" "}
          <strong>Integraciones &amp; APIs</strong> (Culqi Pagos), o escríbenos
          por WhatsApp para completar tu pedido.
        </p>
      </div>
    );
  }

  const selected =
    providers.find((p) => p.id === selectedProviderId) || providers[0];

  return (
    <div className="space-y-3.5">
      <div
        className={`grid gap-3 ${
          providers.length > 1 ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-1"
        }`}
      >
        {providers.map((provider) => {
          const isActive = selected?.id === provider.id;
          const brandIds: PaymentBrandId[] = [];
          const fallbackBadges: string[] = [];

          for (const badge of provider.badges) {
            const brand = resolvePaymentBrandFromBadge(badge);
            if (brand && !brandIds.includes(brand)) {
              brandIds.push(brand);
            } else if (!brand) {
              fallbackBadges.push(badge);
            }
          }

          return (
            <button
              key={provider.id}
              type="button"
              onClick={() => onSelectProvider(provider.id)}
              className={`text-left p-4 rounded-2xl border transition-all cursor-pointer space-y-3 ${
                isActive
                  ? "border-[#174B3D] bg-[#174B3D]/[0.03] ring-1 ring-[#174B3D]/20 shadow-2xs"
                  : "border-cream-200 bg-cream-50/60 hover:bg-white hover:border-cream-300"
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  {provider.id === "culqi" ? (
                    <div
                      className="w-10 h-10 rounded-xl bg-[#174B3D]/8 border border-[#174B3D]/15 text-[#174B3D] flex items-center justify-center shrink-0"
                      aria-hidden="true"
                    >
                      <CreditCard className="w-5 h-5" />
                    </div>
                  ) : (
                    <IntegrationBrandLogo
                      slug={provider.id}
                      category="payments"
                      size="sm"
                    />
                  )}
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-sm text-stone-900">
                        {provider.name}
                      </span>
                      {provider.environment === "sandbox" && (
                        <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                          Modo Pruebas
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-stone-500 mt-0.5 leading-snug">
                      Aprobación inmediata · 3D Secure
                    </p>
                  </div>
                </div>

                {isActive && (
                  <CheckCircle2 className="w-5 h-5 text-[#174B3D] shrink-0 mt-0.5" />
                )}
              </div>

              {/* Logotipos oficiales de medios aceptados */}
              <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-cream-200/80">
                {brandIds.map((brand) => (
                  <PaymentBrandBadge key={brand} brand={brand} size="sm" />
                ))}
                {fallbackBadges.map((badge) => (
                  <span
                    key={badge}
                    className="px-2 py-0.5 rounded-md bg-white border border-stone-200 text-[10px] font-semibold text-stone-700"
                  >
                    {badge}
                  </span>
                ))}
              </div>
            </button>
          );
        })}
      </div>

      {selected && (
        <div className="p-3.5 sm:p-4 rounded-2xl bg-cream-50/80 border border-cream-200 space-y-2 text-xs text-stone-700">
          <div className="flex items-center justify-between gap-2 font-semibold text-stone-900">
            <span className="inline-flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-[#174B3D] shrink-0" />
              <span>Cargo único al confirmar ({currency})</span>
            </span>
            <span className="font-bold text-[#174B3D] text-sm tabular-nums">
              {formatMoney(totalAmount, currency)}
            </span>
          </div>
          <p className="text-[11px] text-stone-600 leading-relaxed">
            Al pulsar pagar se abrirá la ventana segura para ingresar tu tarjeta
            o pagar con Yape al instante, sin salir de Apolena.
          </p>
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-cream-200/70">
            <span className="inline-flex items-center gap-1.5 text-[11px] text-emerald-800 font-medium">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
              <span>Conexión SSL + verificación 3D Secure</span>
            </span>
            {selected.id === "culqi" && (
              <span className="inline-flex items-center gap-1.5 text-[10px] text-stone-500 font-medium">
                <span>Procesado por</span>
                <CulqiWordmark className="h-3.5 w-auto" />
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
