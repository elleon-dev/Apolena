export type PaymentProviderId =
  | "culqi"
  | "paypal"
  | "mercadopago"
  | "pagoefectivo"
  | "stripe"
  | (string & {});

export type SupportedCurrency = "PEN" | "USD" | "EUR" | "MXN" | "CLP" | "COP";

export type PaymentMethodFlow = "embedded_modal" | "redirect" | "voucher_code";

export interface PublicPaymentProviderInfo {
  id: PaymentProviderId;
  name: string;
  subtitle: string;
  flow: PaymentMethodFlow;
  badges: string[];
  supportedCurrencies: SupportedCurrency[];
  environment: "sandbox" | "live";
  publicConfig: Record<string, unknown>;
}

export interface Culqi3DSData {
  eci: string;
  xid: string;
  cavv: string;
  protocolVersion: string;
  directoryServerTransactionId?: string;
}

export interface PaymentAntifraudInput {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  countryCode: string;
  deviceFingerprintId?: string | null;
}

export interface ChargePaymentRequest {
  provider: PaymentProviderId;
  currency: SupportedCurrency;
  amountMajor: number;
  amountMinor: number;
  idempotencyKey: string;
  buyerId: string;
  description: string;
  tokenId?: string;
  installments?: number;
  authentication3DS?: Culqi3DSData | null;
  antifraud: PaymentAntifraudInput;
  metadata?: Record<string, string | number | boolean | null>;
}

export type ChargePaymentStatus =
  | "succeeded"
  | "requires_3ds"
  | "pending_action"
  | "failed";

export interface ChargePaymentResult {
  status: ChargePaymentStatus;
  provider: PaymentProviderId;
  providerChargeId?: string;
  authorizationCode?: string | null;
  currency: SupportedCurrency;
  amountMajor: number;
  amountMinor: number;
  cardBrand?: string | null;
  cardLast4?: string | null;
  paymentSubtype?: string | null;
  userMessage: string;
  merchantMessage?: string;
  declineCode?: string | null;
  retryable: boolean;
  redirectUrl?: string | null;
  rawMetadata?: Record<string, unknown>;
}

export interface WebhookVerificationResult {
  valid: boolean;
  eventType?: string;
  providerChargeId?: string | null;
  status?: "verified" | "failed" | "refunded" | "pending";
  payload?: Record<string, unknown>;
  reason?: string;
}

export interface PaymentProviderAdapter {
  readonly id: PaymentProviderId;
  readonly name: string;
  readonly flow: PaymentMethodFlow;
  readonly supportedCurrencies: readonly SupportedCurrency[];
  getPublicConfig(): Promise<PublicPaymentProviderInfo | null>;
  charge(req: ChargePaymentRequest): Promise<ChargePaymentResult>;
  verifyWebhook?(
    req: Request,
    rawBody: string,
  ): Promise<WebhookVerificationResult>;
}
