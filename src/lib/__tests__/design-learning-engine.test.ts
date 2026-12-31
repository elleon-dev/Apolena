import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({
  isDatabaseConfigured: () => false,
  prisma: {},
}));
vi.mock("@/lib/integrations-service", () => ({
  resolveIntegrationCredential: vi.fn(async () => null),
}));

import {
  ADMIN_FEEDBACK_TAG_RULES,
  computeRollingAverage,
  deriveDeterministicRulesFromSignals,
  formatLearnedRulesPromptBlock,
  sanitizeLearnedDirective,
  shouldRollbackLearnedRules,
} from "@/lib/design-learning-engine";

describe("design-learning-engine (Closed-Loop Quality Learning)", () => {
  it("computes accurate rolling averages", () => {
    expect(computeRollingAverage(0, 0, 8.0)).toBe(8.0);
    expect(computeRollingAverage(8.0, 1, 9.0)).toBe(8.5);
    expect(computeRollingAverage(8.5, 2, 7.0)).toBe(8.0);
  });

  it("auto-rolls back learned rules only if quality drops >= 0.35 over 3+ post-rule runs", () => {
    expect(
      shouldRollbackLearnedRules({
        baselineAvg: 8.2,
        postRuleAvg: 7.4,
        postRuleRuns: 2,
      }),
    ).toBe(false);

    expect(
      shouldRollbackLearnedRules({
        baselineAvg: 8.2,
        postRuleAvg: 8.0,
        postRuleRuns: 4,
      }),
    ).toBe(false);

    expect(
      shouldRollbackLearnedRules({
        baselineAvg: 8.2,
        postRuleAvg: 7.7,
        postRuleRuns: 3,
      }),
    ).toBe(true);
  });

  it("derives up to 3 targeted rules prioritizing admin tags and recurring metric weaknesses", () => {
    const rules = deriveDeterministicRulesFromSignals({
      avgPetFidelity: 8.4,
      avgProportions: 6.9,
      avgCharacterMatch: 8.5,
      avgFraming: 7.1,
      totalRuns: 4,
      signals: [
        {
          ts: new Date().toISOString(),
          source: "admin_feedback",
          verdict: "improve",
          tags: ["invented_accessory", "sample_fur_bleed"],
        },
      ],
    });
    expect(rules).toHaveLength(3);
    expect(rules[0]).toContain("never invent collars");
    expect(rules[1]).toContain("never graft the sample animal's fur");
    expect(rules[2]).toContain("realistic head-to-neck");
  });

  it("formats learned rules into a clean prompt block or returns null when empty", () => {
    expect(formatLearnedRulesPromptBlock([])).toBeNull();
    const block = formatLearnedRulesPromptBlock([
      "Maintain realistic head-to-shoulder proportions.",
    ]);
    expect(block).toContain("LEARNED DESIGN-SPECIFIC QUALITY OPTIMIZATIONS");
    expect(block).toContain("1. Maintain realistic head-to-shoulder proportions.");
  });

  it("maps the wrong_layout admin tag to an explicit multi-panel preservation rule", () => {
    const rules = deriveDeterministicRulesFromSignals({
      avgPetFidelity: 8.5,
      avgProportions: 8.5,
      avgCharacterMatch: 4.0,
      avgFraming: 7.5,
      totalRuns: 1,
      signals: [
        {
          ts: new Date().toISOString(),
          source: "admin_feedback",
          verdict: "improve",
          tags: ["wrong_layout"],
          adminNote: "No realizó el collage de 4 en una sola imagen",
        },
      ],
    });
    expect(rules.length).toBeGreaterThanOrEqual(1);
    expect(rules[0]).toContain("multi-panel");
    expect(rules[0]).toContain("never collapse a collage into a single portrait");
  });

  it("sanitizes leaked judge image labels and keeps tag rules index-agnostic", () => {
    expect(
      sanitizeLearnedDirective(
        "Match colors from IMAGE B and keep fur from IMAGE A in IMAGE C.",
      ),
    ).toBe(
      "Match colors from the design template and keep fur from the customer's photo in the generated portrait.",
    );

    const block = formatLearnedRulesPromptBlock([
      "Preserve every prop from IMAGE B faithfully.",
    ]);
    expect(block).toContain("from the design template faithfully.");
    expect(block).not.toMatch(/\bIMAGE\s*[ABC]\b/i);

    for (const rule of Object.values(ADMIN_FEEDBACK_TAG_RULES)) {
      expect(rule).not.toMatch(/\bImage\s*[12]\b/i);
      expect(rule).not.toMatch(/\bIMAGE\s*[ABC]\b/i);
    }
  });
});
