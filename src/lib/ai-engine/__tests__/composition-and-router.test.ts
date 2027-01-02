import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/ai-balance-monitor", () => ({
  recordAiImageSpend: vi.fn(),
}));
vi.mock("@/lib/ai-model-registry", () => ({
  invalidateAiModelCache: vi.fn(),
  isModelRetiredOrMissingError: vi.fn(() => false),
  reportAiProviderDegradation: vi.fn(),
}));
vi.mock("@/lib/integrations-service", () => ({
  recordIntegrationSuccess: vi.fn(),
}));

import { buildManifestFromVisualSpecV3 } from "@/lib/ai-engine/manifest-schema";
import { buildCompositionPlan } from "@/lib/ai-engine/composition-planner";
import { buildDeterministicRandomPetFallback } from "@/lib/ai-engine/random-pet-engine";
import {
  buildModelRoutePlan,
  resetProviderCircuit,
  tripProviderCircuit,
} from "@/lib/ai-engine/model-router";
import {
  estimateGeminiCostUsd,
  supportsGeminiImageSize,
} from "@/lib/ai-engine/providers/gemini-adapter";
import { resolveAspectRatioFromDimensions } from "@/lib/ai-engine/providers/types";

describe("ai-engine/composition-planner & model-router", () => {
  beforeEach(() => {
    resetProviderCircuit();
  });

  it("routes all tiers to Gemini Nano Banana 3 primary with 2.1/2 backups and OpenAI failover", () => {
    const tier1 = buildModelRoutePlan({
      complexityTier: 1,
      hasGemini: true,
      hasOpenAI: true,
    });
    expect(tier1[0]).toMatchObject({
      provider: "gemini",
      modelId: "gemini-nano-banana-3",
    });
    expect(tier1[1]).toMatchObject({
      provider: "gemini",
      modelId: "gemini-nano-banana-2.1",
    });
    expect(tier1[2]).toMatchObject({
      provider: "gemini",
      modelId: "gemini-3.1-flash-image",
    });
    expect(tier1[3].provider).toBe("openai");

    const tier3 = buildModelRoutePlan({
      complexityTier: 3,
      hasGemini: true,
      hasOpenAI: true,
    });
    expect(tier3[0]).toMatchObject({
      provider: "gemini",
      modelId: "gemini-nano-banana-3",
    });
    expect(tier3[1]).toMatchObject({
      provider: "gemini",
      modelId: "gemini-nano-banana-2.1",
    });
    expect(tier3[2]).toMatchObject({
      provider: "gemini",
      modelId: "gemini-3.1-flash-image",
    });
    expect(tier3[3]).toMatchObject({
      provider: "openai",
      modelId: "gpt-image-2.6-sunburst",
    });
  });

  it("enables native 2K imageSize only on supported Nano Banana models and estimates accurate USD costs", () => {
    expect(supportsGeminiImageSize("gemini-nano-banana-3")).toBe(true);
    expect(supportsGeminiImageSize("gemini-nano-banana-2.1")).toBe(true);
    expect(supportsGeminiImageSize("gemini-3.1-flash-image")).toBe(true);
    expect(supportsGeminiImageSize("gemini-2.5-flash-image")).toBe(false);
    expect(supportsGeminiImageSize("gemini-3.1-flash-lite-image")).toBe(false);

    expect(estimateGeminiCostUsd("gemini-nano-banana-3", "2K")).toBe(0.0504);
    expect(estimateGeminiCostUsd("gemini-nano-banana-3", "1K")).toBe(0.0336);
    expect(estimateGeminiCostUsd("gemini-2.5-flash-image", "2K")).toBe(0.039);
  });

  it("maps template pixel dimensions to exact native aspect ratio without horizontal squishing", () => {
    expect(resolveAspectRatioFromDimensions(640, 794)).toBe("4:5");
    expect(resolveAspectRatioFromDimensions(928, 1152)).toBe("4:5");
    expect(resolveAspectRatioFromDimensions(720, 900)).toBe("4:5");
    expect(resolveAspectRatioFromDimensions(750, 1000)).toBe("3:4");
    expect(resolveAspectRatioFromDimensions(600, 900)).toBe("2:3");
    expect(resolveAspectRatioFromDimensions(1024, 1024)).toBe("1:1");
    expect(resolveAspectRatioFromDimensions(1500, 1000)).toBe("3:2");
  });

  it("skips Gemini instantly in 0 ms when circuit breaker is tripped on quota depletion", () => {
    tripProviderCircuit("gemini");
    const plan = buildModelRoutePlan({
      complexityTier: 3,
      hasGemini: true,
      hasOpenAI: true,
    });
    expect(plan[0]).toMatchObject({
      provider: "openai",
      modelId: "gpt-image-2.6-sunburst",
    });
    expect(plan.every((c) => c.provider === "openai")).toBe(true);
  });

  it("disables customer photo attachment when Random Pet Engine (Option B) triggers", () => {
    const manifest = buildManifestFromVisualSpecV3({
      name: "Dúo de Pelaje",
      subjectMode: "multi_pets",
      styleBlueprint: [
        "[VISUAL_SPEC_V3]",
        "LAYOUT: 3 subjects arranged closely together in a single portrait.",
        "CAMERA_POSE: Ultra-wide-angle fisheye lens with foreshortened nose.",
        "MEDIUM: Watercolor illustration with soft brushstrokes.",
        "BACKGROUND: Soft green gradient.",
        "WARDROBE_ACCESSORIES: Right subject wears a pink bow.",
        "SAMPLE_TEXT: White playful text 'BOOP!' centered at top.",
      ].join("\n"),
    });

    const fallback = buildDeterministicRandomPetFallback({
      seed: "invalid-photo-job-1",
      desiredPetCount: 2,
    });

    const plan = buildCompositionPlan({
      templateName: "Dúo de Pelaje",
      manifest,
      subjectAnalysis: {
        status: "invalid_no_pet",
        confidence: 0.96,
        uniquePetsCount: 0,
        uniqueHumansCount: 0,
        primarySpecies: "other",
        pets: [],
        humans: [],
        invalidReasonEs: "Solo se ve un automóvil estacionado.",
        compactSwatch: "",
        doubleChecked: true,
        providerUsed: "gemini",
      },
      randomPetFallback: fallback,
      customerPhotoCount: 1,
    });

    expect(plan.includeCustomerPhotos).toBe(false);
    expect(plan.isRandomPetFallback).toBe(true);
    expect(plan.effectivePetsCount).toBe(2);
    expect(plan.prompt).toContain("COMPLETE ARTISTIC STYLE & BRUSHWORK UNIFICATION");
    expect(plan.prompt).toContain('Keep ONLY the fixed theme slogan "BOOP!"');
    expect(plan.prompt).toContain(fallback.pets[0].breedOrMix);
  });

  it("adapts avian anatomy cleanly and protects decorative Renaissance cherubs", () => {
    const manifest = buildManifestFromVisualSpecV3({
      name: "Soberano del Jardín Realeza",
      subjectMode: "single_pet",
      styleBlueprint: [
        "[VISUAL_SPEC_V3]",
        "LAYOUT: One main pet subject centered with decorative cherubs around it.",
        "CAMERA_POSE: Eye-level classical portrait.",
        "MEDIUM: Classical oil painting with smooth brushwork.",
        "BACKGROUND: Cloudy sky, patterned star floor, and three winged Renaissance cherubs holding a golden crown and pouring milk from a terracotta pitcher.",
        "WARDROBE_ACCESSORIES: Golden crown, terracotta pitcher, golden bowl.",
        "SAMPLE_TEXT: None.",
      ].join("\n"),
    });

    const plan = buildCompositionPlan({
      templateName: "Soberano del Jardín Realeza",
      manifest,
      subjectAnalysis: {
        status: "valid",
        confidence: 0.98,
        uniquePetsCount: 1,
        uniqueHumansCount: 0,
        primarySpecies: "other",
        pets: [
          {
            species: "parrot",
            breedOrMix: "Green Amazon Parrot",
            coatColors: ["emerald green", "yellow crown"],
            uniqueMarkings: "yellow forehead patch and red wing edge",
            furLength: "smooth feathers",
            eyeColor: "bright orange-amber",
            noseColor: "pale curved beak",
            earShape: "none",
          },
        ],
        humans: [],
        invalidReasonEs: null,
        compactSwatch: "SUBJECT COUNT: 0 human(s), 1 pet(s). 1) PARROT — Green Amazon Parrot.",
        doubleChecked: false,
        providerUsed: "gemini",
      },
      customerPhotoCount: 1,
    });

    expect(plan.includeCustomerPhotos).toBe(true);
    expect(plan.complexityTier).toBe(3);
    expect(plan.prompt).toContain("Avian anatomical adaptation");
    expect(plan.prompt).toContain("PRESERVE ALL DECORATIVE THEME FIGURES");
    expect(plan.prompt).toContain("NEVER clone/duplicate a single pet");
  });
});
