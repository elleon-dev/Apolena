import { getKnownLeadEmail } from "@/lib/lead-capture";
import type { GenerationJob } from "@/lib/types";

export interface StartPortraitGenerationOptions {
  characterId: string;
  photos: string[];
  petName?: string;
  species?: "dog" | "cat" | "both" | "other";
  provider?: "gemini" | "openai";
  customPrompt?: string | null;
  fallbackCharacterId?: string;
  excludeTemplateIds?: string[];
  onJobCreated?: (jobId: string) => void;
  onProgress?: (progress: number, stepLabel?: string) => void;
}

export class PortraitGenerationError extends Error {
  code?: string;
  status?: number;

  constructor(message: string, options?: { code?: string; status?: number }) {
    super(message);
    this.name = "PortraitGenerationError";
    this.code = options?.code;
    this.status = options?.status;
  }
}

/**
 * Encola una generación en `POST /api/generate` (soportando 1 a 4 fotos)
 * y espera su culminación en tiempo real vía SSE (`/api/jobs/[id]/events`)
 * con fallback automático a polling cada 1.2 s en `GET /api/jobs/[id]`.
 */
export async function startAndTrackPortraitGeneration(
  options: StartPortraitGenerationOptions,
): Promise<GenerationJob> {
  const {
    characterId,
    photos,
    petName = "Mi Mascota",
    species = "dog",
    provider = "openai",
    customPrompt = null,
    fallbackCharacterId,
    excludeTemplateIds,
    onJobCreated,
    onProgress,
  } = options;

  const primaryPhoto = photos[0];
  if (!primaryPhoto) {
    throw new PortraitGenerationError(
      "Sube al menos una foto para crear tu retrato.",
    );
  }

  const isAutoDesign = characterId.trim().toLowerCase() === "auto";
  onProgress?.(
    isAutoDesign ? 8 : 6,
    isAutoDesign
      ? "Analizando tu foto para elegir el estilo ideal..."
      : "Subiendo tus fotos al estudio...",
  );

  const response = await fetch("/api/generate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      characterId,
      fallbackCharacterId: fallbackCharacterId || undefined,
      excludeTemplateIds:
        excludeTemplateIds && excludeTemplateIds.length > 0
          ? excludeTemplateIds
          : undefined,
      guestEmail: getKnownLeadEmail() || undefined,
      petImageUrl: primaryPhoto,
      extraPetImageUrls: photos.slice(1, 4),
      customPrompt: customPrompt?.trim() || null,
      provider,
      petName,
      species,
    }),
  });

  const data = await response.json().catch(() => ({}));

  if (
    response.status === 429 ||
    response.status === 401 ||
    data.code === "GUEST_GENERATION_LIMIT_REACHED"
  ) {
    throw new PortraitGenerationError(
      data.error ||
        "Alcanzaste el límite de creaciones gratuitas como invitado. Inicia sesión gratis para continuar.",
      {
        code: data.code || "GUEST_GENERATION_LIMIT_REACHED",
        status: response.status,
      },
    );
  }

  if (!response.ok || !data.jobId) {
    throw new PortraitGenerationError(
      data.error || "No se pudo iniciar la creación de tu retrato.",
      { status: response.status },
    );
  }

  const jobId = String(data.jobId);
  onJobCreated?.(jobId);
  const selectedName =
    typeof data.selectedCharacterName === "string" &&
    data.selectedCharacterName.trim()
      ? data.selectedCharacterName.trim()
      : null;
  onProgress?.(
    14,
    selectedName ? `Pintando estilo: ${selectedName}` : "Pintando tu retrato...",
  );

  return waitForJobCompletion(jobId, onProgress);
}

export function waitForJobCompletion(
  jobId: string,
  onProgress?: (progress: number, stepLabel?: string) => void,
): Promise<GenerationJob> {
  return new Promise((resolve, reject) => {
    let settled = false;
    let pollTimer: number | null = null;
    let eventSource: EventSource | null = null;

    const cleanup = () => {
      if (pollTimer !== null) {
        window.clearInterval(pollTimer);
        pollTimer = null;
      }
      if (eventSource) {
        try {
          eventSource.close();
        } catch {
          // ignore
        }
        eventSource = null;
      }
    };

    const finishSuccess = (job: GenerationJob) => {
      if (settled) return;
      settled = true;
      cleanup();
      onProgress?.(100, "¡Retrato listo!");
      resolve(job);
    };

    const finishError = (message: string) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new PortraitGenerationError(message));
    };

    const handleJobUpdate = (job: GenerationJob | null | undefined) => {
      if (!job || settled) return;
      if (typeof job.progress === "number") {
        onProgress?.(
          Math.max(12, Math.min(99, job.progress)),
          job.currentStep || undefined,
        );
      }
      if (job.status === "completed") {
        finishSuccess(job);
      } else if (job.status === "failed") {
        finishError(
          job.errorMessage ||
            "No pudimos completar tu retrato esta vez. Intenta nuevamente.",
        );
      }
    };

    const startPolling = () => {
      if (settled || pollTimer !== null) return;
      let consecutiveErrors = 0;

      const checkOnce = async () => {
        try {
          const res = await fetch(`/api/jobs/${encodeURIComponent(jobId)}`, {
            cache: "no-store",
          });
          const json = await res.json().catch(() => ({}));
          if (!res.ok) {
            consecutiveErrors += 1;
            if (consecutiveErrors >= 5) {
              finishError(
                json.error || "Error verificando el estado de tu retrato.",
              );
            }
            return;
          }
          consecutiveErrors = 0;
          handleJobUpdate(json.job as GenerationJob);
        } catch {
          consecutiveErrors += 1;
          if (consecutiveErrors >= 5) {
            finishError("Error de conexión verificando tu retrato.");
          }
        }
      };

      void checkOnce();
      pollTimer = window.setInterval(checkOnce, 1400);
    };

    // Timeout de seguridad a 110 segundos
    const safetyTimeout = window.setTimeout(() => {
      if (!settled) {
        finishError(
          "La generación está demorando más de lo normal. Intenta nuevamente en unos segundos.",
        );
      }
    }, 110_000);

    const wrapResolve = (job: GenerationJob) => {
      window.clearTimeout(safetyTimeout);
      finishSuccess(job);
    };
    const wrapReject = (msg: string) => {
      window.clearTimeout(safetyTimeout);
      finishError(msg);
    };

    try {
      eventSource = new EventSource(
        `/api/jobs/${encodeURIComponent(jobId)}/events`,
      );
      eventSource.onmessage = (event) => {
        try {
          const parsed = JSON.parse(event.data) as GenerationJob;
          if (parsed.status === "completed") {
            wrapResolve(parsed);
          } else if (parsed.status === "failed") {
            wrapReject(
              parsed.errorMessage ||
                "No pudimos completar tu retrato esta vez. Intenta nuevamente.",
            );
          } else {
            handleJobUpdate(parsed);
          }
        } catch {
          // ignore malformed event chunk
        }
      };
      eventSource.onerror = () => {
        if (eventSource) {
          try {
            eventSource.close();
          } catch {
            // ignore
          }
          eventSource = null;
        }
        startPolling();
      };
    } catch {
      startPolling();
    }
  });
}
