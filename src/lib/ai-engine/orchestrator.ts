import sharp from "sharp";
import type { FamousCharacter } from "@/data/characters";
import type { GeneratedVariant, RandomPetFallbackNotice } from "@/lib/types";
import { resolveTemplateMeta, subjectModeUsesDualSlots } from "@/lib/studio-templates";
import { getAiModelConfig } from "@/lib/ai-model-registry";
import { resolveIntegrationCredential } from "@/lib/integrations-service";
import { getLearnedCharacterPromptHints } from "@/lib/ai-quality-judge";
import { recordDesignGenerationSignal } from "@/lib/design-learning-engine";
import { runInBackground } from "@/lib/vercel-wait-until";
import { resolveOrExtractTemplateManifest } from "@/lib/ai-engine/manifest-extractor";
import { TEMPLATE_MANIFEST_VERSION } from "@/lib/ai-engine/manifest-schema";
import { analyzeCustomerSubjects } from "@/lib/ai-engine/subject-intelligence";
import { buildDeterministicRandomPetFallback } from "@/lib/ai-engine/random-pet-engine";
import { buildCompositionPlan } from "@/lib/ai-engine/composition-planner";
import { executeRoutedGeneration } from "@/lib/ai-engine/model-router";
import { evaluateUniversalQuality } from "@/lib/ai-engine/quality-controller";
import type {
  EngineImageAsset,
  EngineProviderId,
} from "@/lib/ai-engine/providers/types";

export interface UniversalOrchestratorInput {
  jobId?: string;
  character: FamousCharacter;
  templateImage: EngineImageAsset;
  customerImages: EngineImageAsset[];
  hasExplicitSecondSlot?: boolean;
  isCustomReference?: boolean;
  customPrompt?: string | null;
  internalArtDirection?: string | null;
  species?: "dog" | "cat" | "both" | "other";
  preferredProvider?: EngineProviderId;
  variationIndex?: number;
  learningSource?: "storefront" | "retry" | "admin_test";
  geminiKey?: string;
  openaiKey?: string;
  onProgress?: (
    progress: number,
    stepLabel: string,
    stage: "analyzing" | "lighting" | "inpainting" | "upscaling" | "finishing",
  ) => void;
}

export interface UniversalOrchestratorOutput {
  variant: GeneratedVariant;
  providerUsed: EngineProviderId;
  modelId: string;
  executionSeconds: number;
  randomPetFallback: RandomPetFallbackNotice | null;
  manifestVersion: number;
  complexityTier: 1 | 2 | 3;
}

const TOTAL_LATENCY_BUDGET_MS = 54000; // Safe margin under Vercel 60s maxDuration (leaves ~6s for watermark & storage)

/**
 * Generation Orchestrator v2.0 (Universal AI Template & Generation Engine):
 * Coordina de forma limpia y trazable:
 *   1. Template Engine (`TemplateManifestV2`)
 *   2. Subject Intelligence (biológico pose-free + doble verificación + Random Pet Engine Opción B)
 *   3. Composition Planner (especies, anti-clonado vs multi-panel, figuras decorativas, unificación de estilo)
 *   4. Model Router (Gemini Nano Banana 3 2K primario -> 2.1 -> 2 + failover automático OpenAI Sunburst/Flare)
 *   5. Quality Controller v2 (5 ejes 35/25/20/15/5 + 1 auto-reintento condicional + aprendizaje continuo)
 */
export async function executeUniversalPortraitEngine(
  input: UniversalOrchestratorInput,
): Promise<UniversalOrchestratorOutput> {
  const startMs = Date.now();
  const {
    character,
    templateImage,
    customerImages,
    hasExplicitSecondSlot = false,
    isCustomReference = false,
    customPrompt,
    internalArtDirection,
    species = "dog",
    preferredProvider = "gemini",
    variationIndex = 1,
    learningSource = "storefront",
    onProgress,
  } = input;

  onProgress?.(
    18,
    "Analizando diseño y rasgos de tu mascota...",
    "analyzing",
  );

  const [geminiCred, openaiCred, modelConfig] = await Promise.all([
    input.geminiKey
      ? Promise.resolve(null)
      : resolveIntegrationCredential("gemini").catch(() => null),
    input.openaiKey
      ? Promise.resolve(null)
      : resolveIntegrationCredential("openai").catch(() => null),
    getAiModelConfig().catch(() => null),
  ]);

  const geminiKey = (
    input.geminiKey ||
    (geminiCred && geminiCred.isEnabled ? geminiCred.apiKey : "") ||
    process.env.GEMINI_API_KEY ||
    ""
  ).trim();
  const openaiKey = (
    input.openaiKey ||
    (openaiCred && openaiCred.isEnabled ? openaiCred.apiKey : "") ||
    process.env.OPENAI_API_KEY ||
    ""
  ).trim();

  const hasValidGemini = Boolean(geminiKey && !geminiKey.includes("your_"));
  const hasValidOpenAI = Boolean(openaiKey && !openaiKey.includes("your_"));

  const pinnedGeminiModel =
    (geminiCred?.modelMode === "pinned" && geminiCred.pinnedModel) ||
    (modelConfig?.geminiImageModel !== "auto"
      ? modelConfig?.geminiImageModel
      : null);
  const pinnedOpenAIModel =
    (openaiCred?.modelMode === "pinned" && openaiCred.pinnedModel) ||
    (modelConfig?.openaiImageModel !== "auto"
      ? modelConfig?.openaiImageModel
      : null);

  const templateMeta = resolveTemplateMeta(character);
  const isDualSlotVertical = subjectModeUsesDualSlots(templateMeta.subjectMode);
  const isDualSlotHorizontal = hasExplicitSecondSlot && !isDualSlotVertical;

  // 1. Pre-análisis paralelo: dimensiones exactas de IMAGE 1 + TemplateManifest v2 + Subject Intelligence + Learned Directives
  const analysisStartMs = Date.now();
  const [templateMetaDims, manifest, subjectAnalysis, learnedDirectives] =
    await Promise.all([
      sharp(templateImage.buffer)
        .metadata()
        .then((m) =>
          m.width && m.height ? { width: m.width, height: m.height } : null,
        )
        .catch(() => null),
      resolveOrExtractTemplateManifest({
      templateSlug: character.id,
      templateName: character.name,
      existingManifest: character.templateManifest,
      existingManifestVersion: character.manifestVersion,
      existingStyleBlueprint: templateMeta.styleBlueprint,
      existingPrompt: character.prompt,
      subjectMode: templateMeta.subjectMode,
      petSlots: character.petSlots,
      imageBuffer: templateImage.buffer,
      mimeType: templateImage.mimeType,
      isCustomReference,
      openaiKey: hasValidOpenAI ? openaiKey : undefined,
      geminiKey: hasValidGemini ? geminiKey : undefined,
    }),
    analyzeCustomerSubjects({
      images: customerImages,
      allowsHumans:
        templateMeta.subjectMode === "owner_pet" ||
        templateMeta.subjectMode === "couple_pet",
      openaiKey: hasValidOpenAI ? openaiKey : undefined,
      geminiKey: hasValidGemini ? geminiKey : undefined,
      fallbackSpecies: species === "both" ? "dog" : species,
    }),
    !isCustomReference
      ? getLearnedCharacterPromptHints(character.id).catch(() => null)
      : Promise.resolve(null),
  ]);
  const analysisMs = Date.now() - analysisStartMs;

  // 2. Guardia de contenido prohibido (fail-closed) + Detección de foto sin mascota -> Random Pet Engine (Opción B)
  if (subjectAnalysis.status === "unsafe_blocked") {
    throw new Error(
      subjectAnalysis.invalidReasonEs ||
        "Esta imagen contiene contenido no permitido por nuestras políticas de seguridad. Por favor sube una fotografía apropiada de tu mascota.",
    );
  }
  let randomPetFallback = null;
  let randomPetNotice: RandomPetFallbackNotice | null = null;
  if (subjectAnalysis.status === "invalid_no_pet") {
    const preferredRandomSpecies =
      character.audienceTags?.length === 1 && character.audienceTags[0] === "cats"
        ? "cat"
        : character.audienceTags?.length === 1 &&
            character.audienceTags[0] === "dogs"
          ? "dog"
          : "any";
    randomPetFallback = buildDeterministicRandomPetFallback({
      seed: input.jobId || `${character.id}:${Date.now()}`,
      desiredPetCount: Math.min(2, manifest.subjects.expected_slots),
      preferredSpecies: preferredRandomSpecies,
      reason: subjectAnalysis.invalidReasonEs || undefined,
    });
    randomPetNotice = {
      triggered: true,
      seed: randomPetFallback.seed,
      reason: randomPetFallback.reason,
      speciesSummary: randomPetFallback.pets
        .map((p) => p.breedOrMix)
        .join(", "),
    };
  }

  const combinedDirectives = [
    internalArtDirection?.trim(),
    learnedDirectives?.trim(),
  ]
    .filter(Boolean)
    .join("\n");

  const effectivePrimaryProvider: EngineProviderId =
    preferredProvider === "openai" && hasValidOpenAI
      ? "openai"
      : hasValidGemini
        ? "gemini"
        : "openai";

  // 3. Plan de Composición determinista
  const plan = buildCompositionPlan({
    templateName: character.name,
    manifest,
    subjectAnalysis,
    randomPetFallback,
    customerPhotoCount: customerImages.length,
    hasExplicitSecondSlot,
    isDualSlotHorizontal,
    templateDimensions: templateMetaDims,
    customPrompt,
    learnedDirectives: combinedDirectives || null,
    variationIndex,
    // Solo inyectar túnicas proactivas si el proveedor inicial es OpenAI (Gemini renderiza arte barroco sin falsos positivos)
    applyProactiveClassicalDrapery: effectivePrimaryProvider === "openai",
  });

  onProgress?.(
    42,
    `Pintando tu retrato en estilo ${character.name}...`,
    "inpainting",
  );

  // 4. Ejecución en Model Router (Gemini Nano Banana primario + OpenAI failover)
  const genStartMs = Date.now();
  let routed = await executeRoutedGeneration({
    complexityTier: plan.complexityTier,
    prompt: plan.prompt,
    aspectRatio: plan.aspectRatio,
    templateImage,
    customerImages,
    includeCustomerPhotos: plan.includeCustomerPhotos,
    geminiKey: hasValidGemini ? geminiKey : undefined,
    openaiKey: hasValidOpenAI ? openaiKey : undefined,
    preferredProvider: effectivePrimaryProvider,
    pinnedGeminiModel,
    pinnedOpenAIModel,
    variationIndex,
    maxBudgetMs: Math.max(24000, TOTAL_LATENCY_BUDGET_MS - (Date.now() - startMs) - 5000),
  });
  let totalCostUsd = routed.estimatedCostUsd;
  let wasAutoRetried = false;

  // 5. Quality Control Engine v2 (5 ejes ponderados 35/25/20/15/5) + 1 auto-reintento condicional
  const qualityStartMs = Date.now();
  let evaluation = await evaluateUniversalQuality({
    templateName: character.name,
    manifest,
    templateImage,
    customerImage: plan.includeCustomerPhotos ? customerImages[0] : null,
    generatedDataUrl: routed.imageUrl,
    expectedPetsCount: plan.effectivePetsCount,
    isRandomPetFallback: plan.isRandomPetFallback,
    geminiKey: hasValidGemini ? geminiKey : undefined,
    openaiKey: hasValidOpenAI ? openaiKey : undefined,
  });

  const remainingForRetryMs = TOTAL_LATENCY_BUDGET_MS - (Date.now() - startMs);
  if (
    evaluation &&
    evaluation.needsAutoRetry &&
    (evaluation.isUnusable || remainingForRetryMs >= 16000)
  ) {
    onProgress?.(
      76,
      "Perfeccionando fidelidad, pincelada y detalles finales...",
      "upscaling",
    );

    const retryProvider: EngineProviderId =
      evaluation.isUnusable || evaluation.score < 5.0
        ? routed.provider === "gemini" && hasValidOpenAI
          ? "openai"
          : routed.provider === "openai" && hasValidGemini
            ? "gemini"
            : routed.provider
        : routed.provider;

    const retryPlan = buildCompositionPlan({
      templateName: character.name,
      manifest,
      subjectAnalysis,
      randomPetFallback,
      customerPhotoCount: customerImages.length,
      hasExplicitSecondSlot,
      isDualSlotHorizontal,
      templateDimensions: templateMetaDims,
      customPrompt,
      learnedDirectives: combinedDirectives || null,
      qualityCorrectionNote: evaluation.correctionNote,
      variationIndex,
      applyProactiveClassicalDrapery: retryProvider === "openai",
    });

    try {
      const retryRouted = await executeRoutedGeneration({
        complexityTier: Math.max(2, retryPlan.complexityTier) as 1 | 2 | 3,
        prompt: retryPlan.prompt,
        aspectRatio: retryPlan.aspectRatio,
        templateImage,
        customerImages,
        includeCustomerPhotos: retryPlan.includeCustomerPhotos,
        geminiKey: hasValidGemini ? geminiKey : undefined,
        openaiKey: hasValidOpenAI ? openaiKey : undefined,
        preferredProvider: retryProvider,
        pinnedGeminiModel,
        pinnedOpenAIModel,
        excludeModels: evaluation.isUnusable ? [routed.modelId] : [],
        variationIndex,
        maxBudgetMs: Math.max(15000, TOTAL_LATENCY_BUDGET_MS - (Date.now() - startMs) - 3000),
      });
      totalCostUsd += retryRouted.estimatedCostUsd;
      wasAutoRetried = true;

      const eval2 = await evaluateUniversalQuality({
        templateName: character.name,
        manifest,
        templateImage,
        customerImage: retryPlan.includeCustomerPhotos
          ? customerImages[0]
          : null,
        generatedDataUrl: retryRouted.imageUrl,
        expectedPetsCount: retryPlan.effectivePetsCount,
        isRandomPetFallback: retryPlan.isRandomPetFallback,
        geminiKey: hasValidGemini ? geminiKey : undefined,
        openaiKey: hasValidOpenAI ? openaiKey : undefined,
      });

      if (
        evaluation.isUnusable ||
        !eval2 ||
        (!eval2.isUnusable && eval2.score >= evaluation.score)
      ) {
        routed = retryRouted;
        if (eval2) evaluation = eval2;
      }
    } catch (retryErr) {
      if (evaluation.isUnusable) throw retryErr;
      console.warn("[UniversalOrchestrator] Conditional retry skipped:", retryErr);
    }
  }

  const qualityMs = Date.now() - qualityStartMs;
  const generationMs = qualityStartMs - genStartMs;
  const totalMs = Date.now() - startMs;
  const executionSeconds = parseFloat((totalMs / 1000).toFixed(2));

  // 6. Retroalimentar motor de aprendizaje continuo (`design_learning_profiles`)
  if (!isCustomReference) {
    const learningPromise = recordDesignGenerationSignal({
      templateSlug: character.id,
      source: learningSource,
      qualityScore: evaluation?.score ?? null,
      qualityBreakdown: evaluation?.legacyBreakdown ?? null,
      correctionNote: evaluation?.correctionNote ?? null,
      wasAutoRetried,
    });
    if (learningSource === "admin_test") {
      await learningPromise.catch(() => null);
    } else {
      runInBackground(learningPromise.catch(() => null));
    }
  }

  const variantId = `variant-${Math.max(1, variationIndex)}`;
  const providerTitle =
    routed.provider === "gemini"
      ? `Propuesta ${Math.max(1, variationIndex)} · Apolena Atelier`
      : `Propuesta ${Math.max(1, variationIndex)} · Óleo Fine Art`;
  const modelLabel =
    routed.provider === "gemini"
      ? "Apolena Studio v2"
      : "Técnica Óleo Bellas Artes";

  const variant: GeneratedVariant = {
    id: variantId,
    provider: routed.provider,
    providerTitle,
    modelUsed: modelLabel,
    providerModelId: routed.modelId,
    imageUrl: routed.imageUrl,
    executionSeconds,
    qualityScore: evaluation?.score,
    qualityBreakdown: evaluation
      ? {
          ...evaluation.legacyBreakdown,
          composition: evaluation.breakdown.composition,
          style: evaluation.breakdown.style,
          technical: evaluation.breakdown.technical,
        }
      : undefined,
    wasAutoRetried,
    telemetry: {
      engineVersion: "2.0",
      manifestVersion:
        character.manifestVersion && character.manifestVersion >= TEMPLATE_MANIFEST_VERSION
          ? character.manifestVersion
          : TEMPLATE_MANIFEST_VERSION,
      complexityTier: plan.complexityTier,
      usedFailover: routed.usedFailover,
      randomPetFallback: plan.isRandomPetFallback,
      estimatedCostUsd: Number(totalCostUsd.toFixed(4)),
      timingsMs: {
        analysisMs,
        generationMs,
        qualityMs,
        totalMs,
      },
    },
  };

  onProgress?.(92, "¡Retrato listo! Preparando vista previa...", "finishing");

  return {
    variant,
    providerUsed: routed.provider,
    modelId: routed.modelId,
    executionSeconds,
    randomPetFallback: randomPetNotice,
    manifestVersion: variant.telemetry?.manifestVersion || TEMPLATE_MANIFEST_VERSION,
    complexityTier: plan.complexityTier,
  };
}
