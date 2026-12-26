/**
 * Registers background work with Vercel's Request Context (`waitUntil`) when
 * running on Vercel Serverless / Fluid Compute so the runtime keeps executing
 * async jobs after a 202 Accepted HTTP response has been sent.
 * Falls back cleanly to unawaited execution in local development.
 */
interface VercelRequestContext {
  waitUntil?: (promise: Promise<unknown>) => void;
}

const VERCEL_REQUEST_CONTEXT_SYMBOL = Symbol.for("@vercel/request-context");

export function runInBackground(promise: Promise<unknown>): void {
  const safePromise = promise.catch((err) => {
    console.error("[runInBackground] Unhandled background error:", err);
  });

  try {
    const store = (globalThis as Record<symbol, unknown>)[
      VERCEL_REQUEST_CONTEXT_SYMBOL
    ] as { get?: () => VercelRequestContext | undefined } | undefined;
    const ctx = store?.get?.();
    if (typeof ctx?.waitUntil === "function") {
      ctx.waitUntil(safePromise);
      return;
    }
  } catch {
    // Fallback below
  }

  void safePromise;
}
