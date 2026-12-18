"use client";

import { useCallback, useEffect, useState } from "react";
import type { CharacterEngagementMap } from "@/lib/character-engagement";

const LIKED_STORAGE_KEY = "apolena_liked_characters";

let sharedStatsCache: CharacterEngagementMap | null = null;
let sharedFetchPromise: Promise<CharacterEngagementMap> | null = null;
const statsListeners = new Set<(stats: CharacterEngagementMap) => void>();

function broadcastStats(next: CharacterEngagementMap) {
  sharedStatsCache = next;
  statsListeners.forEach((fn) => fn(next));
}

function readLikedSetFromStorage(): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = localStorage.getItem(LIKED_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return new Set(parsed.map((x) => String(x).toLowerCase()));
    }
  } catch {}
  return new Set();
}

function saveLikedSetToStorage(set: Set<string>) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(LIKED_STORAGE_KEY, JSON.stringify(Array.from(set)));
  } catch {}
}

async function fetchStatsOnce(): Promise<CharacterEngagementMap> {
  if (sharedStatsCache) return sharedStatsCache;
  if (!sharedFetchPromise) {
    sharedFetchPromise = fetch("/api/characters/engagement", {
      cache: "no-store",
    })
      .then((res) => (res.ok ? res.json() : { stats: {} }))
      .then((data) => {
        const stats = (data?.stats || {}) as CharacterEngagementMap;
        broadcastStats(stats);
        return stats;
      })
      .catch(() => ({}))
      .finally(() => {
        sharedFetchPromise = null;
      });
  }
  return sharedFetchPromise;
}

export function useCharacterEngagement(options?: {
  initialStats?: CharacterEngagementMap;
  skipFetch?: boolean;
}) {
  const [stats, setStats] = useState<CharacterEngagementMap>(
    () => sharedStatsCache || options?.initialStats || {},
  );
  const [likedSlugs, setLikedSlugs] = useState<Set<string>>(() => new Set());
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);
  const skipFetch = Boolean(options?.skipFetch);

  useEffect(() => {
    if (options?.initialStats && !sharedStatsCache) {
      sharedStatsCache = options.initialStats;
    }
    setLikedSlugs(readLikedSetFromStorage());
    statsListeners.add(setStats);
    if (!skipFetch) {
      void fetchStatsOnce();
    }
    return () => {
      statsListeners.delete(setStats);
    };
  }, [skipFetch, options?.initialStats]);

  const getCounts = useCallback(
    (slug: string) => {
      const key = String(slug || "").toLowerCase();
      return stats[key] || { likes: 0, shares: 0 };
    },
    [stats],
  );

  const isLiked = useCallback(
    (slug: string) => likedSlugs.has(String(slug || "").toLowerCase()),
    [likedSlugs],
  );

  const toggleLike = useCallback(
    async (slug: string) => {
      const key = String(slug || "").toLowerCase();
      if (!key) return;

      const currentlyLiked = likedSlugs.has(key);
      const nextLiked = new Set(likedSlugs);
      if (currentlyLiked) {
        nextLiked.delete(key);
      } else {
        nextLiked.add(key);
      }
      setLikedSlugs(nextLiked);
      saveLikedSetToStorage(nextLiked);

      const prev = (sharedStatsCache || stats)[key] || { likes: 0, shares: 0 };
      const optimistic: CharacterEngagementMap = {
        ...(sharedStatsCache || stats),
        [key]: {
          likes: currentlyLiked ? Math.max(0, prev.likes - 1) : prev.likes + 1,
          shares: prev.shares,
        },
      };
      broadcastStats(optimistic);

      try {
        const res = await fetch("/api/characters/engagement", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            slug: key,
            action: currentlyLiked ? "unlike" : "like",
          }),
        });
        if (res.ok) {
          const data = await res.json();
          if (typeof data.likes === "number") {
            broadcastStats({
              ...(sharedStatsCache || optimistic),
              [key]: {
                likes: data.likes,
                shares:
                  typeof data.shares === "number" ? data.shares : prev.shares,
              },
            });
          }
        }
      } catch {}
    },
    [likedSlugs, stats],
  );

  const shareCharacter = useCallback(
    async (character: { id: string; name: string }) => {
      const key = String(character.id || "").toLowerCase();
      if (!key || typeof window === "undefined") return;

      const shareUrl = `${window.location.origin}/products/cuadros-personalizados?character=${encodeURIComponent(character.id)}`;
      const shareTitle = `${character.name} · Retrato Personalizado Apolena`;
      const shareText = `Mira el estilo "${character.name}" para convertir a tu mascota en obra de arte en Apolena.`;

      let didShare = false;
      if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
        try {
          await navigator.share({
            title: shareTitle,
            text: shareText,
            url: shareUrl,
          });
          didShare = true;
        } catch (err: any) {
          // Si el usuario cancela el diálogo nativo, no contar share
          if (err?.name === "AbortError") {
            return;
          }
        }
      }

      if (!didShare) {
        try {
          await navigator.clipboard.writeText(shareUrl);
          didShare = true;
          setCopiedSlug(key);
          setTimeout(() => {
            setCopiedSlug((curr) => (curr === key ? null : curr));
          }, 1800);
        } catch {
          return;
        }
      }

      const prev = (sharedStatsCache || stats)[key] || { likes: 0, shares: 0 };
      const optimistic: CharacterEngagementMap = {
        ...(sharedStatsCache || stats),
        [key]: {
          likes: prev.likes,
          shares: prev.shares + 1,
        },
      };
      broadcastStats(optimistic);

      try {
        const res = await fetch("/api/characters/engagement", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ slug: key, action: "share" }),
        });
        if (res.ok) {
          const data = await res.json();
          if (typeof data.shares === "number") {
            broadcastStats({
              ...(sharedStatsCache || optimistic),
              [key]: {
                likes: typeof data.likes === "number" ? data.likes : prev.likes,
                shares: data.shares,
              },
            });
          }
        }
      } catch {}
    },
    [stats],
  );

  return {
    getCounts,
    isLiked,
    copiedSlug,
    toggleLike,
    shareCharacter,
  };
}
