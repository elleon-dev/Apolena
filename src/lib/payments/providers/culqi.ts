import crypto from "crypto";
import {
  recordIntegrationFailure,
  recordIntegrationSuccess,
  resolveIntegrationCredential,
} from "@/lib/integrations-service";
import {
  CURRENCY_METADATA,
  formatMoney,
  normalizeCurrency,
} from "@/lib/payments/currencies";
import type {
  ChargePaymentRequest,
  ChargePaymentResult,
  PaymentProviderAdapter,
  PublicPaymentProviderInfo,
  RefundPaymentRequest,
  RefundPaymentResult,
  VerifyChargeResult,
  WebhookVerificationResult,
} from "@/lib/payments/types";

const CULQI_CHARGES_URL = "https://api.culqi.com/v2/charges";
const CULQI_REFUNDS_URL = "https://api.culqi.com/v2/refunds";
const CULQI_TIMEOUT_MS = 16_000;
const CULQI_REFUND_TIMEOUT_MS = 15_000;
const CULQI_VERIFY_TIMEOUT_MS = 12_000;
const CULQI_YAPE_MAX_MINOR_PEN = 200_000;

function timingSafeMatch(provided: string, expected: string): boolean {
  if (!provided || !expected) return false;
  const providedBuf = Buffer.from(provided, "utf8");
  const expectedBuf = Buffer.from(expected, "utf8");
  if (providedBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(providedBuf, expectedBuf);
}

interface CulqiCredentials {
  isEnabled: boolean;
  publicKey: string;
  secretKey: string;
  webhookSecret: string;
  environment: "sandbox" | "live" | "mismatch" | "missing";
  blockedLiveInNonProd: boolean;
  enableCard: boolean;
  enableYape: boolean;
  enableInstallments: boolean;
  enablePagoEfectivo: boolean;
}

/**
 * Determina si el servidor se está ejecutando en Producción real (`www.apolena.shop`).
 * En `localhost` (`next dev`) y en Previews de Vercel (`VERCEL_ENV !== "production"`),
 * devuelve `false` para aislar credenciales de Sandbox y evitar cobros Live accidentales.
 */
export function isProductionPaymentRuntime(): boolean {
  if (process.env.VERCEL === "1" || process.env.VERCEL_ENV) {
    return process.env.VERCEL_ENV === "production";
  }
  return process.env.NODE_ENV === "production";
}

export function detectCulqiEnvironment(
  publicKey: string,
  secretKey: string,
): "sandbox" | "live" | "mismatch" | "missing" {
  const pk = publicKey.trim();
  const sk = secretKey.trim();
  if (!pk || !sk) return "missing";

  const pkTest = pk.startsWith("pk_test_");
  const pkLive = pk.startsWith("pk_live_");
  const skTest = sk.startsWith("sk_test_");
  const skLive = sk.startsWith("sk_live_");

  if (pkTest && skTest) return "sandbox";
  if (pkLive && skLive) return "live";
  if ((pkTest && skLive) || (pkLive && skTest)) return "mismatch";

  // Si alguna llave personalizada no usa prefijo estándar, deducir por sk/pk disponible
  if (skTest || pkTest) return "sandbox";
  if (skLive || pkLive) return "live";
  return "missing";
}

async function resolveCulqiCredentials(
  forceRefresh = false,
): Promise<CulqiCredentials> {
  const cred = await resolveIntegrationCredential("culqi", { forceRefresh });
  const cfg = cred.config || {};

  const dbPublicKey =
    (typeof cfg.publicKey === "string" && cfg.publicKey.trim()) ||
    process.env.NEXT_PUBLIC_CULQI_PUBLIC_KEY?.trim() ||
    "";
  const dbSecretKey = cred.apiKey?.trim() || "";
  const dbWebhookSecret =
    (typeof cfg.webhookSecret === "string" && cfg.webhookSecret.trim()) ||
    process.env.CULQI_WEBHOOK_SECRET?.trim() ||
    "";

  const enableCard = cfg.enableCard !== false;
  const enableYape = cfg.enableYape !== false;
  const enableInstallments = cfg.enableInstallments === true;
  const enablePagoEfectivo = cfg.enablePagoEfectivo === true;

  const isProdRuntime = isProductionPaymentRuntime();
  const sandboxPk = process.env.CULQI_SANDBOX_PUBLIC_KEY?.trim() || "";
  const sandboxSk = process.env.CULQI_SANDBOX_SECRET_KEY?.trim() || "";
  const sandboxWh = process.env.CULQI_SANDBOX_WEBHOOK_SECRET?.trim() || "";

  // En desarrollo local (localhost) y Previews de Vercel:
  // 1) Si existen CULQI_SANDBOX_* en .env.local / Preview, tienen prioridad sobre las llaves Live de BD.
  if (!isProdRuntime && sandboxPk && sandboxSk) {
    return {
      isEnabled: cred.isEnabled,
      publicKey: sandboxPk,
      secretKey: sandboxSk,
      webhookSecret: sandboxWh || dbWebhookSecret,
      environment: detectCulqiEnvironment(sandboxPk, sandboxSk),
      blockedLiveInNonProd: false,
      enableCard,
      enableYape,
      enableInstallments,
      enablePagoEfectivo,
    };
  }

  const resolvedEnv = detectCulqiEnvironment(dbPublicKey, dbSecretKey);

  // 2) Seguro anti-accidentes: impedir cobros Live desde localhost/preview si no se configuró override Sandbox
  const blockedLiveInNonProd =
    !isProdRuntime &&
    resolvedEnv === "live" &&
    process.env.ALLOW_LIVE_CULQI_IN_DEV !== "true";

  return {
    isEnabled: cred.isEnabled,
    publicKey: dbPublicKey,
    secretKey: dbSecretKey,
    webhookSecret: dbWebhookSecret,
    environment: resolvedEnv,
    blockedLiveInNonProd,
    enableCard,
    enableYape,
    enableInstallments,
    enablePagoEfectivo,
  };
}

function sanitizeCulqiPhone(rawPhone: string): string {
  const digits = String(rawPhone || "").replace(/\D/g, "");
  if (digits.length >= 6 && digits.length <= 15) return digits;
  if (digits.length > 15) return digits.slice(-9);
  return "999999999";
}

function translateCulqiError(payload: Record<string, unknown> | null, httpStatus: number): {
  userMessage: string;
  merchantMessage: string;
  declineCode: string | null;
} {
  const rawUserMsg =
    typeof payload?.user_message === "string" ? payload.user_message.trim() : "";
  const rawMerchantMsg =
    typeof payload?.merchant_message === "string"
      ? payload.merchant_message.trim()
      : "";
  const declineCode =
    (typeof payload?.decline_code === "string" && payload.decline_code.trim()) ||
    (typeof payload?.code === "string" && payload.code.trim()) ||
    null;

  const combined = `${declineCode || ""} ${rawUserMsg} ${rawMerchantMsg}`.toLowerCase();

  let userMessage =
    rawUserMsg ||
    "El banco o la tarjeta rechazó el cobro. Verifica tus datos o intenta con otro medio de pago.";

  if (
    combined.includes("insufficient_funds") ||
    combined.includes("fondos insuficientes")
  ) {
    userMessage =
      "Fondos insuficientes en tu tarjeta o cuenta. Verifica tu saldo disponible o intenta con otra tarjeta o Yape.";
  } else if (
    combined.includes("expired_card") ||
    combined.includes("invalid_expiration") ||
    combined.includes("expir")
  ) {
    userMessage =
      "Tu tarjeta figura como vencida o la fecha de expiración es incorrecta. Revísala o usa otra tarjeta.";
  } else if (
    combined.includes("incorrect_cvv") ||
    combined.includes("invalid_cvv") ||
    combined.includes("cvv")
  ) {
    userMessage =
      "El código de seguridad (CVV/CVC) es incorrecto. Revísalo e inténtalo nuevamente.";
  } else if (
    combined.includes("invalid_card") ||
    combined.includes("incorrect_number") ||
    combined.includes("número de tarjeta")
  ) {
    userMessage =
      "El número de tarjeta ingresado no es válido. Verifica los dígitos e inténtalo nuevamente.";
  } else if (
    combined.includes("ecommerce") ||
    combined.includes("compras por internet") ||
    combined.includes("operation_not_permitted") ||
    combined.includes("restricted_card") ||
    combined.includes("card_not_supported")
  ) {
    userMessage =
      "Tu tarjeta no tiene habilitadas las compras por internet o esta operación no está permitida. Actívalo desde la app de tu banco o paga con Yape.";
  } else if (
    combined.includes("stolen") ||
    combined.includes("lost") ||
    combined.includes("fraud") ||
    combined.includes("pickup_card") ||
    combined.includes("security_violation")
  ) {
    userMessage =
      "La operación fue rechazada por seguridad del banco emisor. Contáctate con tu banco o intenta con otra tarjeta.";
  } else if (
    combined.includes("limit") ||
    combined.includes("exceeded") ||
    combined.includes("withdrawal_limit")
  ) {
    userMessage =
      "Se superó el límite de compras permitido por tu tarjeta para hoy. Ajusta tu límite en la app de tu banco o usa otro medio de pago.";
  } else if (
    combined.includes("issuer_not_available") ||
    combined.includes("processing_error") ||
    combined.includes("try_again")
  ) {
    userMessage =
      "Tu banco no respondió a tiempo en este momento. Espera unos segundos y vuelve a intentarlo o paga con Yape.";
  } else if (
    combined.includes("invalid_transaction") ||
    combined.includes("do_not_honor") ||
    combined.includes("contact_issuer") ||
    combined.includes("issuer_declined") ||
    combined.includes("card_declined")
  ) {
    userMessage =
      "Tu banco no autorizó esta transacción con la tarjeta ingresada. Verifica que tengas compras por internet activadas o intenta con otra tarjeta o Yape.";
  } else if (httpStatus === 401 || httpStatus === 403) {
    userMessage =
      "La pasarela de pagos presenta un problema de credenciales temporales. Por favor intenta nuevamente en unos minutos o escríbenos por WhatsApp.";
  }

  const merchantMessage =
    rawMerchantMsg || rawUserMsg || `Culqi HTTP ${httpStatus}`;

  return { userMessage, merchantMessage, declineCode };
}

export const culqiPaymentProvider: PaymentProviderAdapter = {
  id: "culqi",
  name: "Tarjeta de Crédito / Débito o Yape (Culqi)",
  flow: "embedded_modal",
  supportedCurrencies: ["PEN", "USD"] as const,

  async getPublicConfig(): Promise<PublicPaymentProviderInfo | null> {
    const creds = await resolveCulqiCredentials(false);
    if (!creds.isEnabled || creds.blockedLiveInNonProd) return null;
    if (
      creds.environment === "missing" ||
      creds.environment === "mismatch" ||
      !creds.publicKey ||
      !creds.secretKey
    ) {
      return null;
    }

    const badges: string[] = [];
    if (creds.enableCard) {
      badges.push("Visa", "Mastercard", "Amex", "Diners");
    }
    if (creds.enableYape) {
      badges.push("Yape automático");
    }

    return {
      id: "culqi",
      name: "Tarjeta de Crédito / Débito o Yape",
      subtitle:
        "Pago instantáneo y cifrado con verificación 3D Secure. Aprobación inmediata.",
      flow: "embedded_modal",
      badges,
      supportedCurrencies: ["PEN", "USD"],
      environment: creds.environment,
      publicConfig: {
        publicKey: creds.publicKey,
        enableCard: creds.enableCard,
        enableYape: creds.enableYape,
        enableInstallments: creds.enableInstallments,
        enablePagoEfectivo: creds.enablePagoEfectivo,
      },
    };
  },

  async charge(req: ChargePaymentRequest): Promise<ChargePaymentResult> {
    const creds = await resolveCulqiCredentials(false);
    if (creds.blockedLiveInNonProd) {
      return {
        status: "failed",
        provider: "culqi",
        currency: req.currency,
        amountMajor: req.amountMajor,
        amountMinor: req.amountMinor,
        userMessage:
          "Los cobros en Producción (Live) están bloqueados en entorno local/preview por seguridad. Configura CULQI_SANDBOX_PUBLIC_KEY y CULQI_SANDBOX_SECRET_KEY en .env.local para probar en Sandbox.",
        merchantMessage: "Live Culqi keys blocked in non-production runtime",
        declineCode: "live_blocked_in_dev",
        retryable: false,
      };
    }
    if (!creds.isEnabled || creds.environment === "missing") {
      return {
        status: "failed",
        provider: "culqi",
        currency: req.currency,
        amountMajor: req.amountMajor,
        amountMinor: req.amountMinor,
        userMessage:
          "La pasarela de pagos Culqi aún no está activa. Escríbenos por WhatsApp para asistirte de inmediato.",
        merchantMessage: "Culqi disabled or missing credentials",
        declineCode: "provider_not_configured",
        retryable: false,
      };
    }

    if (creds.environment === "mismatch") {
      await recordIntegrationFailure(
        "culqi",
        "Llave pública (pk_*) y llave privada (sk_*) pertenecen a ambientes distintos (test vs live).",
        "error",
      );
      return {
        status: "failed",
        provider: "culqi",
        currency: req.currency,
        amountMajor: req.amountMajor,
        amountMinor: req.amountMinor,
        userMessage:
          "Hay una desconfiguración temporal en la pasarela (ambientes incompatibles). Escríbenos por WhatsApp para completar tu compra.",
        merchantMessage: "Culqi pk/sk environment mismatch",
        declineCode: "provider_misconfigured",
        retryable: false,
      };
    }

    if (!this.supportedCurrencies.includes(req.currency)) {
      return {
        status: "failed",
        provider: "culqi",
        currency: req.currency,
        amountMajor: req.amountMajor,
        amountMinor: req.amountMinor,
        userMessage: `Culqi aún no soporta cobros en ${req.currency}. Selecciona Soles (PEN) o USD.`,
        merchantMessage: `Unsupported currency: ${req.currency}`,
        declineCode: "unsupported_currency",
        retryable: false,
      };
    }

    const minCharge = CURRENCY_METADATA[req.currency].minChargeMajor;
    if (req.amountMajor < minCharge || !Number.isInteger(req.amountMinor) || req.amountMinor <= 0) {
      return {
        status: "failed",
        provider: "culqi",
        currency: req.currency,
        amountMajor: req.amountMajor,
        amountMinor: req.amountMinor,
        userMessage: `El monto mínimo para procesar pagos con tarjeta en ${req.currency} es ${formatMoney(minCharge, req.currency)}.`,
        merchantMessage: `Amount ${req.amountMajor} below minimum ${minCharge}`,
        declineCode: "amount_below_minimum",
        retryable: false,
      };
    }

    if (!req.tokenId?.trim()) {
      return {
        status: "failed",
        provider: "culqi",
        currency: req.currency,
        amountMajor: req.amountMajor,
        amountMinor: req.amountMinor,
        userMessage:
          "No se recibió el token seguro de pago. Intenta ingresar los datos nuevamente.",
        merchantMessage: "Missing Culqi tokenId",
        declineCode: "missing_token",
        retryable: true,
      };
    }

    const cleanTokenId = req.tokenId.trim();
    const isYapeToken = cleanTokenId.startsWith("ype_");
    if (
      isYapeToken &&
      (req.currency !== "PEN" || req.amountMinor > CULQI_YAPE_MAX_MINOR_PEN)
    ) {
      return {
        status: "failed",
        provider: "culqi",
        currency: req.currency,
        amountMajor: req.amountMajor,
        amountMinor: req.amountMinor,
        userMessage:
          "Yape solo permite pagos en Soles (PEN) hasta S/ 2,000.00. Usa tarjeta de crédito o débito para completar tu compra.",
        merchantMessage: `Yape charge out of allowed range (${req.currency} ${req.amountMinor})`,
        declineCode: "yape_limit_exceeded",
        retryable: true,
      };
    }

    const bodyPayload: Record<string, unknown> = {
      amount: req.amountMinor,
      currency_code: req.currency,
      email: req.antifraud.email.trim(),
      source_id: cleanTokenId,
      capture: true,
      description: req.description.slice(0, 80),
      antifraud_details: {
        first_name: (req.antifraud.firstName || "Cliente").slice(0, 50),
        last_name: (req.antifraud.lastName || "Apolena").slice(0, 50),
        address: (req.antifraud.address || "Lima").slice(0, 100),
        address_city: (req.antifraud.city || "Lima").slice(0, 50),
        country_code: (req.antifraud.countryCode || "PE").toUpperCase().slice(0, 2),
        phone_number: sanitizeCulqiPhone(req.antifraud.phone),
        ...(req.antifraud.deviceFingerprintId
          ? { device_finger_print_id: req.antifraud.deviceFingerprintId }
          : {}),
      },
      metadata: {
        ...(req.metadata || {}),
        idempotency_key: req.idempotencyKey,
        buyer_id: req.buyerId || "guest",
        ...(req.paymentIntentId ? { payment_intent_id: req.paymentIntentId } : {}),
      },
    };

    if (!isYapeToken && typeof req.installments === "number" && req.installments > 1) {
      bodyPayload.installments = Math.floor(req.installments);
    }

    if (req.authentication3DS?.eci && req.authentication3DS?.cavv) {
      bodyPayload.authentication_3DS = {
        eci: req.authentication3DS.eci,
        xid: req.authentication3DS.xid,
        cavv: req.authentication3DS.cavv,
        protocolVersion: req.authentication3DS.protocolVersion || "2.1.0",
        ...(req.authentication3DS.directoryServerTransactionId
          ? {
              directoryServerTransactionId:
                req.authentication3DS.directoryServerTransactionId,
            }
          : {}),
      };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), CULQI_TIMEOUT_MS);

    try {
      const res = await fetch(CULQI_CHARGES_URL, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${creds.secretKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(bodyPayload),
        signal: controller.signal,
        cache: "no-store",
      });
      clearTimeout(timer);

      const json = (await res.json().catch(() => null)) as Record<string, any> | null;

      // 3D Secure Review (HTTP 201 + action_code === "REVIEW")
      if (res.status === 201 && json?.action_code === "REVIEW") {
        return {
          status: "requires_3ds",
          provider: "culqi",
          currency: req.currency,
          amountMajor: req.amountMajor,
          amountMinor: req.amountMinor,
          userMessage:
            "Tu banco solicita validar tu identidad (3D Secure). Completa la verificación para finalizar el pago.",
          merchantMessage: json?.merchant_message || "3DS REVIEW required",
          retryable: true,
          rawMetadata: {
            environment: creds.environment,
            action_code: "REVIEW",
          },
        };
      }

      const outcomeType = String(json?.outcome?.type || "").toLowerCase();
      const isApproved =
        res.ok &&
        json?.object === "charge" &&
        (outcomeType === "venta_exitosa" ||
          json?.paid === true ||
          json?.capture === true);

      if (isApproved) {
        const chargeId = String(json?.id || "");
        const authCode =
          typeof json?.authorization_code === "string"
            ? json.authorization_code
            : null;
        const cardBrand =
          typeof json?.source?.iin?.card_brand === "string"
            ? json.source.iin.card_brand
            : null;
        const cardLast4 =
          typeof json?.source?.last_four === "string"
            ? json.source.last_four
            : typeof json?.source?.card_number === "string"
              ? json.source.card_number.slice(-4)
              : null;
        const isYapeToken = req.tokenId.trim().startsWith("ype_");
        const paymentSubtype = isYapeToken
          ? "yape"
          : cardBrand
            ? "card"
            : "online";

        void recordIntegrationSuccess("culqi", { checked: false });

        return {
          status: "succeeded",
          provider: "culqi",
          providerChargeId: chargeId,
          authorizationCode: authCode,
          currency: req.currency,
          amountMajor: req.amountMajor,
          amountMinor: req.amountMinor,
          cardBrand,
          cardLast4,
          paymentSubtype,
          userMessage: "Pago aprobado correctamente.",
          merchantMessage: json?.outcome?.merchant_message || "venta_exitosa",
          retryable: false,
          rawMetadata: {
            provider: "culqi",
            environment: creds.environment,
            chargeId,
            authorizationCode: authCode,
            cardBrand,
            cardLast4,
            paymentSubtype,
            referenceCode: json?.reference_code || null,
            outcomeType: json?.outcome?.type || null,
            idempotencyKey: req.idempotencyKey,
            used3DS: Boolean(req.authentication3DS),
          },
        };
      }

      const translated = translateCulqiError(json, res.status);
      if (res.status === 401 || res.status === 403 || res.status >= 500) {
        void recordIntegrationFailure(
          "culqi",
          translated.merchantMessage,
          res.status === 401 || res.status === 403 ? "error" : "degraded",
        );
      }

      return {
        status: "failed",
        provider: "culqi",
        currency: req.currency,
        amountMajor: req.amountMajor,
        amountMinor: req.amountMinor,
        userMessage: translated.userMessage,
        merchantMessage: translated.merchantMessage,
        declineCode: translated.declineCode,
        retryable: res.status !== 401 && res.status !== 403,
        rawMetadata: {
          provider: "culqi",
          httpStatus: res.status,
          declineCode: translated.declineCode,
        },
      };
    } catch (err: any) {
      clearTimeout(timer);
      const isAbort = err?.name === "AbortError";
      void recordIntegrationFailure(
        "culqi",
        isAbort ? "Timeout conectando a Culqi" : String(err?.message || "Network error"),
        "degraded",
      );
      return {
        status: "failed",
        provider: "culqi",
        currency: req.currency,
        amountMajor: req.amountMajor,
        amountMinor: req.amountMinor,
        userMessage: isAbort
          ? "La respuesta del banco tardó más de lo esperado. Verifica tus movimientos antes de reintentar o escríbenos por WhatsApp."
          : "No pudimos conectarnos con Culqi en este momento. Intenta nuevamente en unos segundos.",
        merchantMessage: err?.message || "Culqi fetch failed",
        declineCode: isAbort ? "gateway_timeout" : "network_error",
        retryable: true,
      };
    }
  },

  async verifyCharge(providerChargeId: string): Promise<VerifyChargeResult> {
    const creds = await resolveCulqiCredentials(false);
    if (!creds.isEnabled || !creds.secretKey) {
      return {
        verified: false,
        error: "Credenciales de Culqi no configuradas.",
      };
    }

    const cleanId = providerChargeId?.trim();
    if (!cleanId) {
      return { verified: false, error: "Falta providerChargeId." };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), CULQI_VERIFY_TIMEOUT_MS);

    try {
      const res = await fetch(
        `${CULQI_CHARGES_URL}/${encodeURIComponent(cleanId)}`,
        {
          method: "GET",
          headers: {
            Authorization: `Bearer ${creds.secretKey}`,
            "Content-Type": "application/json",
          },
          signal: controller.signal,
          cache: "no-store",
        },
      );
      clearTimeout(timer);

      const json = (await res.json().catch(() => null)) as Record<string, any> | null;
      const outcomeType = String(json?.outcome?.type || "").toLowerCase();
      const isApproved =
        res.ok &&
        json?.object === "charge" &&
        (outcomeType === "venta_exitosa" ||
          json?.paid === true ||
          json?.capture === true);

      if (!isApproved) {
        return {
          verified: false,
          rawMetadata: json || undefined,
          error:
            json?.merchant_message ||
            json?.user_message ||
            `Cargo ${cleanId} no verificado en Culqi (HTTP ${res.status})`,
        };
      }

      const cardBrand =
        typeof json?.source?.iin?.card_brand === "string"
          ? json.source.iin.card_brand
          : null;
      const cardLast4 =
        typeof json?.source?.last_four === "string"
          ? json.source.last_four
          : typeof json?.source?.card_number === "string"
            ? json.source.card_number.slice(-4)
            : null;
      const rawMeta =
        json?.metadata && typeof json.metadata === "object"
          ? (json.metadata as Record<string, unknown>)
          : {};
      const paymentSubtype =
        typeof rawMeta.payment_subtype === "string"
          ? rawMeta.payment_subtype
          : cardBrand
            ? "card"
            : null;

      return {
        verified: true,
        amountMinor: typeof json?.amount === "number" ? json.amount : null,
        currency:
          typeof json?.currency_code === "string"
            ? normalizeCurrency(json.currency_code)
            : null,
        authorizationCode:
          typeof json?.authorization_code === "string"
            ? json.authorization_code
            : null,
        cardBrand,
        cardLast4,
        paymentSubtype,
        rawMetadata: json,
      };
    } catch (err: any) {
      clearTimeout(timer);
      return {
        verified: false,
        error: err?.message || "Error consultando cargo en Culqi",
      };
    }
  },

  async refund(req: RefundPaymentRequest): Promise<RefundPaymentResult> {
    const creds = await resolveCulqiCredentials(false);
    if (!creds.isEnabled || !creds.secretKey) {
      return {
        success: false,
        error: "Credenciales de Culqi no configuradas para reembolso.",
      };
    }
    if (!req.providerChargeId?.trim()) {
      return {
        success: false,
        error: "Falta providerChargeId para ejecutar reembolso.",
      };
    }

    const culqiReason =
      req.reason === "duplicate"
        ? "duplicado"
        : req.reason === "fraudulent"
          ? "fraudulento"
          : "solicitud_comprador";

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), CULQI_REFUND_TIMEOUT_MS);

    try {
      const res = await fetch(CULQI_REFUNDS_URL, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${creds.secretKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          amount: req.amountMinor,
          charge_id: req.providerChargeId.trim(),
          reason: culqiReason,
        }),
        signal: controller.signal,
        cache: "no-store",
      });
      clearTimeout(timer);

      const json = (await res.json().catch(() => null)) as Record<string, any> | null;
      if (res.ok && json?.id) {
        return {
          success: true,
          providerRefundId: String(json.id),
          rawMetadata: json,
        };
      }

      return {
        success: false,
        rawMetadata: json || undefined,
        error:
          json?.merchant_message ||
          json?.user_message ||
          `Culqi refund HTTP ${res.status}`,
      };
    } catch (err: any) {
      clearTimeout(timer);
      return {
        success: false,
        error: err?.message || "Error de red al solicitar reembolso en Culqi",
      };
    }
  },

  async verifyWebhook(
    req: Request,
    rawBody: string,
  ): Promise<WebhookVerificationResult> {
    const creds = await resolveCulqiCredentials(false);
    if (!creds.webhookSecret) {
      return {
        valid: false,
        reason: "Culqi webhookSecret no configurado en Integraciones & APIs.",
      };
    }

    const expectedSecret = creds.webhookSecret;
    const candidates: string[] = [];

    const customHeader = req.headers.get("x-culqi-webhook-secret")?.trim();
    if (customHeader) candidates.push(customHeader);

    const authHeader = req.headers.get("authorization")?.trim() || "";
    if (/^Bearer\s+/i.test(authHeader)) {
      candidates.push(authHeader.replace(/^Bearer\s+/i, "").trim());
    } else if (/^Basic\s+/i.test(authHeader)) {
      const b64 = authHeader.replace(/^Basic\s+/i, "").trim();
      try {
        const decoded = Buffer.from(b64, "base64").toString("utf8");
        candidates.push(decoded);
        const colonIdx = decoded.indexOf(":");
        if (colonIdx !== -1) {
          candidates.push(decoded.slice(colonIdx + 1));
        }
      } catch {
        // Ignorar base64 inválido
      }
    }

    try {
      const urlObj = new URL(req.url);
      const querySecret = urlObj.searchParams.get("secret")?.trim();
      if (querySecret) candidates.push(querySecret);
    } catch {
      // Ignorar URL relativa sin base
    }

    const isAuthorized = candidates.some((candidate) =>
      timingSafeMatch(candidate, expectedSecret),
    );
    if (!isAuthorized) {
      return { valid: false, reason: "Invalid Culqi webhook secret" };
    }

    let parsed: Record<string, any> | null = null;
    try {
      parsed = JSON.parse(rawBody);
    } catch {
      return { valid: false, reason: "Invalid JSON payload" };
    }

    const rawEventType =
      typeof parsed?.type === "string" ? parsed.type.trim() : "";

    let rawData: Record<string, any> = {};
    if (typeof parsed?.data === "string") {
      try {
        rawData = JSON.parse(parsed.data);
      } catch {
        rawData = {};
      }
    } else if (parsed?.data && typeof parsed.data === "object") {
      rawData = parsed.data;
    } else if (
      parsed &&
      typeof parsed === "object" &&
      typeof parsed.object === "string" &&
      parsed.object !== "event"
    ) {
      // Culqi Webhook v2.0 puede enviar el recurso directamente sin envoltorio { type, data }
      rawData = parsed;
    }

    const resourceObject =
      typeof rawData?.object === "string"
        ? rawData.object.toLowerCase()
        : "";
    const isRefundEvent =
      rawEventType.toLowerCase().includes("refund") ||
      resourceObject === "refund" ||
      (typeof rawData?.id === "string" && rawData.id.startsWith("ref_"));

    const explicitChargeId =
      (typeof rawData?.charge_id === "string" && rawData.charge_id.trim()) ||
      (typeof rawData?.chargeId === "string" && rawData.chargeId.trim()) ||
      null;
    const rawId =
      typeof rawData?.id === "string" && rawData.id.trim()
        ? rawData.id.trim()
        : null;

    // En webhooks de reembolso (`refund.creation.succeeded`), `rawData.id` es `ref_...`
    // y el cargo original viene en `charge_id` / `chargeId` (`chr_...`).
    const providerChargeId =
      explicitChargeId ||
      (!isRefundEvent && rawId ? rawId : null);

    const providerOrderId =
      (typeof rawData?.order_id === "string" && rawData.order_id.trim()) ||
      (typeof rawData?.orderId === "string" && rawData.orderId.trim()) ||
      null;

    const rawMeta =
      rawData?.metadata && typeof rawData.metadata === "object"
        ? (rawData.metadata as Record<string, unknown>)
        : {};
    const paymentIntentId =
      (typeof rawMeta.payment_intent_id === "string" &&
        rawMeta.payment_intent_id) ||
      (typeof rawMeta.paymentIntentId === "string" &&
        rawMeta.paymentIntentId) ||
      null;
    const idempotencyKey =
      (typeof rawMeta.idempotency_key === "string" &&
        rawMeta.idempotency_key) ||
      (typeof rawMeta.idempotencyKey === "string" && rawMeta.idempotencyKey) ||
      null;

    const authorizationCode =
      (typeof rawData?.authorization_code === "string" &&
        rawData.authorization_code) ||
      (typeof rawData?.authorizationCode === "string" &&
        rawData.authorizationCode) ||
      null;

    const sourceObj =
      rawData?.source && typeof rawData.source === "object"
        ? rawData.source
        : null;
    const iinObj =
      sourceObj?.iin && typeof sourceObj.iin === "object"
        ? sourceObj.iin
        : null;

    const cardBrand =
      (typeof iinObj?.card_brand === "string" && iinObj.card_brand) ||
      (typeof iinObj?.cardBrand === "string" && iinObj.cardBrand) ||
      null;
    const rawCardNumber =
      (typeof sourceObj?.card_number === "string" && sourceObj.card_number) ||
      (typeof sourceObj?.cardNumber === "string" && sourceObj.cardNumber) ||
      null;
    const cardLast4 =
      (typeof sourceObj?.last_four === "string" && sourceObj.last_four) ||
      (typeof sourceObj?.lastFour === "string" && sourceObj.lastFour) ||
      (rawCardNumber ? rawCardNumber.slice(-4) : null);

    const paymentSubtype =
      (typeof rawMeta.payment_subtype === "string" &&
        rawMeta.payment_subtype) ||
      (typeof rawMeta.paymentSubtype === "string" && rawMeta.paymentSubtype) ||
      (cardBrand ? "card" : null);

    const amountMajor =
      typeof rawData?.amount === "number"
        ? Number((rawData.amount / 100).toFixed(2))
        : null;
    const rawCurrencyCode =
      (typeof rawData?.currency_code === "string" && rawData.currency_code) ||
      (typeof rawData?.currencyCode === "string" && rawData.currencyCode) ||
      null;
    const currency = rawCurrencyCode ? normalizeCurrency(rawCurrencyCode) : null;

    let eventType = rawEventType;
    if (!eventType) {
      if (isRefundEvent) {
        eventType = "refund.creation.succeeded";
      } else if (resourceObject === "charge") {
        const outcomeType = String(rawData?.outcome?.type || "").toLowerCase();
        if (
          rawData?.paid === true ||
          outcomeType === "venta_exitosa" ||
          (typeof rawData?.currentAmount === "number" &&
            rawData.currentAmount > 0 &&
            !outcomeType.includes("error"))
        ) {
          eventType = "charge.creation.succeeded";
        } else if (outcomeType) {
          eventType = "charge.creation.failed";
        }
      }
    }

    let status: WebhookVerificationResult["status"] = "pending";
    if (
      eventType.includes("charge.creation.succeeded") ||
      eventType.includes("order.status.changed")
    ) {
      status = "verified";
    } else if (eventType.includes("failed")) {
      status = "failed";
    } else if (eventType.includes("refund") || isRefundEvent) {
      status = "refunded";
    }

    return {
      valid: true,
      eventType,
      providerChargeId,
      providerOrderId,
      paymentIntentId,
      idempotencyKey,
      amountMajor,
      currency,
      authorizationCode,
      cardBrand,
      cardLast4,
      paymentSubtype,
      status,
      payload: parsed || undefined,
    };
  },
};
