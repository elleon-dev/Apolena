import { isModelRetiredOrMissingError } from "@/lib/ai-model-registry";
import {
  ProviderGenerationError,
  type ImageGenerationProviderAdapter,
  type ProviderGenerationRequest,
  type ProviderGenerationResult,
} from "@/lib/ai-engine/providers/types";

export function supportsGeminiImageSize(modelId: string): boolean {
  const lower = modelId.toLowerCase();
  if (lower.includes("lite") || lower.includes("2.5")) return false;
  return (
    lower.includes("nano-banana-3") ||
    lower.includes("nano-banana-2.1") ||
    lower.includes("3.1-flash-image") ||
    lower.includes("3-pro-image")
  );
}

export function estimateGeminiCostUsd(
  modelId: string,
  imageSize: "1K" | "2K" | "4K" = "2K",
): number {
  const lower = modelId.toLowerCase();
  const effectiveSize = supportsGeminiImageSize(modelId) ? imageSize : "1K";
  if (lower.includes("nano-banana-3") || lower.includes("nano-banana-2.1")) {
    if (effectiveSize === "4K") return 0.113;
    if (effectiveSize === "2K") return 0.0504;
    return 0.0336;
  }
  if (lower.includes("pro")) return effectiveSize === "2K" ? 0.1 : 0.067;
  if (lower.includes("lite")) return 0.02;
  if (effectiveSize === "2K") return 0.0504;
  return 0.039; // gemini-3.1-flash-image (1K) / gemini-2.5-flash-image
}

export class GeminiNanoBananaAdapter implements ImageGenerationProviderAdapter {
  readonly provider = "gemini" as const;

  async generate(
    req: ProviderGenerationRequest,
  ): Promise<ProviderGenerationResult> {
    const startMs = Date.now();
    const parts: any[] = [];

    if (req.templateImage) {
      parts.push(
        {
          text:
            req.templateLabel ||
            "IMAGE 1 — BASE DESIGN TEMPLATE TO RE-CREATE IN-PLACE (KEEP THIS EXACT ARTISTIC STYLE, BRUSHWORK, CAMERA LENS/FORESHORTENING, POSE CHOREOGRAPHY, LAYOUT/PANELS, LIGHTING, BACKGROUND, DECORATIVE FIGURES, AND ACCESSORIES — REPLACE ONLY THE SAMPLE EDITABLE SUBJECT(S)):",
        },
        {
          inlineData: {
            mimeType: req.templateImage.mimeType,
            data: req.templateImage.base64,
          },
        },
      );
    }

    if (req.includeCustomerPhotos && req.customerImages.length > 0) {
      const startIndex = req.templateImage ? 2 : 1;
      req.customerImages.slice(0, 4).forEach((img, idx) => {
        const imgNum = startIndex + idx;
        parts.push(
          {
            text: `IMAGE ${imgNum} — CUSTOMER SUBJECT IDENTITY REFERENCE #${idx + 1} (EXTRACT ONLY PERMANENT BIOLOGICAL IDENTITY: SPECIES, BREED, FUR COLORS/MARKINGS, EYES, EARS${req.templateImage ? " — RE-RENDER INTO IMAGE 1'S EXACT STYLE, CAMERA LENS & POSE, DISCARDING ORIGINAL PHOTO POSE, OPEN MOUTH, COLLARS & PHOTO TEXTURE" : ""}):`,
          },
          {
            inlineData: {
              mimeType: img.mimeType,
              data: img.base64,
            },
          },
        );
      });
    }

    const orientationLabel =
      req.aspectRatio === "1:1"
        ? "SQUARE 1:1"
        : req.aspectRatio === "3:2" ||
            req.aspectRatio === "4:3" ||
            req.aspectRatio === "5:4"
          ? `HORIZONTAL ${req.aspectRatio}`
          : `VERTICAL ${req.aspectRatio}`;

    parts.push({
      text: `${req.prompt}\n\nOutput a ${orientationLabel} flat full-bleed 2D artwork ${req.templateImage ? "faithfully preserving IMAGE 1's exact aspect ratio and natural unstretched anatomy (ZERO horizontal squishing or vertical stretching) " : ""}following every rule cleanly.`,
    });

    const controller = new AbortController();
    const timeoutMs = req.timeoutMs ?? 36000;
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    const requestedSize = req.imageSize ?? "2K";
    const includeImageSize = supportsGeminiImageSize(req.modelId);
    const isNanoBanana3 = req.modelId.toLowerCase().includes("nano-banana-3");
    const imageConfig: Record<string, string> = {
      aspectRatio: req.aspectRatio,
      ...(includeImageSize ? { imageSize: requestedSize } : {}),
    };
    const generationConfig: Record<string, any> = {
      responseModalities: ["IMAGE"],
      imageConfig,
      ...(isNanoBanana3 ? { thinkingConfig: { thinkingLevel: "MINIMAL" } } : {}),
    };

    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(req.modelId)}:generateContent?key=${encodeURIComponent(req.apiKey)}`;
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [{ role: "user", parts }],
          generationConfig,
        }),
      });

      if (!res.ok) {
        const errBody = await res.text().catch(() => "");
        const lower = errBody.toLowerCase();
        const isQuota =
          res.status === 402 ||
          res.status === 429 ||
          lower.includes("quota") ||
          lower.includes("prepayment credits") ||
          lower.includes("resource_exhausted");
        const isAuth =
          res.status === 401 ||
          res.status === 403 ||
          lower.includes("api_key_invalid");
        const isModeration =
          lower.includes("safety") ||
          lower.includes("prohibited_content") ||
          lower.includes("blocked");

        throw new ProviderGenerationError({
          provider: "gemini",
          modelId: req.modelId,
          httpStatus: res.status,
          message: `Gemini ${req.modelId} HTTP ${res.status}: ${errBody.slice(0, 260)}`,
          isQuotaOrRateLimit: isQuota,
          isAuthError: isAuth,
          isModerationBlocked: isModeration,
          isModelRetired: isModelRetiredOrMissingError(res.status, errBody),
        });
      }

      const json = await res.json();
      const candidate = json?.candidates?.[0];
      const imgPart = candidate?.content?.parts?.find(
        (p: any) => p?.inlineData?.data,
      );

      if (!imgPart?.inlineData?.data) {
        const finishReason = String(candidate?.finishReason || "NO_IMAGE");
        const isModeration = /SAFETY|PROHIBITED|IMAGE_SAFETY/i.test(
          finishReason,
        );
        throw new ProviderGenerationError({
          provider: "gemini",
          modelId: req.modelId,
          httpStatus: 422,
          message: `Gemini ${req.modelId} returned no image (finishReason=${finishReason})`,
          isModerationBlocked: isModeration,
        });
      }

      const mime = imgPart.inlineData.mimeType || "image/jpeg";
      return {
        provider: "gemini",
        modelId: req.modelId,
        imageUrl: `data:${mime};base64,${imgPart.inlineData.data}`,
        latencyMs: Date.now() - startMs,
        estimatedCostUsd: estimateGeminiCostUsd(req.modelId, requestedSize),
      };
    } catch (err: any) {
      if (err instanceof ProviderGenerationError) throw err;
      throw new ProviderGenerationError({
        provider: "gemini",
        modelId: req.modelId,
        httpStatus: err?.name === "AbortError" ? 504 : 500,
        message:
          err?.name === "AbortError"
            ? `Gemini ${req.modelId} timeout after ${timeoutMs}ms`
            : err?.message || `Gemini ${req.modelId} unexpected error`,
      });
    } finally {
      clearTimeout(timer);
    }
  }
}
