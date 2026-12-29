import { describe, expect, it } from "vitest";
import {
  artModeUsesReferenceScene,
  buildAdaptiveUniversalDirective,
  buildHumanPetSpatialDirective,
  buildPureMediumPrompt,
  isAdaptiveSubjectMode,
  parseRawTemplateMetadata,
  resolveOrderProductTypeForTemplate,
  resolveStudioHrefForTemplate,
  resolveTemplateMeta,
  serializeTemplateMetadata,
  subjectModeAllowsHumans,
  subjectModeUsesDualSlots,
} from "@/lib/studio-templates";
import { PENCIL_PORTRAIT_TEMPLATE_ID } from "@/lib/pencil-portrait";

describe("studio-templates (Universal Design Model)", () => {
  it("infers clean defaults for legacy single-pet templates", () => {
    const meta = resolveTemplateMeta({ id: "sapa-inca-imperial", name: "Sapa Inca" });
    expect(meta.subjectMode).toBe("single_pet");
    expect(meta.artMode).toBe("scene_fusion");
    expect(meta.priceTier).toBe("standard");
    expect(meta.supportsPetName).toBe(true);
    expect(meta.supportsDedication).toBe(false);
    expect(meta.audienceTags).toContain("dogs");
    expect(meta.audienceTags).toContain("cats");
    expect(subjectModeAllowsHumans(meta.subjectMode)).toBe(false);
    expect(artModeUsesReferenceScene(meta.artMode)).toBe(true);
  });

  it("infers duo metadata for duo-* templates", () => {
    const meta = resolveTemplateMeta({ id: "duo-dinastia-inca", name: "Dinastía Inca" });
    expect(meta.subjectMode).toBe("duo_pets");
    expect(meta.priceTier).toBe("duo");
    expect(subjectModeUsesDualSlots(meta.subjectMode)).toBe(true);
    expect(resolveOrderProductTypeForTemplate({ id: "duo-dinastia-inca" })).toBe(
      "cuadros_duo",
    );
    expect(resolveStudioHrefForTemplate({ id: "duo-dinastia-inca" })).toBe(
      "/products/cuadros-duo?character=duo-dinastia-inca",
    );
  });

  it("infers pencil graphite metadata with dedication enabled", () => {
    const meta = resolveTemplateMeta({ id: PENCIL_PORTRAIT_TEMPLATE_ID });
    expect(meta.artMode).toBe("pencil_graphite");
    expect(meta.subjectMode).toBe("multi_pets");
    expect(meta.supportsDedication).toBe(true);
    expect(artModeUsesReferenceScene(meta.artMode)).toBe(false);
    expect(
      resolveOrderProductTypeForTemplate({ id: PENCIL_PORTRAIT_TEMPLATE_ID }),
    ).toBe("retrato_lapiz");
  });

  it("serializes and parses Owner + Pet & Watercolor custom dashboard metadata cleanly", () => {
    const serialized = serializeTemplateMetadata({
      id: "noir-companions",
      subjectMode: "owner_pet",
      artMode: "editorial_portrait",
      audienceTags: ["owner_pet", "dogs", "cats"],
      supportsDedication: false,
      supportsPetName: true,
      priceTier: "owner_pet",
      styleBlueprint: "Warm studio editorial black coat lighting",
      slotLabels: { left: "Persona", right: "Mascota" },
      isFeatured: true,
      isNew: true,
      status: "published",
    });

    const parsed = parseRawTemplateMetadata(serialized);
    expect(parsed.subjectMode).toBe("owner_pet");
    expect(parsed.artMode).toBe("editorial_portrait");
    expect(parsed.priceTier).toBe("owner_pet");
    expect(parsed.slotLabels).toEqual({ left: "Persona", right: "Mascota" });
    expect(parsed.styleBlueprint).toBe("Warm studio editorial black coat lighting");
    expect(subjectModeAllowsHumans(parsed.subjectMode!)).toBe(true);
    expect(subjectModeUsesDualSlots(parsed.subjectMode!)).toBe(true);
  });

  it("builds pure medium prompts without costumes or borders for watercolor/name_drop/oil/pop_art", () => {
    const watercolorPrompt = buildPureMediumPrompt({
      artMode: "watercolor",
      subjectMode: "single_pet",
      hasSecondImage: false,
      identityFingerprint: "Golden retriever with amber eyes",
    });
    expect(watercolorPrompt).toContain("WATERCOLOR");
    expect(watercolorPrompt).toContain("Golden retriever with amber eyes");
    expect(watercolorPrompt).toContain("STRICTLY DO NOT add costumes");

    const nameDropPrompt = buildPureMediumPrompt({
      artMode: "name_drop",
      subjectMode: "owner_pet",
      hasSecondImage: true,
    });
    expect(nameDropPrompt).toContain("NAME DROP");
    expect(nameDropPrompt).toContain("person(s) from Image 1");
  });

  it("builds strict human + pet spatial placement directive", () => {
    const dir = buildHumanPetSpatialDirective({
      subjectMode: "owner_pet",
      mode: "two-photos",
      leftLabel: "Persona",
      rightLabel: "Mascota",
    });
    expect(dir).toContain("OWNER & PET");
    expect(dir).toContain("PHOTO 1");
    expect(dir).toContain("PHOTO 2");
  });

  it("supports Universal Adaptive mode (1 design -> any number of pets and/or humans)", () => {
    const meta = resolveTemplateMeta({
      id: "lleno-de-amor",
      name: "Lleno de amor",
      subjectMode: "adaptive",
    });
    expect(meta.subjectMode).toBe("adaptive");
    expect(isAdaptiveSubjectMode(meta.subjectMode)).toBe(true);
    expect(subjectModeAllowsHumans(meta.subjectMode)).toBe(true);
    expect(subjectModeUsesDualSlots(meta.subjectMode)).toBe(false);
    expect(meta.audienceTags).toEqual(
      expect.arrayContaining(["dogs", "cats", "duo_pets", "multi_pets", "owner_pet", "couple_pet"]),
    );

    const petsOnlyDir = buildAdaptiveUniversalDirective({
      detected: { petsCount: 3, humansCount: 0, subjectsSummary: "1 white dog, 2 cats" },
      styleBlueprint: "Warm painterly oil strokes on cream background",
    });
    expect(petsOnlyDir).toContain("3 pet(s) and ZERO (0) humans");
    expect(petsOnlyDir).toContain("STRICTLY DO NOT draw any human");

    const couplePetDir = buildAdaptiveUniversalDirective({
      detected: { petsCount: 1, humansCount: 2, subjectsSummary: "man, woman, samoyed" },
    });
    expect(couplePetDir).toContain("2 human(s) and 1 pet(s)");
    expect(couplePetDir).toContain("NEVER copy any person or animal from the reference image");
  });
});
