export type EngineProviderId = "gemini" | "openai";

export type EngineAspectRatio =
  | "2:3"
  | "3:4"
  | "4:5"
  | "1:1"
  | "5:4"
  | "4:3"
  | "3:2";

/**
 * Mapea las dimensiones reales de la plantilla (`IMAGE 1`) al preset de relación de aspecto
 * nativo más cercano soportado por Gemini Nano Banana 3 (evita compresión horizontal /
 * personajes "flacos o estirados" cuando la plantilla es 4:5 o 3:4 en vez de 2:3).
 */
export function resolveAspectRatioFromDimensions(
  width?: number | null,
  height?: number | null,
  fallback: EngineAspectRatio = "4:5",
): EngineAspectRatio {
  if (!width || !height || width <= 0 || height <= 0) return fallback;
  const ratio = width / height;
  if (ratio <= 0.705) return "2:3";
  if (ratio <= 0.775) return "3:4";
  if (ratio <= 0.90) return "4:5";
  if (ratio <= 1.12) return "1:1";
  if (ratio <= 1.29) return "5:4";
  if (ratio <= 1.42) return "4:3";
  return "3:2";
}

export interface EngineImageAsset {
  buffer: Buffer;
  mimeType: string;
  base64: string;
  ext: string;
}

export interface ProviderGenerationRequest {
  modelId: string;
  prompt: string;
  aspectRatio: EngineAspectRatio;
  /** Resolución de salida para modelos que soportan alta resolución nativa (ej. Nano Banana 3 / 2.1 -> "2K" = 1664×2496). */
  imageSize?: "1K" | "2K" | "4K";
  /** Etiqueta personalizada para IMAGE 1 (ej. renovación de diseño en Dashboard vs fusión de retrato). */
  templateLabel?: string;
  templateImage: EngineImageAsset | null;
  customerImages: EngineImageAsset[];
  includeCustomerPhotos: boolean;
  isPencilPortrait?: boolean;
  isPureMediumNoTheme?: boolean;
  apiKey: string;
  timeoutMs?: number;
}

export interface ProviderGenerationResult {
  provider: EngineProviderId;
  modelId: string;
  imageUrl: string; // data URL (image/png or image/jpeg)
  latencyMs: number;
  estimatedCostUsd: number;
  usedModerationRecovery?: boolean;
}

export class ProviderGenerationError extends Error {
  readonly provider: EngineProviderId;
  readonly modelId: string;
  readonly httpStatus: number;
  readonly isQuotaOrRateLimit: boolean;
  readonly isModerationBlocked: boolean;
  readonly isModelRetired: boolean;
  readonly isAuthError: boolean;

  constructor(params: {
    provider: EngineProviderId;
    modelId: string;
    message: string;
    httpStatus?: number;
    isQuotaOrRateLimit?: boolean;
    isModerationBlocked?: boolean;
    isModelRetired?: boolean;
    isAuthError?: boolean;
  }) {
    super(params.message);
    this.name = "ProviderGenerationError";
    this.provider = params.provider;
    this.modelId = params.modelId;
    this.httpStatus = params.httpStatus ?? 500;
    this.isQuotaOrRateLimit = Boolean(params.isQuotaOrRateLimit);
    this.isModerationBlocked = Boolean(params.isModerationBlocked);
    this.isModelRetired = Boolean(params.isModelRetired);
    this.isAuthError = Boolean(params.isAuthError);
  }
}

export interface ImageGenerationProviderAdapter {
  readonly provider: EngineProviderId;
  generate(req: ProviderGenerationRequest): Promise<ProviderGenerationResult>;
}
