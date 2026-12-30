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
      className="cv-auto py-10 sm:py-14 bg-[#F6F8F7] border-y border-[#E6ECE9]"
    >
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 text-center space-y-5">
        <h2
          id="home-payment-methods-heading"
          className="font-serif text-2xl sm:text-3xl font-bold text-[#111816] tracking-tight"
        >
          Medios de pago aceptados
        </h2>

        {/* Logotipos oficiales de medios de pago aceptados vía Culqi */}
        <div className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-3.5">
          {ACCEPTED_CULQI_BRANDS.map((brand) => (
            <PaymentBrandBadge key={brand} brand={brand} size="lg" />
          ))}
        </div>

        {/* Sello de seguridad + Culqi */}
        <div className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1.5 text-xs text-stone-600">
          <span className="inline-flex items-center gap-1.5 font-medium text-stone-700">
            <Lock className="w-3.5 h-3.5 text-primary shrink-0" />
            <span>Pago seguro procesado por</span>
          </span>
          <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-white border border-stone-200/80">
            <CulqiWordmark className="h-3.5 w-auto" />
          </span>
        </div>
      </div>
    </section>
  );
}
