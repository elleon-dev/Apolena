import type { OrderRecord } from "@/lib/db-service";

export type OrderDashboardStatusFilter =
  | "priority_all"
  | "active_pending"
  | "pending"
  | "manufacturing"
  | "in_transit"
  | "delivered"
  | "cancelled";

export type OrderMetricInput = Pick<
  OrderRecord,
  "status" | "payment_status" | "total_amount"
>;

/**
 * Determina si una orden fue cancelada o reembolsada y por lo tanto no debe
 * contarse en estados operativos activos ni en el volumen de ventas vigente.
 */
export function isOrderCancelledOrRefunded(
  order: Pick<OrderRecord, "status" | "payment_status">,
): boolean {
  return order.status === "cancelled" || order.payment_status === "refunded";
}

export function isOrderRevenueEligible(
  order: Pick<OrderRecord, "status" | "payment_status">,
): boolean {
  return !isOrderCancelledOrRefunded(order);
}

export interface OrderDashboardMetrics {
  all: number;
  pending: number;
  manufacturing: number;
  in_transit: number;
  delivered: number;
  cancelled: number;
  activePending: number;
  unverifiedAdvance: number;
  totalRevenuePen: number;
}

export function computeOrderDashboardMetrics(
  orders: OrderMetricInput[],
): OrderDashboardMetrics {
  let pending = 0;
  let manufacturing = 0;
  let in_transit = 0;
  let delivered = 0;
  let cancelled = 0;
  let unverifiedAdvance = 0;
  let revenueCents = 0;

  for (const order of orders) {
    const isCancelledOrRefunded = isOrderCancelledOrRefunded(order);

    if (isCancelledOrRefunded) {
      cancelled += 1;
      continue;
    }

    if (order.status === "pending") {
      pending += 1;
    } else if (order.status === "manufacturing") {
      manufacturing += 1;
    } else if (order.status === "in_transit") {
      in_transit += 1;
    } else if (order.status === "delivered" || order.status === "completed") {
      delivered += 1;
    }

    if (order.payment_status === "partial_pending") {
      unverifiedAdvance += 1;
    }

    const amount = Number(order.total_amount || 0);
    if (Number.isFinite(amount) && amount > 0) {
      revenueCents += Math.round(amount * 100);
    }
  }

  return {
    all: orders.length,
    pending,
    manufacturing,
    in_transit,
    delivered,
    cancelled,
    activePending: pending + manufacturing + in_transit,
    unverifiedAdvance,
    totalRevenuePen: Number((revenueCents / 100).toFixed(2)),
  };
}

export function matchesOrderStatusFilter(
  order: Pick<OrderRecord, "status" | "payment_status">,
  filter: OrderDashboardStatusFilter,
): boolean {
  if (filter === "priority_all") return true;

  const isCancelledOrRefunded = isOrderCancelledOrRefunded(order);
  if (filter === "cancelled") {
    return isCancelledOrRefunded;
  }

  if (isCancelledOrRefunded) {
    return false;
  }

  if (filter === "active_pending") {
    return (
      order.status !== "delivered" &&
      order.status !== "completed"
    );
  }

  if (filter === "delivered") {
    return order.status === "delivered" || order.status === "completed";
  }

  return order.status === filter;
}
