import { describe, expect, it } from "vitest";
import {
  isSafePublicCreationUrl,
  MAX_COMMUNITY_CREATIONS_TO_DISPLAY,
  MIN_COMMUNITY_CREATIONS_TO_DISPLAY,
  sanitizeCommunityCreations,
} from "@/lib/community-creations";

describe("community-creations helper", () => {
  it("enforces strictly more than 3 real user creations (at least 4)", () => {
    expect(MIN_COMMUNITY_CREATIONS_TO_DISPLAY).toBe(4);

    const threeItems = [
      { id: "1", imageUrl: "https://cdn.example.com/previews/a.jpg" },
      { id: "2", imageUrl: "https://cdn.example.com/previews/b.jpg" },
      { id: "3", imageUrl: "https://cdn.example.com/previews/c.jpg" },
    ];
    expect(sanitizeCommunityCreations(threeItems, { label: "Chef" })).toEqual(
      [],
    );

    const fourItems = [
      ...threeItems,
      { id: "4", imageUrl: "https://cdn.example.com/previews/d.jpg" },
    ];
    const result = sanitizeCommunityCreations(fourItems, { label: "Chef" });
    expect(result).toHaveLength(4);
    expect(result[0].alt).toContain("Chef");
  });

  it("blocks master/HD/base64 URLs and deduplicates identical preview URLs", () => {
    expect(
      isSafePublicCreationUrl("https://cdn.example.com/previews/ok.jpg"),
    ).toBe(true);
    expect(
      isSafePublicCreationUrl("https://cdn.example.com/masters/secret.jpg"),
    ).toBe(false);
    expect(
      isSafePublicCreationUrl("https://cdn.example.com/orders/123/master.jpg"),
    ).toBe(false);
    expect(
      isSafePublicCreationUrl("https://cdn.example.com/fotolienzo/abc-hd.jpg"),
    ).toBe(false);
    expect(isSafePublicCreationUrl("data:image/jpeg;base64,/9j/4AAQ")).toBe(
      false,
    );

    const mixed = [
      { id: "1", imageUrl: "https://cdn.example.com/previews/1.jpg" },
      { id: "2", imageUrl: "https://cdn.example.com/previews/1.jpg?t=123" }, // duplicate
      { id: "3", imageUrl: "https://cdn.example.com/masters/secret.jpg" }, // unsafe
      { id: "4", imageUrl: "https://cdn.example.com/previews/2.jpg" },
      { id: "5", imageUrl: "https://cdn.example.com/previews/3.jpg" },
    ];
    // Only 3 unique safe URLs -> must hide (return [])
    expect(sanitizeCommunityCreations(mixed, { label: "Sapa Inca" })).toEqual(
      [],
    );

    const mixedWithFour = [
      ...mixed,
      { id: "6", imageUrl: "https://cdn.example.com/previews/4.jpg" },
    ];
    const sanitized = sanitizeCommunityCreations(mixedWithFour, {
      label: "Sapa Inca",
    });
    expect(sanitized).toHaveLength(4);
    expect(sanitized.map((i) => i.id)).toEqual(["1", "4", "5", "6"]);
  });

  it("caps returned user creations at the 10 most recent items", () => {
    expect(MAX_COMMUNITY_CREATIONS_TO_DISPLAY).toBe(10);

    const fourteenRecent = Array.from({ length: 14 }, (_, idx) => ({
      id: `recent-${idx + 1}`,
      imageUrl: `https://cdn.example.com/previews/pet-${idx + 1}.jpg`,
      createdAt: new Date(Date.UTC(2026, 11, 30, 12, 0, 14 - idx)),
    }));

    const sanitized = sanitizeCommunityCreations(fourteenRecent, {
      label: "Papá Noel",
      limit: 20,
    });
    expect(sanitized).toHaveLength(10);
    expect(sanitized[0].id).toBe("recent-1");
    expect(sanitized[9].id).toBe("recent-10");
  });
});
