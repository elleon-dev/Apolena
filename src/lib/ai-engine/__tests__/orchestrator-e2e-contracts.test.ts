import { beforeEach, describe, expect, it, vi } from "vitest";
import sharp from "sharp";

const mockResolveOrExtractManifest = vi.fn();
const mockAnalyzeCustomerSubjects = vi.fn();
const mockExecuteRoutedGeneration = vi.fn();
const mockEvaluateUniversalQuality = vi.fn();
const mockRecordDesignSignal = vi.fn();
const mockRunInBackground = vi.fn();

vi.mock("@/lib/ai-model-registry", () => ({
  getAiModelConfig: vi.fn(async () => ({
    openaiImageModel: "auto",
    geminiImageModel: "auto",
  })),
}));
vi.mock("@/lib/integrations-service", () => ({
  resolveIntegrationCredential: vi.fn(async () => null),
}));
vi.mock("@/lib/ai-quality-judge", () => ({
  getLearnedCharacterPromptHints: vi.fn(async () => null),
}));
vi.mock("@/lib/design-learning-engine", () => ({
  recordDesignGenerationSignal: (...args: any[]) =>
    mockRecordDesignSignal(...args),
}));
vi.mock("@/lib/vercel-wait-until", () => ({
  runInBackground: (...args: any[]) => mockRunInBackground(...args),
}));
vi.mock("@/lib/ai-engine/manifest-extractor", () => ({
  resolveOrExtractTemplateManifest: (...args: any[]) =>
    mockResolveOrExtractManifest(...args),
}));
vi.mock("@/lib/ai-engine/subject-intelligence", () => ({
  analyzeCustomerSubjects: (...args: any[]) =>
    mockAnalyzeCustomerSubjects(...args),
}));
vi.mock("@/lib/ai-engine/model-router", () => ({
  executeRoutedGeneration: (...args: any[]) =>
    mockExecuteRoutedGeneration(...args),
}));
vi.mock("@/lib/ai-engine/quality-controller", () => ({
  evaluateUniversalQuality: (...args: any[]) =>
    mockEvaluateUniversalQuality(...args),
}));

import { buildManifestFromVisualSpecV3 } from "@/lib/ai-engine/manifest-schema";
import { executeUniversalPortraitEngine } from "@/lib/ai-engine/orchestrator";
import type { FamousCharacter } from "@/data/characters";

async function makeAsset(width: number, height: number) {
  const buffer = await sharp({
    create: { width, height, channels: 3, background: { r: 150, g: 120, b: 90 } },
  })
    .jpeg({ quality: 80 })
    .toBuffer();
  return {
    buffer,
    mimeType: "image/jpeg",
    base64: buffer.toString("base64"),
    ext: "jpg",
  };
}

const TEST_CHARACTER: FamousCharacter = {
  id: "soberano-del-jardin-realeza",
  name: "Soberano del Jardín Realeza",
  characterTitle: "Soberano del Jardín Realeza",
  universe: "Realeza",
  description: "Retrato barroco con querubines.",
  characterImageUrl: "https://cdn.example.com/tpl.jpg",
  maskUrl: "",
  fusionSampleUrl: "https://cdn.example.com/tpl.jpg",
  accentColor: "",
  tagColor: "",
  prompt: "",
  negativePrompt: "",
  subjectMode: "single_pet",
  artMode: "scene_fusion",
  manifestVersion: 2,
};

describe("ai-engine/orchestrator (End-to-End Quality & Safety Contracts)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRecordDesignSignal.mockResolvedValue(undefined);
    mockResolveOrExtractManifest.mockResolvedValue(
      buildManifestFromVisualSpecV3({
        name: TEST_CHARACTER.name,
        subjectMode: "single_pet",
        styleBlueprint: [
          "[VISUAL_SPEC_V3]",
          "LAYOUT: Single centered pet portrait surrounded by decorative Renaissance cherubs.",
          "CAMERA_POSE: Eye-level classical portrait.",
          "MEDIUM: Classical Flemish oil painting with subtle craquelure.",
          "BACKGROUND: Cloudy baroque sky and patterned floor.",
          "WARDROBE_ACCESSORIES: Golden crown held above head.",
          "SAMPLE_TEXT: None.",
        ].join("\n"),
      }),
    );
    mockAnalyzeCustomerSubjects.mockResolvedValue({
      status: "valid",
      confidence: 0.96,
      uniquePetsCount: 1,
      uniqueHumansCount: 0,
      primarySpecies: "cat",
      pets: [
        {
          species: "cat",
          breedOrMix: "Orange Tabby Cat",
          coatColors: ["orange", "white"],
          uniqueMarkings: "M forehead tabby stripes",
          furLength: "medium",
          eyeColor: "amber",
          noseColor: "pink",
          earShape: "pointed",
        },
      ],
      humans: [],
      invalidReasonEs: null,
      compactSwatch: "SUBJECT COUNT: 0 human(s), 1 pet(s).",
      doubleChecked: false,
      providerUsed: "gemini",
    });
    mockExecuteRoutedGeneration.mockResolvedValue({
      provider: "gemini",
      modelId: "gemini-nano-banana-3",
      imageUrl: "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/",
      latencyMs: 12000,
      estimatedCostUsd: 0.0504,
      usedFailover: false,
      attemptedCandidates: ["gemini:gemini-nano-banana-3"],
    });
    mockEvaluateUniversalQuality.mockResolvedValue({
      score: 8.7,
      passed: true,
      isUnusable: false,
      needsAutoRetry: false,
      breakdown: {
        identity: 8.8,
        composition: 8.6,
        style: 8.9,
        anatomy: 8.5,
        technical: 8.7,
      },
      legacyBreakdown: {
        petFidelity: 8.8,
        proportions: 8.5,
        characterMatch: 8.8,
        framing: 8.6,
      },
      correctionNote: null,
      evaluatorProvider: "gemini",
      latencyMs: 1100,
    });
  });

  it("matches IMAGE 1 exact 4:5 aspect ratio, masks provider brand in storefront, and persists learning via waitUntil", async () => {
    const tpl45 = await makeAsset(640, 794);
    const pet = await makeAsset(500, 500);

    const out = await executeUniversalPortraitEngine({
      jobId: "job-contract-1",
      character: TEST_CHARACTER,
      templateImage: tpl45,
      customerImages: [pet],
      preferredProvider: "gemini",
      learningSource: "storefront",
      geminiKey: "test-gemini-key",
    });

    // 1. Exact 4:5 aspect ratio preserved (prevents stretched/skinny characters)
    expect(mockExecuteRoutedGeneration).toHaveBeenCalledWith(
      expect.objectContaining({
        aspectRatio: "4:5",
        includeCustomerPhotos: true,
      }),
    );

    // 2. Storefront brand masking: customer-facing modelUsed never leaks Gemini/Nano Banana/OpenAI
    expect(out.variant.modelUsed).toBe("Apolena Studio v2");
    expect(out.variant.modelUsed).not.toMatch(/gemini|nano banana|openai/i);
    // While admin telemetry keeps exact providerModelId
    expect(out.variant.providerModelId).toBe("gemini-nano-banana-3");

    // 3. Continuous learning signal dispatched safely via Vercel waitUntil
    expect(mockRecordDesignSignal).toHaveBeenCalledTimes(1);
    expect(mockRunInBackground).toHaveBeenCalledTimes(1);
  });

  it("fails closed when Subject Intelligence reports unsafe_blocked (zero image generation calls)", async () => {
    mockAnalyzeCustomerSubjects.mockResolvedValueOnce({
      status: "unsafe_blocked",
      confidence: 0.99,
      uniquePetsCount: 0,
      uniqueHumansCount: 0,
      primarySpecies: "other",
      pets: [],
      humans: [],
      invalidReasonEs: "Contenido prohibido por políticas de seguridad.",
      compactSwatch: "",
      doubleChecked: false,
      providerUsed: "gemini",
    });

    const tpl = await makeAsset(640, 794);
    const badImg = await makeAsset(400, 400);

    await expect(
      executeUniversalPortraitEngine({
        jobId: "job-unsafe-1",
        character: TEST_CHARACTER,
        templateImage: tpl,
        customerImages: [badImg],
        geminiKey: "test-gemini-key",
      }),
    ).rejects.toThrow(/políticas de seguridad/i);

    expect(mockExecuteRoutedGeneration).not.toHaveBeenCalled();
    expect(mockEvaluateUniversalQuality).not.toHaveBeenCalled();
  });

  it("triggers deterministic Random Pet Engine (Option B) on invalid_no_pet and omits invalid photo from generation", async () => {
    mockAnalyzeCustomerSubjects.mockResolvedValueOnce({
      status: "invalid_no_pet",
      confidence: 0.95,
      uniquePetsCount: 0,
      uniqueHumansCount: 0,
      primarySpecies: "other",
      pets: [],
      humans: [],
      invalidReasonEs: "Solo se detectó un automóvil en la fotografía.",
      compactSwatch: "",
      doubleChecked: true,
      providerUsed: "gemini",
    });

    const tpl = await makeAsset(640, 794);
    const carImg = await makeAsset(500, 400);

    const out = await executeUniversalPortraitEngine({
      jobId: "job-car-seed-99",
      character: TEST_CHARACTER,
      templateImage: tpl,
      customerImages: [carImg],
      geminiKey: "test-gemini-key",
    });

    expect(out.randomPetFallback?.triggered).toBe(true);
    expect(out.randomPetFallback?.seed).toBe("job-car-seed-99");
    expect(out.variant.telemetry?.randomPetFallback).toBe(true);
    expect(mockExecuteRoutedGeneration).toHaveBeenCalledWith(
      expect.objectContaining({
        includeCustomerPhotos: false,
      }),
    );
  });

  it("executes 1 surgical auto-retry when QC v2 flags a defect and selects the higher-scoring result", async () => {
    mockEvaluateUniversalQuality
      .mockResolvedValueOnce({
        score: 5.1,
        passed: false,
        isUnusable: false,
        needsAutoRetry: true,
        breakdown: {
          identity: 5.0,
          composition: 5.2,
          style: 4.8,
          anatomy: 5.5,
          technical: 6.0,
        },
        legacyBreakdown: {
          petFidelity: 5.0,
          proportions: 5.5,
          characterMatch: 5.0,
          framing: 5.2,
        },
        correctionNote: "Match oil painting brushwork across the cat face.",
        evaluatorProvider: "gemini",
        latencyMs: 900,
      })
      .mockResolvedValueOnce({
        score: 8.9,
        passed: true,
        isUnusable: false,
        needsAutoRetry: false,
        breakdown: {
          identity: 9.0,
          composition: 8.8,
          style: 9.0,
          anatomy: 8.8,
          technical: 8.9,
        },
        legacyBreakdown: {
          petFidelity: 9.0,
          proportions: 8.8,
          characterMatch: 8.9,
          framing: 8.8,
        },
        correctionNote: null,
        evaluatorProvider: "gemini",
        latencyMs: 900,
      });

    mockExecuteRoutedGeneration
      .mockResolvedValueOnce({
        provider: "gemini",
        modelId: "gemini-nano-banana-3",
        imageUrl: "data:image/jpeg;base64,FIRST_ATTEMPT",
        latencyMs: 10000,
        estimatedCostUsd: 0.0504,
        usedFailover: false,
        attemptedCandidates: ["gemini:gemini-nano-banana-3"],
      })
      .mockResolvedValueOnce({
        provider: "gemini",
        modelId: "gemini-nano-banana-3",
        imageUrl: "data:image/jpeg;base64,BETTER_RETRY",
        latencyMs: 10500,
        estimatedCostUsd: 0.0504,
        usedFailover: false,
        attemptedCandidates: ["gemini:gemini-nano-banana-3"],
      });

    const tpl = await makeAsset(640, 794);
    const pet = await makeAsset(500, 500);

    const out = await executeUniversalPortraitEngine({
      jobId: "job-retry-1",
      character: TEST_CHARACTER,
      templateImage: tpl,
      customerImages: [pet],
      geminiKey: "test-gemini-key",
    });

    expect(mockExecuteRoutedGeneration).toHaveBeenCalledTimes(2);
    expect(mockExecuteRoutedGeneration.mock.calls[1][0].prompt).toContain(
      "Match oil painting brushwork across the cat face.",
    );
    expect(out.variant.wasAutoRetried).toBe(true);
    expect(out.variant.qualityScore).toBe(8.9);
    expect(out.variant.imageUrl).toBe("data:image/jpeg;base64,BETTER_RETRY");
    expect(out.variant.telemetry?.estimatedCostUsd).toBe(0.1008);
  });
});
