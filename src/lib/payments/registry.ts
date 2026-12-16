import { DEFAULT_CURRENCY } from "@/lib/payments/currencies";
import { culqiPaymentProvider } from "@/lib/payments/providers/culqi";
import {
  mercadopagoPaymentProvider,
  pagoefectivoPaymentProvider,
  paypalPaymentProvider,
} from "@/lib/payments/providers/stubs";
import type {
  PaymentProviderAdapter,
  PaymentProviderId,
  PublicPaymentProviderInfo,
  SupportedCurrency,
} from "@/lib/payments/types";

export const PAYMENT_PROVIDER_REGISTRY: Record<string, PaymentProviderAdapter> = {
  culqi: culqiPaymentProvider,
  paypal: paypalPaymentProvider,
  mercadopago: mercadopagoPaymentProvider,
  pagoefectivo: pagoefectivoPaymentProvider,
};

export function getPaymentProvider(
  id?: string | null,
): PaymentProviderAdapter | null {
  if (!id || typeof id !== "string") return null;
  const key = id.trim().toLowerCase();
  return PAYMENT_PROVIDER_REGISTRY[key] || null;
}

export async function listAvailablePublicPaymentProviders(
  currency: SupportedCurrency = DEFAULT_CURRENCY,
): Promise<PublicPaymentProviderInfo[]> {
  const adapters = Object.values(PAYMENT_PROVIDER_REGISTRY);
  const resolved = await Promise.all(
    adapters.map((adapter) => adapter.getPublicConfig().catch(() => null)),
  );
  return resolved.filter(
    (info): info is PublicPaymentProviderInfo =>
      Boolean(info) && info!.supportedCurrencies.includes(currency),
  );
}

const PAYMENT_METHOD_LABELS: Record<string, string> = {
  culqi: "Culqi (Tarjeta / Yape)",
  paypal: "PayPal",
  mercadopago: "Mercado Pago",
  pagoefectivo: "PagoEfectivo (CIP)",
  stripe: "Stripe",
  courtesy: "Cortesía 100% Cupón",
  yape: "Yape",
  plin: "Plin",
  bank_transfer: "Transferencia Bancaria",
};

export function getPaymentMethodDisplayLabel(method?: string | null): string {
  if (!method) return "Pago Online";
  const key = method.trim().toLowerCase();
  return PAYMENT_METHOD_LABELS[key] || method.toUpperCase();
}

export function isOnlinePaymentMethod(method?: string | null): boolean {
  if (!method) return false;
  const key = method.trim().toLowerCase();
  return (
    key === "culqi" ||
    key === "paypal" ||
    key === "mercadopago" ||
    key === "pagoefectivo" ||
    key === "stripe"
  );
}
