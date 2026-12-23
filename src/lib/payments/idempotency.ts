import { prisma, isDatabaseConfigured } from "@/lib/prisma";
import { mapPrismaOrderToRecord, type OrderRecord } from "@/lib/db-service";

const LOCK_TTL_MS = 90 * 1000;
const inFlightCharges = new Map<string, number>();

export function acquireChargeLock(buyerId: string | null, idempotencyKey: string): boolean {
  const compositeKey = `${buyerId ?? "guest"}:${idempotencyKey}`;
  const now = Date.now();

  for (const [key, expiresAt] of Array.from(inFlightCharges.entries())) {
    if (expiresAt <= now) {
      inFlightCharges.delete(key);
    }
  }

  if (inFlightCharges.has(compositeKey)) {
    return false;
  }

  inFlightCharges.set(compositeKey, now + LOCK_TTL_MS);
  return true;
}

export function releaseChargeLock(buyerId: string | null, idempotencyKey: string): void {
  inFlightCharges.delete(`${buyerId ?? "guest"}:${idempotencyKey}`);
}

/**
 * Busca si una orden ya fue creada previamente con la misma idempotencyKey
 * (primero en la tabla distribuida payment_intents y luego en payment_transactions heredadas)
 * para prevenir doble cobro en reintentos de red o doble clic.
 */
export async function findExistingOrderByIdempotencyKey(
  buyerId: string | null,
  idempotencyKey: string,
): Promise<OrderRecord | null> {
  const cleanKey = idempotencyKey.trim();
  if (!isDatabaseConfigured() || !cleanKey) return null;

  try {
    const existingIntent = await prisma.paymentIntent.findUnique({
      where: { idempotency_key: cleanKey },
      select: { buyer_id: true, status: true, order_id: true },
    });

    if (
      existingIntent &&
      existingIntent.buyer_id === buyerId &&
      existingIntent.status === "succeeded" &&
      existingIntent.order_id
    ) {
      const order = await prisma.order.findUnique({
        where: { id: existingIntent.order_id },
        include: {
          shipping: true,
          invoice: true,
          packages: {
            include: {
              items: true,
            },
          },
          paymentTransactions: {
            orderBy: { created_at: "asc" },
          },
          reviews: true,
        },
      });
      if (order) {
        return mapPrismaOrderToRecord(order);
      }
    }

    const existingTx = await prisma.paymentTransaction.findFirst({
      where: {
        order: { buyer_id: buyerId },
        raw_metadata: {
          path: ["idempotencyKey"],
          equals: cleanKey,
        },
      },
      include: {
        order: {
          include: {
            shipping: true,
            invoice: true,
            packages: {
              include: {
                items: true,
              },
            },
            paymentTransactions: {
              orderBy: { created_at: "asc" },
            },
            reviews: true,
          },
        },
      },
    });

    if (!existingTx?.order) return null;
    return mapPrismaOrderToRecord(existingTx.order);
  } catch (err) {
    console.warn("[payments/idempotency] lookup warning:", err);
    return null;
  }
}
