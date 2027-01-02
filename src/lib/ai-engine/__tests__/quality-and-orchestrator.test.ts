import { describe, expect, it } from "vitest";
import {
  computeWeightedQualityScore,
  parseUniversalQualityJson,
  sanitizeQualityCorrectionNote,
} from "@/lib/ai-engine/quality-controller";

describe("ai-engine/quality-controller (5-axis 35/25/20/15/5)", () => {
  it("computes exact weighted 5-axis quality score", () => {
    const score = computeWeightedQualityScore({
      identity: 9, // 3.15
      composition: 8, // 2.00
      style: 8, // 1.60
      anatomy: 9, // 1.35
      technical: 10, // 0.50
    });
    expect(score).toBe(8.6);
  });

  it("triggers auto-retry and sanitizes judge image labels when style drops due to photo cut-out", () => {
    const evaluated = parseUniversalQualityJson(
      JSON.stringify({
        isRefusalOrInvalid: false,
        identity: 8,
        composition: 7.5,
        style: 4.5,
        anatomy: 8,
        technical: 8.5,
        correctionNote:
          "IMAGE C pasted photographic fur from IMAGE A instead of painting in IMAGE B brushwork.",
      }),
      "gemini",
      1250,
    );

    expect(evaluated).not.toBeNull();
    expect(evaluated!.needsAutoRetry).toBe(true);
    expect(evaluated!.passed).toBe(false);
    expect(evaluated!.correctionNote).not.toMatch(/\bIMAGE\s*[ABC]\b/i);
    expect(evaluated!.correctionNote).toContain("the generated portrait");
    expect(evaluated!.correctionNote).toContain("the customer's photo");
    expect(evaluated!.correctionNote).toContain("the design template");
    expect(evaluated!.legacyBreakdown.petFidelity).toBe(8);
    expect(evaluated!.legacyBreakdown.proportions).toBe(8);
    expect(evaluated!.legacyBreakdown.characterMatch).toBe(6);
  });

  it("marks refusal outputs as unusable and requests immediate retry", () => {
    const evaluated = parseUniversalQualityJson(
      JSON.stringify({
        isRefusalOrInvalid: true,
        identity: 1,
        composition: 1,
        style: 1,
        anatomy: 1,
        technical: 1,
        correctionNote: null,
      }),
      "openai",
      900,
    );
    expect(evaluated!.isUnusable).toBe(true);
    expect(evaluated!.needsAutoRetry).toBe(true);
    expect(evaluated!.score).toBe(1);
    expect(evaluated!.correctionNote).toContain("design template");
  });

  it("sanitizes raw image index labels cleanly", () => {
    expect(
      sanitizeQualityCorrectionNote(
        "Preserve fur from Image 2 and match brushwork from Image 1.",
      ),
    ).toBe(
      "Preserve fur from the customer's photo and match brushwork from the design template.",
    );
  });
});
