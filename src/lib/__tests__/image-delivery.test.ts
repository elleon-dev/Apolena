import { describe, expect, it } from "vitest";
import { shouldBypassNextImageOptimizer } from "@/lib/image-delivery";

describe("image-delivery helper", () => {
  it("bypasses Next.js image optimizer for pre-optimized Supabase Storage WebP assets", () => {
    expect(
      shouldBypassNextImageOptimizer(
        "https://abcxyz.supabase.co/storage/v1/object/public/apolena-media/characters/catalog-v3/brindis-alegre.webp",
      ),
    ).toBe(true);
    expect(
      shouldBypassNextImageOptimizer(
        "https://abcxyz.supabase.co/storage/v1/object/public/apolena-media/characters/catalog-v2/ejemplo.webp?v=2",
      ),
    ).toBe(true);
  });

  it("bypasses optimizer for data and blob URIs", () => {
    expect(shouldBypassNextImageOptimizer("data:image/jpeg;base64,abc")).toBe(
      true,
    );
    expect(
      shouldBypassNextImageOptimizer("blob:https://apolena.pe/12345"),
    ).toBe(true);
  });

  it("keeps Next.js optimizer enabled for non-WebP and local public images", () => {
    expect(
      shouldBypassNextImageOptimizer(
        "https://abcxyz.supabase.co/storage/v1/object/public/apolena-media/characters/legacy/old.jpg",
      ),
    ).toBe(false);
    expect(
      shouldBypassNextImageOptimizer("/samples/dog-sample.jpg"),
    ).toBe(false);
    expect(shouldBypassNextImageOptimizer("")).toBe(false);
  });
});
