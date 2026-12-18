import { describe, expect, it, vi } from "vitest";
import type { Prisma } from "@prisma/client";
import {
  buildNewCouponRecord,
  releaseCouponUsageTx,
  reserveCouponUsageTx,
  type DiscountCoupon,
} from "@/lib/coupons";

function createFakeCouponTx(initialCoupons: DiscountCoupon[]) {
  let state: DiscountCoupon[] = structuredClone(initialCoupons);
  const updateSpy = vi.fn(async ({ data }: { data: { value: { coupons: DiscountCoupon[] } } }) => {
    state = structuredClone(data.value.coupons);
    return { key: "DISCOUNT_COUPONS", value: { coupons: state } };
  });

  const tx = {
    $queryRaw: vi.fn(async () =>
      state.length > 0 || initialCoupons.length > 0
        ? [{ value: { coupons: structuredClone(state) } }]
        : [],
    ),
    platformSetting: {
      update: updateSpy,
    },
  } as unknown as Prisma.TransactionClient;

  return {
    tx,
    getCoupons: () => state,
    updateSpy,
  };
}

describe("coupons atomic row-locked reservation & release", () => {
  it("reserves a valid coupon atomically and blocks a second buyer when maxUses = 1", async () => {
    const oneUseCoupon = buildNewCouponRecord({
      code: "ONEUSE50",
      type: "percentage",
      value: 50,
      maxUses: 1,
      minOrderAmount: 100,
    });
    const env = createFakeCouponTx([oneUseCoupon]);

    const first = await reserveCouponUsageTx(env.tx, " oneuse50 ", 200);
    expect(first.ok).toBe(true);
    if (first.ok) {
      expect(first.coupon.code).toBe("ONEUSE50");
    }
    expect(env.getCoupons()[0].usedCount).toBe(1);
    expect(env.updateSpy).toHaveBeenCalledTimes(1);

    // Segundo intento concurrente ve usedCount = 1 >= maxUses = 1
    const second = await reserveCouponUsageTx(env.tx, "ONEUSE50", 200);
    expect(second.ok).toBe(false);
    if (!second.ok) {
      expect(second.error).toContain("límite máximo de usos");
    }
    expect(env.getCoupons()[0].usedCount).toBe(1);
    expect(env.updateSpy).toHaveBeenCalledTimes(1);
  });

  it("rejects inactive, expired, below-minOrderAmount, or missing coupons without mutating DB", async () => {
    const inactive = buildNewCouponRecord({
      code: "PAUSED",
      type: "fixed",
      value: 20,
      isActive: false,
    });
    const expired = buildNewCouponRecord({
      code: "OLD2020",
      type: "fixed",
      value: 20,
      expiresAt: "2020-01-01T00:00:00.000Z",
    });
    const highMin = buildNewCouponRecord({
      code: "MIN500",
      type: "fixed",
      value: 50,
      minOrderAmount: 500,
    });

    const env = createFakeCouponTx([inactive, expired, highMin]);

    const rInactive = await reserveCouponUsageTx(env.tx, "PAUSED", 300);
    expect(rInactive.ok).toBe(false);

    const rExpired = await reserveCouponUsageTx(env.tx, "OLD2020", 300);
    expect(rExpired.ok).toBe(false);

    const rMin = await reserveCouponUsageTx(env.tx, "MIN500", 200);
    expect(rMin.ok).toBe(false);

    const rMissing = await reserveCouponUsageTx(env.tx, "NOEXISTE", 300);
    expect(rMissing.ok).toBe(false);

    expect(env.updateSpy).not.toHaveBeenCalled();
  });

  it("releases a reserved coupon slot and never decrements below zero", async () => {
    const coupon = buildNewCouponRecord({
      code: "RELEASEME",
      type: "percentage",
      value: 25,
      maxUses: 1,
    });
    const env = createFakeCouponTx([coupon]);

    // Release when usedCount === 0 is a safe no-op
    expect(await releaseCouponUsageTx(env.tx, "RELEASEME")).toBe(false);
    expect(env.getCoupons()[0].usedCount).toBe(0);

    // Reserve -> usedCount = 1 -> Release -> usedCount = 0 -> Reserve again succeeds!
    const res1 = await reserveCouponUsageTx(env.tx, "RELEASEME", 160);
    expect(res1.ok).toBe(true);
    expect(env.getCoupons()[0].usedCount).toBe(1);

    expect(await releaseCouponUsageTx(env.tx, "RELEASEME")).toBe(true);
    expect(env.getCoupons()[0].usedCount).toBe(0);

    // Double release is safely ignored
    expect(await releaseCouponUsageTx(env.tx, "RELEASEME")).toBe(false);
    expect(env.getCoupons()[0].usedCount).toBe(0);

    const res2 = await reserveCouponUsageTx(env.tx, "RELEASEME", 160);
    expect(res2.ok).toBe(true);
    expect(env.getCoupons()[0].usedCount).toBe(1);
  });
});
