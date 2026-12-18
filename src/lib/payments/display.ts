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
