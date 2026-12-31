/**
 * Utilidades globales para entrega ultrarrápida de imágenes del catálogo Apolena.
 *
 * Las imágenes de diseños ya optimizadas en WebP dentro de Supabase Storage
 * (`apolena-media/characters/...`) se sirven directamente desde el edge CDN
 * de Cloudflare con caché inmutable (`max-age=31536000`), evitando el cuello
 * de botella de doble descarga y re-codificación CPU en `/_next/image`.
 */

const SUPABASE_PUBLIC_STORAGE_MARKER = "/storage/v1/object/public/";

export function shouldBypassNextImageOptimizer(src: string | null | undefined): boolean {
  if (!src) return false;
  const trimmed = src.trim();
  if (!trimmed) return false;

  if (trimmed.startsWith("data:") || trimmed.startsWith("blob:")) {
    return true;
  }

  // Imágenes ya optimizadas en WebP alojadas en Supabase Storage (CDN Cloudflare)
  if (
    trimmed.includes(SUPABASE_PUBLIC_STORAGE_MARKER) &&
    /\.webp(\?.*)?$/i.test(trimmed)
  ) {
    return true;
  }

  return false;
}

export function resolveSupabaseStorageOrigin(): string | null {
  const raw = (
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    process.env.SUPABASE_URL ||
    ""
  ).trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    return parsed.origin;
  } catch {
    return null;
  }
}
