import { isModelRetiredOrMissingError } from "@/lib/ai-model-registry";
import {
  ProviderGenerationError,
  type ImageGenerationProviderAdapter,
  type ProviderGenerationRequest,
  type ProviderGenerationResult,
} from "@/lib/ai-engine/providers/types";

function estimateOpenAICostUsd(modelId: string): number {
  const lower = modelId.toLowerCase();
  if (lower.includes("flare") || lower.includes("mini")) return 0.045;
  return 0.08; // gpt-image-2.6-sunburst / gpt-image-2
}

const MUSEUM_SAFE_DRAPERY_SUFFIX =
  "MUSEUM-SAFE CLASSICAL ART ADAPTATION (MANDATORY): Preserve 100% of IMAGE 1's exact composition, props, lighting, background, and brushwork while dressing any decorative classical figures, Renaissance angels/cherubs, or statues modestly in full flowing cream-white classical silk robes/tunics covering shoulders to ankles (zero bare skin on background figures) and keeping all bath/whimsical scenes wholesome and family-friendly.";

export class OpenAIImageAdapter implements ImageGenerationProviderAdapter {
  readonly provider = "openai" as const;

  private buildFormData(
    req: ProviderGenerationRequest,
    extraSuffix?: string,
  ): FormData {
    const formData = new FormData();
    formData.append("model", req.modelId);
    formData.append(
      "prompt",
      extraSuffix ? `${req.prompt}\n\n${extraSuffix}` : req.prompt,
    );
    const openaiSize =
      req.aspectRatio === "1:1"
        ? "1024x1024"
        : req.aspectRatio === "3:2" ||
            req.aspectRatio === "4:3" ||
            req.aspectRatio === "5:4"
          ? "1536x1024"
          : "1024x1536";
    formData.append("size", openaiSize);
    formData.append("quality", "medium");
    formData.append("background", "opaque");

    if (req.templateImage) {
      formData.append(
        "image[]",
        new Blob([new Uint8Array(req.templateImage.buffer)], {
          type: req.templateImage.mimeType,
        }),
        `template.${req.templateImage.ext}`,
      );
    }

    if (req.includeCustomerPhotos && req.customerImages.length > 0) {
      req.customerImages.slice(0, 4).forEach((img, idx) => {
        formData.append(
          "image[]",
          new Blob([new Uint8Array(img.buffer)], { type: img.mimeType }),
          `subject_${idx + 1}.${img.ext}`,
        );
      });
    }

    return formData;
  }

  private async postEdit(
    apiKey: string,
    formData: FormData,
    timeoutMs: number,
  ): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await fetch("https://api.openai.com/v1/images/edits", {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}` },
        signal: controller.signal,
        body: formData,
      });
    } finally {
      clearTimeout(timer);
    }
  }

  async generate(
    req: ProviderGenerationRequest,
  ): Promise<ProviderGenerationResult> {
    const startMs = Date.now();
    const timeoutMs = req.timeoutMs ?? 42000;
    let usedModerationRecovery = false;

    try {
      let res = await this.postEdit(
        req.apiKey,
        this.buildFormData(req),
        timeoutMs,
      );

      if (!res.ok && res.status === 400) {
        const firstErr = await res.text().catch(() => "");
        const isModeration =
          firstErr.includes("moderation_blocked") ||
          firstErr.includes("safety system");

        if (isModeration && req.templateImage) {
          usedModerationRecovery = true;
          res = await this.postEdit(
            req.apiKey,
            this.buildFormData(req, MUSEUM_SAFE_DRAPERY_SUFFIX),
            timeoutMs,
          );
          if (!res.ok) {
            const secondErr = await res.text().catch(() => "");
            throw new ProviderGenerationError({
              provider: "openai",
              modelId: req.modelId,
              httpStatus: res.status,
              message: `OpenAI ${req.modelId} moderation retry failed: ${secondErr.slice(0, 260)}`,
              isModerationBlocked: true,
            });
          }
        } else {
          const lower = firstErr.toLowerCase();
          throw new ProviderGenerationError({
            provider: "openai",
            modelId: req.modelId,
            httpStatus: 400,
            message: `OpenAI ${req.modelId} HTTP 400: ${firstErr.slice(0, 260)}`,
            isModerationBlocked: isModeration,
            isModelRetired: isModelRetiredOrMissingError(400, firstErr),
            isQuotaOrRateLimit:
              lower.includes("insufficient_quota") ||
              lower.includes("billing_hard_limit_reached"),
          });
        }
      }

      if (!res.ok) {
        const errBody = await res.text().catch(() => "");
        const lower = errBody.toLowerCase();
        throw new ProviderGenerationError({
          provider: "openai",
          modelId: req.modelId,
          httpStatus: res.status,
          message: `OpenAI ${req.modelId} HTTP ${res.status}: ${errBody.slice(0, 260)}`,
          isAuthError: res.status === 401,
          isQuotaOrRateLimit:
            res.status === 429 ||
            lower.includes("insufficient_quota") ||
            lower.includes("billing_hard_limit_reached"),
          isModelRetired: isModelRetiredOrMissingError(res.status, errBody),
        });
      }

      const json = await res.json();
      const b64 = json?.data?.[0]?.b64_json;
      const url = json?.data?.[0]?.url;

      if (!b64 && !url) {
        throw new ProviderGenerationError({
          provider: "openai",
          modelId: req.modelId,
          httpStatus: 502,
          message: `OpenAI ${req.modelId} returned empty payload`,
        });
      }

      return {
        provider: "openai",
        modelId: req.modelId,
        imageUrl: b64 ? `data:image/png;base64,${b64}` : url,
        latencyMs: Date.now() - startMs,
        estimatedCostUsd: estimateOpenAICostUsd(req.modelId),
        usedModerationRecovery,
      };
    } catch (err: any) {
      if (err instanceof ProviderGenerationError) throw err;
      throw new ProviderGenerationError({
        provider: "openai",
        modelId: req.modelId,
        httpStatus: err?.name === "AbortError" ? 504 : 500,
        message:
          err?.name === "AbortError"
            ? `OpenAI ${req.modelId} timeout after ${timeoutMs}ms`
            : err?.message || `OpenAI ${req.modelId} unexpected error`,
      });
    }
  }
}
