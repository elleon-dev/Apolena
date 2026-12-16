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
    <div className="space-y-4">
      <div
        className={`grid gap-3 ${
          providers.length > 1 ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-1"
        }`}
      >
        {providers.map((provider) => {
          const isActive = selected?.id === provider.id;
          return (
            <button
              key={provider.id}
              type="button"
              onClick={() => onSelectProvider(provider.id)}
              className={`text-left p-4 rounded-2xl border transition-all cursor-pointer flex items-start gap-3.5 ${
                isActive
                  ? "border-[#174B3D] bg-[#174B3D]/[0.04] ring-1 ring-[#174B3D]/20"
                  : "border-cream-200 bg-cream-50/60 hover:bg-white hover:border-cream-300"
              }`}
            >
              <IntegrationBrandLogo
                slug={provider.id}
                category="payments"
                size="sm"
              />
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-sm text-stone-900">
                    {provider.name}
                  </span>
                  {isActive && (
                    <CheckCircle2 className="w-4 h-4 text-[#174B3D] shrink-0" />
                  )}
                </div>

                <p className="text-[11px] text-stone-600 leading-relaxed">
                  {provider.subtitle}
                </p>

                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  {provider.badges.map((badge) => (
                    <span
                      key={badge}
                      className="px-2 py-0.5 rounded-full bg-white border border-cream-200 text-[10px] font-semibold text-stone-700"
                    >
                      {badge}
                    </span>
                  ))}
                  {provider.environment === "sandbox" && (
                    <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                      Modo Pruebas
                    </span>
                  )}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {selected && (
        <div className="p-4 rounded-2xl bg-cream-50/80 border border-cream-200 space-y-2 text-xs text-stone-700">
          <div className="flex items-center justify-between gap-2 font-semibold text-stone-900">
            <span className="inline-flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-[#174B3D]" />
              <span>Cargo único al confirmar ({currency})</span>
            </span>
            <span className="font-bold text-[#174B3D] text-sm">
              {formatMoney(totalAmount, currency)}
            </span>
          </div>
          <p className="text-[11px] text-stone-600 leading-relaxed">
            Al hacer clic en pagar se abrirá la ventana segura de{" "}
            <strong>{selected.name}</strong> para ingresar tu tarjeta o pagar con
            Yape sin salir de Apolena. Tu pago se valida automáticamente al
            instante.
          </p>
          <div className="flex items-center gap-1.5 text-[11px] text-emerald-800 font-medium pt-0.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
            <span>Conexión cifrada SSL + verificación 3D Secure de tu banco</span>
          </div>
        </div>
      )}
    </div>
  );
}
