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

import {
  buildFusionPrompt,
  sanitizeCharacterPromptToSpeciesNeutral,
} from "@/lib/ai-providers";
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

  it("enforces conditional wardrobe & zero hallucinated collars on single_pet reference designs", () => {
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
    expect(prompt).toContain("CONDITIONAL WARDROBE RULE");
    expect(prompt).toContain("ZERO HALLUCINATED CLOTHING OR COLLARS");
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
    expect(prompt).toContain("CONDITIONAL WARDROBE RULE");
    expect(prompt).not.toContain("orange and black fur");
  });

  it("sanitizes sample coat leaks in universal adaptive multi-photo mode too", () => {
    const adaptiveTemplate: FamousCharacter = {
      ...BASE_TEMPLATE,
      subjectMode: "adaptive",
    };
    const prompt = buildFusionPrompt(
      adaptiveTemplate,
      false,
      null,
      null,
      "SUBJECT COUNT: 0 human(s), 2 pet(s). Two black kittens.",
      false,
      true,
      "cat",
      1,
    );
    expect(prompt).toContain("CONDITIONAL WARDROBE RULE");
    expect(prompt).not.toContain("orange and black fur");
    expect(prompt).not.toContain("tortoiseshell");
  });
});
