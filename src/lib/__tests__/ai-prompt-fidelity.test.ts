import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/ai-balance-monitor", () => ({
  recordAiImageSpend: vi.fn(),
}));
vi.mock("@/lib/ai-model-registry", () => ({
  invalidateAiModelCache: vi.fn(),
  isModelRetiredOrMissingError: vi.fn(() => false),
  reportAiProviderDegradation: vi.fn(),
  resolveOrderedImageModels: vi.fn(async () => ["gpt-image-1.5"]),
}));
vi.mock("@/lib/ai-quality-judge", () => ({
  evaluatePortraitQuality: vi.fn(async () => null),
  getLearnedCharacterPromptHints: vi.fn(async () => null),
}));
vi.mock("@/lib/integrations-service", () => ({
  recordIntegrationSuccess: vi.fn(),
  resolveIntegrationCredential: vi.fn(async () => null),
}));
vi.mock("@/lib/design-learning-engine", () => ({
  recordDesignGenerationSignal: vi.fn(async () => undefined),
  getLearnedDesignDirectives: vi.fn(async () => null),
}));
vi.mock("@/lib/template-visual-spec", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/lib/template-visual-spec")>();
  return {
    ...actual,
    resolveOrExtractTemplateVisualSpec: vi.fn(async () => null),
  };
});

import {
  buildFusionPrompt,
  sanitizeCharacterPromptToSpeciesNeutral,
} from "@/lib/ai-providers";
import {
  formatTemplateVisualSpec,
  isStructuredVisualSpec,
  sanitizeVisualSpecField,
} from "@/lib/template-visual-spec";
import type { FamousCharacter } from "@/data/characters";

const BASE_TEMPLATE: FamousCharacter = {
  id: "gato-de-estilo",
  name: "Gato de Estilo",
  characterTitle: "Retrato Pop",
  category: "Lindo",
  universe: "Colección Lindo",
  description: "Retrato moderno sobre fondo naranja vibrante.",
  characterImageUrl:
    "https://example.supabase.co/storage/v1/object/public/apolena-media/characters/catalog-v3/gato-de-estilo.webp",
  maskUrl: "/masks/default-mask.png",
  fusionSampleUrl:
    "https://example.supabase.co/storage/v1/object/public/apolena-media/characters/catalog-v3/gato-de-estilo.webp",
  accentColor: "bg-primary",
  tagColor: "bg-white",
  prompt:
    "A vibrant portrait of a fluffy cat with striking orange and black fur and bright blue eyes against a bold orange background.",
  styleBlueprint:
    "A fluffy tortoiseshell cat with orange and black fur on a bold orange background with expressive painterly brushwork.",
  negativePrompt: "frame, watermark",
  subjectMode: "single_pet",
  artMode: "scene_fusion",
  audienceTags: ["cats"],
};

describe("AI portrait fidelity & future-design safeguards", () => {
  it("strips sample pet species, fur colors, coat length, and eye color from prompts while keeping scene/style", () => {
    const cleaned = sanitizeCharacterPromptToSpeciesNeutral(
      "A vibrant portrait of a fluffy cat with striking orange and black fur and bright blue eyes against a bold orange background.",
      false,
    );
    expect(cleaned.toLowerCase()).not.toContain("fluffy");
    expect(cleaned.toLowerCase()).not.toContain("orange and black fur");
    expect(cleaned.toLowerCase()).not.toContain("blue eyes");
    expect(cleaned.toLowerCase()).not.toContain("cat");
    expect(cleaned.toLowerCase()).toContain("bold orange background");
  });

  it("enforces mandatory accessory parity & zero hallucinated collars on single_pet reference designs", () => {
    const prompt = buildFusionPrompt(
      BASE_TEMPLATE,
      false,
      "Mi gato se llama Apolo",
      null,
      "SUBJECT COUNT: 0 human(s), 1 pet(s). Short-haired brown tabby cat.",
      false,
      true,
      "cat",
      0,
    );
    expect(prompt).toContain("MANDATORY ACCESSORIES & WARDROBE PARITY");
    expect(prompt).toContain("NEVER omit visible accessories");
    expect(prompt).not.toContain("orange and black fur");
    expect(prompt).not.toContain("tortoiseshell");
  });

  it("never discards visual reference even if a future design is saved with oil_classic/pop_art/watercolor artMode", () => {
    const futureOilTemplate: FamousCharacter = {
      ...BASE_TEMPLATE,
      id: "nuevo-diseno-futuro",
      artMode: "oil_classic",
    };
    const prompt = buildFusionPrompt(
      futureOilTemplate,
      false,
      null,
      null,
      "SUBJECT COUNT: 0 human(s), 1 pet(s). Black labrador dog.",
      false,
      true,
      "dog",
      0,
    );
    expect(prompt).toContain("PRIMARY DESIGN REFERENCE");
    expect(prompt).toContain("MANDATORY ACCESSORIES & WARDROBE PARITY");
    expect(prompt).not.toContain("orange and black fur");
  });

  it("uses clean [VISUAL_SPEC_V2] instead of contradictory legacy DB prompt text when available", () => {
    const noisyLegacyTemplate: FamousCharacter = {
      ...BASE_TEMPLATE,
      id: "amistad-inesperada",
      name: "Amistad Inesperada",
      subjectMode: "multi_pets",
      prompt:
        "A classic oil painting portrait of a corgi and a rabbit with fluffy white fur.",
      styleBlueprint: formatTemplateVisualSpec({
        layout:
          "2x2 4-panel photobooth collage grid with 4 rounded frames and white dividers.",
        medium:
          "High-contrast black-and-white studio photography with soft flash.",
        background: "Dark pleated studio curtain backdrop.",
        wardrobeAccessories:
          "None — completely bare-fur subjects with zero clothing, collars, or props.",
        sampleText: "None.",
      }),
    };
    expect(isStructuredVisualSpec(noisyLegacyTemplate.styleBlueprint)).toBe(true);
    const prompt = buildFusionPrompt(
      noisyLegacyTemplate,
      false,
      null,
      noisyLegacyTemplate.styleBlueprint,
      "SUBJECT COUNT: 0 human(s), 2 pet(s). A tabby cat and a rottweiler dog.",
      false,
      true,
      "both",
      1,
    );
    expect(prompt).toContain("[VISUAL_SPEC_V2]");
    expect(prompt).toContain("2x2 4-panel photobooth collage grid");
    expect(prompt).toContain("NEVER collapse a multi-panel collage into a single portrait");
    expect(prompt).toContain("preserve internal white grid gutters ONLY if");
    // Crucial: legacy contradictory "classic oil painting" / "rabbit" MUST NOT leak into prompt!
    expect(prompt.toLowerCase()).not.toContain("classic oil painting");
    expect(prompt.toLowerCase()).not.toContain("rabbit");
  });

  it("combines prompt + styleBlueprint as fallback when [VISUAL_SPEC_V2] is not yet extracted", () => {
    const duoAdventuresTemplate: FamousCharacter = {
      ...BASE_TEMPLATE,
      id: "duo-de-aventuras",
      name: "Dúo de Aventuras",
      subjectMode: "multi_pets",
      prompt:
        "A playful scene featuring two pets both wearing sunglasses and bandanas on a bright background.",
      styleBlueprint:
        "Vibrant painterly style with bold colors and cheerful demeanor.",
    };
    const prompt = buildFusionPrompt(
      duoAdventuresTemplate,
      false,
      null,
      null,
      "SUBJECT COUNT: 0 human(s), 2 pet(s). A rottweiler dog and a tabby cat.",
      false,
      true,
      "both",
      1,
    );
    expect(prompt).toContain("MANDATORY ACCESSORIES & WARDROBE PARITY");
    expect(prompt.toLowerCase()).toContain("sunglasses and bandanas");
    expect(prompt).toContain("NEVER omit visible accessories");
  });

  it("sanitizes species/breed/fur colors out of visual spec fields while preserving accessory and background colors", () => {
    const cleaned = sanitizeVisualSpecField(
      "A golden retriever with fluffy orange fur and bright blue eyes wearing dark navy sunglasses and a red bandana on an orange background.",
    );
    expect(cleaned.toLowerCase()).not.toContain("golden retriever");
    expect(cleaned.toLowerCase()).not.toContain("orange fur");
    expect(cleaned.toLowerCase()).not.toContain("blue eyes");
    expect(cleaned.toLowerCase()).toContain("dark navy sunglasses");
    expect(cleaned.toLowerCase()).toContain("red bandana");
    expect(cleaned.toLowerCase()).toContain("orange background");
  });
});
