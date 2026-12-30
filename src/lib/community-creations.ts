import { isDatabaseConfigured, prisma } from "@/lib/prisma";

/**
 * Umbral mínimo estricto de resultados reales generados por usuarios para
 * renderizar la sección "Mira lo que hicieron otros" ("más de 3" => al menos 4).
 */
export const MIN_COMMUNITY_CREATIONS_TO_DISPLAY = 4;
export const MAX_COMMUNITY_CREATIONS_TO_DISPLAY = 10;

export interface CommunityCreationItem {
  id: string;
  imageUrl: string;
  alt: string;
  createdAt: string;
}

export interface RawCommunityCreationCandidate {
  id: string;
  imageUrl: string | null | undefined;
  createdAt?: Date | string | null;
}

/**
 * Valida que una URL sea una vista previa pública segura:
 * - Nunca expone bóveda maestra (`/masters/`, `master.jpg`, `hd_output`)
 * - Nunca expone Base64 (`data:`) ni URLs vacías
 */
export function isSafePublicCreationUrl(url?: string | null): url is string {
  if (typeof url !== "string") return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (!trimmed.startsWith("https://") && !trimmed.startsWith("/")) return false;
  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith("data:") ||
    lower.includes("/masters/") ||
    lower.includes("/master.") ||
    lower.includes("-hd.") ||
    lower.includes("hd_output")
  ) {
    return false;
  }
  return true;
}

/**
 * Filtra, deduplica por URL y aplica el umbral estricto (`> 3`, es decir `>= 4`).
 * Si hay 3 o menos resultados válidos, devuelve `[]` para ocultar la sección.
 */
export function sanitizeCommunityCreations(
  candidates: RawCommunityCreationCandidate[],
  options: {
    label: string;
    minRequired?: number;
    limit?: number;
  },
): CommunityCreationItem[] {
  const minRequired = Math.max(
    1,
    options.minRequired ?? MIN_COMMUNITY_CREATIONS_TO_DISPLAY,
  );
  const limit = Math.max(
    minRequired,
    Math.min(
      MAX_COMMUNITY_CREATIONS_TO_DISPLAY,
      options.limit ?? MAX_COMMUNITY_CREATIONS_TO_DISPLAY,
    ),
  );
  const cleanLabel = options.label.trim() || "Apolena";

  const seenUrls = new Set<string>();
  const valid: CommunityCreationItem[] = [];

  for (const row of candidates) {
    if (!isSafePublicCreationUrl(row.imageUrl)) continue;
    const url = row.imageUrl.trim();
    const dedupeKey = url.split("?")[0].toLowerCase();
    if (seenUrls.has(dedupeKey)) continue;
    seenUrls.add(dedupeKey);

    const createdIso =
      row.createdAt instanceof Date
        ? row.createdAt.toISOString()
        : typeof row.createdAt === "string" && row.createdAt
          ? row.createdAt
          : new Date().toISOString();

    valid.push({
      id: row.id,
      imageUrl: url,
      alt: `Creación real de cliente · ${cleanLabel}`,
      createdAt: createdIso,
    });

    if (valid.length >= limit) break;
  }

  if (valid.length < minRequired) {
    return [];
  }

  return valid;
}

/**
 * Obtiene resultados reales generados por usuarios en PostgreSQL para un diseño
 * específico (`templateId` en `generation_jobs`) o un producto directo (`productType`
 * en `order_items`, ej. `fotolienzo`).
 *
 * Retorna `[]` cuando existen 3 o menos resultados válidos.
 */
export async function getCommunityCreationsForTarget(params: {
  templateId?: string | null;
  productType?: string | null;
  label?: string;
  limit?: number;
  minRequired?: number;
}): Promise<CommunityCreationItem[]> {
  if (!isDatabaseConfigured()) return [];

  const templateId = (params.templateId || "").trim();
  const productType = (params.productType || "").trim();
  if (!templateId && !productType) return [];

  const label = params.label?.trim() || templateId || productType || "Apolena";
  const limit = Math.min(
    MAX_COMMUNITY_CREATIONS_TO_DISPLAY,
    Math.max(4, params.limit ?? MAX_COMMUNITY_CREATIONS_TO_DISPLAY),
  );
  const minRequired =
    params.minRequired ?? MIN_COMMUNITY_CREATIONS_TO_DISPLAY;

  try {
    if (templateId) {
      const jobs = await prisma.generationJob.findMany({
        where: {
          status: "completed",
          template_id: { equals: templateId, mode: "insensitive" },
          output_image_url: { not: null },
        },
        orderBy: { created_at: "desc" },
        take: Math.max(30, limit * 3),
        select: {
          id: true,
          output_image_url: true,
          created_at: true,
        },
      });

      return sanitizeCommunityCreations(
        jobs.map((job) => ({
          id: `job-${job.id}`,
          imageUrl: job.output_image_url,
          createdAt: job.created_at,
        })),
        { label, minRequired, limit },
      );
    }

    const orderItems = await prisma.orderItem.findMany({
      where: {
        product_type: productType,
        generated_art_url: { not: null },
        package: {
          order: {
            status: { not: "cancelled" },
          },
        },
      },
      orderBy: { created_at: "desc" },
      take: Math.max(30, limit * 3),
      select: {
        id: true,
        generated_art_url: true,
        created_at: true,
      },
    });

    return sanitizeCommunityCreations(
      orderItems.map((item) => ({
        id: `item-${item.id}`,
        imageUrl: item.generated_art_url,
        createdAt: item.created_at,
      })),
      { label, minRequired, limit },
    );
  } catch (err) {
    console.error("[community-creations] Error fetching creations:", err);
    return [];
  }
}
