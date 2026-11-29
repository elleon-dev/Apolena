import { prisma, isDatabaseConfigured } from "@/lib/prisma";

export interface CharacterEngagementEntry {
  likes: number;
  shares: number;
}

export type CharacterEngagementMap = Record<string, CharacterEngagementEntry>;

const SETTING_KEY = "CHARACTER_ENGAGEMENT";
const ORDER_SETTING_KEY = "CHARACTER_ORDER_CONFIG";
const CACHE_TTL_MS = 30 * 1000;

let memoryFallback: CharacterEngagementMap = {};
let cacheEntry: { data: CharacterEngagementMap; expiresAt: number } | null =
  null;
let memoryPinnedFallback: string[] = [];
let pinnedCacheEntry: { data: string[]; expiresAt: number } | null = null;

export function normalizeCharacterSlug(raw: string): string {
  return String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, "")
    .slice(0, 80);
}

export function formatCompactCount(count: number): string {
  const n = Math.max(0, Math.floor(Number(count) || 0));
  if (n >= 1_000_000) {
    const val = (n / 1_000_000).toFixed(1).replace(/\.0$/, "");
    return `${val}M`;
  }
  if (n >= 1_000) {
    const val = (n / 1_000).toFixed(1).replace(/\.0$/, "");
    return `${val}K`;
  }
  return String(n);
}

function sanitizeStatsMap(raw: unknown): CharacterEngagementMap {
  if (!raw || typeof raw !== "object") return {};
  const result: CharacterEngagementMap = {};
  for (const [key, val] of Object.entries(raw as Record<string, any>)) {
    const cleanKey = normalizeCharacterSlug(key);
    if (!cleanKey || !val || typeof val !== "object") continue;
    result[cleanKey] = {
      likes: Math.max(0, Math.floor(Number(val.likes) || 0)),
      shares: Math.max(0, Math.floor(Number(val.shares) || 0)),
    };
  }
  return result;
}

export async function getCharacterEngagementStats(): Promise<CharacterEngagementMap> {
  const now = Date.now();
  if (cacheEntry && cacheEntry.expiresAt > now) {
    return cacheEntry.data;
  }

  if (!isDatabaseConfigured()) {
    return memoryFallback;
  }

  try {
    const row = await prisma.platformSetting.findUnique({
      where: { key: SETTING_KEY },
    });
    const stats = sanitizeStatsMap((row?.value as any)?.stats);
    memoryFallback = stats;
    cacheEntry = { data: stats, expiresAt: now + CACHE_TTL_MS };
    return stats;
  } catch (err) {
    console.warn("[character-engagement] getCharacterEngagementStats error:", err);
    return memoryFallback;
  }
}

export async function recordCharacterEngagement(
  rawSlug: string,
  action: "like" | "unlike" | "share",
): Promise<CharacterEngagementEntry> {
  const slug = normalizeCharacterSlug(rawSlug);
  if (!slug) {
    return { likes: 0, shares: 0 };
  }

  // Leer estado fresco desde BD para evitar sobrescribir incrementos concurrentes
  cacheEntry = null;
  const currentMap = { ...(await getCharacterEngagementStats()) };
  const prev = currentMap[slug] || { likes: 0, shares: 0 };

  const next: CharacterEngagementEntry = {
    likes:
      action === "like"
        ? prev.likes + 1
        : action === "unlike"
          ? Math.max(0, prev.likes - 1)
          : prev.likes,
    shares: action === "share" ? prev.shares + 1 : prev.shares,
  };

  currentMap[slug] = next;
  memoryFallback = currentMap;
  cacheEntry = { data: currentMap, expiresAt: Date.now() + CACHE_TTL_MS };

  if (isDatabaseConfigured()) {
    try {
      await prisma.platformSetting.upsert({
        where: { key: SETTING_KEY },
        update: { value: { stats: currentMap } as any },
        create: {
          key: SETTING_KEY,
          value: { stats: currentMap } as any,
          category: "engagement",
          description: "Contadores de likes y compartidos por personaje",
        },
      });
    } catch (err) {
      console.warn("[character-engagement] save error:", err);
    }
  }

  return next;
}

export async function getCharacterManualOrder(): Promise<string[]> {
  const now = Date.now();
  if (pinnedCacheEntry && pinnedCacheEntry.expiresAt > now) {
    return pinnedCacheEntry.data;
  }

  if (!isDatabaseConfigured()) {
    return memoryPinnedFallback;
  }

  try {
    const row = await prisma.platformSetting.findUnique({
      where: { key: ORDER_SETTING_KEY },
    });
    const rawList = (row?.value as any)?.pinnedSlugs;
    const pinned = Array.isArray(rawList)
      ? Array.from(
          new Set(
            rawList
              .map((s: unknown) => normalizeCharacterSlug(String(s || "")))
              .filter(Boolean),
          ),
        )
      : [];
    memoryPinnedFallback = pinned;
    pinnedCacheEntry = { data: pinned, expiresAt: now + CACHE_TTL_MS };
    return pinned;
  } catch (err) {
    console.warn("[character-engagement] getCharacterManualOrder error:", err);
    return memoryPinnedFallback;
  }
}

export async function saveCharacterManualOrder(
  rawSlugs: string[],
): Promise<string[]> {
  const pinned = Array.from(
    new Set(
      rawSlugs
        .map((s) => normalizeCharacterSlug(String(s || "")))
        .filter(Boolean),
    ),
  );

  memoryPinnedFallback = pinned;
  pinnedCacheEntry = { data: pinned, expiresAt: Date.now() + CACHE_TTL_MS };

  if (isDatabaseConfigured()) {
    try {
      await prisma.platformSetting.upsert({
        where: { key: ORDER_SETTING_KEY },
        update: { value: { pinnedSlugs: pinned } as any },
        create: {
          key: ORDER_SETTING_KEY,
          value: { pinnedSlugs: pinned } as any,
          category: "catalog",
          description:
            "Orden manual prioritario (Drag & Drop) de personajes IA",
        },
      });
    } catch (err) {
      console.warn("[character-engagement] saveCharacterManualOrder error:", err);
    }
  }

  return pinned;
}

/**
 * Ordenamiento oficial de 3 niveles para personajes IA:
 * 1) Orden manual fijado por el administrador (Drag & Drop)
 * 2) Cantidad de likes en orden descendente (más populares primero)
 * 3) Fecha de creación en orden descendente (recién agregados primero)
 */
export function sortCharactersByPriority<
  T extends { id: string; createdAt?: Date | string | null },
>(
  characters: T[],
  engagementMap: CharacterEngagementMap,
  pinnedSlugs: string[],
): T[] {
  const pinIndex = new Map<string, number>();
  pinnedSlugs.forEach((slug, idx) => {
    const clean = normalizeCharacterSlug(slug);
    if (clean && !pinIndex.has(clean)) {
      pinIndex.set(clean, idx);
    }
  });

  const toTimestamp = (val?: Date | string | null): number => {
    if (!val) return 0;
    const ms = val instanceof Date ? val.getTime() : new Date(val).getTime();
    return Number.isNaN(ms) ? 0 : ms;
  };

  return [...characters].sort((a, b) => {
    const slugA = normalizeCharacterSlug(a.id);
    const slugB = normalizeCharacterSlug(b.id);

    // 1. Prioridad: Orden manual fijado por el administrador
    const pinA = pinIndex.has(slugA) ? (pinIndex.get(slugA) as number) : -1;
    const pinB = pinIndex.has(slugB) ? (pinIndex.get(slugB) as number) : -1;
    if (pinA !== -1 && pinB !== -1) return pinA - pinB;
    if (pinA !== -1) return -1;
    if (pinB !== -1) return 1;

    // 2. Prioridad: Cantidad de Likes (DESC)
    const likesA = engagementMap[slugA]?.likes || 0;
    const likesB = engagementMap[slugB]?.likes || 0;
    if (likesB !== likesA) return likesB - likesA;

    // 3. Prioridad: Recién agregados (DESC)
    const timeA = toTimestamp(a.createdAt);
    const timeB = toTimestamp(b.createdAt);
    if (timeB !== timeA) return timeB - timeA;

    return 0;
  });
}
