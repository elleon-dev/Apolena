import React from "react";
import { Lock, ShieldCheck } from "lucide-react";
import {
  CulqiWordmark,
  PaymentBrandBadge,
  type PaymentBrandId,
} from "@/components/payments/PaymentBrandBadges";

const ACCEPTED_CULQI_BRANDS: PaymentBrandId[] = [
  "visa",
  "mastercard",
  "amex",
  "diners",
  "yape",
];

export default function HomePaymentMethodsSection() {
  return (
    <section
      aria-labelledby="home-payment-methods-heading"
      className="cv-auto py-10 sm:py-14 bg-[#FAF5EB] border-y border-[#E8DEC8]/80"
    >
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 text-center space-y-5 sm:space-y-6">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#174B3D]/8 border border-[#c6a26c]/40 text-[#174B3D] text-[10px] sm:text-xs font-bold uppercase tracking-wider">
            <ShieldCheck className="w-3.5 h-3.5 text-[#174B3D]" />
            <span>Pago 100% seguro</span>
          </div>

          <h2
            id="home-payment-methods-heading"
            className="font-serif text-2xl sm:text-3xl font-bold text-[#174B3D] tracking-tight"
          >
            Medios de pago aceptados
          </h2>

          <p className="text-xs sm:text-sm text-stone-600 max-w-md mx-auto">
            Paga al instante con tarjeta de crédito o débito y Yape, sin salir de
            Apolena.
          </p>
        </div>

        {/* Logotipos oficiales de medios de pago aceptados vía Culqi */}
        <div className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-3.5">
          {ACCEPTED_CULQI_BRANDS.map((brand) => (
            <PaymentBrandBadge key={brand} brand={brand} size="lg" />
          ))}
        </div>

        {/* Sello de seguridad + Culqi */}
        <div className="pt-1 flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 text-[11px] sm:text-xs text-stone-600">
          <span className="inline-flex items-center gap-1.5 font-medium text-stone-700">
            <Lock className="w-3.5 h-3.5 text-[#174B3D] shrink-0" />
            <span>Procesado con seguridad por</span>
          </span>
          <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-white border border-stone-200/80 shadow-2xs">
            <CulqiWordmark className="h-4 w-auto" />
          </span>
          <span className="text-stone-500">
            · Cifrado SSL · Validación 3D Secure
          </span>
        </div>
      </div>
    </section>
  );
}
