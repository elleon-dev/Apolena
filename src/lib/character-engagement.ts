import { prisma, isDatabaseConfigured } from "@/lib/prisma";

export interface CharacterEngagementEntry {
  likes: number;
  shares: number;
}

export type CharacterEngagementMap = Record<string, CharacterEngagementEntry>;

const SETTING_KEY = "CHARACTER_ENGAGEMENT";
const CACHE_TTL_MS = 30 * 1000;

let memoryFallback: CharacterEngagementMap = {};
let cacheEntry: { data: CharacterEngagementMap; expiresAt: number } | null =
  null;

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
