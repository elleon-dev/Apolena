import { describe, expect, it } from "vitest";
import {
  buildManifestFromVisualSpecV3,
  classifyComplexityTier,
  manifestToVisualSpecV3,
  parseTemplateManifest,
} from "@/lib/ai-engine/manifest-schema";

describe("ai-engine/manifest-schema (TemplateManifest v2.0)", () => {
  it("classifies standard single bare-fur portrait as Tier 1", () => {
    const manifest = buildManifestFromVisualSpecV3({
      name: "Gato de Estilo",
      subjectMode: "single_pet",
      styleBlueprint: [
        "[VISUAL_SPEC_V3]",
        "LAYOUT: Single vertical centered portrait.",
        "CAMERA_POSE: Standard eye-level portrait facing forward.",
        "MEDIUM: Contemporary painterly illustration with soft brushwork.",
        "BACKGROUND: Solid vibrant orange studio backdrop.",
        "WARDROBE_ACCESSORIES: None — completely bare-fur subject(s) with zero clothing, collars, medallions, or props.",
        "SAMPLE_TEXT: None.",
      ].join("\n"),
    });

    expect(manifest.schema_version).toBe("2.0");
    expect(manifest.complexity_tier).toBe(1);
    expect(manifest.composition_mode).toBe("single_scene_adapt");
    expect(manifest.art_direction.style_unification).toBe(
      "full_re_render_no_photo_cutout",
    );
    expect(manifest.wardrobe_policy.is_bare_fur_default).toBe(true);
  });

  it("classifies ultra-wide fisheye BOOP! design as Tier 3 with fixed slogan and accessories", () => {
    const manifest = buildManifestFromVisualSpecV3({
      name: "Dúo de Pelaje",
      subjectMode: "multi_pets",
      styleBlueprint: [
        "[VISUAL_SPEC_V3]",
        "LAYOUT: 3 subjects arranged closely together in a single portrait format.",
        "CAMERA_POSE: Ultra-wide-angle lens; center subject pushed closest to camera with foreshortened nose; left and right subjects leaning inward.",
        "MEDIUM: Delicate watercolor wash with soft brushstrokes and vibrant colors.",
        "BACKGROUND: Soft green gradient with painterly brush texture.",
        "WARDROBE_ACCESSORIES: Right subject wears a pink bow; left and center subjects are bare-fur.",
        "SAMPLE_TEXT: White playful text 'BOOP!' centered at the top.",
      ].join("\n"),
    });

    expect(manifest.complexity_tier).toBe(3);
    expect(manifest.camera_signature.lens).toBe("ultra_wide_fisheye");
    expect(manifest.camera_signature.framing).toBe("extreme_closeup");
    expect(manifest.typography.mode).toBe("fixed_slogan");
    expect(manifest.typography.text).toBe("BOOP!");
    expect(manifest.subjects.expected_slots).toBe(3);
    expect(manifest.wardrobe_policy.is_bare_fur_default).toBe(false);
  });

  it("classifies 4-panel photobooth collage as Tier 3 multi_panel_repeat with cinematic_relight", () => {
    const manifest = buildManifestFromVisualSpecV3({
      name: "Amistad Inesperada",
      subjectMode: "single_pet",
      styleBlueprint: [
        "[VISUAL_SPEC_V3]",
        "LAYOUT: 2x2 4-panel photobooth collage grid with crisp white dividers.",
        "CAMERA_POSE: Standard lens with 4 playful candid poses per panel.",
        "MEDIUM: High-contrast black-and-white studio photography with soft flash.",
        "BACKGROUND: Dark pleated studio curtain backdrop.",
        "WARDROBE_ACCESSORIES: None — completely bare-fur subject(s).",
        "SAMPLE_TEXT: None.",
      ].join("\n"),
    });

    expect(manifest.complexity_tier).toBe(3);
    expect(manifest.composition_mode).toBe("multi_panel_repeat");
    expect(manifest.layout.panel_count).toBe(4);
    expect(manifest.layout.has_white_dividers).toBe(true);
    expect(manifest.art_direction.style_unification).toBe("cinematic_relight");
  });

  it("classifies Renaissance cherub scene as Tier 3 with decorative_figures and classical_drapery safety", () => {
    const manifest = buildManifestFromVisualSpecV3({
      name: "Soberano del Jardín Realeza",
      subjectMode: "single_pet",
      styleBlueprint: [
        "[VISUAL_SPEC_V3]",
        "LAYOUT: One main pet subject centered in the frame with decorative background cherubs/angels positioned around it.",
        "CAMERA_POSE: Standard classical portrait focusing on the central subject.",
        "MEDIUM: Classical oil painting with smooth brushwork and warm museum lighting.",
        "BACKGROUND: Sky with soft clouds, patterned star floor, and decorative winged Renaissance cherubs holding a golden crown and pouring milk from a terracotta pitcher into a golden basin.",
        "WARDROBE_ACCESSORIES: Ornate golden crown, terracotta pitcher, golden bowl; main pet subject is bare-fur.",
        "SAMPLE_TEXT: None.",
      ].join("\n"),
    });

    expect(manifest.complexity_tier).toBe(3);
    expect(manifest.safety_profile).toBe("classical_drapery");
    expect(manifest.decorative_figures.length).toBeGreaterThanOrEqual(1);
    expect(manifest.decorative_figures[0].requires_modest_drapery).toBe(true);

    const roundTrip = parseTemplateManifest(manifest);
    expect(roundTrip).not.toBeNull();
    expect(classifyComplexityTier(roundTrip!)).toBe(3);

    const specV3 = manifestToVisualSpecV3(roundTrip!);
    expect(specV3).toContain("[VISUAL_SPEC_V3]");
    expect(specV3).toContain("winged Renaissance cherubs");
  });

  it("classifies costumed single pet or owner+pet as Tier 2", () => {
    const costumed = buildManifestFromVisualSpecV3({
      name: "Rey Medieval",
      subjectMode: "single_pet",
      styleBlueprint: [
        "[VISUAL_SPEC_V3]",
        "LAYOUT: Single vertical chest-up portrait.",
        "CAMERA_POSE: Standard straight-on regal portrait.",
        "MEDIUM: Classical oil painting with visible brushwork.",
        "BACKGROUND: Dark emerald velvet backdrop.",
        "WARDROBE_ACCESSORIES: Crimson royal cloak with ermine collar and golden crown.",
        "SAMPLE_TEXT: None.",
      ].join("\n"),
    });
    expect(costumed.complexity_tier).toBe(2);
    expect(costumed.wardrobe_policy.is_bare_fur_default).toBe(false);
  });
});
