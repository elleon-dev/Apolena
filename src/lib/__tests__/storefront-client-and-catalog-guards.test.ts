import fs from "fs";
import path from "path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/lead-capture", () => ({
  getKnownLeadEmail: () => null,
}));
vi.mock("@/lib/prisma", () => ({
  isDatabaseConfigured: () => false,
  prisma: {},
}));
vi.mock("@/lib/db-service", () => ({
  getPlatformSettings: vi.fn(async () => ({})),
}));
vi.mock("@/lib/email-service", () => ({
  dispatchEmailWithResend: vi.fn(),
}));
vi.mock("@/lib/integrations-service", () => ({
  recordIntegrationFailure: vi.fn(),
  resolveIntegrationCredential: vi.fn(async () => null),
}));

import {
  PortraitGenerationError,
  startAndTrackPortraitGeneration,
} from "@/lib/portrait-generation-client";
import {
  discoverGeminiImageModels,
  invalidateAiModelCache,
} from "@/lib/ai-model-registry";

describe("Storefront Client, Model Registry & Catalog Regression Guards", () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    invalidateAiModelCache();
  });

  afterEach(() => {
    global.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("startAndTrackPortraitGeneration defaults to provider='gemini' and surfaces 400 UNSAFE_CONTENT cleanly", async () => {
    let capturedBody: any = null;
    global.fetch = vi.fn(async (_url: any, init?: any) => {
      capturedBody = JSON.parse(String(init?.body || "{}"));
      return new Response(
        JSON.stringify({
          success: false,
          code: "UNSAFE_CONTENT",
          error: "Contenido no permitido por nuestras políticas de seguridad.",
        }),
        { status: 400, headers: { "Content-Type": "application/json" } },
      );
    }) as any;

    await expect(
      startAndTrackPortraitGeneration({
        characterId: "duo-de-pelaje",
        photos: ["data:image/jpeg;base64,/9j/4AAQSkZJRg=="],
      }),
    ).rejects.toThrow(PortraitGenerationError);

    expect(capturedBody?.provider).toBe("gemini");
  });

  it("discoverGeminiImageModels discovers Nano Banana 3 & 2.1 (even without 'image' in ID) and ranks Nano Banana 3 #1", async () => {
    global.fetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          models: [
            {
              name: "models/gemini-2.5-flash",
              displayName: "Gemini 2.5 Flash",
              supportedGenerationMethods: ["generateContent"],
            },
            {
              name: "models/gemini-2.5-flash-image",
              displayName: "Nano Banana",
              supportedGenerationMethods: ["generateContent"],
            },
            {
              name: "models/gemini-3-pro-image",
              displayName: "Nano Banana Pro",
              supportedGenerationMethods: ["generateContent"],
            },
            {
              name: "models/gemini-3.1-flash-image",
              displayName: "Nano Banana 2",
              supportedGenerationMethods: ["generateContent"],
            },
            {
              name: "models/gemini-nano-banana-2.1",
              displayName: "Nano Banana 2.1",
              supportedGenerationMethods: ["generateContent"],
            },
            {
              name: "models/gemini-nano-banana-3",
              displayName: "Nano Banana 3",
              supportedGenerationMethods: ["generateContent"],
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    ) as any;

    const discovered = await discoverGeminiImageModels("test-live-key", {
      forceRefresh: true,
    });
    const ids = discovered.map((m) => m.id);

    expect(ids[0]).toBe("gemini-nano-banana-3");
    expect(ids[1]).toBe("gemini-nano-banana-2.1");
    expect(ids).toContain("gemini-3.1-flash-image");
    expect(ids).not.toContain("gemini-2.5-flash");
  });

  it("db-service CHARACTER_TEMPLATE_LIST_SELECT excludes heavy template_manifest (~1 MB) and hot-reload-unsafe manifest_version", () => {
    const dbServiceSrc = fs.readFileSync(
      path.join(process.cwd(), "src/lib/db-service.ts"),
      "utf8",
    );
    const match = dbServiceSrc.match(
      /const CHARACTER_TEMPLATE_LIST_SELECT = \{([\s\S]*?)\} as const;/,
    );
    expect(match).not.toBeNull();
    const body = match![1];
    expect(body).not.toContain("template_manifest");
    expect(body).not.toContain("manifest_version");
  });
});
