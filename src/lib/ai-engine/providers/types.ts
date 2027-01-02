export type EngineProviderId = "gemini" | "openai";

export interface EngineImageAsset {
  buffer: Buffer;
  mimeType: string;
  base64: string;
  ext: string;
}

export interface ProviderGenerationRequest {
  modelId: string;
  prompt: string;
  aspectRatio: "2:3" | "3:2";
  /** Resolución de salida para modelos que soportan alta resolución nativa (ej. Nano Banana 3 / 2.1 -> "2K" = 1664×2496). */
  imageSize?: "1K" | "2K" | "4K";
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
