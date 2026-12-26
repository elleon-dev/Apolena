"use client";

export interface WatchedJobPayload {
  id: string;
  status: string;
  progress?: number;
  currentStep?: string;
  outputImageUrl?: string | null;
  petImageUrl?: string | null;
  secondPetImageUrl?: string | null;
  variants?: Array<{
    id?: string;
    imageUrl: string;
    provider?: string;
    providerTitle?: string;
    modelUsed?: string;
  }>;
  errorMessage?: string | null;
}

export interface WatchGenerationJobOptions {
  jobId: string;
  onProgress?: (progress: number, stepLabel?: string) => void;
  onCompleted: (job: WatchedJobPayload) => void;
  onFailed: (message: string) => void;
  timeoutMs?: number;
}

/**
 * Watches a generation job using SSE (`/api/jobs/[id]/events`) PLUS resilient
 * polling (`/api/jobs/[id]`) AND mobile visibility/focus re-sync so iOS/Android
 * backgrounding or serverless handoffs never leave the loader stuck.
 * Returns a cleanup function that cancels all listeners/timers.
 */
export function watchGenerationJob({
  jobId,
  onProgress,
  onCompleted,
  onFailed,
  timeoutMs = 135_000,
}: WatchGenerationJobOptions): () => void {
  let settled = false;
  let eventSource: EventSource | null = null;
  let pollInterval: ReturnType<typeof setInterval> | null = null;
  let timeoutTimer: ReturnType<typeof setTimeout> | null = null;
  let inFlightFetch = false;

  const cleanup = () => {
    if (eventSource) {
      try {
        eventSource.close();
      } catch {}
      eventSource = null;
    }
    if (pollInterval) {
      clearInterval(pollInterval);
      pollInterval = null;
    }
    if (timeoutTimer) {
      clearTimeout(timeoutTimer);
      timeoutTimer = null;
    }
    if (typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", handleWakeCheck);
    }
    if (typeof window !== "undefined") {
      window.removeEventListener("focus", handleWakeCheck);
      window.removeEventListener("pageshow", handleWakeCheck);
    }
  };

  const handleJobPayload = (job: WatchedJobPayload | null | undefined) => {
    if (settled || !job) return;

    if (typeof job.progress === "number" || job.currentStep) {
      onProgress?.(
        typeof job.progress === "number" ? job.progress : 15,
        job.currentStep,
      );
    }

    if (job.status === "completed") {
      settled = true;
      cleanup();
      onCompleted(job);
    } else if (job.status === "failed") {
      settled = true;
      cleanup();
      onFailed(
        job.errorMessage ||
          "No pudimos completar tu obra esta vez. Intenta nuevamente.",
      );
    }
  };

  const pollOnce = async () => {
    if (settled || inFlightFetch) return;
    inFlightFetch = true;
    try {
      const res = await fetch(
        `/api/jobs/${encodeURIComponent(jobId)}?_t=${Date.now()}`,
        {
          cache: "no-store",
          headers: { "Cache-Control": "no-cache" },
        },
      );
      if (!res.ok) return;
      const data = await res.json();
      handleJobPayload(data?.job);
    } catch {
      // Transient network hiccup on mobile — next poll or visibility wakeup will retry
    } finally {
      inFlightFetch = false;
    }
  };

  const handleWakeCheck = () => {
    if (
      typeof document !== "undefined" &&
      document.visibilityState === "hidden"
    ) {
      return;
    }
    void pollOnce();
  };

  // 1. Primary SSE channel (0ms delivery when server finishes)
  if (typeof window !== "undefined" && typeof EventSource !== "undefined") {
    try {
      eventSource = new EventSource(
        `/api/jobs/${encodeURIComponent(jobId)}/events`,
      );
      eventSource.onmessage = (event) => {
        try {
          const parsed = JSON.parse(event.data) as WatchedJobPayload;
          handleJobPayload(parsed);
        } catch {}
      };
      eventSource.onerror = () => {
        // Close dead SSE stream; polling + wakeup listener stay active seamlessly
        if (eventSource) {
          try {
            eventSource.close();
          } catch {}
          eventSource = null;
        }
        void pollOnce();
      };
    } catch {}
  }

  // 2. Immediate initial check + resilient backup polling every 2.2s
  void pollOnce();
  pollInterval = setInterval(() => {
    void pollOnce();
  }, 2200);

  // 3. Re-sync immediately when user returns from lock-screen or another mobile app
  if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", handleWakeCheck);
  }
  if (typeof window !== "undefined") {
    window.addEventListener("focus", handleWakeCheck);
    window.addEventListener("pageshow", handleWakeCheck);
  }

  // 4. Hard safety timeout
  timeoutTimer = setTimeout(() => {
    if (settled) return;
    settled = true;
    cleanup();
    onFailed(
      "La generación tardó más de lo habitual. Por favor intenta nuevamente.",
    );
  }, timeoutMs);

  return () => {
    settled = true;
    cleanup();
  };
}
