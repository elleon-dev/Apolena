import { describe, expect, it } from "vitest";
import { buildDeterministicRandomPetFallback } from "@/lib/ai-engine/random-pet-engine";
import { formatSubjectBiologicalSwatch } from "@/lib/ai-engine/subject-intelligence";

describe("ai-engine/random-pet-engine & subject-intelligence", () => {
  it("produces deterministic, reproducible random pets for the same jobId seed", () => {
    const runA = buildDeterministicRandomPetFallback({
      seed: "job-12345",
      desiredPetCount: 2,
    });
    const runB = buildDeterministicRandomPetFallback({
      seed: "job-12345",
      desiredPetCount: 2,
    });
    const runOther = buildDeterministicRandomPetFallback({
      seed: "job-99999",
      desiredPetCount: 2,
    });

    expect(runA.triggered).toBe(true);
    expect(runA.pets).toHaveLength(2);
    expect(runA.pets[0].breedOrMix).not.toBe(runA.pets[1].breedOrMix);
    expect(runA.compactSwatch).toBe(runB.compactSwatch);
    expect(runA.compactSwatch).toContain("SUBJECT COUNT: 0 human(s), 2 pet(s)");
    expect(runA.compactSwatch).not.toBe(runOther.compactSwatch);
  });

  it("respects preferredSpecies filter when generating random fallback pets", () => {
    const catFallback = buildDeterministicRandomPetFallback({
      seed: "cat-only-seed",
      desiredPetCount: 1,
      preferredSpecies: "cat",
    });
    expect(catFallback.pets).toHaveLength(1);
    expect(catFallback.pets[0].species).toBe("cat");
  });

  it("formats pose-free biological identity swatch cleanly with pet and human counts", () => {
    const swatch = formatSubjectBiologicalSwatch({
      uniquePetsCount: 2,
      uniqueHumansCount: 0,
      pets: [
        {
          species: "dog",
          breedOrMix: "Rottweiler",
          coatColors: ["black", "tan"],
          uniqueMarkings: "tan eyebrows and muzzle cheeks",
          furLength: "short sleek",
          eyeColor: "dark brown",
          noseColor: "black",
          earShape: "folded triangular",
        },
        {
          species: "cat",
          breedOrMix: "Orange Tabby",
          coatColors: ["orange", "gold"],
          uniqueMarkings: "tabby stripes and pale chin",
          furLength: "short plush",
          eyeColor: "amber-green",
          noseColor: "pink",
          earShape: "upright pointed",
        },
      ],
      humans: [],
    });

    expect(swatch).toContain("SUBJECT COUNT: 0 human(s), 2 pet(s). NO HUMANS IN PHOTO.");
    expect(swatch).toContain("Rottweiler");
    expect(swatch).toContain("Orange Tabby");
    expect(swatch.toLowerCase()).not.toContain("collar");
    expect(swatch.toLowerCase()).not.toContain("panting");
  });
});
