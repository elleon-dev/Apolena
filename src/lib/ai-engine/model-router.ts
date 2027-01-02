import { recordAiImageSpend } from "@/lib/ai-balance-monitor";
import {
  invalidateAiModelCache,
  reportAiProviderDegradation,
} from "@/lib/ai-model-registry";
import { recordIntegrationSuccess } from "@/lib/integrations-service";
import type { ComplexityTier } from "@/lib/ai-engine/manifest-schema";
import { GeminiNanoBananaAdapter } from "@/lib/ai-engine/providers/gemini-adapter";
import { OpenAIImageAdapter } from "@/lib/ai-engine/providers/openai-adapter";
import {
  ProviderGenerationError,
  type EngineAspectRatio,
  type EngineImageAsset,
  type EngineProviderId,
  type ProviderGenerationResult,
} from "@/lib/ai-engine/providers/types";

export interface RouteCandidate {
  provider: EngineProviderId;
  modelId: string;
  tierReason: string;
}

export interface RoutedGenerationResult extends ProviderGenerationResult {
  usedFailover: boolean;
  attemptedCandidates: string[];
}

const CIRCUIT_BREAKER_TTL_MS = 5 * 60 * 1000; // 5 min cooldown on 402/429 quota depletion
const providerCircuitOpenUntil = new Map<EngineProviderId, number>();

export function isProviderCircuitOpen(provider: EngineProviderId): boolean {
  const until = providerCircuitOpenUntil.get(provider);
  if (!until) return false;
  if (Date.now() >= until) {
    providerCircuitOpenUntil.delete(provider);
    return false;
  }
  return true;
}

export function tripProviderCircuit(
  provider: EngineProviderId,
  ttlMs = CIRCUIT_BREAKER_TTL_MS,
): void {
  providerCircuitOpenUntil.set(provider, Date.now() + ttlMs);
}

export function resetProviderCircuit(provider?: EngineProviderId): void {
  if (provider) {
    providerCircuitOpenUntil.delete(provider);
  } else {
    providerCircuitOpenUntil.clear();
  }
}

/**
 * Construye la cascada determinista de modelos según Nivel de Complejidad:
 * - Motor primario: Google Gemini Nano Banana 3 (`gemini-nano-banana-3` en 2K nativo 1664×2496),
 *   seguido de Nano Banana 2.1 (`gemini-nano-banana-2.1`) y Nano Banana 2 (`gemini-3.1-flash-image`).
 * - Failover resiliente automático: OpenAI (`gpt-image-2.6-sunburst` / `gpt-image-2.6-flare`).
 * - Respeta `preferredProvider`, `pinnedModels` y excluye modelos fallidos o proveedores
 *   con circuit breaker abierto por cuota agotada (0 ms de desperdicio).
 */
export function buildModelRoutePlan(params: {
  complexityTier: ComplexityTier;
  hasGemini: boolean;
  hasOpenAI: boolean;
  preferredProvider?: EngineProviderId;
  pinnedGeminiModel?: string | null;
  pinnedOpenAIModel?: string | null;
  excludeModels?: string[];
  variationIndex?: number;
}): RouteCandidate[] {
  const {
    complexityTier,
    hasGemini,
    hasOpenAI,
    preferredProvider = "gemini",
    pinnedGeminiModel,
    pinnedOpenAIModel,
    excludeModels = [],
    variationIndex = 1,
  } = params;

  const excluded = new Set(excludeModels);
  const geminiOpen = hasGemini && !isProviderCircuitOpen("gemini");
  const openaiOpen = hasOpenAI && !isProviderCircuitOpen("openai");

  // Nano Banana 3 (`gemini-nano-banana-3`) demostró en benchmark en vivo la mejor fidelidad
  // pictórica (pincelada impasto/barroca, 0 bloqueos de moderación), menor latencia (~8-12s)
  // y salida nativa 2K (1664×2496 px, $0.0504/img) ideal para imprenta 300 DPI.
  // Cascada Gemini: Nano Banana 3 -> Nano Banana 2.1 -> Nano Banana 2 (3.1 Flash).
  const geminiTierModels: RouteCandidate[] = [
    {
      provider: "gemini",
      modelId: "gemini-nano-banana-3",
      tierReason: `tier${complexityTier}_nano_banana_3_primary`,
    },
    {
      provider: "gemini",
      modelId: "gemini-nano-banana-2.1",
      tierReason: `tier${complexityTier}_nano_banana_2_1_backup`,
    },
    {
      provider: "gemini",
      modelId: "gemini-3.1-flash-image",
      tierReason: `tier${complexityTier}_nano_banana_2_backup`,
    },
  ];

  const openaiTierModels: RouteCandidate[] =
    complexityTier === 1
      ? [
          {
            provider: "openai",
            modelId: "gpt-image-2.6-flare",
            tierReason: "tier1_openai_flare_failover",
          },
          {
            provider: "openai",
            modelId: "gpt-image-2.6-sunburst",
            tierReason: "tier1_openai_sunburst_failover",
          },
        ]
      : [
          {
            provider: "openai",
            modelId: "gpt-image-2.6-sunburst",
            tierReason: `tier${complexityTier}_openai_sunburst_failover`,
          },
          {
            provider: "openai",
            modelId: "gpt-image-2.6-flare",
            tierReason: `tier${complexityTier}_openai_flare_failover`,
          },
        ];

  if (pinnedGeminiModel && pinnedGeminiModel !== "auto") {
    geminiTierModels.unshift({
      provider: "gemini",
      modelId: pinnedGeminiModel,
      tierReason: "admin_pinned_gemini",
    });
  }
  if (pinnedOpenAIModel && pinnedOpenAIModel !== "auto") {
    openaiTierModels.unshift({
      provider: "openai",
      modelId: pinnedOpenAIModel,
      tierReason: "admin_pinned_openai",
    });
  }

  // En Variación #3, si ambos proveedores están sanos y el primario fue Gemini,
  // ofrecemos una variación artística fresca probando primero el modelo alterno de mayor fidelidad
  // (y viceversa) para entregar variedad real sin sacrificar calidad.
  const orderedGroups: RouteCandidate[] =
    preferredProvider === "openai"
      ? [
          ...(openaiOpen ? openaiTierModels : []),
          ...(geminiOpen ? geminiTierModels : []),
        ]
      : variationIndex === 3 && complexityTier >= 2 && openaiOpen && geminiOpen
        ? [...geminiTierModels.slice(0, 1), ...openaiTierModels.slice(0, 1), ...geminiTierModels.slice(1), ...openaiTierModels.slice(1)]
        : [
            ...(geminiOpen ? geminiTierModels : []),
            ...(openaiOpen ? openaiTierModels : []),
          ];

  // Si ambos circuit breakers estuvieran abiertos, intentar de todas formas con lo configurado
  if (orderedGroups.length === 0) {
    if (hasGemini) orderedGroups.push(...geminiTierModels);
    if (hasOpenAI) orderedGroups.push(...openaiTierModels);
  }

  const seen = new Set<string>();
  const finalPlan: RouteCandidate[] = [];
  for (const c of orderedGroups) {
    const key = `${c.provider}:${c.modelId}`;
    if (seen.has(key) || excluded.has(c.modelId)) continue;
    seen.add(key);
    finalPlan.push(c);
  }
  return finalPlan;
}

const geminiAdapter = new GeminiNanoBananaAdapter();
const openaiAdapter = new OpenAIImageAdapter();

export async function executeRoutedGeneration(params: {
  complexityTier: ComplexityTier;
  prompt: string;
  aspectRatio: EngineAspectRatio;
  imageSize?: "1K" | "2K" | "4K";
  templateLabel?: string;
  templateImage: EngineImageAsset | null;
  customerImages: EngineImageAsset[];
  includeCustomerPhotos: boolean;
  geminiKey?: string;
  openaiKey?: string;
  preferredProvider?: EngineProviderId;
  pinnedGeminiModel?: string | null;
  pinnedOpenAIModel?: string | null;
  excludeModels?: string[];
  variationIndex?: number;
  maxBudgetMs?: number;
  onAttemptStart?: (candidate: RouteCandidate, index: number) => void;
}): Promise<RoutedGenerationResult> {
  const hasGemini = Boolean(
    params.geminiKey && !params.geminiKey.includes("your_"),
  );
  const hasOpenAI = Boolean(
    params.openaiKey && !params.openaiKey.includes("your_"),
  );
  if (!hasGemini && !hasOpenAI) {
    throw new Error(
      "No hay claves válidas configuradas para Gemini ni OpenAI.",
    );
  }

  const plan = buildModelRoutePlan({
    complexityTier: params.complexityTier,
    hasGemini,
    hasOpenAI,
    preferredProvider: params.preferredProvider,
    pinnedGeminiModel: params.pinnedGeminiModel,
    pinnedOpenAIModel: params.pinnedOpenAIModel,
    excludeModels: params.excludeModels,
    variationIndex: params.variationIndex,
  });

  if (plan.length === 0) {
    throw new Error("No hay modelos de generación disponibles en la ruta.");
  }

  const startMs = Date.now();
  const maxBudgetMs = params.maxBudgetMs ?? 44000;
  const attemptedCandidates: string[] = [];
  let lastError: Error | null = null;
  const primaryProvider = plan[0].provider;

  for (let i = 0; i < plan.length; i++) {
    const candidate = plan[i];
    const elapsedMs = Date.now() - startMs;
    const remainingMs = maxBudgetMs - elapsedMs;
    if (i > 0 && remainingMs < 8000) {
      break;
    }

    // Skip instantly if a previous attempt in this very call tripped the circuit breaker
    if (i > 0 && isProviderCircuitOpen(candidate.provider)) {
      continue;
    }

    attemptedCandidates.push(`${candidate.provider}:${candidate.modelId}`);
    params.onAttemptStart?.(candidate, i);

    const adapter =
      candidate.provider === "gemini" ? geminiAdapter : openaiAdapter;
    const apiKey =
      candidate.provider === "gemini"
        ? params.geminiKey!.trim()
        : params.openaiKey!.trim();

    try {
      const result = await adapter.generate({
        modelId: candidate.modelId,
        prompt: params.prompt,
        aspectRatio: params.aspectRatio,
        imageSize: params.imageSize ?? "2K",
        templateLabel: params.templateLabel,
        templateImage: params.templateImage,
        customerImages: params.customerImages,
        includeCustomerPhotos: params.includeCustomerPhotos,
        apiKey,
        timeoutMs: Math.min(
          candidate.provider === "gemini" ? 42000 : 38000,
          Math.max(12000, remainingMs),
        ),
      });

      void recordAiImageSpend(candidate.provider, 1);
      void recordIntegrationSuccess(candidate.provider, {
        activeModel: candidate.modelId,
      });

      return {
        ...result,
        usedFailover: candidate.provider !== primaryProvider || i > 0,
        attemptedCandidates,
      };
    } catch (err: any) {
      lastError = err instanceof Error ? err : new Error(String(err));
      if (err instanceof ProviderGenerationError) {
        if (err.isQuotaOrRateLimit || err.isAuthError) {
          tripProviderCircuit(candidate.provider);
          void reportAiProviderDegradation({
            provider: candidate.provider,
            reason: err.message,
          });
        } else if (err.isModelRetired) {
          invalidateAiModelCache(candidate.provider);
        }
      }
      console.warn(
        `[ModelRouter] Attempt ${i + 1}/${plan.length} failed (${candidate.provider}:${candidate.modelId}):`,
        lastError.message,
      );
    }
  }

  throw (
    lastError ||
    new Error("Todos los modelos de generación fallaron en la ruta activa.")
  );
}
