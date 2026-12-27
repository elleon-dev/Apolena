import crypto from "crypto";
import sharp from "sharp";
import { isDatabaseConfigured, prisma } from "@/lib/prisma";
import { uploadBufferToStorage } from "@/lib/image-storage";
import {
  appendVariantImageToEnd,
  ensureAtLeastOneVariant,
  parseCharacterVariantUrls,
  removeVariantImageUrl,
  serializeCharacterVariantUrls,
} from "@/lib/character-variants";

const SETTING_KEY = "CHARACTER_SHOWCASE_GALLERY";
const MAX_SHOWCASE_PER_CHARACTER = 5;

async function buildCleanWebShowcaseCopy(
  sourceUrl: string,
  slug: string,
  itemKey: string,
): Promise<string> {
  const clean = sourceUrl.trim();
  if (!clean.startsWith("http://") && !clean.startsWith("https://")) {
    return clean;
  }

  try {
    const res = await fetch(clean, { cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const inputBuffer = Buffer.from(await res.arrayBuffer());
    const webpBuffer = await sharp(inputBuffer)
      .rotate()
      .resize({
        width: 800,
        height: 1000,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: 82 })
      .toBuffer();

    const hash = crypto
      .createHash("sha256")
      .update(`${slug}:${itemKey}:${clean}`)
      .digest("hex")
      .slice(0, 14);
    const safeSlug = slug.replace(/[^a-z0-9-]+/g, "-").slice(0, 32) || "style";
    return await uploadBufferToStorage(
      webpBuffer,
      "showcase",
      `${safeSlug}-${hash}.webp`,
      "image/webp",
    );
  } catch {
    // Si falla el fetch/redimensionado, solo permitir fallback si no es /masters/
    if (!clean.toLowerCase().includes("/masters/")) {
      return clean;
    }
    throw new Error(
      "No se pudo generar la copia web optimizada para la galería.",
    );
  }
}

export interface CharacterShowcaseEntry {
  id: string;
  orderCode: string;
  imageUrl: string;
  petName?: string | null;
  themeName?: string | null;
  addedAt: string;
}

export interface FlattenedShowcaseItem extends CharacterShowcaseEntry {
  characterSlug: string;
}

export type CharacterShowcaseMap = Record<string, CharacterShowcaseEntry[]>;

let memShowcaseCache: { data: CharacterShowcaseMap; expiresAt: number } | null =
  null;

export function invalidateCharacterShowcaseCache() {
  memShowcaseCache = null;
}

function isSafeWebShowcaseUrl(url: string): boolean {
  const clean = url.trim();
  if (!clean) return false;
  const lower = clean.toLowerCase();
  if (lower.startsWith("data:") || lower.includes("/masters/")) return false;
  return (
    clean.startsWith("https://") ||
    clean.startsWith("http://") ||
    clean.startsWith("/")
  );
}

function normalizeMap(raw: unknown): CharacterShowcaseMap {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const result: CharacterShowcaseMap = {};
  for (const [slug, list] of Object.entries(raw as Record<string, unknown>)) {
    const cleanSlug = slug.trim().toLowerCase();
    if (!cleanSlug || !Array.isArray(list)) continue;
    const valid = list
      .filter((entry): entry is CharacterShowcaseEntry => {
        if (!entry || typeof entry !== "object") return false;
        const e = entry as Record<string, unknown>;
        return (
          typeof e.id === "string" &&
          typeof e.imageUrl === "string" &&
          isSafeWebShowcaseUrl(e.imageUrl)
        );
      })
      .slice(0, MAX_SHOWCASE_PER_CHARACTER)
      .map((e) => ({
        id: e.id.trim(),
        orderCode: String(e.orderCode || ""),
        imageUrl: e.imageUrl.trim(),
        petName:
          typeof e.petName === "string" && e.petName.trim()
            ? e.petName.trim()
            : null,
        themeName:
          typeof e.themeName === "string" && e.themeName.trim()
            ? e.themeName.trim()
            : null,
        addedAt: String(e.addedAt || new Date().toISOString()),
      }));
    if (valid.length > 0) {
      result[cleanSlug] = valid;
    }
  }
  return result;
}

export async function getCharacterShowcaseMap(): Promise<CharacterShowcaseMap> {
  const now = Date.now();
  if (memShowcaseCache && memShowcaseCache.expiresAt > now) {
    return memShowcaseCache.data;
  }

  if (!isDatabaseConfigured()) return {};

  try {
    const row = await prisma.platformSetting.findUnique({
      where: { key: SETTING_KEY },
      select: { value: true },
    });
    const normalized = normalizeMap(row?.value);
    memShowcaseCache = { data: normalized, expiresAt: now + 30_000 };
    return normalized;
  } catch {
    return {};
  }
}

export async function getFlattenedShowcaseGallery(
  limit = 16,
): Promise<FlattenedShowcaseItem[]> {
  const map = await getCharacterShowcaseMap();
  const seenUrls = new Set<string>();
  const flat: FlattenedShowcaseItem[] = [];

  for (const [slug, entries] of Object.entries(map)) {
    for (const entry of entries) {
      if (!entry.imageUrl || seenUrls.has(entry.imageUrl)) continue;
      seenUrls.add(entry.imageUrl);
      flat.push({ ...entry, characterSlug: slug });
    }
  }

  flat.sort(
    (a, b) => new Date(b.addedAt).getTime() - new Date(a.addedAt).getTime(),
  );
  return flat.slice(0, Math.max(1, limit));
}

export async function toggleCharacterShowcaseItem(params: {
  characterSlug: string;
  itemKey: string;
  orderCode: string;
  imageUrl: string;
  petName?: string | null;
  themeName?: string | null;
  updatedBy?: string | null;
}): Promise<{
  isFeatured: boolean;
  entries: CharacterShowcaseEntry[];
  map: CharacterShowcaseMap;
  syncedVariantUrls: string[] | null;
  variantsLimitReached: boolean;
}> {
  const cleanSlug = params.characterSlug.trim().toLowerCase();
  const cleanKey = params.itemKey.trim();
  const cleanUrl = params.imageUrl.trim();

  if (!cleanSlug || !cleanKey) {
    throw new Error("Falta el identificador del personaje o del ítem.");
  }

  const currentMap = await getCharacterShowcaseMap();
  const currentList = currentMap[cleanSlug] || [];
  const existsIdx = currentList.findIndex(
    (e) => e.id === cleanKey || e.imageUrl === cleanUrl,
  );

  let nextList: CharacterShowcaseEntry[];
  let isFeatured: boolean;
  let toggledImageUrl: string | null = null;

  if (existsIdx >= 0) {
    toggledImageUrl = currentList[existsIdx]?.imageUrl || cleanUrl;
    nextList = currentList.filter((_, idx) => idx !== existsIdx);
    isFeatured = false;
  } else {
    if (!cleanUrl || cleanUrl.toLowerCase().startsWith("data:")) {
      throw new Error("La imagen seleccionada no es válida para la galería.");
    }
    const cleanWebUrl = await buildCleanWebShowcaseCopy(
      cleanUrl,
      cleanSlug,
      cleanKey,
    );
    toggledImageUrl = cleanWebUrl;
    const newEntry: CharacterShowcaseEntry = {
      id: cleanKey,
      orderCode: params.orderCode.trim(),
      imageUrl: cleanWebUrl,
      petName: params.petName?.trim() || null,
      themeName: params.themeName?.trim() || null,
      addedAt: new Date().toISOString(),
    };
    nextList = [newEntry, ...currentList].slice(0, MAX_SHOWCASE_PER_CHARACTER);
    isFeatured = true;
  }

  const nextMap: CharacterShowcaseMap = { ...currentMap };
  if (nextList.length > 0) {
    nextMap[cleanSlug] = nextList;
  } else {
    delete nextMap[cleanSlug];
  }

  if (isDatabaseConfigured()) {
    await prisma.platformSetting.upsert({
      where: { key: SETTING_KEY },
      update: {
        value: nextMap as any,
        updated_by: params.updatedBy || null,
      },
      create: {
        key: SETTING_KEY,
        value: nextMap as any,
        description:
          "Galería curada de retratos reales comprados por personaje para el hover de la tienda (máx. 5 por estilo)",
        updated_by: params.updatedBy || null,
      },
    });

    // Sincronizar también en las variantes del personaje (character_templates y products.customization_config)
    // adjuntando siempre la foto como ÚLTIMA variante en orden ascendente (sin alterar #1 Principal).
    let syncedVariantUrls: string[] | null = null;
    let variantsLimitReached = false;

    if (toggledImageUrl) {
      try {
        const tpl = await prisma.characterTemplate.findFirst({
          where: { slug: { equals: cleanSlug, mode: "insensitive" } },
          select: {
            id: true,
            slug: true,
            character_image_url: true,
            lifestyle_preview_url: true,
          },
        });
        if (tpl) {
          const currentVariants = parseCharacterVariantUrls(
            tpl.lifestyle_preview_url,
          );
          let nextVariants = currentVariants;
          if (isFeatured) {
            const appended = appendVariantImageToEnd(
              currentVariants,
              toggledImageUrl,
              tpl.character_image_url,
            );
            nextVariants = appended.urls;
            variantsLimitReached = appended.limitReached;
          } else {
            nextVariants = ensureAtLeastOneVariant(
              removeVariantImageUrl(currentVariants, toggledImageUrl),
              tpl.character_image_url,
            );
          }
          syncedVariantUrls = nextVariants;

          if (
            nextVariants.length !== currentVariants.length ||
            nextVariants.some((u, i) => u !== currentVariants[i])
          ) {
            await prisma.characterTemplate.update({
              where: { id: tpl.id },
              data: {
                lifestyle_preview_url:
                  serializeCharacterVariantUrls(nextVariants),
              },
            });
          }
        }

        // Sincronizar también en products.customization_config.characters (cuadros-personalizados y cuadros-duo)
        const targetProducts = await prisma.product.findMany({
          where: {
            slug: {
              in: [
                "cuadros-personalizados",
                "personalized-wall-art",
                "cuadros-duo",
              ],
            },
          },
          select: { id: true, slug: true, customization_config: true },
        });

        for (const prod of targetProducts) {
          const cfg =
            prod.customization_config &&
            typeof prod.customization_config === "object"
              ? (prod.customization_config as Record<string, any>)
              : null;
          if (!cfg || !Array.isArray(cfg.characters)) continue;

          let productChanged = false;
          const nextChars = cfg.characters.map((ch: any) => {
            const chId = String(ch?.id || "")
              .trim()
              .toLowerCase();
            if (chId !== cleanSlug) return ch;

            const currentVars = parseCharacterVariantUrls(
              ch.lifestylePreviewUrl,
              ch.variantPreviewUrls,
            );
            let nextVars = currentVars;
            if (syncedVariantUrls && prod.slug !== "cuadros-duo") {
              nextVars = syncedVariantUrls;
            } else if (isFeatured) {
              const appended = appendVariantImageToEnd(
                currentVars,
                toggledImageUrl,
                ch.characterImageUrl,
              );
              nextVars = appended.urls;
              if (appended.limitReached) {
                variantsLimitReached = true;
              }
            } else {
              nextVars = ensureAtLeastOneVariant(
                removeVariantImageUrl(currentVars, toggledImageUrl),
                ch.characterImageUrl,
              );
            }

            if (!syncedVariantUrls) {
              syncedVariantUrls = nextVars;
            }

            const sameList =
              nextVars.length === currentVars.length &&
              nextVars.every((u, i) => u === currentVars[i]);
            if (!sameList) {
              productChanged = true;
              return {
                ...ch,
                lifestylePreviewUrl: nextVars[0] || "",
                variantPreviewUrls: nextVars,
              };
            }
            return ch;
          });

          if (productChanged) {
            await prisma.product.update({
              where: { id: prod.id },
              data: {
                customization_config: {
                  ...cfg,
                  characters: nextChars,
                } as any,
              },
            });
          }
        }
      } catch (syncErr) {
        console.warn("Showcase->variants sync warning:", syncErr);
      }
    }

    invalidateCharacterShowcaseCache();
    memShowcaseCache = { data: nextMap, expiresAt: Date.now() + 30_000 };

    return {
      isFeatured,
      entries: nextList,
      map: nextMap,
      syncedVariantUrls,
      variantsLimitReached,
    };
  }

  invalidateCharacterShowcaseCache();
  memShowcaseCache = { data: nextMap, expiresAt: Date.now() + 30_000 };

  return {
    isFeatured,
    entries: nextList,
    map: nextMap,
    syncedVariantUrls: null,
    variantsLimitReached: false,
  };
}
