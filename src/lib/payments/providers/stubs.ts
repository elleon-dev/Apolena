import type {
  ChargePaymentRequest,
  ChargePaymentResult,
  PaymentProviderAdapter,
  PaymentProviderId,
  PublicPaymentProviderInfo,
  SupportedCurrency,
} from "@/lib/payments/types";

/**
 * Adaptadores de respaldo/plantilla para futuras pasarelas (PayPal, Mercado Pago, PagoEfectivo).
 * Implementan el mismo contrato `PaymentProviderAdapter` que Culqi para activarse de forma
 * modular sin cambiar la API de `/api/payments/*` ni el componente `OnlinePaymentSection`.
 */
function createPlaceholderProvider(spec: {
  id: PaymentProviderId;
  name: string;
  flow: PaymentProviderAdapter["flow"];
  supportedCurrencies: readonly SupportedCurrency[];
}): PaymentProviderAdapter {
  return {
    id: spec.id,
    name: spec.name,
    flow: spec.flow,
    supportedCurrencies: spec.supportedCurrencies,

    async getPublicConfig(): Promise<PublicPaymentProviderInfo | null> {
      return null;
    },

    async charge(req: ChargePaymentRequest): Promise<ChargePaymentResult> {
      return {
        status: "failed",
        provider: spec.id,
        currency: req.currency,
        amountMajor: req.amountMajor,
        amountMinor: req.amountMinor,
        userMessage: `La pasarela ${spec.name} estará disponible próximamente. Selecciona otro método de pago.`,
        merchantMessage: `Adapter ${spec.id} is not yet active`,
        declineCode: "provider_not_enabled",
        retryable: false,
      };
    },
  };
}

export const paypalPaymentProvider = createPlaceholderProvider({
  id: "paypal",
  name: "PayPal",
  flow: "redirect",
  supportedCurrencies: ["USD", "EUR"],
});

export const mercadopagoPaymentProvider = createPlaceholderProvider({
  id: "mercadopago",
  name: "Mercado Pago",
  flow: "embedded_modal",
  supportedCurrencies: ["PEN", "MXN", "CLP", "COP"],
});

export const pagoefectivoPaymentProvider = createPlaceholderProvider({
  id: "pagoefectivo",
  name: "PagoEfectivo (CIP)",
  flow: "voucher_code",
  supportedCurrencies: ["PEN"],
});
