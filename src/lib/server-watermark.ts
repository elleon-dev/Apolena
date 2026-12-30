import fs from "fs";
import path from "path";
import sharp from "sharp";
import { externalizeBase64Image } from "@/lib/image-storage";
import { prisma, isDatabaseConfigured } from "@/lib/prisma";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface MasterArtworkVaultEntry {
  jobId: string;
  masterVariants: Record<string, string>; // variantId -> clean HD imageUrl
  watermarkedVariants: Record<string, string>; // variantId -> watermarked preview dataUrl
  createdAt: string;
}

const VAULT_FILE_PATH = path.join(
  process.cwd(),
  ".apolena-master-art-vault.json",
);

const globalForVault = globalThis as unknown as {
  masterArtVault?: Map<string, MasterArtworkVaultEntry>;
};

const memoryVault: Map<string, MasterArtworkVaultEntry> =
  globalForVault.masterArtVault ?? new Map();
if (process.env.NODE_ENV !== "production") {
  globalForVault.masterArtVault = memoryVault;
}

function loadVaultFromDisk(): void {
  try {
    if (fs.existsSync(VAULT_FILE_PATH)) {
      const raw = fs.readFileSync(VAULT_FILE_PATH, "utf8");
      const parsed = JSON.parse(raw) as Record<string, MasterArtworkVaultEntry>;
      for (const [k, v] of Object.entries(parsed)) {
        memoryVault.set(k, v);
      }
    }
  } catch {
    // ignore
  }
}

function persistVaultToDisk(): void {
  try {
    const obj: Record<string, MasterArtworkVaultEntry> = {};
    // Keep last 60 jobs on disk so file stays small
    const entries = Array.from(memoryVault.entries()).slice(-60);
    for (const [k, v] of entries) {
      obj[k] = v;
    }
    fs.writeFileSync(VAULT_FILE_PATH, JSON.stringify(obj), "utf8");
  } catch {
    // ignore
  }
}

/**
 * Resolves any data URI, local public file, or remote URL into a Buffer
 */
export async function resolveSourceToBuffer(source: string): Promise<Buffer> {
  if (source.startsWith("data:")) {
    const commaIdx = source.indexOf(",");
    const b64 = source.substring(commaIdx + 1);
    return Buffer.from(b64, "base64");
  }

  if (source.startsWith("http://") || source.startsWith("https://")) {
    if (!source.includes("localhost") && !source.includes("127.0.0.1")) {
      const res = await fetch(source);
      if (!res.ok) throw new Error(`Failed to fetch image: ${source}`);
      const arr = await res.arrayBuffer();
      return Buffer.from(arr);
    }
  }

  const cleanRel = source.replace(/^https?:\/\/[^\/]+/, "").replace(/^\//, "");
  const localFile = path.join(process.cwd(), "public", cleanRel);
  if (fs.existsSync(localFile)) {
    return fs.readFileSync(localFile);
  }

  throw new Error(`Could not resolve source buffer for ${source.slice(0, 50)}`);
}

/**
 * Burns a subtle, Frame & Tail-style single diagonal "APOLENA" vector watermark
 * directly into the pixel buffer on the server, downscaling the preview to web
 * resolution (max 860px, JPEG q=82) so the browser never receives the clean
 * 300 DPI master file during studio preview.
 *
 * Uses pure SVG <path> geometric glyphs (zero system-font dependency on Vercel Linux)
 * and adaptive translucency so it stays delicate on both dark oil paintings and
 * pure-white graphite pencil drawings — without any heavy bottom banner or tiled mesh.
 */
const APOLENA_GLYPHS: ReadonlyArray<{ x: number; d: string; evenOdd?: boolean }> = [
  // A (w=74)
  {
    x: 0,
    evenOdd: true,
    d: "M30 0H44L74 100H59.5L52.5 76H21.5L14.5 100H0L30 0ZM37 18L25 63H49L37 18Z",
  },
  // P (w=62)
  {
    x: 90,
    evenOdd: true,
    d: "M0 0H35C52 0 62 11.5 62 29C62 46.5 52 58 35 58H13.5V100H0V0ZM13.5 12.5V45.5H34C44 45.5 48.5 38.5 48.5 29C48.5 19.5 44 12.5 34 12.5H13.5Z",
  },
  // O (w=78)
  {
    x: 168,
    evenOdd: true,
    d: "M39 0C62 0 78 19 78 50C78 81 62 100 39 100C16 100 0 81 0 50C0 19 16 0 39 0ZM39 12.5C23 12.5 13.5 27 13.5 50C13.5 73 23 87.5 39 87.5C55 87.5 64.5 73 64.5 50C64.5 27 55 12.5 39 12.5Z",
  },
  // L (w=56)
  {
    x: 262,
    d: "M0 0H13.5V87H56V100H0V0Z",
  },
  // E (w=58)
  {
    x: 334,
    d: "M0 0H58V13H13.5V43.5H52V56.5H13.5V87H58V100H0V0Z",
  },
  // N (w=70)
  {
    x: 408,
    d: "M0 0H14L56.5 73.5V0H70V100H56L13.5 26.5V100H0V0Z",
  },
  // A (w=74)
  {
    x: 494,
    evenOdd: true,
    d: "M30 0H44L74 100H59.5L52.5 76H21.5L14.5 100H0L30 0ZM37 18L25 63H49L37 18Z",
  },
];

const APOLENA_WORD_WIDTH = 568; // 494 + 74
const APOLENA_WORD_GAP = 140;

function buildSubtleDiagonalWatermarkSvg(
  width: number,
  height: number,
  isUltraBrightBackground: boolean,
): string {
  const shortSide = Math.min(width, height);
  const capHeight = Math.max(26, Math.round(shortSide * 0.068));
  const glyphScale = capHeight / 100;
  const wordStep = APOLENA_WORD_WIDTH + APOLENA_WORD_GAP;

  const fillColor = isUltraBrightBackground ? "#4B4B4B" : "#FFFFFF";
  const fillOpacity = isUltraBrightBackground ? "0.14" : "0.28";

  const wordMarkup = APOLENA_GLYPHS.map(
    (g) =>
      `<path d="${g.d}" transform="translate(${g.x}, 0)"${g.evenOdd ? ' fill-rule="evenodd"' : ""} />`,
  ).join("");

  // 3 repetitions centered on the diagonal span comfortably across any aspect ratio (2:3, 1:1, 3:2)
  const repeatOffsets = [-wordStep, 0, wordStep];
  const repeatedBand = repeatOffsets
    .map(
      (offsetX) =>
        `<g transform="translate(${offsetX - APOLENA_WORD_WIDTH / 2}, -50)">${wordMarkup}</g>`,
    )
    .join("");

  const cx = (width / 2).toFixed(1);
  const cy = (height / 2).toFixed(1);

  return `<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg">
    <g transform="translate(${cx}, ${cy}) rotate(-28) scale(${glyphScale.toFixed(4)})" fill="${fillColor}" fill-opacity="${fillOpacity}">
      ${repeatedBand}
    </g>
  </svg>`;
}

export async function burnServerSideWatermark(
  sourceImageUrl: string,
): Promise<string> {
  try {
    const srcBuffer = await resolveSourceToBuffer(sourceImageUrl);
    const baseImage = sharp(srcBuffer);
    const meta = await baseImage.metadata();

    const origW = meta.width || 1024;
    const origH = meta.height || 1536;

    const maxPreviewDim = 860;
    const scale = Math.min(maxPreviewDim / origW, maxPreviewDim / origH, 1);
    const width = Math.max(320, Math.round(origW * scale));
    const height = Math.max(320, Math.round(origH * scale));

    // Measure average luminance so pure-white graphite drawings stay subtly legible
    let isUltraBrightBackground = false;
    try {
      const stats = await baseImage.clone().stats();
      const rgbMeans = stats.channels.slice(0, 3).map((ch) => ch.mean);
      if (rgbMeans.length >= 3) {
        const luma =
          0.299 * rgbMeans[0] + 0.587 * rgbMeans[1] + 0.114 * rgbMeans[2];
        isUltraBrightBackground = luma > 218;
      }
    } catch {}

    const svgOverlay = buildSubtleDiagonalWatermarkSvg(
      width,
      height,
      isUltraBrightBackground,
    );

    const outBuffer = await baseImage
      .resize(width, height, { fit: "inside", withoutEnlargement: true })
      .composite([
        {
          input: Buffer.from(svgOverlay),
          top: 0,
          left: 0,
        },
      ])
      .jpeg({ quality: 82, mozjpeg: true })
      .toBuffer();

    const rawPreviewDataUri = `data:image/jpeg;base64,${outBuffer.toString("base64")}`;
    return (
      (await externalizeBase64Image(rawPreviewDataUri, "previews", {
        maxDimension: 860,
        quality: 82,
      })) || rawPreviewDataUri
    );
  } catch (err) {
    console.warn("[burnServerSideWatermark warning]:", err);
    return sourceImageUrl;
  }
}

/**
 * Durable copy of the vault inside `generation_jobs` (Prisma): the clean masters live in
 * `settings.master_variants` and `hd_output_image_url`, which are never returned to the studio.
 * The local JSON/memory vault alone is lost on restarts and serverless instances.
 */
export interface JobPersistenceMeta {
  templateId: string;
  petName?: string;
  species?: string;
  petImageUrl?: string;
  provider?: string;
  modelUsed?: string;
}

async function persistMasterVaultToDatabase(
  jobId: string,
  masterMap: Record<string, string>,
  watermarkedVariants: Array<Record<string, any>>,
  meta?: JobPersistenceMeta,
): Promise<void> {
  if (!isDatabaseConfigured() || !UUID_REGEX.test(jobId)) return;
  const firstWm = String(watermarkedVariants[0]?.imageUrl || "");
  const firstMaster = Object.values(masterMap)[0] || null;
  const safePetImage =
    meta?.petImageUrl && !meta.petImageUrl.startsWith("data:")
      ? meta.petImageUrl
      : "inline-upload";
  const settings = { master_variants: masterMap };
  try {
    await prisma.generationJob.upsert({
      where: { id: jobId },
      update: {
        status: "completed",
        progress: 100,
        output_image_url: firstWm || null,
        hd_output_image_url: firstMaster,
        variants: watermarkedVariants as any,
        settings: settings as any,
      },
      create: {
        id: jobId,
        template_id: meta?.templateId || "custom",
        pet_name: meta?.petName || "Mi Mascota",
        species: meta?.species || "dog",
        pet_image_url: safePetImage,
        provider: meta?.provider || "openai",
        model_used: meta?.modelUsed || null,
        status: "completed",
        progress: 100,
        current_step: "Retrato revelado",
        output_image_url: firstWm || null,
        hd_output_image_url: firstMaster,
        variants: watermarkedVariants as any,
        settings: settings as any,
      },
    });
  } catch (err) {
    console.warn("[persistMasterVaultToDatabase warning]:", err);
  }
}

/**
 * Stores the clean HD master variants in the server vault and returns
 * the server-watermarked variants safe to send to the client browser.
 */
export async function protectAndStoreJobVariants(
  jobId: string,
  variants: Array<{
    id: string;
    provider: any;
    providerTitle: string;
    modelUsed: string;
    imageUrl: string;
    executionSeconds: number;
  }>,
  meta?: JobPersistenceMeta,
): Promise<{
  watermarkedOutputUrl: string;
  watermarkedVariants: typeof variants;
  masterOutputUrl: string;
  masterVariants: Record<string, string>;
}> {
  loadVaultFromDisk();

  const masterMap: Record<string, string> = {};
  const watermarkedMap: Record<string, string> = {};

  // Process all variants AND (master upload + preview watermark) in parallel to cut post-processing time ~3x
  const processed = await Promise.all(
    variants.map(async (v) => {
      const [cleanMasterResolved, wmUrl] = await Promise.all([
        externalizeBase64Image(v.imageUrl, "artworks", {
          maxDimension: 4096,
          quality: 95,
        }),
        burnServerSideWatermark(v.imageUrl),
      ]);
      const cleanMasterUrl = cleanMasterResolved || v.imageUrl;
      return {
        variant: v,
        cleanMasterUrl,
        wmUrl,
      };
    }),
  );

  const watermarkedVariants: typeof variants = processed.map(
    ({ variant, cleanMasterUrl, wmUrl }) => {
      masterMap[variant.id] = cleanMasterUrl;
      watermarkedMap[variant.id] = wmUrl;
      return {
        ...variant,
        imageUrl: wmUrl,
      };
    },
  );

  memoryVault.set(jobId, {
    jobId,
    masterVariants: masterMap,
    watermarkedVariants: watermarkedMap,
    createdAt: new Date().toISOString(),
  });
  persistVaultToDisk();
  await persistMasterVaultToDatabase(jobId, masterMap, watermarkedVariants, meta);

  const firstWm = watermarkedVariants[0]?.imageUrl || "";
  const firstMaster =
    Object.values(masterMap)[0] || variants[0]?.imageUrl || "";

  return {
    watermarkedOutputUrl: firstWm,
    watermarkedVariants,
    masterOutputUrl: firstMaster,
    masterVariants: masterMap,
  };
}

/**
 * Protege y agrega una nueva variación bajo demanda ("Probar otra variación")
 * sobre un GenerationJob existente sin perder las propuestas ni los masters HD previos.
 */
export async function protectAndAppendJobVariant<
  T extends {
    id: string;
    provider: any;
    providerTitle: string;
    modelUsed: string;
    imageUrl: string;
    executionSeconds: number;
  },
>(
  jobId: string,
  newVariant: T,
  existingWatermarkedVariants: T[],
  existingMasterVariants: Record<string, string>,
): Promise<{
  watermarkedVariant: T;
  cleanMasterUrl: string;
  allWatermarkedVariants: T[];
  allMasterVariants: Record<string, string>;
}> {
  loadVaultFromDisk();

  const [cleanMasterResolved, wmUrl] = await Promise.all([
    externalizeBase64Image(newVariant.imageUrl, "artworks", {
      maxDimension: 4096,
      quality: 95,
    }),
    burnServerSideWatermark(newVariant.imageUrl),
  ]);

  const cleanMasterUrl = cleanMasterResolved || newVariant.imageUrl;
  const watermarkedVariant: T = {
    ...newVariant,
    imageUrl: wmUrl,
  };

  const allWatermarkedVariants = [
    ...existingWatermarkedVariants.filter((v) => v.id !== newVariant.id),
    watermarkedVariant,
  ];
  const allMasterVariants: Record<string, string> = {
    ...existingMasterVariants,
    [newVariant.id]: cleanMasterUrl,
  };
  const allWatermarkedMap: Record<string, string> = {};
  for (const v of allWatermarkedVariants) {
    allWatermarkedMap[v.id] = v.imageUrl;
  }

  memoryVault.set(jobId, {
    jobId,
    masterVariants: allMasterVariants,
    watermarkedVariants: allWatermarkedMap,
    createdAt: new Date().toISOString(),
  });
  persistVaultToDisk();

  return {
    watermarkedVariant,
    cleanMasterUrl,
    allWatermarkedVariants,
    allMasterVariants,
  };
}

/** True when the URL points to a watermarked web preview (never valid for printing). */
export function isWatermarkedPreviewUrl(url?: string | null): boolean {
  if (!url) return false;
  return url.includes("/previews/") || url.includes("/uploads/previews/");
}

/**
 * Resolves the clean 300 DPI master artwork URL when creating an order or when an
 * admin / completed-order buyer requests it. Lookup order:
 * 1. Local vault (memory/disk) by job + variant.
 * 2. `generation_jobs.settings.master_variants` / `hd_output_image_url` in the database.
 * 3. Reverse lookup of the watermarked preview URL inside the local vault.
 * Returns `fallbackUrl` only when nothing better exists (callers must check
 * `isWatermarkedPreviewUrl` before using it for production).
 */
export async function resolveCleanMasterArtwork(
  jobId?: string | null,
  variantId?: string | null,
  fallbackUrl?: string | null,
): Promise<string | null> {
  loadVaultFromDisk();

  if (jobId) {
    const entry = memoryVault.get(jobId);
    if (entry) {
      if (variantId && entry.masterVariants[variantId]) {
        return entry.masterVariants[variantId];
      }
      const firstMaster = Object.values(entry.masterVariants)[0];
      if (firstMaster) return firstMaster;
    }

    if (isDatabaseConfigured() && UUID_REGEX.test(jobId)) {
      try {
        const row = await prisma.generationJob.findUnique({
          where: { id: jobId },
          select: { settings: true, hd_output_image_url: true },
        });
        const masters = ((row?.settings as any)?.master_variants || {}) as Record<
          string,
          string
        >;
        if (variantId && masters[variantId]) return masters[variantId];
        const firstDbMaster = Object.values(masters)[0] || row?.hd_output_image_url;
        if (firstDbMaster) return firstDbMaster;
      } catch (err) {
        console.warn("[resolveCleanMasterArtwork DB warning]:", err);
      }
    }
  }

  if (fallbackUrl && isWatermarkedPreviewUrl(fallbackUrl)) {
    for (const entry of Array.from(memoryVault.values())) {
      for (const [vid, wmUrl] of Object.entries(entry.watermarkedVariants)) {
        if (wmUrl === fallbackUrl && entry.masterVariants[vid]) {
          return entry.masterVariants[vid];
        }
      }
    }
  }

  return fallbackUrl || null;
}
