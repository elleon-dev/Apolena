import { describe, expect, it } from "vitest";
import {
  computeOrderDashboardMetrics,
  isOrderCancelledOrRefunded,
  isOrderRevenueEligible,
  matchesOrderStatusFilter,
  type OrderMetricInput,
} from "@/lib/orders-metrics";
import { formatMoney } from "@/lib/payments/currencies";

describe("orders-metrics (KPIs, exact PEN decimals, and cancelled/refunded exclusion)", () => {
  it("excludes cancelled and refunded orders from revenue and pending counts, preserving exact decimals", () => {
    const orders: OrderMetricInput[] = [
      // Order refunded while still in pending (historical drift case like ORD-2026-0004)
      { status: "pending", payment_status: "refunded", total_amount: 25.5 },
      // Order explicitly cancelled + refunded
      { status: "cancelled", payment_status: "refunded", total_amount: 165.0 },
      // Order cancelled without refund
      { status: "cancelled", payment_status: "partial_pending", total_amount: 80.0 },
      // Delivered courtesy order (S/ 0.00)
      { status: "delivered", payment_status: "paid_full", total_amount: 0 },
      // Active paid orders with decimal amounts
      { status: "pending", payment_status: "paid_full", total_amount: 25.5 },
      { status: "manufacturing", payment_status: "paid_full", total_amount: 149.9 },
      { status: "in_transit", payment_status: "paid_full", total_amount: 10.05 },
      { status: "completed", payment_status: "paid_full", total_amount: 200.0 },
    ];

    const metrics = computeOrderDashboardMetrics(orders);

    expect(metrics.all).toBe(8);
    expect(metrics.pending).toBe(1);
    expect(metrics.manufacturing).toBe(1);
    expect(metrics.in_transit).toBe(1);
    expect(metrics.delivered).toBe(2);
    expect(metrics.cancelled).toBe(3);
    expect(metrics.activePending).toBe(3);
    expect(metrics.unverifiedAdvance).toBe(0);
    // 25.50 + 149.90 + 10.05 + 200.00 = 385.45 (no rounding, no IEEE-754 drift)
    expect(metrics.totalRevenuePen).toBe(385.45);
    expect(formatMoney(metrics.totalRevenuePen, "PEN")).toBe("S/ 385.45");
  });

  it("returns S/ 0.00 when only courtesy and refunded orders exist", () => {
    const orders: OrderMetricInput[] = [
      { status: "cancelled", payment_status: "refunded", total_amount: 25.5 },
      { status: "delivered", payment_status: "paid_full", total_amount: 0 },
      { status: "delivered", payment_status: "paid_full", total_amount: 0 },
    ];

    const metrics = computeOrderDashboardMetrics(orders);
    expect(metrics.pending).toBe(0);
    expect(metrics.cancelled).toBe(1);
    expect(metrics.delivered).toBe(2);
    expect(metrics.totalRevenuePen).toBe(0);
    expect(formatMoney(metrics.totalRevenuePen, "PEN")).toBe("S/ 0.00");
  });

  it("routes cancelled and refunded orders exclusively to cancelled and priority_all filters", () => {
    const refundedPending = { status: "pending" as const, payment_status: "refunded" as const };
    const cancelledOrder = { status: "cancelled" as const, payment_status: "refunded" as const };
    const activePending = { status: "pending" as const, payment_status: "paid_full" as const };

    expect(isOrderCancelledOrRefunded(refundedPending)).toBe(true);
    expect(isOrderRevenueEligible(refundedPending)).toBe(false);

    expect(matchesOrderStatusFilter(refundedPending, "priority_all")).toBe(true);
    expect(matchesOrderStatusFilter(refundedPending, "cancelled")).toBe(true);
    expect(matchesOrderStatusFilter(refundedPending, "pending")).toBe(false);
    expect(matchesOrderStatusFilter(refundedPending, "active_pending")).toBe(false);

    expect(matchesOrderStatusFilter(cancelledOrder, "cancelled")).toBe(true);
    expect(matchesOrderStatusFilter(cancelledOrder, "delivered")).toBe(false);

    expect(matchesOrderStatusFilter(activePending, "pending")).toBe(true);
    expect(matchesOrderStatusFilter(activePending, "cancelled")).toBe(false);
  });
});
