import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => {
  const tx = {};
  return {
    tx,
    isDatabaseConfigured: vi.fn(() => true),
    prisma: {
      $transaction: vi.fn(async (cb: (client: any) => Promise<any>) => cb(tx)),
      paymentIntent: {
        findUnique: vi.fn(),
        findFirst: vi.fn(),
      },
      paymentTransaction: {
        findFirst: vi.fn(),
        update: vi.fn(),
      },
    },
    getAuthoritativeSessionUser: vi.fn(),
    findOrderById: vi.fn(),
    prepareOrderAssetsBeforePayment: vi.fn(),
    materializeOrderInTransaction: vi.fn(),
    runPostOrderSideEffects: vi.fn(),
    createOrderWithSplitPayment: vi.fn(),
    getOrdersByBuyer: vi.fn(),
    enrichOrderItemsWithMasterArt: vi.fn(),
    sanitizeOrderArtworkForBuyer: vi.fn((o: any) => o),
    sendOrderPurchaseMetaCapi: vi.fn(),
    computeAuthoritativeCheckoutQuote: vi.fn(),
    findExistingOrderByIdempotencyKey: vi.fn(),
    acquireChargeLock: vi.fn(() => true),
    releaseChargeLock: vi.fn(),
    acquireOrResumePaymentIntent: vi.fn(),
    finalizePaymentIntentOrder: vi.fn(),
    markIntentRequiresAction: vi.fn(),
    markIntentFailedAndReleaseCoupon: vi.fn(),
    recordGatewayApprovalAndFinalize: vi.fn(),
    authorizeIntentFromWebhookAndFinalize: vi.fn(),
    markIntentRefundedFromWebhook: vi.fn(),
    getPaymentProvider: vi.fn(),
    reserveCouponUsageTx: vi.fn(),
  };
});

vi.mock("@/lib/prisma", () => ({
  prisma: mocks.prisma,
  isDatabaseConfigured: mocks.isDatabaseConfigured,
}));

vi.mock("@/lib/db-service", () => ({
  getAuthoritativeSessionUser: mocks.getAuthoritativeSessionUser,
  findOrderById: mocks.findOrderById,
  prepareOrderAssetsBeforePayment: mocks.prepareOrderAssetsBeforePayment,
  materializeOrderInTransaction: mocks.materializeOrderInTransaction,
  runPostOrderSideEffects: mocks.runPostOrderSideEffects,
  createOrderWithSplitPayment: mocks.createOrderWithSplitPayment,
  getOrdersByBuyer: mocks.getOrdersByBuyer,
}));

vi.mock("@/lib/order-creation-helpers", () => ({
  enrichOrderItemsWithMasterArt: mocks.enrichOrderItemsWithMasterArt,
  sanitizeOrderArtworkForBuyer: mocks.sanitizeOrderArtworkForBuyer,
  sendOrderPurchaseMetaCapi: mocks.sendOrderPurchaseMetaCapi,
}));

vi.mock("@/lib/payments/authoritative-quote", () => ({
  computeAuthoritativeCheckoutQuote: mocks.computeAuthoritativeCheckoutQuote,
}));

vi.mock("@/lib/payments/idempotency", () => ({
  findExistingOrderByIdempotencyKey: mocks.findExistingOrderByIdempotencyKey,
  acquireChargeLock: mocks.acquireChargeLock,
  releaseChargeLock: mocks.releaseChargeLock,
}));

vi.mock("@/lib/payments/payment-orchestrator", () => ({
  acquireOrResumePaymentIntent: mocks.acquireOrResumePaymentIntent,
  finalizePaymentIntentOrder: mocks.finalizePaymentIntentOrder,
  markIntentRequiresAction: mocks.markIntentRequiresAction,
  markIntentFailedAndReleaseCoupon: mocks.markIntentFailedAndReleaseCoupon,
  recordGatewayApprovalAndFinalize: mocks.recordGatewayApprovalAndFinalize,
  authorizeIntentFromWebhookAndFinalize:
    mocks.authorizeIntentFromWebhookAndFinalize,
  markIntentRefundedFromWebhook: mocks.markIntentRefundedFromWebhook,
}));

vi.mock("@/lib/payments/registry", () => ({
  getPaymentProvider: mocks.getPaymentProvider,
}));

vi.mock("@/lib/coupons", () => ({
  reserveCouponUsageTx: mocks.reserveCouponUsageTx,
}));

import { POST as chargePOST } from "@/app/api/payments/charge/route";
import { POST as webhookPOST } from "@/app/api/payments/webhooks/[provider]/route";
import { POST as cancelPOST } from "@/app/api/payments/cancel/route";
import { POST as ordersPOST } from "@/app/api/orders/route";

const BUYER_USER = {
  id: "11111111-1111-4111-8111-111111111111",
  email: "ana@example.com",
  role: "user",
};
const IDEM_KEY = "22222222-2222-4222-8222-222222222222";
const INTENT_ID = "33333333-3333-4333-8333-333333333333";
const ORDER_ID = "44444444-4444-4444-8444-444444444444";

function validChargeBody(overrides: Record<string, unknown> = {}) {
  return {
    provider: "culqi",
    currency: "PEN",
    idempotencyKey: IDEM_KEY,
    tokenId: "tkn_test_001",
    coupon_code: null,
    items: [
      {
        product_id: "prod-1",
        quantity: 1,
        unit_price: 165,
        generated_art_url: "https://storage.example/art.jpg",
        customizations: { size_id: "size-30x40" },
      },
    ],
    shipping: {
      name: "Ana Perez",
      phone: "999888777",
      email: "ana@example.com",
      address: "Av. Pardo 450",
      department: "Lima",
      province: "Lima",
      district: "Miraflores",
      document_type: "DNI",
      document_number: "12345678",
    },
    invoice: {
      type: "boleta",
      number: "12345678",
    },
    ...overrides,
  };
}

function makeJsonReq(url: string, body: unknown): Request {
  return new Request(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("API Route: POST /api/payments/charge", () => {
  const mockAdapter = {
    id: "culqi",
    name: "Culqi",
    flow: "embedded_modal",
    supportedCurrencies: ["PEN", "USD"],
    getPublicConfig: vi.fn(),
    charge: vi.fn(),
    refund: vi.fn(),
    verifyCharge: vi.fn(),
    verifyWebhook: vi.fn(),
  };

  beforeEach(() => {
    mocks.isDatabaseConfigured.mockReturnValue(true);
    mocks.getAuthoritativeSessionUser.mockResolvedValue(BUYER_USER);
    mocks.findExistingOrderByIdempotencyKey.mockResolvedValue(null);
    mocks.getPaymentProvider.mockReturnValue(mockAdapter);
    mockAdapter.charge.mockReset();
    mocks.computeAuthoritativeCheckoutQuote.mockResolvedValue({
      currency: "PEN",
      subtotalPen: 165,
      discountAmountPen: 0,
      shippingCostPen: 0,
      totalPen: 165,
      totalInCurrency: 165,
      amountMinor: 16500,
      isCourtesyOrder: false,
      appliedCouponCode: null,
      itemsSummary: [
        {
          index: 0,
          productId: "prod-1",
          productType: "cuadros_personalizados",
          quantity: 1,
          unitPricePen: 165,
          originalSizePricePen: 165,
          catalogDiscountPen: 0,
          catalogDiscountLabel: null,
          allowCouponStacking: true,
          framePricePen: 0,
          finishPricePen: 0,
          subtotalPen: 165,
        },
      ],
      quoteToken: "qt-1",
    });
    mocks.enrichOrderItemsWithMasterArt.mockImplementation(async (items: any[]) => items);
    mocks.prepareOrderAssetsBeforePayment.mockResolvedValue({
      order_id: ORDER_ID,
      package_id: "pkg-1",
      buyer_id: BUYER_USER.id,
      payment_method: "culqi",
      shipping_cost: 0,
      operation_number: null,
      proof_image_url: null,
      notes: null,
      app_url: "https://apolena.shop",
      coupon_code: null,
      prevalidated_coupon: null,
      items: [
        {
          id: "item-1",
          package_id: "pkg-1",
          product_id: "prod-1",
          product_type: "cuadros_personalizados",
          generation_job_id: null,
          generation_job_settings: null,
          quantity: 1,
          unit_price: 165,
          subtotal: 165,
          pet_photo_url: null,
          generated_art_url: "https://storage.example/art.jpg",
          customizations: { size_id: "size-30x40" },
        },
      ],
      shipping: validChargeBody().shipping,
      invoice: {
        type: "boleta",
        doc_type: "DNI",
        number: "12345678",
        legal_name: "Ana Perez",
        tax_address: "Av. Pardo 450",
      },
      admin_emails: ["admin@apolena.shop"],
      whatsapp_support: "993920853",
      payment_config_snapshot: {},
    });
    mocks.acquireOrResumePaymentIntent.mockResolvedValue({
      state: "acquired",
      intentId: INTENT_ID,
    });
    mocks.sendOrderPurchaseMetaCapi.mockResolvedValue("meta-evt-1");
    mocks.prisma.paymentIntent.findUnique.mockResolvedValue(null);
  });

  it("supports guest checkout (buyer_id: null) and rejects invalid payloads (400)", async () => {
    mocks.getAuthoritativeSessionUser.mockResolvedValueOnce(null);
    mockAdapter.charge.mockResolvedValueOnce({
      status: "succeeded",
      provider: "culqi",
      providerChargeId: "chr_guest_1",
      currency: "PEN",
      amountMajor: 165,
      amountMinor: 16500,
      userMessage: "Aprobado",
      retryable: false,
    });
    mocks.recordGatewayApprovalAndFinalize.mockResolvedValueOnce({
      outcome: "succeeded",
      order: { id: ORDER_ID, tracking_id: "TRK-GUEST-1" },
    });

    const rGuest = await chargePOST(
      makeJsonReq("https://apolena.shop/api/payments/charge", validChargeBody()),
    );
    expect(rGuest.status).toBe(200);
    const guestJson = await rGuest.json();
    expect(guestJson.status).toBe("succeeded");
    expect(guestJson.isGuestOrder).toBe(true);
    expect(mocks.acquireOrResumePaymentIntent).toHaveBeenCalledWith(
      expect.objectContaining({ buyerId: null }),
    );

    const r400 = await chargePOST(
      makeJsonReq("https://apolena.shop/api/payments/charge", {
        ...validChargeBody(),
        idempotencyKey: "not-a-uuid",
      }),
    );
    expect(r400.status).toBe(400);
    expect((await r400.json()).declineCode).toBe("validation_error");
  });

  it("returns idempotent replay (200) without charging again when order already exists", async () => {
    mocks.findExistingOrderByIdempotencyKey.mockResolvedValueOnce({
      id: ORDER_ID,
      tracking_id: "TRK-EXISTING",
    });

    const res = await chargePOST(
      makeJsonReq("https://apolena.shop/api/payments/charge", validChargeBody()),
    );
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.idempotentReplay).toBe(true);
    expect(data.trackingId).toBe("TRK-EXISTING");
    expect(mockAdapter.charge).not.toHaveBeenCalled();
  });

  it("handles in_progress (409), needs_reconciliation (409), and auto-recovers needs_finalization (200) without re-charging", async () => {
    mocks.acquireOrResumePaymentIntent.mockResolvedValueOnce({
      state: "in_progress",
      intentId: INTENT_ID,
    });
    const r409 = await chargePOST(
      makeJsonReq("https://apolena.shop/api/payments/charge", validChargeBody()),
    );
    expect(r409.status).toBe(409);
    expect((await r409.json()).declineCode).toBe("charge_in_progress");
    expect(mockAdapter.charge).not.toHaveBeenCalled();

    mocks.acquireOrResumePaymentIntent.mockResolvedValueOnce({
      state: "needs_reconciliation",
      intentId: INTENT_ID,
      chargeId: "chr_orphan_99",
    });
    const rRecon = await chargePOST(
      makeJsonReq("https://apolena.shop/api/payments/charge", validChargeBody()),
    );
    expect(rRecon.status).toBe(409);
    expect((await rRecon.json()).chargeId).toBe("chr_orphan_99");
    expect(mockAdapter.charge).not.toHaveBeenCalled();

    mocks.acquireOrResumePaymentIntent.mockResolvedValueOnce({
      state: "needs_finalization",
      intentId: INTENT_ID,
    });
    mocks.finalizePaymentIntentOrder.mockResolvedValueOnce({
      order: { id: ORDER_ID, tracking_id: "TRK-RECOVERED" },
      alreadyFinalized: false,
    });
    const rRecover = await chargePOST(
      makeJsonReq("https://apolena.shop/api/payments/charge", validChargeBody()),
    );
    expect(rRecover.status).toBe(200);
    expect((await rRecover.json()).trackingId).toBe("TRK-RECOVERED");
    expect(mockAdapter.charge).not.toHaveBeenCalled();
  });

  it("handles 3DS retry with last-use coupon by reusing frozen PaymentIntent snapshot WITHOUT calling computeAuthoritativeCheckoutQuote", async () => {
    mocks.prisma.paymentIntent.findUnique.mockResolvedValueOnce({
      buyer_id: BUYER_USER.id,
      status: "requires_action",
      currency: "PEN",
      amount_major: 82.5,
      amount_minor: 8250,
      total_pen: 82.5,
      shipping_cost_pen: 0,
      discount_amount_pen: 82.5,
      coupon_code: "ONEUSE50",
      order_snapshot: {
        order_id: ORDER_ID,
        package_id: "pkg-1",
        buyer_id: BUYER_USER.id,
        payment_method: "culqi",
        shipping_cost: 0,
        coupon_code: "ONEUSE50",
        prevalidated_coupon: { id: "cp-1", code: "ONEUSE50", type: "percentage", value: 50 },
        items: [
          {
            id: "item-1",
            package_id: "pkg-1",
            product_id: "prod-1",
            product_type: "cuadros_personalizados",
            generation_job_id: null,
            generation_job_settings: null,
            quantity: 1,
            unit_price: 165,
            subtotal: 165,
            pet_photo_url: null,
            generated_art_url: "https://storage.example/frozen-art.jpg",
            customizations: { size_id: "size-30x40" },
          },
        ],
        shipping: validChargeBody().shipping,
        invoice: { type: "boleta", doc_type: "DNI", number: "12345678", legal_name: "Ana Perez", tax_address: "Av. Pardo 450" },
      },
    });

    mockAdapter.charge.mockResolvedValueOnce({
      status: "succeeded",
      provider: "culqi",
      providerChargeId: "chr_3ds_ok",
      authorizationCode: "3DSOK",
      currency: "PEN",
      amountMajor: 82.5,
      amountMinor: 8250,
      cardBrand: "Visa",
      cardLast4: "4242",
      paymentSubtype: "card",
      userMessage: "Aprobado",
      retryable: false,
    });
    mocks.recordGatewayApprovalAndFinalize.mockResolvedValueOnce({
      outcome: "succeeded",
      order: { id: ORDER_ID, tracking_id: "TRK-3DS-OK" },
    });

    const res = await chargePOST(
      makeJsonReq(
        "https://apolena.shop/api/payments/charge",
        validChargeBody({
          coupon_code: "ONEUSE50",
          authentication3DS: {
            eci: "05",
            xid: "xid-1",
            cavv: "cavv-1",
            protocolVersion: "2.1.0",
          },
        }),
      ),
    );

    expect(res.status).toBe(200);
    expect(mocks.computeAuthoritativeCheckoutQuote).not.toHaveBeenCalled();
    expect(mocks.prepareOrderAssetsBeforePayment).not.toHaveBeenCalled();
    expect(mockAdapter.charge).toHaveBeenCalledWith(
      expect.objectContaining({
        amountMinor: 8250,
        paymentIntentId: INTENT_ID,
      }),
    );
  });

  it("handles requires_3ds, declined card (402 + coupon release), auto_refunded (500), and needs_reconciliation (500)", async () => {
    // 1. requires_3ds
    mockAdapter.charge.mockResolvedValueOnce({
      status: "requires_3ds",
      provider: "culqi",
      currency: "PEN",
      amountMajor: 165,
      amountMinor: 16500,
      userMessage: "Valida 3DS",
      retryable: true,
    });
    const r3ds = await chargePOST(
      makeJsonReq("https://apolena.shop/api/payments/charge", validChargeBody()),
    );
    expect(r3ds.status).toBe(200);
    expect((await r3ds.json()).status).toBe("requires_3ds");
    expect(mocks.markIntentRequiresAction).toHaveBeenCalledWith(
      INTENT_ID,
      expect.any(Object),
    );

    // 2. Declined card -> 402 + release coupon
    mockAdapter.charge.mockResolvedValueOnce({
      status: "failed",
      provider: "culqi",
      currency: "PEN",
      amountMajor: 165,
      amountMinor: 16500,
      declineCode: "insufficient_funds",
      userMessage: "Fondos insuficientes.",
      retryable: true,
    });
    const r402 = await chargePOST(
      makeJsonReq("https://apolena.shop/api/payments/charge", validChargeBody()),
    );
    expect(r402.status).toBe(402);
    expect(mocks.markIntentFailedAndReleaseCoupon).toHaveBeenCalledWith(
      INTENT_ID,
      expect.any(Object),
    );

    // 3. Approved then DB failure + auto-refunded
    mockAdapter.charge.mockResolvedValueOnce({
      status: "succeeded",
      provider: "culqi",
      providerChargeId: "chr_refunded_1",
      currency: "PEN",
      amountMajor: 165,
      amountMinor: 16500,
      userMessage: "OK",
      retryable: false,
    });
    mocks.recordGatewayApprovalAndFinalize.mockResolvedValueOnce({
      outcome: "auto_refunded",
      refundId: "ref_001",
      error: "DB down",
    });
    const rAutoRefund = await chargePOST(
      makeJsonReq("https://apolena.shop/api/payments/charge", validChargeBody()),
    );
    expect(rAutoRefund.status).toBe(500);
    const autoJson = await rAutoRefund.json();
    expect(autoJson.code).toBe("order_error_auto_refunded");
    expect(autoJson.refundId).toBe("ref_001");
    expect(autoJson.retryable).toBe(true);

    // 4. Approved then DB failure + needs_reconciliation
    mockAdapter.charge.mockResolvedValueOnce({
      status: "succeeded",
      provider: "culqi",
      providerChargeId: "chr_recon_1",
      currency: "PEN",
      amountMajor: 165,
      amountMinor: 16500,
      userMessage: "OK",
      retryable: false,
    });
    mocks.recordGatewayApprovalAndFinalize.mockResolvedValueOnce({
      outcome: "needs_reconciliation",
      chargeId: "chr_recon_1",
      error: "DB & refund failed",
    });
    const rReconErr = await chargePOST(
      makeJsonReq("https://apolena.shop/api/payments/charge", validChargeBody()),
    );
    expect(rReconErr.status).toBe(500);
    const reconJson = await rReconErr.json();
    expect(reconJson.code).toBe("post_payment_order_error");
    expect(reconJson.chargeId).toBe("chr_recon_1");
    expect(reconJson.retryable).toBe(false);
  });
});

describe("API Route: POST /api/payments/webhooks/[provider]", () => {
  const mockAdapter = {
    id: "culqi",
    verifyWebhook: vi.fn(),
    verifyCharge: vi.fn(),
  };

  beforeEach(() => {
    mocks.isDatabaseConfigured.mockReturnValue(true);
    mocks.getPaymentProvider.mockReturnValue(mockAdapter);
    mockAdapter.verifyWebhook.mockReset();
    mockAdapter.verifyCharge.mockReset();
    mocks.prisma.paymentIntent.findFirst.mockReset();
    mocks.prisma.paymentTransaction.findFirst.mockResolvedValue(null);
    mocks.authorizeIntentFromWebhookAndFinalize.mockReset();
    mocks.markIntentRefundedFromWebhook.mockReset();
    mocks.markIntentFailedAndReleaseCoupon.mockReset();
  });

  it("returns 404 for unknown provider and 401 for invalid signature", async () => {
    mocks.getPaymentProvider.mockReturnValueOnce(null);
    const r404 = await webhookPOST(
      new NextRequest("https://apolena.shop/api/payments/webhooks/unknown", {
        method: "POST",
        body: "{}",
      }),
      { params: { provider: "unknown" } },
    );
    expect(r404.status).toBe(404);

    mockAdapter.verifyWebhook.mockResolvedValueOnce({
      valid: false,
      reason: "Invalid secret",
    });
    const r401 = await webhookPOST(
      new NextRequest("https://apolena.shop/api/payments/webhooks/culqi", {
        method: "POST",
        body: "{}",
      }),
      { params: { provider: "culqi" } },
    );
    expect(r401.status).toBe(401);
  });

  it("blocks webhook order creation if live verifyCharge fails or amount/currency mismatches", async () => {
    mockAdapter.verifyWebhook.mockResolvedValue({
      valid: true,
      eventType: "charge.creation.succeeded",
      providerChargeId: "chr_fake",
      paymentIntentId: INTENT_ID,
      status: "verified",
    });
    mocks.prisma.paymentIntent.findFirst.mockResolvedValue({
      id: INTENT_ID,
      status: "processing",
      order_id: null,
      provider_charge_id: null,
      currency: "PEN",
      amount_minor: 16500,
      amount_major: 165,
    });

    // 1. Live provider check says unpaid
    mockAdapter.verifyCharge.mockResolvedValueOnce({
      verified: false,
      error: "Not paid",
    });
    const rUnverified = await webhookPOST(
      new NextRequest("https://apolena.shop/api/payments/webhooks/culqi", {
        method: "POST",
        body: "{}",
      }),
      { params: { provider: "culqi" } },
    );
    expect((await rUnverified.json()).ignored).toBe("charge_not_verified_at_provider");
    expect(mocks.authorizeIntentFromWebhookAndFinalize).not.toHaveBeenCalled();

    // 2. Live provider check returns tampered lower amount (S/ 10 instead of S/ 165)
    mockAdapter.verifyCharge.mockResolvedValueOnce({
      verified: true,
      amountMinor: 1000,
      currency: "PEN",
    });
    const rMismatch = await webhookPOST(
      new NextRequest("https://apolena.shop/api/payments/webhooks/culqi", {
        method: "POST",
        body: "{}",
      }),
      { params: { provider: "culqi" } },
    );
    expect((await rMismatch.json()).ignored).toBe("amount_or_currency_mismatch");
    expect(mocks.authorizeIntentFromWebhookAndFinalize).not.toHaveBeenCalled();
  });

  it("self-heals order when live verifyCharge confirms exact amount and handles refund/failed webhooks", async () => {
    mocks.prisma.paymentIntent.findFirst.mockResolvedValue({
      id: INTENT_ID,
      status: "processing",
      order_id: null,
      provider_charge_id: null,
      currency: "PEN",
      amount_minor: 16500,
      amount_major: 165,
    });

    // 1. Verified webhook + matching live check -> finalizes order
    mockAdapter.verifyWebhook.mockResolvedValueOnce({
      valid: true,
      eventType: "charge.creation.succeeded",
      providerChargeId: "chr_real_1",
      paymentIntentId: INTENT_ID,
      status: "verified",
    });
    mockAdapter.verifyCharge.mockResolvedValueOnce({
      verified: true,
      amountMinor: 16500,
      currency: "PEN",
      authorizationCode: "AUT55",
      cardBrand: "Visa",
      cardLast4: "4242",
    });
    mocks.authorizeIntentFromWebhookAndFinalize.mockResolvedValueOnce({
      orderId: ORDER_ID,
    });

    const rOk = await webhookPOST(
      new NextRequest("https://apolena.shop/api/payments/webhooks/culqi", {
        method: "POST",
        body: "{}",
      }),
      { params: { provider: "culqi" } },
    );
    expect(rOk.status).toBe(200);
    expect((await rOk.json()).autoFinalizedOrderId).toBe(ORDER_ID);

    // 2. Refunded webhook -> markIntentRefundedFromWebhook
    mockAdapter.verifyWebhook.mockResolvedValueOnce({
      valid: true,
      eventType: "refund.creation.succeeded",
      providerChargeId: "chr_real_1",
      paymentIntentId: INTENT_ID,
      status: "refunded",
    });
    await webhookPOST(
      new NextRequest("https://apolena.shop/api/payments/webhooks/culqi", {
        method: "POST",
        body: "{}",
      }),
      { params: { provider: "culqi" } },
    );
    expect(mocks.markIntentRefundedFromWebhook).toHaveBeenCalledWith(
      INTENT_ID,
      "refund.creation.succeeded",
    );

    // 3. Failed webhook -> markIntentFailedAndReleaseCoupon
    mockAdapter.verifyWebhook.mockResolvedValueOnce({
      valid: true,
      eventType: "charge.creation.failed",
      providerChargeId: "chr_fail_1",
      paymentIntentId: INTENT_ID,
      status: "failed",
    });
    await webhookPOST(
      new NextRequest("https://apolena.shop/api/payments/webhooks/culqi", {
        method: "POST",
        body: "{}",
      }),
      { params: { provider: "culqi" } },
    );
    expect(mocks.markIntentFailedAndReleaseCoupon).toHaveBeenCalledWith(
      INTENT_ID,
      { error: "charge.creation.failed" },
    );
  });
});

describe("API Route: POST /api/payments/cancel & POST /api/orders (Courtesy)", () => {
  beforeEach(() => {
    mocks.isDatabaseConfigured.mockReturnValue(true);
    mocks.getAuthoritativeSessionUser.mockResolvedValue(BUYER_USER);
    mocks.prisma.paymentIntent.findUnique.mockReset();
    mocks.markIntentFailedAndReleaseCoupon.mockReset();
    mocks.computeAuthoritativeCheckoutQuote.mockReset();
    mocks.reserveCouponUsageTx.mockReset();
    mocks.materializeOrderInTransaction.mockReset();
    mocks.runPostOrderSideEffects.mockResolvedValue(undefined);
    mocks.sendOrderPurchaseMetaCapi.mockResolvedValue(null);
  });

  it("releases coupon immediately on 3DS cancel, forbids wrong buyer (403), and ignores succeeded intents", async () => {
    // Wrong buyer -> 403
    mocks.prisma.paymentIntent.findUnique.mockResolvedValueOnce({
      id: INTENT_ID,
      buyer_id: "99999999-9999-4999-8999-999999999999",
      status: "requires_action",
    });
    const r403 = await cancelPOST(
      makeJsonReq("https://apolena.shop/api/payments/cancel", {
        idempotencyKey: IDEM_KEY,
        reason: "3ds_cancelled",
      }),
    );
    expect(r403.status).toBe(403);

    // Valid buyer & requires_action -> released: true
    mocks.prisma.paymentIntent.findUnique.mockResolvedValueOnce({
      id: INTENT_ID,
      buyer_id: BUYER_USER.id,
      status: "requires_action",
    });
    const rReleased = await cancelPOST(
      makeJsonReq("https://apolena.shop/api/payments/cancel", {
        idempotencyKey: IDEM_KEY,
        reason: "3ds_cancelled",
      }),
    );
    expect((await rReleased.json()).released).toBe(true);
    expect(mocks.markIntentFailedAndReleaseCoupon).toHaveBeenCalledWith(
      INTENT_ID,
      { error: "3ds_cancelled" },
    );

    // Already succeeded -> never cancelled
    mocks.markIntentFailedAndReleaseCoupon.mockClear();
    mocks.prisma.paymentIntent.findUnique.mockResolvedValueOnce({
      id: INTENT_ID,
      buyer_id: BUYER_USER.id,
      status: "succeeded",
    });
    const rPaid = await cancelPOST(
      makeJsonReq("https://apolena.shop/api/payments/cancel", {
        idempotencyKey: IDEM_KEY,
      }),
    );
    expect((await rPaid.json()).released).toBe(false);
    expect(mocks.markIntentFailedAndReleaseCoupon).not.toHaveBeenCalled();
  });

  it("restricts POST /api/orders strictly to server-verified S/ 0.00 courtesy orders with atomic coupon reservation", async () => {
    const courtesyPayload = {
      payment_method: "courtesy",
      coupon_code: "REGALO100",
      items: [
        {
          product_id: "prod-1",
          quantity: 1,
          unit_price: 165,
          generated_art_url: "https://storage.example/art.jpg",
          customizations: { size_id: "size-30x40" },
        },
      ],
      shipping: validChargeBody().shipping,
      invoice: { type: "boleta", number: "12345678" },
    };

    // 1. Non-courtesy method rejected (400)
    const rNonCourtesy = await ordersPOST(
      makeJsonReq("https://apolena.shop/api/orders", {
        ...courtesyPayload,
        payment_method: "yape",
      }),
    );
    expect(rNonCourtesy.status).toBe(400);

    // 2. Quote totalPen > 0 rejected (400)
    mocks.computeAuthoritativeCheckoutQuote.mockResolvedValueOnce({
      isCourtesyOrder: false,
      totalPen: 20,
      shippingCostPen: 20,
      appliedCouponCode: "REGALO100",
      itemsSummary: [],
    });
    const rHasBalance = await ordersPOST(
      makeJsonReq("https://apolena.shop/api/orders", courtesyPayload),
    );
    expect(rHasBalance.status).toBe(400);

    // 3. Valid S/ 0.00 courtesy order -> reserves coupon atomically inside $transaction + materializes order
    mocks.computeAuthoritativeCheckoutQuote.mockResolvedValueOnce({
      isCourtesyOrder: true,
      totalPen: 0,
      shippingCostPen: 0,
      appliedCouponCode: "REGALO100",
      itemsSummary: [
        {
          index: 0,
          productId: "prod-1",
          productType: "cuadros_personalizados",
          quantity: 1,
          unitPricePen: 165,
          originalSizePricePen: 165,
          catalogDiscountPen: 0,
          catalogDiscountLabel: null,
          allowCouponStacking: true,
          framePricePen: 0,
          finishPricePen: 0,
          subtotalPen: 165,
        },
      ],
    });
    mocks.enrichOrderItemsWithMasterArt.mockResolvedValueOnce(courtesyPayload.items);
    mocks.prepareOrderAssetsBeforePayment.mockResolvedValueOnce({
      order_id: ORDER_ID,
      items: [
        {
          id: "item-1",
          package_id: "pkg-1",
          product_id: "prod-1",
          product_type: "cuadros_personalizados",
          generation_job_id: null,
          generation_job_settings: null,
          quantity: 1,
          unit_price: 165,
          subtotal: 165,
          pet_photo_url: null,
          generated_art_url: "https://storage.example/art.jpg",
          customizations: { size_id: "size-30x40" },
        },
      ],
    });
    mocks.reserveCouponUsageTx.mockResolvedValueOnce({
      ok: true,
      coupon: { id: "cp-100", code: "REGALO100", type: "percentage", value: 100 },
    });
    mocks.materializeOrderInTransaction.mockResolvedValueOnce({
      order: { id: ORDER_ID, tracking_id: "TRK-COURTESY", payment_status: "paid_full" },
      queuedEmailIds: ["e1", "e2"],
      generationJobsToDismiss: [],
      resolvedItemProductType: "cuadros_personalizados",
      emailPayloads: [],
    });

    const rOk = await ordersPOST(
      makeJsonReq("https://apolena.shop/api/orders", courtesyPayload),
    );
    expect(rOk.status).toBe(200);
    const okJson = await rOk.json();
    expect(okJson.trackingId).toBe("TRK-COURTESY");
    expect(mocks.reserveCouponUsageTx).toHaveBeenCalledTimes(1);
    expect(mocks.materializeOrderInTransaction).toHaveBeenCalledTimes(1);
    expect(mocks.runPostOrderSideEffects).toHaveBeenCalledTimes(1);
  });
});
