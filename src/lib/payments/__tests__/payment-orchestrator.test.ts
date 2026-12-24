import { beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "@prisma/client";
import type { AuthoritativeQuoteResult } from "@/lib/payments/authoritative-quote";
import type {
  ChargePaymentResult,
  PaymentProviderAdapter,
} from "@/lib/payments/types";
import type { PreparedOrderSnapshot } from "@/lib/db-service";

const mocks = vi.hoisted(() => {
  const tx = {
    $queryRaw: vi.fn(),
    paymentIntent: {
      create: vi.fn(),
      update: vi.fn(),
      findUnique: vi.fn(),
    },
    paymentTransaction: {
      updateMany: vi.fn(),
    },
    order: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    orderPackage: {
      updateMany: vi.fn(),
    },
    orderItem: {
      updateMany: vi.fn(),
    },
  };

  return {
    tx,
    isDatabaseConfigured: vi.fn(() => true),
    prisma: {
      $transaction: vi.fn(async (cb: (client: typeof tx) => Promise<any>) => cb(tx)),
      paymentIntent: {
        findUnique: vi.fn(),
        findMany: vi.fn(),
        update: vi.fn(),
        updateMany: vi.fn(),
        count: vi.fn(),
      },
    },
    reserveCouponUsageTx: vi.fn(),
    releaseCouponUsageTx: vi.fn(),
    materializeOrderInTransaction: vi.fn(),
    runPostOrderSideEffects: vi.fn(),
    findOrderById: vi.fn(),
    enqueueEmail: vi.fn(),
    broadcastAdminOrderEvent: vi.fn(),
  };
});

vi.mock("@/lib/prisma", () => ({
  prisma: mocks.prisma,
  isDatabaseConfigured: mocks.isDatabaseConfigured,
}));

vi.mock("@/lib/coupons", () => ({
  reserveCouponUsageTx: mocks.reserveCouponUsageTx,
  releaseCouponUsageTx: mocks.releaseCouponUsageTx,
}));

vi.mock("@/lib/db-service", () => ({
  materializeOrderInTransaction: mocks.materializeOrderInTransaction,
  runPostOrderSideEffects: mocks.runPostOrderSideEffects,
  findOrderById: mocks.findOrderById,
  enqueueEmail: mocks.enqueueEmail,
}));

vi.mock("@/lib/realtime-broadcast", () => ({
  broadcastAdminOrderEvent: mocks.broadcastAdminOrderEvent,
}));

import {
  acquireOrResumePaymentIntent,
  authorizeIntentFromWebhookAndFinalize,
  finalizePaymentIntentOrder,
  markIntentFailedAndReleaseCoupon,
  markIntentRefundedFromWebhook,
  markIntentRequiresAction,
  reconcilePaymentIntents,
  recordGatewayApprovalAndFinalize,
} from "@/lib/payments/payment-orchestrator";

const BUYER_ID = "11111111-1111-4111-8111-111111111111";
const OTHER_BUYER_ID = "99999999-9999-4999-8999-999999999999";
const INTENT_ID = "22222222-2222-4222-8222-222222222222";
const IDEMPOTENCY_KEY = "33333333-3333-4333-8333-333333333333";
const ORDER_ID = "44444444-4444-4444-8444-444444444444";

function buildSnapshot(overrides: Partial<PreparedOrderSnapshot> = {}): PreparedOrderSnapshot {
  return {
    order_id: ORDER_ID,
    package_id: "55555555-5555-4555-8555-555555555555",
    buyer_id: BUYER_ID,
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
        id: "66666666-6666-4666-8666-666666666666",
        package_id: "55555555-5555-4555-8555-555555555555",
        product_id: "77777777-7777-4777-8777-777777777777",
        product_type: "cuadros_personalizados",
        generation_job_id: null,
        generation_job_settings: null,
        quantity: 1,
        unit_price: 165,
        subtotal: 165,
        pet_photo_url: "https://storage.example/pet.jpg",
        generated_art_url: "https://storage.example/art.jpg",
        customizations: {
          size_id: "size-30x40",
          allow_coupon_stacking: true,
        } as unknown as PreparedOrderSnapshot["items"][number]["customizations"],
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
      reference: "",
      document_type: "DNI",
      document_number: "12345678",
      latitude: null,
      longitude: null,
      map_url: null,
    },
    invoice: {
      type: "boleta",
      doc_type: "DNI",
      number: "12345678",
      legal_name: "Ana Perez",
      tax_address: "Av. Pardo 450",
    },
    admin_emails: ["admin@apolena.shop"],
    whatsapp_support: "993920853",
    payment_config_snapshot: {
      bank_name: "BCP",
      account_number: "",
      cci: "",
      holder_name: "",
      yape_phone: "",
      yape_holder: "",
      plin_phone: "",
      plin_holder: "",
    },
    ...overrides,
  };
}

function buildQuote(overrides: Partial<AuthoritativeQuoteResult> = {}): AuthoritativeQuoteResult {
  return {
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
        productId: "77777777-7777-4777-8777-777777777777",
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
    quoteToken: "tok",
    ...overrides,
  };
}

function buildChargeSuccess(): ChargePaymentResult {
  return {
    status: "succeeded",
    provider: "culqi",
    providerChargeId: "chr_test_ok_1",
    authorizationCode: "AUT123",
    currency: "PEN",
    amountMajor: 165,
    amountMinor: 16500,
    cardBrand: "Visa",
    cardLast4: "4242",
    paymentSubtype: "card",
    userMessage: "Pago aprobado",
    retryable: false,
    rawMetadata: { provider: "culqi" },
  };
}

describe("payments/payment-orchestrator (Saga + Outbox + Reconciliation)", () => {
  beforeEach(() => {
    mocks.tx.$queryRaw.mockReset();
    mocks.tx.paymentIntent.create.mockReset();
    mocks.tx.paymentIntent.update.mockReset();
    mocks.tx.paymentIntent.findUnique.mockReset();
    mocks.tx.paymentTransaction.updateMany.mockReset();
    mocks.tx.order.findUnique.mockReset();
    mocks.tx.order.update.mockReset();
    mocks.tx.orderPackage.updateMany.mockReset();
    mocks.tx.orderItem.updateMany.mockReset();
    mocks.broadcastAdminOrderEvent.mockReset().mockResolvedValue(undefined);
    mocks.prisma.paymentIntent.findUnique.mockReset();
    mocks.prisma.paymentIntent.findMany.mockReset();
    mocks.prisma.paymentIntent.update.mockReset();
    mocks.prisma.paymentIntent.updateMany.mockReset();
    mocks.prisma.paymentIntent.count.mockReset();
    mocks.reserveCouponUsageTx.mockReset();
    mocks.releaseCouponUsageTx.mockReset();
    mocks.materializeOrderInTransaction.mockReset();
    mocks.runPostOrderSideEffects.mockResolvedValue(undefined);
    mocks.findOrderById.mockReset();
    mocks.enqueueEmail.mockResolvedValue(undefined);
    mocks.isDatabaseConfigured.mockReturnValue(true);
  });

  it("creates a new PaymentIntent and atomically reserves coupon before gateway call", async () => {
    mocks.tx.$queryRaw.mockResolvedValueOnce([]);
    mocks.reserveCouponUsageTx.mockResolvedValueOnce({
      ok: true,
      coupon: {
        id: "cp-1",
        code: "VIP20",
        type: "percentage",
        value: 20,
        applyScope: "single_unit",
      },
    });
    mocks.tx.paymentIntent.create.mockResolvedValueOnce({ id: INTENT_ID });

    const res = await acquireOrResumePaymentIntent({
      buyerId: BUYER_ID,
      provider: "culqi",
      idempotencyKey: IDEMPOTENCY_KEY,
      quote: buildQuote({ appliedCouponCode: "VIP20", discountAmountPen: 33, totalPen: 132 }),
      preparedSnapshot: buildSnapshot({ coupon_code: "VIP20" }),
    });

    expect(res).toEqual({ state: "acquired", intentId: INTENT_ID });
    expect(mocks.reserveCouponUsageTx).toHaveBeenCalledTimes(1);
    expect(mocks.tx.paymentIntent.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          idempotency_key: IDEMPOTENCY_KEY,
          status: "processing",
          coupon_code: "VIP20",
          coupon_reserved: true,
        }),
      }),
    );
  });

  it("aborts PaymentIntent creation if atomic coupon reservation fails", async () => {
    mocks.tx.$queryRaw.mockResolvedValueOnce([]);
    mocks.reserveCouponUsageTx.mockResolvedValueOnce({
      ok: false,
      error: "Este cupón alcanzó el límite máximo de usos.",
    });

    await expect(
      acquireOrResumePaymentIntent({
        buyerId: BUYER_ID,
        provider: "culqi",
        idempotencyKey: IDEMPOTENCY_KEY,
        quote: buildQuote({ appliedCouponCode: "AGOTADO" }),
        preparedSnapshot: buildSnapshot({ coupon_code: "AGOTADO" }),
      }),
    ).rejects.toThrow("límite máximo de usos");

    expect(mocks.tx.paymentIntent.create).not.toHaveBeenCalled();
  });

  it("supports guest PaymentIntent (buyerId: null) and blocks cross-hijacking between guest and authenticated intents", async () => {
    // 1. Guest creates a new PaymentIntent with buyer_id: null
    mocks.tx.$queryRaw.mockResolvedValueOnce([]);
    mocks.tx.paymentIntent.create.mockResolvedValueOnce({ id: INTENT_ID });

    const guestAcquired = await acquireOrResumePaymentIntent({
      buyerId: null,
      provider: "culqi",
      idempotencyKey: IDEMPOTENCY_KEY,
      quote: buildQuote(),
      preparedSnapshot: buildSnapshot({ buyer_id: null }),
    });

    expect(guestAcquired).toEqual({ state: "acquired", intentId: INTENT_ID });
    expect(mocks.tx.paymentIntent.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ buyer_id: null }),
      }),
    );

    // 2. Guest (null) CANNOT hijack an authenticated user's PaymentIntent
    mocks.tx.$queryRaw.mockResolvedValueOnce([
      {
        id: INTENT_ID,
        buyer_id: BUYER_ID,
        status: "requires_action",
        order_id: null,
        coupon_code: null,
        coupon_reserved: false,
        provider_charge_id: null,
        locked_until: null,
        expires_at: new Date(Date.now() + 60_000),
        order_snapshot: {},
      },
    ]);
    await expect(
      acquireOrResumePaymentIntent({
        buyerId: null,
        provider: "culqi",
        idempotencyKey: IDEMPOTENCY_KEY,
        quote: buildQuote(),
        preparedSnapshot: buildSnapshot({ buyer_id: null }),
      }),
    ).rejects.toThrow("pertenece a otro usuario");

    // 3. Authenticated user CANNOT hijack a guest PaymentIntent (buyer_id: null)
    mocks.tx.$queryRaw.mockResolvedValueOnce([
      {
        id: INTENT_ID,
        buyer_id: null,
        status: "requires_action",
        order_id: null,
        coupon_code: null,
        coupon_reserved: false,
        provider_charge_id: null,
        locked_until: null,
        expires_at: new Date(Date.now() + 60_000),
        order_snapshot: {},
      },
    ]);
    await expect(
      acquireOrResumePaymentIntent({
        buyerId: BUYER_ID,
        provider: "culqi",
        idempotencyKey: IDEMPOTENCY_KEY,
        quote: buildQuote(),
        preparedSnapshot: buildSnapshot(),
      }),
    ).rejects.toThrow("pertenece a otro usuario");
  });

  it("enforces cross-user guard, idempotency states, terminal audit guards, and P2002 race handling", async () => {
    // 1. Cross-user key hijacking rejected
    mocks.tx.$queryRaw.mockResolvedValueOnce([
      {
        id: INTENT_ID,
        buyer_id: OTHER_BUYER_ID,
        status: "processing",
        order_id: null,
        coupon_code: null,
        coupon_reserved: false,
        provider_charge_id: null,
        locked_until: null,
        expires_at: new Date(Date.now() + 60_000),
        order_snapshot: {},
      },
    ]);
    await expect(
      acquireOrResumePaymentIntent({
        buyerId: BUYER_ID,
        provider: "culqi",
        idempotencyKey: IDEMPOTENCY_KEY,
        quote: buildQuote(),
        preparedSnapshot: buildSnapshot(),
      }),
    ).rejects.toThrow("pertenece a otro usuario");

    // 2. already_succeeded
    mocks.tx.$queryRaw.mockResolvedValueOnce([
      { id: INTENT_ID, buyer_id: BUYER_ID, status: "succeeded", order_id: ORDER_ID },
    ]);
    expect(
      await acquireOrResumePaymentIntent({
        buyerId: BUYER_ID,
        provider: "culqi",
        idempotencyKey: IDEMPOTENCY_KEY,
        quote: buildQuote(),
        preparedSnapshot: buildSnapshot(),
      }),
    ).toEqual({ state: "already_succeeded", intentId: INTENT_ID, orderId: ORDER_ID });

    // 3. authorized_pending_order -> needs_finalization (never re-charges!)
    mocks.tx.$queryRaw.mockResolvedValueOnce([
      { id: INTENT_ID, buyer_id: BUYER_ID, status: "authorized_pending_order", order_id: null },
    ]);
    expect(
      await acquireOrResumePaymentIntent({
        buyerId: BUYER_ID,
        provider: "culqi",
        idempotencyKey: IDEMPOTENCY_KEY,
        quote: buildQuote(),
        preparedSnapshot: buildSnapshot(),
      }),
    ).toEqual({ state: "needs_finalization", intentId: INTENT_ID });

    // 4. needs_reconciliation -> terminal guard (never double charges!)
    mocks.tx.$queryRaw.mockResolvedValueOnce([
      {
        id: INTENT_ID,
        buyer_id: BUYER_ID,
        status: "needs_reconciliation",
        order_id: null,
        provider_charge_id: "chr_orphan_1",
      },
    ]);
    expect(
      await acquireOrResumePaymentIntent({
        buyerId: BUYER_ID,
        provider: "culqi",
        idempotencyKey: IDEMPOTENCY_KEY,
        quote: buildQuote(),
        preparedSnapshot: buildSnapshot(),
      }),
    ).toEqual({
      state: "needs_reconciliation",
      intentId: INTENT_ID,
      chargeId: "chr_orphan_1",
    });

    // 5. refunded -> throws so refund audit trail is never overwritten
    mocks.tx.$queryRaw.mockResolvedValueOnce([
      { id: INTENT_ID, buyer_id: BUYER_ID, status: "refunded", order_id: null },
    ]);
    await expect(
      acquireOrResumePaymentIntent({
        buyerId: BUYER_ID,
        provider: "culqi",
        idempotencyKey: IDEMPOTENCY_KEY,
        quote: buildQuote(),
        preparedSnapshot: buildSnapshot(),
      }),
    ).rejects.toThrow("ya fue revertido");

    // 6. Active lease in_progress
    mocks.tx.$queryRaw.mockResolvedValueOnce([
      {
        id: INTENT_ID,
        buyer_id: BUYER_ID,
        status: "processing",
        order_id: null,
        locked_until: new Date(Date.now() + 60_000),
      },
    ]);
    expect(
      await acquireOrResumePaymentIntent({
        buyerId: BUYER_ID,
        provider: "culqi",
        idempotencyKey: IDEMPOTENCY_KEY,
        quote: buildQuote(),
        preparedSnapshot: buildSnapshot(),
      }),
    ).toEqual({ state: "in_progress", intentId: INTENT_ID });

    // 7. Concurrent P2002 insert collision resolves gracefully to in_progress
    const p2002 = new Prisma.PrismaClientKnownRequestError("Unique constraint", {
      code: "P2002",
      clientVersion: "6.7.0",
    });
    mocks.tx.$queryRaw.mockResolvedValueOnce([]);
    mocks.tx.paymentIntent.create.mockRejectedValueOnce(p2002);
    mocks.prisma.paymentIntent.findUnique.mockResolvedValueOnce({
      id: INTENT_ID,
      buyer_id: BUYER_ID,
      status: "processing",
      order_id: null,
      provider_charge_id: null,
    });

    expect(
      await acquireOrResumePaymentIntent({
        buyerId: BUYER_ID,
        provider: "culqi",
        idempotencyKey: IDEMPOTENCY_KEY,
        quote: buildQuote(),
        preparedSnapshot: buildSnapshot(),
      }),
    ).toEqual({ state: "in_progress", intentId: INTENT_ID });
  });

  it("resumes requires_action (3DS retry) preserving the already-reserved coupon without double-reserving", async () => {
    const reservedCoupon = {
      id: "cp-1",
      code: "ONEUSE50",
      type: "percentage" as const,
      value: 50,
      applyScope: "single_unit" as const,
    };
    mocks.tx.$queryRaw.mockResolvedValueOnce([
      {
        id: INTENT_ID,
        buyer_id: BUYER_ID,
        status: "requires_action",
        order_id: null,
        coupon_code: "ONEUSE50",
        coupon_reserved: true,
        provider_charge_id: null,
        locked_until: null,
        expires_at: new Date(Date.now() + 60_000),
        order_snapshot: buildSnapshot({
          coupon_code: "ONEUSE50",
          prevalidated_coupon: reservedCoupon,
        }),
      },
    ]);
    mocks.tx.paymentIntent.update.mockResolvedValueOnce({ id: INTENT_ID });

    const res = await acquireOrResumePaymentIntent({
      buyerId: BUYER_ID,
      provider: "culqi",
      idempotencyKey: IDEMPOTENCY_KEY,
      quote: buildQuote({ appliedCouponCode: "ONEUSE50" }),
      preparedSnapshot: buildSnapshot({ coupon_code: "ONEUSE50" }),
    });

    expect(res).toEqual({ state: "acquired", intentId: INTENT_ID });
    expect(mocks.reserveCouponUsageTx).not.toHaveBeenCalled();
    expect(mocks.releaseCouponUsageTx).not.toHaveBeenCalled();
    expect(mocks.tx.paymentIntent.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: "processing",
          coupon_reserved: true,
          order_snapshot: expect.objectContaining({
            prevalidated_coupon: reservedCoupon,
          }),
        }),
      }),
    );
  });

  it("releases coupon on failure but NEVER overwrites succeeded/authorized/refunded intents", async () => {
    // Active processing -> releases coupon and sets failed
    mocks.tx.$queryRaw.mockResolvedValueOnce([
      { id: INTENT_ID, status: "processing", coupon_code: "VIP20", coupon_reserved: true },
    ]);
    await markIntentFailedAndReleaseCoupon(INTENT_ID, { error: "card_declined" });
    expect(mocks.releaseCouponUsageTx).toHaveBeenCalledWith(mocks.tx, "VIP20");
    expect(mocks.tx.paymentIntent.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: "failed", coupon_reserved: false }),
      }),
    );

    // Already succeeded -> no-op
    mocks.releaseCouponUsageTx.mockClear();
    mocks.tx.paymentIntent.update.mockClear();
    mocks.tx.$queryRaw.mockResolvedValueOnce([
      { id: INTENT_ID, status: "succeeded", coupon_code: "VIP20", coupon_reserved: true },
    ]);
    await markIntentFailedAndReleaseCoupon(INTENT_ID, { error: "late_failure" });
    expect(mocks.releaseCouponUsageTx).not.toHaveBeenCalled();
    expect(mocks.tx.paymentIntent.update).not.toHaveBeenCalled();

    // markIntentRequiresAction keeps coupon reserved
    mocks.prisma.paymentIntent.update.mockResolvedValueOnce({ id: INTENT_ID });
    await markIntentRequiresAction(INTENT_ID, { providerOrderId: "ord_ext_1" });
    expect(mocks.prisma.paymentIntent.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: "requires_action",
          locked_until: null,
          provider_order_id: "ord_ext_1",
        }),
      }),
    );
  });

  it("materializes order atomically, repairs status if order_id already exists, and runs Outbox side effects post-commit", async () => {
    // 1. Fresh finalization
    mocks.tx.$queryRaw.mockResolvedValueOnce([{ id: INTENT_ID }]);
    mocks.tx.paymentIntent.findUnique.mockResolvedValueOnce({
      id: INTENT_ID,
      idempotency_key: IDEMPOTENCY_KEY,
      provider: "culqi",
      status: "authorized_pending_order",
      currency: "PEN",
      amount_major: 165,
      provider_charge_id: "chr_test_ok_1",
      order_id: null,
      order_snapshot: buildSnapshot(),
      gateway_response: buildChargeSuccess(),
    });
    const fakeOrder = { id: ORDER_ID, order_code: "ORD-2026-0001", tracking_id: "TRK-1" };
    mocks.materializeOrderInTransaction.mockResolvedValueOnce({
      order: fakeOrder,
      queuedEmailIds: ["em-1", "em-2"],
      generationJobsToDismiss: [],
      resolvedItemProductType: "cuadros_personalizados",
      emailPayloads: [],
    });

    const out = await finalizePaymentIntentOrder(INTENT_ID);
    expect(out.alreadyFinalized).toBe(false);
    expect(out.order).toEqual(fakeOrder);
    expect(mocks.tx.paymentIntent.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: "succeeded", order_id: ORDER_ID }),
      }),
    );
    expect(mocks.runPostOrderSideEffects).toHaveBeenCalledTimes(1);

    // 2. Already has order_id even with drifted status -> repairs status and returns existing order without creating duplicate
    mocks.materializeOrderInTransaction.mockClear();
    mocks.tx.paymentIntent.update.mockClear();
    mocks.tx.$queryRaw.mockResolvedValueOnce([{ id: INTENT_ID }]);
    mocks.tx.paymentIntent.findUnique.mockResolvedValueOnce({
      id: INTENT_ID,
      status: "authorized_pending_order",
      order_id: ORDER_ID,
    });
    mocks.findOrderById.mockResolvedValueOnce(fakeOrder);

    const replay = await finalizePaymentIntentOrder(INTENT_ID);
    expect(replay.alreadyFinalized).toBe(true);
    expect(replay.order).toEqual(fakeOrder);
    expect(mocks.materializeOrderInTransaction).not.toHaveBeenCalled();
    expect(mocks.tx.paymentIntent.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: "succeeded" }),
      }),
    );
  });

  it("executes Saga compensation: auto-refunds charge and releases coupon when DB fails after gateway approval", async () => {
    mocks.prisma.paymentIntent.updateMany.mockResolvedValueOnce({ count: 1 });
    // finalizePaymentIntentOrder throws DB error inside tx
    mocks.tx.$queryRaw.mockResolvedValueOnce([{ id: INTENT_ID }]);
    mocks.tx.paymentIntent.findUnique.mockResolvedValueOnce({
      id: INTENT_ID,
      idempotency_key: IDEMPOTENCY_KEY,
      provider: "culqi",
      status: "authorized_pending_order",
      currency: "PEN",
      amount_major: 165,
      provider_charge_id: "chr_test_ok_1",
      order_id: null,
      order_snapshot: buildSnapshot(),
      gateway_response: buildChargeSuccess(),
    });
    mocks.materializeOrderInTransaction.mockRejectedValueOnce(
      new Error("PostgreSQL connection lost"),
    );

    // Refund compensation tx locks intent and releases coupon
    mocks.tx.$queryRaw.mockResolvedValueOnce([
      { id: INTENT_ID, coupon_code: "VIP20", coupon_reserved: true },
    ]);

    const refundSpy = vi.fn().mockResolvedValue({
      success: true,
      providerRefundId: "ref_auto_001",
    });
    const adapter = {
      id: "culqi",
      name: "Culqi",
      flow: "embedded_modal",
      supportedCurrencies: ["PEN"],
      getPublicConfig: vi.fn(),
      charge: vi.fn(),
      refund: refundSpy,
    } as unknown as PaymentProviderAdapter;

    const result = await recordGatewayApprovalAndFinalize(
      INTENT_ID,
      adapter,
      buildChargeSuccess(),
    );

    expect(result.outcome).toBe("auto_refunded");
    if (result.outcome === "auto_refunded") {
      expect(result.refundId).toBe("ref_auto_001");
    }
    expect(refundSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        providerChargeId: "chr_test_ok_1",
        amountMinor: 16500,
        reason: "order_creation_failed",
      }),
    );
    expect(mocks.releaseCouponUsageTx).toHaveBeenCalledWith(mocks.tx, "VIP20");
    expect(mocks.tx.paymentIntent.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: "refunded", coupon_reserved: false }),
      }),
    );
  });

  it("marks needs_reconciliation and alerts admin by email if both DB finalization and auto-refund fail", async () => {
    mocks.prisma.paymentIntent.updateMany.mockResolvedValueOnce({ count: 1 });
    mocks.tx.$queryRaw.mockResolvedValueOnce([{ id: INTENT_ID }]);
    mocks.tx.paymentIntent.findUnique.mockResolvedValueOnce({
      id: INTENT_ID,
      idempotency_key: IDEMPOTENCY_KEY,
      provider: "culqi",
      status: "authorized_pending_order",
      currency: "PEN",
      amount_major: 165,
      provider_charge_id: "chr_test_ok_1",
      order_id: null,
      order_snapshot: buildSnapshot(),
      gateway_response: buildChargeSuccess(),
    });
    mocks.materializeOrderInTransaction.mockRejectedValueOnce(new Error("DB timeout"));

    mocks.prisma.paymentIntent.update.mockResolvedValueOnce({
      order_snapshot: buildSnapshot(),
      amount_major: 165,
      currency: "PEN",
    });

    const adapter = {
      id: "culqi",
      name: "Culqi",
      flow: "embedded_modal",
      supportedCurrencies: ["PEN"],
      getPublicConfig: vi.fn(),
      charge: vi.fn(),
      refund: vi.fn().mockResolvedValue({ success: false, error: "Refund API down" }),
    } as unknown as PaymentProviderAdapter;

    const result = await recordGatewayApprovalAndFinalize(
      INTENT_ID,
      adapter,
      buildChargeSuccess(),
    );

    expect(result.outcome).toBe("needs_reconciliation");
    if (result.outcome === "needs_reconciliation") {
      expect(result.chargeId).toBe("chr_test_ok_1");
    }
    expect(mocks.enqueueEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        to_email: "admin@apolena.shop",
        subject: expect.stringContaining("RECONCILIACION DE PAGO"),
      }),
    );
  });

  it("protects webhook finalization & refund against race conditions and double coupon release", async () => {
    // 1. authorizeIntentFromWebhookAndFinalize skips if already succeeded
    mocks.tx.$queryRaw.mockResolvedValueOnce([
      { id: INTENT_ID, status: "succeeded", order_id: ORDER_ID, currency: "PEN", amount_major: 165, gateway_response: {} },
    ]);
    const already = await authorizeIntentFromWebhookAndFinalize(INTENT_ID, {
      providerChargeId: "chr_1",
    });
    expect(already).toEqual({ orderId: ORDER_ID });
    expect(mocks.tx.paymentIntent.update).not.toHaveBeenCalled();

    // 2. markIntentRefundedFromWebhook releases coupon once, cancels active order + packages/items, and broadcasts
    mocks.tx.$queryRaw.mockResolvedValueOnce([
      {
        id: INTENT_ID,
        status: "succeeded",
        order_id: ORDER_ID,
        coupon_code: "VIP20",
        coupon_reserved: true,
      },
    ]);
    mocks.tx.order.findUnique.mockResolvedValueOnce({
      id: ORDER_ID,
      order_code: "ORD-2026-0004",
      status: "pending",
    });
    expect(await markIntentRefundedFromWebhook(INTENT_ID, "refund.creation.succeeded")).toBe(true);
    expect(mocks.releaseCouponUsageTx).toHaveBeenCalledWith(mocks.tx, "VIP20");
    expect(mocks.tx.paymentTransaction.updateMany).toHaveBeenCalledWith({
      where: { order_id: ORDER_ID },
      data: { status: "refunded" },
    });
    expect(mocks.tx.order.update).toHaveBeenCalledWith({
      where: { id: ORDER_ID },
      data: { payment_status: "refunded", status: "cancelled" },
    });
    expect(mocks.tx.orderPackage.updateMany).toHaveBeenCalledWith({
      where: { order_id: ORDER_ID },
      data: { status: "cancelled" },
    });
    expect(mocks.tx.orderItem.updateMany).toHaveBeenCalledWith({
      where: { package: { order_id: ORDER_ID } },
      data: { status: "cancelled" },
    });
    expect(mocks.broadcastAdminOrderEvent).toHaveBeenCalledWith({
      action: "updated",
      orderId: ORDER_ID,
      orderCode: "ORD-2026-0004",
    });

    // 2b. Delivered order refunded post-delivery preserves delivered status while marking payment_status = refunded
    mocks.tx.order.update.mockClear();
    mocks.tx.orderPackage.updateMany.mockClear();
    mocks.tx.orderItem.updateMany.mockClear();
    mocks.tx.$queryRaw.mockResolvedValueOnce([
      {
        id: INTENT_ID,
        status: "succeeded",
        order_id: ORDER_ID,
        coupon_code: null,
        coupon_reserved: false,
      },
    ]);
    mocks.tx.order.findUnique.mockResolvedValueOnce({
      id: ORDER_ID,
      order_code: "ORD-2026-0005",
      status: "delivered",
    });
    expect(await markIntentRefundedFromWebhook(INTENT_ID, "refund.creation.succeeded")).toBe(true);
    expect(mocks.tx.order.update).toHaveBeenCalledWith({
      where: { id: ORDER_ID },
      data: { payment_status: "refunded" },
    });
    expect(mocks.tx.orderPackage.updateMany).not.toHaveBeenCalled();
    expect(mocks.tx.orderItem.updateMany).not.toHaveBeenCalled();

    // 3. Duplicate refund webhook -> returns false and does NOT double-release coupon!
    mocks.releaseCouponUsageTx.mockClear();
    mocks.tx.$queryRaw.mockResolvedValueOnce([
      {
        id: INTENT_ID,
        status: "refunded",
        order_id: ORDER_ID,
        coupon_code: "VIP20",
        coupon_reserved: false,
      },
    ]);
    expect(await markIntentRefundedFromWebhook(INTENT_ID, "refund.creation.succeeded")).toBe(false);
    expect(mocks.releaseCouponUsageTx).not.toHaveBeenCalled();
  });

  it("reconciles stale authorized intents and expires abandoned intents releasing coupons", async () => {
    // 1 pending authorized intent -> finalize succeeds
    mocks.prisma.paymentIntent.findMany
      .mockResolvedValueOnce([{ id: INTENT_ID }])
      .mockResolvedValueOnce([{ id: "88888888-8888-4888-8888-888888888888" }]);

    // Mock finalizePaymentIntentOrder internals
    mocks.tx.$queryRaw
      .mockResolvedValueOnce([{ id: INTENT_ID }])
      .mockResolvedValueOnce([
        {
          id: "88888888-8888-4888-8888-888888888888",
          status: "requires_action",
          coupon_code: "EXPIRED10",
          coupon_reserved: true,
          locked_until: null,
          expires_at: new Date(Date.now() - 60_000),
        },
      ]);

    mocks.tx.paymentIntent.findUnique.mockResolvedValueOnce({
      id: INTENT_ID,
      idempotency_key: IDEMPOTENCY_KEY,
      provider: "culqi",
      status: "authorized_pending_order",
      currency: "PEN",
      amount_major: 165,
      provider_charge_id: "chr_recover_1",
      order_id: null,
      order_snapshot: buildSnapshot(),
      gateway_response: buildChargeSuccess(),
    });
    mocks.materializeOrderInTransaction.mockResolvedValueOnce({
      order: { id: ORDER_ID, order_code: "ORD-1", tracking_id: "TRK-1" },
      queuedEmailIds: [],
      generationJobsToDismiss: [],
      resolvedItemProductType: "cuadros_personalizados",
      emailPayloads: [],
    });
    mocks.releaseCouponUsageTx.mockResolvedValueOnce(true);
    mocks.prisma.paymentIntent.count.mockResolvedValueOnce(0);

    const summary = await reconcilePaymentIntents();
    expect(summary.finalizedCount).toBe(1);
    expect(summary.expiredCount).toBe(1);
    expect(summary.releasedCouponsCount).toBe(1);
    expect(summary.needsReconciliationCount).toBe(0);
    expect(summary.errors).toEqual([]);
  });
});
