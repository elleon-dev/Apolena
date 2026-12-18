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

export {
  getPaymentMethodDisplayLabel,
  isOnlinePaymentMethod,
} from "@/lib/payments/display";
