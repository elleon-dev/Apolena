import { describe, expect, it } from "vitest";
import {
  MAX_CHARACTER_VARIANTS,
  appendVariantImageToEnd,
  ensureAtLeastOneVariant,
  parseCharacterVariantUrls,
  promoteVariantToPrimary,
  removeVariantImageUrl,
  reorderCharacterVariants,
  resolveHomeCarouselVariantGallery,
  serializeCharacterVariantUrls,
  syncDefaultCharacterImageIntoVariants,
} from "@/lib/character-variants";

describe("character-variants (Principal #1, drag-and-drop ordering, auto-sync, Home ascending gallery)", () => {
  it("parses and serializes variants preserving ascending order and deduplication up to MAX_CHARACTER_VARIANTS", () => {
    const raw = serializeCharacterVariantUrls([
      "https://cdn/v1.jpg",
      "https://cdn/v2.jpg",
      "https://cdn/v1.jpg",
      "https://cdn/v3.jpg",
    ]);
    expect(raw).toBe(
      JSON.stringify([
        "https://cdn/v1.jpg",
        "https://cdn/v2.jpg",
        "https://cdn/v3.jpg",
      ]),
    );
    expect(parseCharacterVariantUrls(raw)).toEqual([
      "https://cdn/v1.jpg",
      "https://cdn/v2.jpg",
      "https://cdn/v3.jpg",
    ]);
    expect(serializeCharacterVariantUrls(["https://cdn/only.jpg"])).toBe(
      "https://cdn/only.jpg",
    );
    expect(serializeCharacterVariantUrls([])).toBeNull();
  });

  it("reorders variants cleanly via drag-and-drop indices and promotes any variant to Principal (#1)", () => {
    const initial = ["v1", "v2", "v3", "v4"];

    // Drag #3 (index 2) to #1 (index 0) -> v3 becomes Principal
    expect(reorderCharacterVariants(initial, 2, 0)).toEqual([
      "v3",
      "v1",
      "v2",
      "v4",
    ]);

    // Drag #1 (index 0) to #3 (index 2) -> v2 becomes Principal
    expect(reorderCharacterVariants(initial, 0, 2)).toEqual([
      "v2",
      "v3",
      "v1",
      "v4",
    ]);

    // Promote last item to Principal
    expect(promoteVariantToPrimary(initial, 3)).toEqual([
      "v4",
      "v1",
      "v2",
      "v3",
    ]);

    // Out-of-bounds is a safe no-op
    expect(reorderCharacterVariants(initial, -1, 2)).toEqual(initial);
    expect(reorderCharacterVariants(initial, 1, 99)).toEqual(initial);
  });

  it("auto-saves uploaded default character image into variants without duplicating or clobbering chosen Principal", () => {
    // 1. New character (empty variants) -> uploaded reference becomes #1 Principal
    expect(
      syncDefaultCharacterImageIntoVariants([], "https://cdn/ref1.jpg", ""),
    ).toEqual(["https://cdn/ref1.jpg"]);

    // 2. Replacing reference image that exists in variants -> updates in place at same slot
    expect(
      syncDefaultCharacterImageIntoVariants(
        ["https://cdn/v-main.jpg", "https://cdn/ref1.jpg", "https://cdn/v3.jpg"],
        "https://cdn/ref2.jpg",
        "https://cdn/ref1.jpg",
      ),
    ).toEqual([
      "https://cdn/v-main.jpg",
      "https://cdn/ref2.jpg",
      "https://cdn/v3.jpg",
    ]);

    // 3. Replacing reference image that was previously removed from variants -> appends without overriding #1 Principal
    expect(
      syncDefaultCharacterImageIntoVariants(
        ["https://cdn/v-main.jpg", "https://cdn/v2.jpg"],
        "https://cdn/ref2.jpg",
        "https://cdn/ref-removed.jpg",
      ),
    ).toEqual([
      "https://cdn/v-main.jpg",
      "https://cdn/v2.jpg",
      "https://cdn/ref2.jpg",
    ]);

    // 4. Respects MAX_CHARACTER_VARIANTS cap
    const full = Array.from(
      { length: MAX_CHARACTER_VARIANTS },
      (_, i) => `https://cdn/v${i + 1}.jpg`,
    );
    expect(
      syncDefaultCharacterImageIntoVariants(
        full,
        "https://cdn/extra.jpg",
        "https://cdn/not-in-list.jpg",
      ),
    ).toHaveLength(MAX_CHARACTER_VARIANTS);
  });

  it("resolves Home carousel gallery strictly from variants in ascending order, with safe fallback when empty", () => {
    const gallery = resolveHomeCarouselVariantGallery({
      characterImageUrl: "https://cdn/raw-costume.jpg",
      fusionSampleUrl: "https://cdn/raw-fusion.jpg",
      lifestylePreviewUrl: "https://cdn/v1-principal.jpg",
      variantPreviewUrls: [
        "https://cdn/v1-principal.jpg",
        "https://cdn/v2.jpg",
        "https://cdn/v3.jpg",
      ],
    });

    expect(gallery).toEqual({
      primaryImage: "https://cdn/v1-principal.jpg",
      extraVariantImages: ["https://cdn/v2.jpg", "https://cdn/v3.jpg"],
      allVariantImages: [
        "https://cdn/v1-principal.jpg",
        "https://cdn/v2.jpg",
        "https://cdn/v3.jpg",
      ],
      hasVariants: true,
    });

    // Single variant -> no extra hover slides
    const single = resolveHomeCarouselVariantGallery({
      characterImageUrl: "https://cdn/raw-costume.jpg",
      variantPreviewUrls: ["https://cdn/v1-only.jpg"],
    });
    expect(single.primaryImage).toBe("https://cdn/v1-only.jpg");
    expect(single.extraVariantImages).toEqual([]);
    expect(single.hasVariants).toBe(true);

    // No variants -> safe fallback to reference image, no extra slides
    const fallback = resolveHomeCarouselVariantGallery({
      characterImageUrl: "https://cdn/raw-costume.jpg",
      fusionSampleUrl: "https://cdn/raw-fusion.jpg",
      lifestylePreviewUrl: "",
      variantPreviewUrls: [],
    });
    expect(fallback.primaryImage).toBe("https://cdn/raw-fusion.jpg");
    expect(fallback.extraVariantImages).toEqual([]);
    expect(fallback.hasVariants).toBe(false);
  });

  it("appends featured order artwork as the LAST variant without altering Principal (#1), respects max cap, and removes cleanly", () => {
    const res = appendVariantImageToEnd(
      ["https://cdn/v1-principal.jpg", "https://cdn/v2.jpg"],
      "https://cdn/showcase/order-dog.webp",
    );
    expect(res).toEqual({
      urls: [
        "https://cdn/v1-principal.jpg",
        "https://cdn/v2.jpg",
        "https://cdn/showcase/order-dog.webp",
      ],
      added: true,
      limitReached: false,
    });

    // Empty variants + fallback reference -> reference stays #1, featured photo becomes #2 (last)
    const fromEmpty = appendVariantImageToEnd(
      [],
      "https://cdn/showcase/order-dog.webp",
      "https://cdn/ref.jpg",
    );
    expect(fromEmpty.urls).toEqual([
      "https://cdn/ref.jpg",
      "https://cdn/showcase/order-dog.webp",
    ]);

    // Duplicate is idempotent
    const dup = appendVariantImageToEnd(
      res.urls,
      "https://cdn/showcase/order-dog.webp",
    );
    expect(dup.added).toBe(false);
    expect(dup.urls).toEqual(res.urls);

    // Full (10/10) signals limitReached without overwriting Principal
    const full = Array.from(
      { length: MAX_CHARACTER_VARIANTS },
      (_, i) => `https://cdn/v${i + 1}.jpg`,
    );
    const capped = appendVariantImageToEnd(full, "https://cdn/showcase/new.webp");
    expect(capped.limitReached).toBe(true);
    expect(capped.added).toBe(false);
    expect(capped.urls).toEqual(full);

    // Remove cleans up only the toggled image
    expect(
      removeVariantImageUrl(res.urls, "https://cdn/showcase/order-dog.webp"),
    ).toEqual(["https://cdn/v1-principal.jpg", "https://cdn/v2.jpg"]);
  });

  it("enforces at least 1 variant using fallback reference image when variants would otherwise be empty", () => {
    expect(ensureAtLeastOneVariant([], "https://cdn/ref.jpg")).toEqual([
      "https://cdn/ref.jpg",
    ]);
    expect(
      ensureAtLeastOneVariant(["https://cdn/v1.jpg"], "https://cdn/ref.jpg"),
    ).toEqual(["https://cdn/v1.jpg"]);
    expect(ensureAtLeastOneVariant([], "")).toEqual([]);
  });
});
