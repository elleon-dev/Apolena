import fs from "fs";
import path from "path";
import crypto from "crypto";
import sharp from "sharp";
import { supabase, isSupabaseConfigured } from "./supabase";

export const SUPABASE_MEDIA_BUCKET = "apolena-media";

export type StorageSubdir =
  | "artworks"
  | "previews"
  | "pets"
  | "proofs"
  | "characters"
  | "products"
  | string;

const PUBLIC_UPLOADS_DIR = path.join(process.cwd(), "public", "uploads");

// In-memory set to prevent redundant re-uploads of the same image hash in the same session
const uploadedHashes = new Set<string>();

/**
 * Ensures the target subdirectory inside `public/uploads/` exists (used for local offline fallback).
 */
function ensureUploadsSubdir(subdir: string): string {
  const fullDir = path.join(PUBLIC_UPLOADS_DIR, subdir);
  if (!fs.existsSync(fullDir)) {
    fs.mkdirSync(fullDir, { recursive: true });
  }
  return fullDir;
}

/**
 * Uploads a raw buffer directly to Supabase Storage with automatic fallback to local disk.
 * Returns the public URL of the uploaded asset.
 */
export async function uploadBufferToStorage(
  buffer: Buffer,
  subdir: StorageSubdir,
  fileName: string,
  contentType = "image/jpeg",
): Promise<string> {
  const objectPath = `${subdir}/${fileName}`;

  if (isSupabaseConfigured && supabase) {
    try {
      let { error } = await supabase.storage
        .from(SUPABASE_MEDIA_BUCKET)
        .upload(objectPath, buffer, {
          contentType,
          upsert: true,
        });

      // If the bucket hasn't been created in Supabase yet, auto-create it once and retry
      if (
        error &&
        /bucket not found|resource was not found/i.test(error.message || "")
      ) {
        await supabase.storage
          .createBucket(SUPABASE_MEDIA_BUCKET, { public: true })
          .catch(() => null);
        const retry = await supabase.storage
          .from(SUPABASE_MEDIA_BUCKET)
          .upload(objectPath, buffer, {
            contentType,
            upsert: true,
          });
        error = retry.error;
      }

      if (!error) {
        const { data } = supabase.storage
          .from(SUPABASE_MEDIA_BUCKET)
          .getPublicUrl(objectPath);
        if (data?.publicUrl) {
          uploadedHashes.add(`${subdir}/${fileName}`);
          return data.publicUrl;
        }
      } else {
        console.warn(
          "[uploadBufferToStorage Supabase warning]:",
          error.message,
        );
      }
    } catch (e) {
      console.warn("[uploadBufferToStorage Supabase error]:", e);
    }
  }

  // On serverless read-only environments (e.g. Vercel), return the sharp-optimized data URL
  // so it persists reliably in PostgreSQL without throwing EROFS or 404ing across lambdas.
  if (process.env.VERCEL) {
    return `data:${contentType};base64,${buffer.toString("base64")}`;
  }

  // Fallback to local public/uploads for offline local development
  try {
    const targetDir = ensureUploadsSubdir(subdir);
    const fullPath = path.join(targetDir, fileName);
    fs.writeFileSync(fullPath, buffer);
    return `/uploads/${subdir}/${fileName}`;
  } catch {
    return `data:${contentType};base64,${buffer.toString("base64")}`;
  }
}

/**
 * Converts a base64 `data:image/...` string into a compressed image,
 * uploads it to Supabase Storage (`apolena-media/<subdir>/<hash>.jpg`)
 * and returns its public CDN URL.
 *
 * If the input is already a URL (http/https or relative path) or null/undefined,
 * returns it unchanged.
 */
export async function externalizeBase64Image(
  inputUrl: string | null | undefined,
  subdir: StorageSubdir = "artworks",
  options?: { maxDimension?: number; quality?: number },
): Promise<string | null> {
  if (!inputUrl) return null;
  if (!inputUrl.startsWith("data:image/")) {
    return inputUrl;
  }

  try {
    const commaIdx = inputUrl.indexOf(",");
    if (commaIdx === -1) return inputUrl;

    const b64Data = inputUrl.substring(commaIdx + 1);
    const rawBuffer = Buffer.from(b64Data, "base64");

    // Deterministic content hash so identical images are deduplicated
    const hash = crypto
      .createHash("sha1")
      .update(rawBuffer)
      .digest("hex")
      .slice(0, 20);

    const fileName = `${hash}.jpg`;
    const objectKey = `${subdir}/${fileName}`;

    // If already uploaded in this session to Supabase, return its public URL immediately
    if (uploadedHashes.has(objectKey) && isSupabaseConfigured && supabase) {
      const { data } = supabase.storage
        .from(SUPABASE_MEDIA_BUCKET)
        .getPublicUrl(objectKey);
      if (data?.publicUrl) {
        return data.publicUrl;
      }
    }

    const maxDim =
      options?.maxDimension ??
      (subdir === "artworks" ? 2048 : subdir === "characters" ? 900 : 1200);
    const quality = options?.quality ?? (subdir === "artworks" ? 88 : 82);

    const optimizedBuffer = await sharp(rawBuffer)
      .resize(maxDim, maxDim, {
        fit: "inside",
        withoutEnlargement: true,
      })
      .jpeg({ quality, mozjpeg: true })
      .toBuffer();

    return await uploadBufferToStorage(
      optimizedBuffer,
      subdir,
      fileName,
      "image/jpeg",
    );
  } catch (err) {
    console.warn("[externalizeBase64Image warning]:", err);
    return inputUrl;
  }
}

/**
 * Ensures an order asset lives in its own isolated per-order folder
 * (`orders/<orderId>/<role>.<ext>`) so deleting or modifying one order
 * can NEVER affect any other order or studio generation job.
 */
export async function isolateOrderAsset(
  inputUrl: string | null | undefined,
  orderId: string,
  role: "pet" | "artwork" | "master" | "proof",
  options?: { maxDimension?: number; quality?: number; filePrefix?: string },
): Promise<string | null> {
  if (!inputUrl || typeof inputUrl !== "string") return null;
  const trimmed = inputUrl.trim();
  if (!trimmed) return null;

  const cleanOrderId = orderId.replace(/[^a-zA-Z0-9_-]/g, "");
  if (!cleanOrderId) return trimmed;

  const cleanPrefix = options?.filePrefix
    ? `${options.filePrefix.replace(/[^a-zA-Z0-9_-]/g, "")}-`
    : "";
  const fileStem = `${cleanPrefix}${role}`;

  // 1. Base64 upload -> optimize and write directly into orders/<orderId>/<role>.jpg
  if (trimmed.startsWith("data:image/")) {
    try {
      const commaIdx = trimmed.indexOf(",");
      if (commaIdx === -1) return trimmed;
      const rawBuffer = Buffer.from(trimmed.substring(commaIdx + 1), "base64");
      const maxDim =
        options?.maxDimension ?? (role === "master" ? 2048 : 1200);
      const quality = options?.quality ?? (role === "master" ? 88 : 82);
      const optimizedBuffer = await sharp(rawBuffer)
        .resize(maxDim, maxDim, {
          fit: "inside",
          withoutEnlargement: true,
        })
        .jpeg({ quality, mozjpeg: true })
        .toBuffer();

      return await uploadBufferToStorage(
        optimizedBuffer,
        `orders/${cleanOrderId}`,
        `${fileStem}.jpg`,
        "image/jpeg",
      );
    } catch (err) {
      console.warn(`[isolateOrderAsset:${role}] base64 warning:`, err);
      return await externalizeBase64Image(trimmed, `orders/${cleanOrderId}`, options);
    }
  }

  // 2. Existing Supabase Storage URL -> server-side copy into orders/<orderId>/<role>.<ext>
  const marker = `/storage/v1/object/public/${SUPABASE_MEDIA_BUCKET}/`;
  const markerIdx = trimmed.indexOf(marker);
  if (markerIdx !== -1 && isSupabaseConfigured && supabase) {
    const srcPath = trimmed.slice(markerIdx + marker.length).split("?")[0];
    if (srcPath && !srcPath.startsWith(`orders/${cleanOrderId}/`)) {
      const extMatch = srcPath.match(/\.([a-zA-Z0-9]{2,5})$/);
      const ext = extMatch ? extMatch[1].toLowerCase() : "jpg";
      const destPath = `orders/${cleanOrderId}/${fileStem}.${ext}`;
      try {
        const { error } = await supabase.storage
          .from(SUPABASE_MEDIA_BUCKET)
          .copy(srcPath, destPath);
        if (!error) {
          const { data } = supabase.storage
            .from(SUPABASE_MEDIA_BUCKET)
            .getPublicUrl(destPath);
          if (data?.publicUrl) {
            return data.publicUrl;
          }
        } else {
          console.warn(
            `[isolateOrderAsset:${role}] Supabase copy warning:`,
            error.message,
          );
        }
      } catch (copyErr) {
        console.warn(`[isolateOrderAsset:${role}] Supabase copy error:`, copyErr);
      }
    }
  }

  return trimmed;
}

/**
 * Removes any residual base64 blobs from an object before storing in `email_queue.data`
 * so email logs remain tiny (< 2 KB per row).
 */
export function stripHeavyFieldsForEmailData(
  customizations?: Record<string, any> | null,
): Record<string, any> | null {
  if (!customizations || typeof customizations !== "object") return null;
  const copy: Record<string, any> = {};
  for (const [k, v] of Object.entries(customizations)) {
    if (k === "master_art_url") continue;
    if (typeof v === "string" && v.startsWith("data:image/")) {
      copy[k] = "[base64-image-omitted]";
    } else {
      copy[k] = v;
    }
  }
  return copy;
}
