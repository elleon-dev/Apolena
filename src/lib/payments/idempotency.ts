import { prisma, isDatabaseConfigured } from "@/lib/prisma";
import { mapPrismaOrderToRecord, type OrderRecord } from "@/lib/db-service";

const LOCK_TTL_MS = 90 * 1000;
const inFlightCharges = new Map<string, number>();

export function acquireChargeLock(buyerId: string, idempotencyKey: string): boolean {
  const compositeKey = `${buyerId}:${idempotencyKey}`;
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

export function releaseChargeLock(buyerId: string, idempotencyKey: string): void {
  inFlightCharges.delete(`${buyerId}:${idempotencyKey}`);
}

/**
 * Busca si una orden ya fue creada previamente con la misma idempotencyKey
 * para prevenir doble cobro en reintentos de red o doble clic.
 */
export async function findExistingOrderByIdempotencyKey(
  buyerId: string,
  idempotencyKey: string,
): Promise<OrderRecord | null> {
  if (!isDatabaseConfigured() || !idempotencyKey.trim()) return null;

  try {
    const existingTx = await prisma.paymentTransaction.findFirst({
      where: {
        order: { buyer_id: buyerId },
        raw_metadata: {
          path: ["idempotencyKey"],
          equals: idempotencyKey.trim(),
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
