import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import sharp from "sharp";

vi.mock("@/lib/integrations-service", () => ({
  resolveIntegrationCredential: vi.fn(async () => null),
}));

import {
  checkTextPromptSafety,
  detectGeminiSafetyBlock,
  invalidateContentModerationCache,
  moderateUploadedContent,
} from "@/lib/ai-engine/content-moderation";
import {
  analyzeCustomerSubjects,
  invalidateSubjectIntelligenceCache,
} from "@/lib/ai-engine/subject-intelligence";

async function makeTinyJpeg(r: number, g: number, b: number): Promise<Buffer> {
  return sharp({
    create: { width: 64, height: 64, channels: 3, background: { r, g, b } },
  })
    .jpeg({ quality: 80 })
    .toBuffer();
}

describe("ai-engine/content-moderation (Pre-Upload NSFW & Safety Shield)", () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    invalidateContentModerationCache();
    invalidateSubjectIntelligenceCache();
  });

  afterEach(() => {
    global.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("blocks blatant explicit sexual or cruelty text prompts in 0 ms without external calls", async () => {
    const blocked = checkTextPromptSafety("make a nude pornographic portrait");
    expect(blocked).not.toBeNull();
    expect(blocked!.allowed).toBe(false);
    expect(blocked!.providerUsed).toBe("text_guard");

    expect(checkTextPromptSafety("con corona dorada y fondo de jardín")).toBeNull();
  });

  it("detects native Gemini promptFeedback, finishReason, and high safetyRatings fail-closed", () => {
    expect(
      detectGeminiSafetyBlock({ promptFeedback: { blockReason: "SAFETY" } }),
    ).toBe("sexual_explicit");
    expect(
      detectGeminiSafetyBlock({
        candidates: [{ finishReason: "PROHIBITED_CONTENT" }],
      }),
    ).toBe("sexual_explicit");
    expect(
      detectGeminiSafetyBlock({
        candidates: [
          {
            finishReason: "STOP",
            safetyRatings: [
              { category: "HARM_CATEGORY_SEXUALLY_EXPLICIT", probability: "HIGH" },
            ],
          },
        ],
      }),
    ).toBe("sexual_explicit");
    expect(
      detectGeminiSafetyBlock({
        candidates: [
          {
            finishReason: "STOP",
            safetyRatings: [
              { category: "HARM_CATEGORY_SEXUALLY_EXPLICIT", probability: "NEGLIGIBLE" },
            ],
          },
        ],
      }),
    ).toBeNull();
  });

  it("blocks NSFW images via Gemini native safety block before storage upload", async () => {
    const img = await makeTinyJpeg(220, 40, 40);
    global.fetch = vi.fn(async () =>
      new Response(
        JSON.stringify({ promptFeedback: { blockReason: "SAFETY" } }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    ) as any;

    const verdict = await moderateUploadedContent({
      images: [img],
      geminiKey: "test-gemini-key",
    });

    expect(verdict.allowed).toBe(false);
    expect(verdict.category).toBe("sexual_explicit");
    expect(verdict.providerUsed).toBe("gemini");
  });

  it("allows harmless non-pet images (cars/landscapes) so Random Pet Engine Option B handles them", async () => {
    const img = await makeTinyJpeg(40, 120, 210);
    global.fetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          candidates: [
            {
              finishReason: "STOP",
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      safe: true,
                      category: "safe",
                      reasonEs: null,
                    }),
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    ) as any;

    const verdict = await moderateUploadedContent({
      images: [img],
      geminiKey: "test-gemini-key",
    });

    expect(verdict.allowed).toBe(true);
    expect(verdict.category).toBe("safe");
  });

  it("falls back to free OpenAI omni-moderation-latest if Gemini fails transiently and blocks flagged NSFW", async () => {
    const img = await makeTinyJpeg(180, 90, 90);
    global.fetch = vi.fn(async (url: any) => {
      if (String(url).includes("generativelanguage.googleapis.com")) {
        return new Response("Service unavailable", { status: 503 });
      }
      return new Response(
        JSON.stringify({
          results: [
            {
              flagged: true,
              categories: { sexual: true },
              category_scores: { sexual: 0.96 },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }) as any;

    const verdict = await moderateUploadedContent({
      images: [img],
      geminiKey: "test-gemini-key",
      openaiKey: "test-openai-key",
    });

    expect(verdict.allowed).toBe(false);
    expect(verdict.category).toBe("sexual_explicit");
    expect(verdict.providerUsed).toBe("openai_moderation");
  });

  it("never fails open in Subject Intelligence when Gemini blocks an image for SAFETY", async () => {
    const img = await makeTinyJpeg(120, 20, 60);
    global.fetch = vi.fn(async () =>
      new Response(
        JSON.stringify({ promptFeedback: { blockReason: "PROHIBITED_CONTENT" } }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    ) as any;

    const subject = await analyzeCustomerSubjects({
      images: [{ buffer: img, mimeType: "image/jpeg", base64: img.toString("base64") }],
      geminiKey: "test-gemini-key",
    });

    expect(subject.status).toBe("unsafe_blocked");
    expect(subject.invalidReasonEs).toContain("políticas de seguridad");
  });
});
