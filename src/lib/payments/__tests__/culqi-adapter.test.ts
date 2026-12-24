import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ChargePaymentRequest } from "@/lib/payments/types";

const mocks = vi.hoisted(() => ({
  resolveIntegrationCredential: vi.fn(),
  recordIntegrationSuccess: vi.fn(),
  recordIntegrationFailure: vi.fn(),
}));

vi.mock("@/lib/integrations-service", () => ({
  resolveIntegrationCredential: mocks.resolveIntegrationCredential,
  recordIntegrationSuccess: mocks.recordIntegrationSuccess,
  recordIntegrationFailure: mocks.recordIntegrationFailure,
}));

import {
  culqiPaymentProvider,
  detectCulqiEnvironment,
} from "@/lib/payments/providers/culqi";
import {
  getPaymentProvider,
  listAvailablePublicPaymentProviders,
} from "@/lib/payments/registry";
import {
  mercadopagoPaymentProvider,
  pagoefectivoPaymentProvider,
  paypalPaymentProvider,
} from "@/lib/payments/providers/stubs";

const DUMMY_PK_TEST = `${"pk_test_"}unit_01`;
const DUMMY_SK_TEST = `${"sk_test_"}unit_01`;
const DUMMY_PK_LIVE = `${"pk_live_"}unit_01`;
const DUMMY_SK_LIVE = `${"sk_live_"}unit_01`;
const DUMMY_WH_SECRET = "whsec_unit_test_secret_1234567890";

function buildBaseChargeReq(
  overrides: Partial<ChargePaymentRequest> = {},
): ChargePaymentRequest {
  return {
    provider: "culqi",
    paymentIntentId: "11111111-1111-4111-8111-111111111111",
    currency: "PEN",
    amountMajor: 165,
    amountMinor: 16500,
    idempotencyKey: "22222222-2222-4222-8222-222222222222",
    buyerId: "33333333-3333-4333-8333-333333333333",
    description: "Apolena - 1 Cuadro Personalizado",
    tokenId: "tkn_test_card_001",
    antifraud: {
      firstName: "Ana",
      lastName: "Perez",
      email: "ana@example.com",
      phone: "+51 999-888-777",
      address: "Av. Pardo 450",
      city: "Miraflores",
      countryCode: "PE",
      deviceFingerprintId: "fp-device-001",
    },
    metadata: { items_count: 1 },
    ...overrides,
  };
}

function mockHealthySandboxCreds(extraConfig: Record<string, unknown> = {}) {
  mocks.resolveIntegrationCredential.mockResolvedValue({
    slug: "culqi",
    isEnabled: true,
    apiKey: DUMMY_SK_TEST,
    source: "database",
    config: {
      publicKey: DUMMY_PK_TEST,
      webhookSecret: DUMMY_WH_SECRET,
      enableCard: true,
      enableYape: true,
      enableInstallments: false,
      ...extraConfig,
    },
  });
}

describe("payments/providers/culqi + registry + stubs", () => {
  const fetchSpy = vi.fn();

  beforeEach(() => {
    vi.stubGlobal("fetch", fetchSpy);
    fetchSpy.mockReset();
    mocks.resolveIntegrationCredential.mockReset();
    mocks.recordIntegrationSuccess.mockResolvedValue(undefined);
    mocks.recordIntegrationFailure.mockResolvedValue(undefined);
    delete process.env.NEXT_PUBLIC_CULQI_PUBLIC_KEY;
    delete process.env.CULQI_WEBHOOK_SECRET;
    delete process.env.CULQI_SANDBOX_PUBLIC_KEY;
    delete process.env.CULQI_SANDBOX_SECRET_KEY;
    delete process.env.CULQI_SANDBOX_WEBHOOK_SECRET;
    delete process.env.ALLOW_LIVE_CULQI_IN_DEV;
    delete process.env.VERCEL;
    delete process.env.VERCEL_ENV;
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("detects sandbox, live, mismatch, and missing environments accurately", () => {
    expect(detectCulqiEnvironment(DUMMY_PK_TEST, DUMMY_SK_TEST)).toBe("sandbox");
    expect(detectCulqiEnvironment(DUMMY_PK_LIVE, DUMMY_SK_LIVE)).toBe("live");
    expect(detectCulqiEnvironment(DUMMY_PK_TEST, DUMMY_SK_LIVE)).toBe("mismatch");
    expect(detectCulqiEnvironment(DUMMY_PK_LIVE, DUMMY_SK_TEST)).toBe("mismatch");
    expect(detectCulqiEnvironment("", DUMMY_SK_TEST)).toBe("missing");
    expect(detectCulqiEnvironment(DUMMY_PK_TEST, "")).toBe("missing");
  });

  it("isolates dev/preview via CULQI_SANDBOX_* override, blocks accidental Live charges in dev, and ignores sandbox override in Vercel Production", async () => {
    // DB has Live production keys saved
    mocks.resolveIntegrationCredential.mockResolvedValue({
      slug: "culqi",
      isEnabled: true,
      apiKey: DUMMY_SK_LIVE,
      source: "database",
      config: {
        publicKey: DUMMY_PK_LIVE,
        webhookSecret: "live_wh_secret",
        enableCard: true,
        enableYape: true,
      },
    });

    // 1. Non-production runtime WITHOUT CULQI_SANDBOX_* -> blocks Live keys cleanly
    expect(await culqiPaymentProvider.getPublicConfig()).toBeNull();
    const blocked = await culqiPaymentProvider.charge(buildBaseChargeReq());
    expect(blocked.status).toBe("failed");
    expect(blocked.declineCode).toBe("live_blocked_in_dev");
    expect(fetchSpy).not.toHaveBeenCalled();

    // 2. Non-production runtime WITH CULQI_SANDBOX_* -> overrides DB Live keys with Sandbox
    process.env.CULQI_SANDBOX_PUBLIC_KEY = DUMMY_PK_TEST;
    process.env.CULQI_SANDBOX_SECRET_KEY = DUMMY_SK_TEST;
    process.env.CULQI_SANDBOX_WEBHOOK_SECRET = "sandbox_wh_secret";

    const devCfg = await culqiPaymentProvider.getPublicConfig();
    expect(devCfg?.environment).toBe("sandbox");
    expect(devCfg?.publicConfig.publicKey).toBe(DUMMY_PK_TEST);

    // 3. Vercel Production runtime (VERCEL=1, VERCEL_ENV="production") -> IGNORES CULQI_SANDBOX_* and uses DB Live keys
    process.env.VERCEL = "1";
    process.env.VERCEL_ENV = "production";

    const prodCfg = await culqiPaymentProvider.getPublicConfig();
    expect(prodCfg?.environment).toBe("live");
    expect(prodCfg?.publicConfig.publicKey).toBe(DUMMY_PK_LIVE);
  });

  it("exposes sanitized public config without leaking secretKey or webhookSecret", async () => {
    mockHealthySandboxCreds();
    const cfg = await culqiPaymentProvider.getPublicConfig();

    expect(cfg).not.toBeNull();
    expect(cfg?.id).toBe("culqi");
    expect(cfg?.environment).toBe("sandbox");
    expect(cfg?.publicConfig.publicKey).toBe(DUMMY_PK_TEST);
    expect(JSON.stringify(cfg)).not.toContain(DUMMY_SK_TEST);
    expect(JSON.stringify(cfg)).not.toContain(DUMMY_WH_SECRET);
    expect(cfg?.badges).toContain("Visa");
    expect(cfg?.badges).toContain("Yape automático");

    const listed = await listAvailablePublicPaymentProviders("PEN");
    expect(listed.map((p) => p.id)).toEqual(["culqi"]);

    // Disabled or mismatch returns null
    mocks.resolveIntegrationCredential.mockResolvedValue({
      slug: "culqi",
      isEnabled: true,
      apiKey: DUMMY_SK_LIVE,
      source: "database",
      config: { publicKey: DUMMY_PK_TEST },
    });
    expect(await culqiPaymentProvider.getPublicConfig()).toBeNull();
  });

  it("validates pre-charge guards (disabled, mismatch, currency, min amount, missing token)", async () => {
    // Disabled
    mocks.resolveIntegrationCredential.mockResolvedValue({
      slug: "culqi",
      isEnabled: false,
      apiKey: "",
      config: {},
    });
    const rDisabled = await culqiPaymentProvider.charge(buildBaseChargeReq());
    expect(rDisabled.status).toBe("failed");
    expect(rDisabled.declineCode).toBe("provider_not_configured");
    expect(fetchSpy).not.toHaveBeenCalled();

    // Environment mismatch
    mocks.resolveIntegrationCredential.mockResolvedValue({
      slug: "culqi",
      isEnabled: true,
      apiKey: DUMMY_SK_LIVE,
      config: { publicKey: DUMMY_PK_TEST },
    });
    const rMismatch = await culqiPaymentProvider.charge(buildBaseChargeReq());
    expect(rMismatch.status).toBe("failed");
    expect(rMismatch.declineCode).toBe("provider_misconfigured");
    expect(mocks.recordIntegrationFailure).toHaveBeenCalledWith(
      "culqi",
      expect.stringContaining("ambientes distintos"),
      "error",
    );

    // Unsupported currency
    mockHealthySandboxCreds();
    const rCurrency = await culqiPaymentProvider.charge(
      buildBaseChargeReq({ currency: "CLP", amountMajor: 5000, amountMinor: 5000 }),
    );
    expect(rCurrency.status).toBe("failed");
    expect(rCurrency.declineCode).toBe("unsupported_currency");

    // Below minimum S/ 3.00
    const rMin = await culqiPaymentProvider.charge(
      buildBaseChargeReq({ amountMajor: 2.5, amountMinor: 250 }),
    );
    expect(rMin.status).toBe("failed");
    expect(rMin.declineCode).toBe("amount_below_minimum");

    // Missing token
    const rToken = await culqiPaymentProvider.charge(
      buildBaseChargeReq({ tokenId: "" }),
    );
    expect(rToken.status).toBe("failed");
    expect(rToken.declineCode).toBe("missing_token");
  });

  it("enforces official Culqi Yape rules (PEN only, max S/ 2,000, strips installments)", async () => {
    mockHealthySandboxCreds();

    // Yape in USD rejected
    const yapeUsd = await culqiPaymentProvider.charge(
      buildBaseChargeReq({
        tokenId: "ype_test_001",
        currency: "USD",
        amountMajor: 20,
        amountMinor: 2000,
      }),
    );
    expect(yapeUsd.status).toBe("failed");
    expect(yapeUsd.declineCode).toBe("yape_limit_exceeded");
    expect(fetchSpy).not.toHaveBeenCalled();

    // Yape > S/ 2,000 rejected
    const yapeOver = await culqiPaymentProvider.charge(
      buildBaseChargeReq({
        tokenId: "ype_test_002",
        currency: "PEN",
        amountMajor: 2000.01,
        amountMinor: 200001,
      }),
    );
    expect(yapeOver.status).toBe("failed");
    expect(yapeOver.declineCode).toBe("yape_limit_exceeded");

    // Valid Yape at S/ 2,000 strips installments
    fetchSpy.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        object: "charge",
        id: "chr_test_yape_001",
        paid: true,
        outcome: { type: "venta_exitosa" },
        authorization_code: "YAPE99",
      }),
    });

    const yapeOk = await culqiPaymentProvider.charge(
      buildBaseChargeReq({
        tokenId: "ype_test_003",
        currency: "PEN",
        amountMajor: 2000,
        amountMinor: 200000,
        installments: 6,
      }),
    );

    expect(yapeOk.status).toBe("succeeded");
    expect(yapeOk.paymentSubtype).toBe("yape");
    const sentBody = JSON.parse(fetchSpy.mock.calls[0][1].body);
    expect(sentBody.installments).toBeUndefined();
    expect(sentBody.metadata.payment_intent_id).toBe(
      "11111111-1111-4111-8111-111111111111",
    );
  });

  it("processes card charge success, 3DS REVIEW (201), and 3DS confirmation payload", async () => {
    mockHealthySandboxCreds();

    // 1. 201 REVIEW -> requires_3ds
    fetchSpy.mockResolvedValueOnce({
      ok: true,
      status: 201,
      json: async () => ({
        action_code: "REVIEW",
        merchant_message: "3DS required",
      }),
    });
    const r3ds = await culqiPaymentProvider.charge(buildBaseChargeReq());
    expect(r3ds.status).toBe("requires_3ds");
    expect(r3ds.retryable).toBe(true);

    // 2. Second call with authentication3DS & installments -> 200 approved
    fetchSpy.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        object: "charge",
        id: "chr_test_card_999",
        paid: true,
        authorization_code: "AUTH123",
        reference_code: "REF999",
        outcome: { type: "venta_exitosa", merchant_message: "La operación fue exitosa" },
        source: { iin: { card_brand: "Visa" }, last_four: "4242" },
      }),
    });

    const rOk = await culqiPaymentProvider.charge(
      buildBaseChargeReq({
        installments: 3,
        authentication3DS: {
          eci: "05",
          xid: "xid-1",
          cavv: "cavv-1",
          protocolVersion: "2.1.0",
          directoryServerTransactionId: "ds-tx-1",
        },
      }),
    );

    expect(rOk.status).toBe("succeeded");
    expect(rOk.providerChargeId).toBe("chr_test_card_999");
    expect(rOk.authorizationCode).toBe("AUTH123");
    expect(rOk.cardBrand).toBe("Visa");
    expect(rOk.cardLast4).toBe("4242");
    expect(rOk.paymentSubtype).toBe("card");
    expect(mocks.recordIntegrationSuccess).toHaveBeenCalledWith("culqi", {
      checked: false,
    });

    const sentBody = JSON.parse(fetchSpy.mock.calls[1][1].body);
    expect(sentBody.installments).toBe(3);
    expect(sentBody.authentication_3DS).toEqual({
      eci: "05",
      xid: "xid-1",
      cavv: "cavv-1",
      protocolVersion: "2.1.0",
      directoryServerTransactionId: "ds-tx-1",
    });
    expect(sentBody.antifraud_details.phone_number).toBe("51999888777");
  });

  it("translates Culqi decline codes into detailed Spanish messages and handles timeout/auth errors", async () => {
    mockHealthySandboxCreds();

    const cases = [
      { code: "insufficient_funds", expectText: "Fondos insuficientes" },
      { code: "expired_card", expectText: "vencida" },
      { code: "incorrect_cvv", expectText: "CVV/CVC" },
      { code: "operation_not_permitted", expectText: "compras por internet" },
      { code: "stolen_card", expectText: "seguridad del banco" },
      { code: "limit_exceeded", expectText: "límite de compras" },
      { code: "invalid_transaction", expectText: "no autorizó esta transacción" },
      { code: "do_not_honor", expectText: "no autorizó esta transacción" },
      { code: "contact_issuer", expectText: "no autorizó esta transacción" },
      { code: "issuer_declined", expectText: "no autorizó esta transacción" },
      { code: "restricted_card", expectText: "compras por internet" },
      { code: "issuer_not_available", expectText: "no respondió a tiempo" },
      { code: "processing_error", expectText: "no respondió a tiempo" },
      { code: "security_violation", expectText: "seguridad del banco" },
    ];

    for (const c of cases) {
      fetchSpy.mockResolvedValueOnce({
        ok: false,
        status: 402,
        json: async () => ({
          decline_code: c.code,
          merchant_message: c.code,
        }),
      });
      const res = await culqiPaymentProvider.charge(buildBaseChargeReq());
      expect(res.status).toBe("failed");
      expect(res.userMessage).toContain(c.expectText);
      expect(res.retryable).toBe(true);
    }

    // Guest checkout (buyerId: null) serializes buyer_id as "guest" in Culqi metadata
    fetchSpy.mockResolvedValueOnce({
      ok: true,
      status: 201,
      json: async () => ({
        object: "charge",
        id: "chr_test_guest_ok",
        paid: true,
        outcome: { type: "venta_exitosa" },
        authorization_code: "G001",
      }),
    });
    const rGuest = await culqiPaymentProvider.charge(
      buildBaseChargeReq({ buyerId: null }),
    );
    expect(rGuest.status).toBe("succeeded");
    const lastSentBody = JSON.parse(
      fetchSpy.mock.calls[fetchSpy.mock.calls.length - 1][1].body,
    );
    expect(lastSentBody.metadata.buyer_id).toBe("guest");

    // 401 unauthorized -> retryable false + recordIntegrationFailure("error")
    fetchSpy.mockResolvedValueOnce({
      ok: false,
      status: 401,
      json: async () => ({ merchant_message: "Invalid API key" }),
    });
    const r401 = await culqiPaymentProvider.charge(buildBaseChargeReq());
    expect(r401.retryable).toBe(false);
    expect(mocks.recordIntegrationFailure).toHaveBeenCalledWith(
      "culqi",
      "Invalid API key",
      "error",
    );

    // AbortError timeout -> gateway_timeout
    const abortErr = new Error("Aborted");
    abortErr.name = "AbortError";
    fetchSpy.mockRejectedValueOnce(abortErr);
    const rTimeout = await culqiPaymentProvider.charge(buildBaseChargeReq());
    expect(rTimeout.status).toBe("failed");
    expect(rTimeout.declineCode).toBe("gateway_timeout");
  });

  it("verifies live charges via GET /v2/charges/:id and processes refunds via POST /v2/refunds", async () => {
    mockHealthySandboxCreds();

    // verifyCharge success
    fetchSpy.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        object: "charge",
        id: "chr_live_check_1",
        paid: true,
        amount: 16500,
        currency_code: "PEN",
        authorization_code: "AUT77",
        source: { iin: { card_brand: "Mastercard" }, last_four: "1111" },
      }),
    });
    const verified = await culqiPaymentProvider.verifyCharge!("chr_live_check_1");
    expect(verified.verified).toBe(true);
    expect(verified.amountMinor).toBe(16500);
    expect(verified.currency).toBe("PEN");
    expect(verified.cardBrand).toBe("Mastercard");

    // verifyCharge unpaid -> false
    fetchSpy.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        object: "charge",
        id: "chr_unpaid",
        paid: false,
        capture: false,
        outcome: { type: "venta_denegada" },
      }),
    });
    const unpaid = await culqiPaymentProvider.verifyCharge!("chr_unpaid");
    expect(unpaid.verified).toBe(false);

    // refund success with reason mapping
    fetchSpy.mockResolvedValueOnce({
      ok: true,
      status: 201,
      json: async () => ({ id: "ref_test_001", amount: 16500 }),
    });
    const refundOk = await culqiPaymentProvider.refund!({
      providerChargeId: "chr_live_check_1",
      amountMinor: 16500,
      currency: "PEN",
      reason: "order_creation_failed",
    });
    expect(refundOk.success).toBe(true);
    expect(refundOk.providerRefundId).toBe("ref_test_001");
    const refundBody = JSON.parse(fetchSpy.mock.calls[2][1].body);
    expect(refundBody.reason).toBe("solicitud_comprador");
    expect(refundBody.charge_id).toBe("chr_live_check_1");
  });

  it("enforces fail-closed webhook auth and accepts query secret, Basic Auth, Bearer, and custom header", async () => {
    const payload = JSON.stringify({
      type: "charge.creation.succeeded",
      data: JSON.stringify({
        id: "chr_wh_1",
        amount: 16500,
        currency_code: "PEN",
        authorization_code: "WH88",
        source: { iin: { card_brand: "Visa" }, last_four: "4242" },
        metadata: {
          payment_intent_id: "intent-wh-1",
          idempotency_key: "idem-wh-1",
        },
      }),
    });

    // 1. Fail-closed when webhookSecret is missing
    mockHealthySandboxCreds({ webhookSecret: "" });
    const reqNoConfig = new Request(
      "https://apolena.shop/api/payments/webhooks/culqi",
      { method: "POST", body: payload },
    );
    const resFailClosed = await culqiPaymentProvider.verifyWebhook!(
      reqNoConfig,
      payload,
    );
    expect(resFailClosed.valid).toBe(false);

    mockHealthySandboxCreds({ webhookSecret: DUMMY_WH_SECRET });

    // 2. Wrong secret rejected
    const reqWrong = new Request(
      "https://apolena.shop/api/payments/webhooks/culqi?secret=wrong",
      { method: "POST", body: payload },
    );
    expect(
      (await culqiPaymentProvider.verifyWebhook!(reqWrong, payload)).valid,
    ).toBe(false);

    // 3. Query param ?secret= accepted
    const reqQuery = new Request(
      `https://apolena.shop/api/payments/webhooks/culqi?secret=${DUMMY_WH_SECRET}`,
      { method: "POST", body: payload },
    );
    const resQuery = await culqiPaymentProvider.verifyWebhook!(reqQuery, payload);
    expect(resQuery.valid).toBe(true);
    expect(resQuery.status).toBe("verified");
    expect(resQuery.providerChargeId).toBe("chr_wh_1");
    expect(resQuery.paymentIntentId).toBe("intent-wh-1");
    expect(resQuery.idempotencyKey).toBe("idem-wh-1");
    expect(resQuery.amountMajor).toBe(165);
    expect(resQuery.currency).toBe("PEN");

    // 4. Basic Auth accepted (user:secret)
    const basicHeader = `Basic ${Buffer.from(`culqi:${DUMMY_WH_SECRET}`).toString("base64")}`;
    const reqBasic = new Request(
      "https://apolena.shop/api/payments/webhooks/culqi",
      {
        method: "POST",
        headers: { Authorization: basicHeader },
        body: payload,
      },
    );
    expect(
      (await culqiPaymentProvider.verifyWebhook!(reqBasic, payload)).valid,
    ).toBe(true);

    // 5. Bearer & custom header accepted
    const reqBearer = new Request(
      "https://apolena.shop/api/payments/webhooks/culqi",
      {
        method: "POST",
        headers: { Authorization: `Bearer ${DUMMY_WH_SECRET}` },
        body: payload,
      },
    );
    expect(
      (await culqiPaymentProvider.verifyWebhook!(reqBearer, payload)).valid,
    ).toBe(true);

    const reqHeader = new Request(
      "https://apolena.shop/api/payments/webhooks/culqi",
      {
        method: "POST",
        headers: { "x-culqi-webhook-secret": DUMMY_WH_SECRET },
        body: payload,
      },
    );
    expect(
      (await culqiPaymentProvider.verifyWebhook!(reqHeader, payload)).valid,
    ).toBe(true);

    // 6. Invalid JSON rejected
    const reqBadJson = new Request(
      `https://apolena.shop/api/payments/webhooks/culqi?secret=${DUMMY_WH_SECRET}`,
      { method: "POST", body: "{not-json" },
    );
    expect(
      (await culqiPaymentProvider.verifyWebhook!(reqBadJson, "{not-json")).valid,
    ).toBe(false);
  });

  it("extracts original charge_id on refund webhooks and parses Culqi v2.0 camelCase / unwrapped payloads", async () => {
    mockHealthySandboxCreds();
    const authHeaders = {
      Authorization: `Basic ${Buffer.from(`apolena:${DUMMY_WH_SECRET}`).toString("base64")}`,
    };

    // 1. Wrapped refund webhook (snake_case): MUST extract charge_id (chr_...), NEVER ref_...
    const refundSnakeBody = JSON.stringify({
      type: "refund.creation.succeeded",
      data: {
        object: "refund",
        id: "ref_live_abc123",
        charge_id: "chr_live_original_1",
        amount: 555,
        currency_code: "PEN",
      },
    });
    const resRefundSnake = await culqiPaymentProvider.verifyWebhook!(
      new Request("https://www.apolena.shop/api/payments/webhooks/culqi", {
        method: "POST",
        headers: authHeaders,
        body: refundSnakeBody,
      }),
      refundSnakeBody,
    );
    expect(resRefundSnake.valid).toBe(true);
    expect(resRefundSnake.status).toBe("refunded");
    expect(resRefundSnake.providerChargeId).toBe("chr_live_original_1");
    expect(resRefundSnake.amountMajor).toBe(5.55);

    // 2. Unwrapped refund webhook (camelCase v2.0)
    const refundCamelBody = JSON.stringify({
      object: "refund",
      id: "ref_live_xyz789",
      chargeId: "chr_live_original_2",
      amount: 555,
      currencyCode: "PEN",
    });
    const resRefundCamel = await culqiPaymentProvider.verifyWebhook!(
      new Request("https://www.apolena.shop/api/payments/webhooks/culqi", {
        method: "POST",
        headers: authHeaders,
        body: refundCamelBody,
      }),
      refundCamelBody,
    );
    expect(resRefundCamel.valid).toBe(true);
    expect(resRefundCamel.status).toBe("refunded");
    expect(resRefundCamel.providerChargeId).toBe("chr_live_original_2");
    expect(resRefundCamel.currency).toBe("PEN");

    // 3. Unwrapped Culqi v2.0 camelCase charge payload (matches real CulqiPanel Live log)
    const chargeCamelBody = JSON.stringify({
      object: "charge",
      id: "chr_live_YDaeDwLsAHpjQtoI",
      amount: 555,
      currentAmount: 555,
      currencyCode: "PEN",
      authorizationCode: "587419",
      source: {
        object: "token",
        cardNumber: "455788******2282",
        iin: { cardBrand: "Visa" },
      },
      metadata: {
        paymentIntentId: "intent-live-1",
        idempotencyKey: "idem-live-1",
      },
    });
    const resChargeCamel = await culqiPaymentProvider.verifyWebhook!(
      new Request("https://www.apolena.shop/api/payments/webhooks/culqi", {
        method: "POST",
        headers: authHeaders,
        body: chargeCamelBody,
      }),
      chargeCamelBody,
    );
    expect(resChargeCamel.valid).toBe(true);
    expect(resChargeCamel.status).toBe("verified");
    expect(resChargeCamel.eventType).toBe("charge.creation.succeeded");
    expect(resChargeCamel.providerChargeId).toBe("chr_live_YDaeDwLsAHpjQtoI");
    expect(resChargeCamel.currency).toBe("PEN");
    expect(resChargeCamel.amountMajor).toBe(5.55);
    expect(resChargeCamel.authorizationCode).toBe("587419");
    expect(resChargeCamel.cardBrand).toBe("Visa");
    expect(resChargeCamel.cardLast4).toBe("2282");
    expect(resChargeCamel.paymentIntentId).toBe("intent-live-1");
    expect(resChargeCamel.idempotencyKey).toBe("idem-live-1");
  });

  it("registers future stub providers cleanly in PAYMENT_PROVIDER_REGISTRY", async () => {
    expect(getPaymentProvider("culqi")?.id).toBe("culqi");
    expect(getPaymentProvider("paypal")?.id).toBe("paypal");
    expect(getPaymentProvider("mercadopago")?.id).toBe("mercadopago");
    expect(getPaymentProvider("pagoefectivo")?.id).toBe("pagoefectivo");
    expect(getPaymentProvider("unknown")).toBeNull();

    for (const stub of [
      paypalPaymentProvider,
      mercadopagoPaymentProvider,
      pagoefectivoPaymentProvider,
    ]) {
      expect(await stub.getPublicConfig()).toBeNull();
      const res = await stub.charge(buildBaseChargeReq({ provider: stub.id }));
      expect(res.status).toBe("failed");
      expect(res.declineCode).toBe("provider_not_enabled");
      expect(res.retryable).toBe(false);
    }
  });
});
