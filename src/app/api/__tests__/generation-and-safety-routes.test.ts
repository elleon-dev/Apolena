import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import sharp from "sharp";
import { NextRequest } from "next/server";

// ─── Shared Mocks for API Route Integration Tests ───────────────────────────
const mockEnqueueJob = vi.fn();
const mockModerateUploadedContent = vi.fn();
const mockExternalizeBase64 = vi.fn();
const mockUploadBufferToStorage = vi.fn();
const mockResolveAutoDesign = vi.fn();
const mockGetSessionUser = vi.fn();
const mockGetAuthSessionUser = vi.fn();
const mockExecuteRoutedGeneration = vi.fn();
const mockResolveIntegrationCredential = vi.fn();

vi.mock("@/lib/queue", () => ({
  enqueueJob: (...args: any[]) => mockEnqueueJob(...args),
}));
vi.mock("@/lib/ai-engine/content-moderation", () => ({
  moderateUploadedContent: (...args: any[]) => mockModerateUploadedContent(...args),
}));
vi.mock("@/lib/image-storage", () => ({
  externalizeBase64Image: (...args: any[]) => mockExternalizeBase64(...args),
  uploadBufferToStorage: (...args: any[]) => mockUploadBufferToStorage(...args),
}));
vi.mock("@/lib/auto-design-selector", () => ({
  resolveAutoDesignForPhotos: (...args: any[]) => mockResolveAutoDesign(...args),
}));
vi.mock("@/lib/auth", () => ({
  getSessionUser: (...args: any[]) => mockGetSessionUser(...args),
  isAdminRole: (role?: string | null) => role === "admin" || role === "super_admin",
}));
vi.mock("@/lib/db-service", () => ({
  getAuthoritativeSessionUser: (...args: any[]) => mockGetAuthSessionUser(...args),
  invalidateProductsCache: vi.fn(),
}));
vi.mock("@/lib/supabase", () => ({
  isSupabaseConfigured: false,
  supabase: null,
}));
vi.mock("@/lib/prisma", () => ({
  isDatabaseConfigured: () => false,
  prisma: {
    generationJob: { count: vi.fn(async () => 0) },
    characterTemplate: { findUnique: vi.fn(async () => null) },
  },
}));
vi.mock("@/lib/integrations-service", () => ({
  resolveIntegrationCredential: (...args: any[]) =>
    mockResolveIntegrationCredential(...args),
}));
vi.mock("@/lib/ai-model-registry", () => ({
  getAiModelConfig: vi.fn(async () => ({
    openaiImageModel: "auto",
    geminiImageModel: "auto",
  })),
}));
vi.mock("@/lib/ai-engine/model-router", () => ({
  executeRoutedGeneration: (...args: any[]) =>
    mockExecuteRoutedGeneration(...args),
}));
vi.mock("@/lib/template-visual-spec", () => ({
  invalidateTemplateVisualSpecCache: vi.fn(),
}));
vi.mock("@/lib/ai-engine/manifest-extractor", () => ({
  extractTemplateManifestFromImage: vi.fn(async () => null),
  invalidateTemplateManifestCache: vi.fn(),
  persistTemplateManifest: vi.fn(async () => undefined),
}));
vi.mock("@/lib/revalidate-storefront", () => ({
  revalidateStorefrontCatalog: vi.fn(),
}));
vi.mock("@/lib/vercel-wait-until", () => ({
  runInBackground: vi.fn(),
}));

import { POST as generatePOST } from "@/app/api/generate/route";
import { POST as fotolienzoUploadPOST } from "@/app/api/fotolienzo/upload/route";
import { POST as validatePetPOST } from "@/app/api/validate-pet/route";
import { POST as regenerateImagePOST } from "@/app/api/admin/characters/regenerate-image/route";

async function makeJpegDataUrl(width: number, height: number): Promise<string> {
  const buf = await sharp({
    create: { width, height, channels: 3, background: { r: 180, g: 140, b: 95 } },
  })
    .jpeg({ quality: 82 })
    .toBuffer();
  return `data:image/jpeg;base64,${buf.toString("base64")}`;
}

async function makeJpegBuffer(width: number, height: number): Promise<Buffer> {
  return sharp({
    create: { width, height, channels: 3, background: { r: 180, g: 140, b: 95 } },
  })
    .jpeg({ quality: 82 })
    .toBuffer();
}

describe("API Quality Gate: /api/generate, /api/fotolienzo/upload, /api/validate-pet, /api/admin/characters/regenerate-image", () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    vi.clearAllMocks();
    mockGetSessionUser.mockResolvedValue({ id: "user-1", role: "user" });
    mockGetAuthSessionUser.mockResolvedValue({ id: "admin-1", role: "admin" });
    mockModerateUploadedContent.mockResolvedValue({
      allowed: true,
      category: "safe",
      reasonEs: "",
      providerUsed: "gemini",
    });
    mockEnqueueJob.mockImplementation(async (params: any) => ({
      id: params.jobId,
      status: "pending",
      provider: params.provider,
    }));
    mockUploadBufferToStorage.mockImplementation(
      async (_buf: Buffer, dir: string, name: string) =>
        `https://cdn.example.com/${dir}/${name}`,
    );
    mockResolveIntegrationCredential.mockImplementation(async (slug: string) => ({
      apiKey: slug === "gemini" ? "test-gemini-key" : "test-openai-key",
      isEnabled: true,
      modelMode: "auto",
      pinnedModel: null,
    }));
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("POST /api/generate forces provider='gemini' even if a stale client sends provider='openai'", async () => {
    const petDataUrl = await makeJpegDataUrl(200, 200);
    const req = new NextRequest("http://localhost:3000/api/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        characterId: "duo-de-pelaje",
        petImageUrl: petDataUrl,
        provider: "openai",
      }),
    });

    const res = await generatePOST(req);
    const json = await res.json();

    expect(res.status).toBe(202);
    expect(json.success).toBe(true);
    expect(mockEnqueueJob).toHaveBeenCalledTimes(1);
    expect(mockEnqueueJob.mock.calls[0][0].provider).toBe("gemini");
  });

  it("POST /api/generate blocks NSFW content with HTTP 400 BEFORE storage upload or job creation", async () => {
    mockModerateUploadedContent.mockResolvedValueOnce({
      allowed: false,
      category: "sexual_explicit",
      reasonEs:
        "Esta imagen contiene contenido no permitido por nuestras políticas de seguridad.",
      providerUsed: "gemini",
    });

    const petDataUrl = await makeJpegDataUrl(200, 200);
    const req = new NextRequest("http://localhost:3000/api/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        characterId: "auto",
        petImageUrl: petDataUrl,
        extraPetImageUrls: [petDataUrl],
      }),
    });

    const res = await generatePOST(req);
    const json = await res.json();

    expect(res.status).toBe(400);
    expect(json.success).toBe(false);
    expect(json.code).toBe("UNSAFE_CONTENT");
    expect(mockExternalizeBase64).not.toHaveBeenCalled();
    expect(mockResolveAutoDesign).not.toHaveBeenCalled();
    expect(mockEnqueueJob).not.toHaveBeenCalled();
  });

  it("POST /api/fotolienzo/upload blocks NSFW photos before uploading anything to Supabase Storage", async () => {
    mockModerateUploadedContent.mockResolvedValueOnce({
      allowed: false,
      category: "sexual_explicit",
      reasonEs: "Contenido no permitido.",
      providerUsed: "gemini",
    });

    const buf = await makeJpegBuffer(900, 1200);
    const fd = new FormData();
    fd.append("file", new File([new Uint8Array(buf)], "unsafe.jpg", { type: "image/jpeg" }));

    const req = new Request("http://localhost:3000/api/fotolienzo/upload", {
      method: "POST",
      body: fd,
    });
    const res = await fotolienzoUploadPOST(req);
    const json = await res.json();

    expect(res.status).toBe(400);
    expect(json.code).toBe("UNSAFE_CONTENT");
    expect(mockUploadBufferToStorage).not.toHaveBeenCalled();
  });

  it("POST /api/fotolienzo/upload accepts valid high-res portrait photos and uploads HD + preview", async () => {
    const buf = await makeJpegBuffer(900, 1200);
    const fd = new FormData();
    fd.append("file", new File([new Uint8Array(buf)], "pet-family.jpg", { type: "image/jpeg" }));

    const req = new Request("http://localhost:3000/api/fotolienzo/upload", {
      method: "POST",
      body: fd,
    });
    const res = await fotolienzoUploadPOST(req);
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.orientation).toBe("portrait");
    expect(json.hdUrl).toContain("fotolienzo/");
    expect(mockUploadBufferToStorage).toHaveBeenCalledTimes(2);
  });

  it("POST /api/validate-pet calls Gemini Flash Lite FIRST and leaves OpenAI untouched when Gemini succeeds", async () => {
    const calledUrls: string[] = [];
    global.fetch = vi.fn(async (url: any) => {
      calledUrls.push(String(url));
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      isPet: true,
                      hasClearFace: true,
                      species: "dog",
                      detectedPetCount: 1,
                      hasHuman: false,
                      reason: "¡Tu mascota se ve genial!",
                    }),
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }) as any;

    const petDataUrl = await makeJpegDataUrl(200, 200);
    const req = new Request("http://localhost:3000/api/validate-pet", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ image: petDataUrl }),
    });

    const res = await validatePetPOST(req);
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.isPet).toBe(true);
    expect(calledUrls.length).toBe(1);
    expect(calledUrls[0]).toContain("generativelanguage.googleapis.com");
    expect(calledUrls.some((u) => u.includes("api.openai.com"))).toBe(false);
  });

  it("POST /api/validate-pet fails over to OpenAI only on Gemini outage and fails closed if both fail", async () => {
    const calledUrls: string[] = [];
    global.fetch = vi.fn(async (url: any) => {
      const s = String(url);
      calledUrls.push(s);
      if (s.includes("generativelanguage.googleapis.com")) {
        return new Response("503", { status: 503 });
      }
      return new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  isPet: true,
                  hasClearFace: true,
                  species: "cat",
                  detectedPetCount: 1,
                  hasHuman: false,
                  reason: "Ok",
                }),
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }) as any;

    const petDataUrl = await makeJpegDataUrl(200, 200);
    const res1 = await validatePetPOST(
      new Request("http://localhost:3000/api/validate-pet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: petDataUrl }),
      }),
    );
    expect(res1.status).toBe(200);
    expect(calledUrls.some((u) => u.includes("api.openai.com"))).toBe(true);

    // If BOTH fail -> fail-closed 503 (never approves blindly)
    global.fetch = vi.fn(async () => new Response("down", { status: 503 })) as any;
    const res2 = await validatePetPOST(
      new Request("http://localhost:3000/api/validate-pet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: petDataUrl }),
      }),
    );
    const json2 = await res2.json();
    expect(res2.status).toBe(503);
    expect(json2.isPet).toBe(false);
    expect(json2.validationUnavailable).toBe(true);
  });

  it("POST /api/admin/characters/regenerate-image enforces admin RBAC and routes through Engine v2 matching 4:5 aspect ratio", async () => {
    // 1. Non-admin gets 403
    mockGetAuthSessionUser.mockResolvedValueOnce({ id: "u-2", role: "user" });
    const forbidden = await regenerateImagePOST(
      new Request("http://localhost:3000/api/admin/characters/regenerate-image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "generate", slug: "test-design" }),
      }),
    );
    expect(forbidden.status).toBe(403);

    // 2. Admin with 4:5 source design (640x794) routes to Gemini Nano Banana 3 in 4:5 2K
    const src45 = await makeJpegDataUrl(640, 794);
    const out45 = await makeJpegDataUrl(1817, 2272);
    mockExecuteRoutedGeneration.mockResolvedValueOnce({
      provider: "gemini",
      modelId: "gemini-nano-banana-3",
      imageUrl: out45,
      latencyMs: 11200,
      estimatedCostUsd: 0.0504,
      usedFailover: false,
      attemptedCandidates: ["gemini:gemini-nano-banana-3"],
    });

    const okRes = await regenerateImagePOST(
      new Request("http://localhost:3000/api/admin/characters/regenerate-image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "generate",
          slug: "soberano-del-jardin-realeza",
          sourceImageUrl: src45,
          name: "Soberano del Jardín Realeza",
        }),
      }),
    );
    const okJson = await okRes.json();

    expect(okRes.status).toBe(200);
    expect(okJson.success).toBe(true);
    expect(okJson.providerUsed).toBe("gemini");
    expect(okJson.modelUsed).toBe("gemini-nano-banana-3");
    expect(okJson.estimatedCostUsd).toBe(0.0504);
    expect(mockExecuteRoutedGeneration).toHaveBeenCalledWith(
      expect.objectContaining({
        aspectRatio: "4:5",
        imageSize: "2K",
        preferredProvider: "gemini",
        includeCustomerPhotos: false,
      }),
    );
  });
});
