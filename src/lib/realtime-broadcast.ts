/**
 * Emisor ligero de eventos en tiempo real hacia el Dashboard Administrativo
 * usando Supabase Realtime HTTP Broadcast API (compatible con Vercel Serverless,
 * sin abrir WebSockets desde el servidor ni exponer PII ni debilitar RLS).
 */

export const ADMIN_ORDERS_CHANNEL = "apolena-admin-orders";
export const ADMIN_ORDERS_EVENT = "order_changed";

export interface AdminOrderBroadcastPayload {
  action: "created" | "updated" | "deleted";
  orderId?: string;
  orderCode?: string;
  productType?: string;
  ts?: number;
}

export async function broadcastAdminOrderEvent(
  payload: AdminOrderBroadcastPayload,
): Promise<void> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!supabaseUrl || !serviceKey) return;

  try {
    const endpoint = `${supabaseUrl.replace(/\/$/, "")}/realtime/v1/api/broadcast`;
    await fetch(endpoint, {
      method: "POST",
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messages: [
          {
            topic: ADMIN_ORDERS_CHANNEL,
            event: ADMIN_ORDERS_EVENT,
            payload: {
              ...payload,
              ts: payload.ts ?? Date.now(),
            },
          },
        ],
      }),
      signal: AbortSignal.timeout(3000),
    });
  } catch (err) {
    // Best-effort: nunca debe bloquear ni fallar una operación de orden
    console.warn("Realtime broadcast warning:", err);
  }
}
