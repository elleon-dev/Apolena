import type { OrderRecord, ProductType } from "@/lib/db-service";

export type CouponCommissionType = "none" | "percentage" | "fixed";

export type CouponPayoutMethod = "yape" | "plin" | "bank_transfer" | "other";

export interface CouponPayoutRecord {
  id: string;
  couponId: string;
  couponCode: string;
  partnerName: string;
  orderIds: string[];
  amountPaid: number;
  paymentMethod: CouponPayoutMethod;
  operationNumber?: string | null;
  proofImageUrl?: string | null;
  notes?: string | null;
  paidAt: string;
  paidBy?: string | null;
}

export type ConversionPayoutStatus =
  | "payable"
  | "paid_to_partner"
  | "pending_verification"
  | "excluded";

export interface CouponConversionRow {
  orderId: string;
  orderCode: string;
  createdAt: string;
  customerName: string;
  productType: ProductType;
  orderStatus: OrderRecord["status"];
  paymentStatus: OrderRecord["payment_status"];
  subtotalPen: number;
  discountPen: number;
  netSalePen: number;
  commissionPen: number;
  payoutStatus: ConversionPayoutStatus;
  payoutId: string | null;
  paidAt: string | null;
}

export interface CouponConversionReport {
  couponId: string;
  couponCode: string;
  totalOrdersMatched: number;
  validConversions: number;
  pendingVerificationCount: number;
  excludedCount: number;
  netSalesPen: number;
  totalCommissionEarnedPen: number;
  totalPaidToPartnerPen: number;
  balanceDuePen: number;
  payableOrderIds: string[];
  rows: CouponConversionRow[];
  payouts: CouponPayoutRecord[];
}

export interface CouponCommissionConfig {
  id: string;
  code: string;
  commissionType?: CouponCommissionType;
  commissionValue?: number;
}

function normalizeCode(raw?: string | null): string {
  return String(raw || "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, "");
}

export function extractOrderCouponInfo(order: OrderRecord): {
  code: string | null;
  discountAmount: number;
} {
  const item = order.packages?.[0]?.items?.[0];
  const cust = item?.customizations as unknown as
    | Record<string, unknown>
    | undefined;
  const couponObj = cust?.coupon as
    | { code?: string; discount_amount?: number }
    | undefined;

  const code = couponObj?.code ? normalizeCode(couponObj.code) : null;
  const discountAmount = Math.max(0, Number(couponObj?.discount_amount || 0));
  return { code, discountAmount };
}

export function calculateCommissionForNetSale(
  commissionType: CouponCommissionType | undefined,
  commissionValue: number | undefined,
  netSalePen: number,
): number {
  const safeNet = Math.max(0, Number(netSalePen) || 0);
  const val = Math.max(0, Number(commissionValue) || 0);
  if (!commissionType || commissionType === "none" || val <= 0 || safeNet <= 0) {
    return 0;
  }
  if (commissionType === "percentage") {
    const pct = Math.min(100, val);
    return Math.round(((safeNet * pct) / 100) * 100) / 100;
  }
  return Math.round(val * 100) / 100;
}

/**
 * Construye el reporte de conversiones y saldo por pagar al influencer/empresa
 * cruzando las órdenes reales con el historial de liquidaciones.
 * Regla de negocio oficial Apolena:
 * - Conversión válida = payment_status === "paid_full" && status !== "cancelled" && venta neta > 0.
 */
export function buildCouponConversionReport(
  coupon: CouponCommissionConfig,
  orders: OrderRecord[],
  allPayouts: CouponPayoutRecord[],
  dateRange?: { from?: string; to?: string },
): CouponConversionReport {
  const targetCode = normalizeCode(coupon.code);
  const couponPayouts = allPayouts
    .filter(
      (p) => p.couponId === coupon.id || normalizeCode(p.couponCode) === targetCode,
    )
    .sort(
      (a, b) => new Date(b.paidAt).getTime() - new Date(a.paidAt).getTime(),
    );

  // Mapa rápido orderId -> payout en el que fue liquidada
  const paidOrderMap = new Map<string, CouponPayoutRecord>();
  for (const payout of couponPayouts) {
    for (const oid of payout.orderIds || []) {
      if (!paidOrderMap.has(oid)) {
        paidOrderMap.set(oid, payout);
      }
    }
  }

  // Usar zona horaria oficial de Perú (UTC-5) para que los filtros de fecha coincidan con el día local
  const fromMs = dateRange?.from
    ? new Date(`${dateRange.from}T00:00:00.000-05:00`).getTime()
    : null;
  const toMs = dateRange?.to
    ? new Date(`${dateRange.to}T23:59:59.999-05:00`).getTime()
    : null;

  const rows: CouponConversionRow[] = [];

  for (const order of orders) {
    const { code, discountAmount } = extractOrderCouponInfo(order);
    if (!code || code !== targetCode) continue;

    const orderMs = new Date(order.created_at).getTime();
    if (fromMs !== null && !Number.isNaN(fromMs) && orderMs < fromMs) continue;
    if (toMs !== null && !Number.isNaN(toMs) && orderMs > toMs) continue;

    const item = order.packages?.[0]?.items?.[0];
    const productType: ProductType =
      item?.product_type === "fotolienzo" ||
      (item?.customizations as unknown as Record<string, unknown> | undefined)
        ?.product_type === "fotolienzo"
        ? "fotolienzo"
        : "cuadros_personalizados";

    const subtotalPen = Math.max(0, Number(order.subtotal) || 0);
    const netSalePen = Math.max(
      0,
      Math.round(
        Math.min(
          Math.max(0, subtotalPen - discountAmount),
          Math.max(0, Number(order.total_amount || 0) - Number(order.shipping_cost || 0)),
        ) * 100,
      ) / 100,
    );

    const isCancelled = order.status === "cancelled";
    const isPaidFull = order.payment_status === "paid_full";
    const isCourtesyZero = netSalePen <= 0;

    let payoutStatus: ConversionPayoutStatus;
    const matchedPayout = paidOrderMap.get(order.id) || null;

    if (isCancelled || isCourtesyZero) {
      payoutStatus = "excluded";
    } else if (!isPaidFull) {
      payoutStatus = "pending_verification";
    } else if (matchedPayout) {
      payoutStatus = "paid_to_partner";
    } else {
      payoutStatus = "payable";
    }

    const commissionPen =
      payoutStatus === "excluded"
        ? 0
        : calculateCommissionForNetSale(
            coupon.commissionType,
            coupon.commissionValue,
            netSalePen,
          );

    rows.push({
      orderId: order.id,
      orderCode: order.order_code,
      createdAt: order.created_at,
      customerName: order.shipping?.name || "Cliente Apolena",
      productType,
      orderStatus: order.status,
      paymentStatus: order.payment_status,
      subtotalPen,
      discountPen: discountAmount,
      netSalePen,
      commissionPen,
      payoutStatus,
      payoutId: matchedPayout?.id || null,
      paidAt: matchedPayout?.paidAt || null,
    });
  }

  rows.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );

  let validConversions = 0;
  let pendingVerificationCount = 0;
  let excludedCount = 0;
  let netSalesPen = 0;
  let totalCommissionEarnedPen = 0;
  let totalPaidFromRowsPen = 0;
  let balanceDuePen = 0;
  const payableOrderIds: string[] = [];

  for (const r of rows) {
    if (r.payoutStatus === "excluded") {
      excludedCount += 1;
    } else if (r.payoutStatus === "pending_verification") {
      pendingVerificationCount += 1;
    } else {
      validConversions += 1;
      netSalesPen += r.netSalePen;
      totalCommissionEarnedPen += r.commissionPen;
      if (r.payoutStatus === "paid_to_partner") {
        totalPaidFromRowsPen += r.commissionPen;
      } else {
        balanceDuePen += r.commissionPen;
        payableOrderIds.push(r.orderId);
      }
    }
  }

  // Cuando no hay filtro de fecha, usar el monto histórico real pagado en liquidaciones
  // para que cambiar la tasa de comisión en el futuro nunca altere lo ya pagado.
  const hasDateFilter = Boolean(dateRange?.from || dateRange?.to);
  const totalPaidToPartnerPen = hasDateFilter
    ? totalPaidFromRowsPen
    : couponPayouts.reduce((sum, p) => sum + Number(p.amountPaid || 0), 0);

  return {
    couponId: coupon.id,
    couponCode: targetCode,
    totalOrdersMatched: rows.length,
    validConversions,
    pendingVerificationCount,
    excludedCount,
    netSalesPen: Math.round(netSalesPen * 100) / 100,
    totalCommissionEarnedPen: Math.round(totalCommissionEarnedPen * 100) / 100,
    totalPaidToPartnerPen: Math.round(totalPaidToPartnerPen * 100) / 100,
    balanceDuePen: Math.round(balanceDuePen * 100) / 100,
    payableOrderIds,
    rows,
    payouts: couponPayouts,
  };
}
