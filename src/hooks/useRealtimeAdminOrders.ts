"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createClient } from "@supabase/supabase-js";
import type { EmailQueueRecord, OrderRecord } from "@/lib/db-service";
import {
  ADMIN_ORDERS_CHANNEL,
  ADMIN_ORDERS_EVENT,
} from "@/lib/realtime-broadcast";

export type RealtimeConnectionState = "live" | "connecting" | "polling";

interface UseRealtimeAdminOrdersOptions {
  enabled: boolean;
  onOrdersSync: (
    orders: OrderRecord[],
    emailQueue?: EmailQueueRecord[],
    counts?: { emails?: number },
  ) => void;
  onNewOrders?: (newOrders: OrderRecord[]) => void;
  pollIntervalMs?: number;
}

export function useRealtimeAdminOrders({
  enabled,
  onOrdersSync,
  onNewOrders,
  pollIntervalMs = 15_000,
}: UseRealtimeAdminOrdersOptions) {
  const [connectionState, setConnectionState] =
    useState<RealtimeConnectionState>("connecting");
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);

  const onOrdersSyncRef = useRef(onOrdersSync);
  const onNewOrdersRef = useRef(onNewOrders);
  const knownOrderIdsRef = useRef<Set<string> | null>(null);
  const inFlightRef = useRef(false);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    onOrdersSyncRef.current = onOrdersSync;
    onNewOrdersRef.current = onNewOrders;
  }, [onOrdersSync, onNewOrders]);

  /**
   * Permite sembrar los IDs iniciales tras la carga principal del dashboard
   * para que el primer sync no dispare falsas alertas de "nueva orden".
   */
  const seedKnownOrders = useCallback((orders: OrderRecord[]) => {
    knownOrderIdsRef.current = new Set(orders.map((o) => o.id));
    setLastSyncedAt(new Date());
  }, []);

  const refreshNow = useCallback(async () => {
    if (!enabled || inFlightRef.current) return;
    inFlightRef.current = true;
    setIsSyncing(true);
    try {
      const res = await fetch("/api/admin/orders?scope=orders", {
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.orders)) {
        const incoming: OrderRecord[] = data.orders;
        if (knownOrderIdsRef.current !== null) {
          const added = incoming.filter(
            (o) => !knownOrderIdsRef.current!.has(o.id),
          );
          if (added.length > 0) {
            onNewOrdersRef.current?.(added);
          }
        }
        knownOrderIdsRef.current = new Set(incoming.map((o) => o.id));
        onOrdersSyncRef.current(
          incoming,
          Array.isArray(data.emailQueue) ? data.emailQueue : undefined,
          data.counts && typeof data.counts === "object"
            ? data.counts
            : undefined,
        );
        setLastSyncedAt(new Date());
      }
    } catch {
      // Silencioso: el siguiente ciclo o evento reintentará
    } finally {
      inFlightRef.current = false;
      setIsSyncing(false);
    }
  }, [enabled]);

  const scheduleRefresh = useCallback(() => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }
    debounceTimerRef.current = setTimeout(() => {
      void refreshNow();
    }, 220);
  }, [refreshNow]);

  useEffect(() => {
    if (!enabled) return;

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

    let cleanupRealtime: (() => void) | null = null;

    if (supabaseUrl && supabaseAnonKey) {
      setConnectionState("connecting");
      const supabase = createClient(supabaseUrl, supabaseAnonKey, {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false,
        },
        realtime: {
          params: {
            eventsPerSecond: 5,
          },
        },
      });

      const channel = supabase
        .channel(ADMIN_ORDERS_CHANNEL, {
          config: { broadcast: { self: false } },
        })
        .on("broadcast", { event: ADMIN_ORDERS_EVENT }, () => {
          scheduleRefresh();
        })
        .subscribe((status) => {
          if (status === "SUBSCRIBED") {
            setConnectionState("live");
          } else if (
            status === "CHANNEL_ERROR" ||
            status === "TIMED_OUT" ||
            status === "CLOSED"
          ) {
            setConnectionState("polling");
          }
        });

      cleanupRealtime = () => {
        void supabase.removeChannel(channel);
      };
    } else {
      setConnectionState("polling");
    }

    // Fallback resiliente: polling ligero solo cuando la pestaña está visible
    const pollInterval = setInterval(() => {
      if (document.visibilityState === "visible") {
        void refreshNow();
      }
    }, pollIntervalMs);

    // Sincronización inmediata al volver a enfocar la pestaña
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void refreshNow();
      }
    };
    const handleWindowFocus = () => {
      void refreshNow();
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("focus", handleWindowFocus);

    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
      clearInterval(pollInterval);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("focus", handleWindowFocus);
      cleanupRealtime?.();
    };
  }, [enabled, pollIntervalMs, refreshNow, scheduleRefresh]);

  return {
    connectionState,
    isSyncing,
    lastSyncedAt,
    refreshNow,
    seedKnownOrders,
  };
}
