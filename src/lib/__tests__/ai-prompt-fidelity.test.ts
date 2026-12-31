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
  isLatestVisualSpec,
  isStructuredVisualSpec,
  requiresDynamicReposing,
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

  it("enforces zero photo cut-outs, active re-posing, accessory parity & anti-cloning on single_pet reference designs", () => {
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
    expect(prompt).toContain("COMPLETE STYLE & BRUSHWORK UNIFICATION (ZERO PHOTO CUT-OUTS)");
    expect(prompt).toContain("EXACT CAMERA LENS, PERSPECTIVE, SILHOUETTE & EXPRESSION SWAP");
    expect(prompt).toContain("NEVER clone/duplicate a single pet into extra copies");
    expect(prompt).toContain("NEVER invent unshown collars, medallions, or jewelry");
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
    expect(prompt).toContain('Re-create IMAGE 1 ("Gato de Estilo")');
    expect(prompt).toContain("COMPLETE STYLE & BRUSHWORK UNIFICATION (ZERO PHOTO CUT-OUTS)");
    expect(prompt).not.toContain("orange and black fur");
  });

  it("uses clean [VISUAL_SPEC_V3] instead of contradictory legacy DB prompt text and repeats 1 pet across multi-panel collages", () => {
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
    expect(prompt).toContain("[VISUAL_SPEC_V3]");
    expect(prompt).toContain("2x2 4-panel photobooth collage grid");
    expect(prompt).toContain("repeated across IMAGE 1's panels in distinct poses");
    expect(prompt).toContain("NEVER collapse a multi-panel collage into a single portrait");
    expect(prompt).toContain("keep internal white panel dividers ONLY when IMAGE 1 is a multi-panel collage");
    expect(prompt).toContain("EXACT CAMERA LENS, PERSPECTIVE, SILHOUETTE & EXPRESSION SWAP");
    // Crucial: legacy contradictory "classic oil painting" / "rabbit" MUST NOT leak into prompt!
    expect(prompt.toLowerCase()).not.toContain("classic oil painting");
    expect(prompt.toLowerCase()).not.toContain("rabbit");
  });

  it("extracts CAMERA_POSE in [VISUAL_SPEC_V3] and flags fisheye/wide-angle BOOP! and multi-panel designs for dynamic re-posing", () => {
    const boopSpec = formatTemplateVisualSpec({
      layout: "Single portrait with three subjects tightly grouped side by side.",
      cameraPose:
        "Ultra-wide-angle fisheye 0.5x close-up lens pushing the center subject's giant foreshortened nose right into the camera lens while left and right subjects lean inward.",
      medium: "Contemporary painterly digital illustration with soft brushwork.",
      background: "Soft bright green painterly gradient.",
      wardrobeAccessories:
        "Right subject wears a pink bow on top of the head; left and center subjects are bare-fur.",
      sampleText: "Fixed playful white slogan 'BOOP!' centered at the top.",
    });
    expect(isLatestVisualSpec(boopSpec)).toBe(true);
    expect(boopSpec).toContain("CAMERA_POSE:");
    expect(requiresDynamicReposing(boopSpec)).toBe(true);

    const staticPortraitSpec = formatTemplateVisualSpec({
      layout: "Single vertical centered chest-up portrait.",
      cameraPose: "Standard straight-on eye-level studio portrait.",
      medium: "Classic gallery oil painting.",
      background: "Solid warm orange background.",
      wardrobeAccessories: "None — completely bare-fur subject(s).",
      sampleText: "None.",
    });
    expect(requiresDynamicReposing(staticPortraitSpec)).toBe(false);
  });

  it("combines prompt + styleBlueprint as fallback when [VISUAL_SPEC_V3] is not yet extracted", () => {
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
    expect(prompt).toContain("EXACT LAYOUT/PANELS, WARDROBE, SLOGANS & FULL-BLEED FINISH");
    expect(prompt.toLowerCase()).toContain("sunglasses and bandanas");
    expect(prompt).toContain("EVERY visible outfit, bow, sunglasses, bandana, hat, or prop");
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

  it("proactively drapes decorative Renaissance cherubs in classical silk robes while preventing pet cloning", () => {
    const cherubTemplate: FamousCharacter = {
      ...BASE_TEMPLATE,
      id: "soberano-del-jardin-realeza",
      name: "Soberano del Jardín Realeza",
      subjectMode: "single_pet",
      prompt:
        "A regal pet sits on a patterned floor with a golden crown surrounded by winged Renaissance cherubs pouring milk from a terracotta pitcher into a golden bowl.",
      styleBlueprint: formatTemplateVisualSpec({
        layout: "Single central portrait with one main subject seated proudly on a tiled floor.",
        cameraPose: "Eye-level classical portrait composition; main subject seated centrally surrounded by three winged Renaissance cherubs in the air.",
        medium: "Classical Renaissance oil painting with smooth brushwork and warm museum lighting.",
        background: "Soft gray Baroque clouds with three winged Renaissance cherubs lowering a golden crown, pouring milk from a terracotta pitcher into a golden basin over a green-and-cream star-patterned tiled floor.",
        wardrobeAccessories: "Ornate golden royal crown floating above the central subject, terracotta milk pitcher, and golden bowl.",
        sampleText: "None.",
      }),
    };
    const prompt = buildFusionPrompt(
      cherubTemplate,
      false,
      null,
      cherubTemplate.styleBlueprint,
      "SUBJECT COUNT: 0 human(s), 1 pet(s). NO HUMANS IN PHOTO. Orange ginger tabby cat.",
      false,
      true,
      "cat",
      0,
    );
    expect(prompt).toContain("CLASSICAL RENAISSANCE CHERUB DRAPERY (MANDATORY)");
    expect(prompt).toContain("flowing cream-white classical silk robes/tunics");
    expect(prompt).toContain("NEVER clone/duplicate a single pet into extra copies");
    expect(prompt).toContain("preserve decorative artistic background figures");
  });
});
