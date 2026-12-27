/**
 * Utilidad compartida para almacenar, ordenar y leer múltiples "Mejores Variantes del Personaje"
 * (límite de hasta 10 imágenes) de forma retrocompatible sobre `character_templates.lifestyle_preview_url`.
 *
 * Convención de orden:
 * - Índice `0` (#1) es la imagen **Principal** (se muestra primero en el carrusel de la Home page).
 * - Índices `1..N` (#2..#10) se muestran en orden ascendente al hacer hover o tocar la tarjeta.
 *
 * Formato en BD:
 * - 0 imágenes  -> `null`
 * - 1 imagen    -> `"https://..."` (retrocompatible 100% con el formato previo)
 * - 2..10 imgs  -> `'["https://...","https://..."]'` (preserva orden ascendente exacto)
 */

export const MAX_CHARACTER_VARIANTS = 10;

export function parseCharacterVariantUrls(
  rawLifestyleUrl?: string | null,
  explicitVariants?: string[] | null,
): string[] {
  const out: string[] = [];
  const seen = new Set<string>();

  const pushUnique = (value: unknown) => {
    if (typeof value !== "string") return;
    const clean = value.trim();
    if (!clean || seen.has(clean)) return;
    if (out.length >= MAX_CHARACTER_VARIANTS) return;
    seen.add(clean);
    out.push(clean);
  };

  if (Array.isArray(explicitVariants)) {
    for (const url of explicitVariants) {
      pushUnique(url);
    }
  }

  const raw = (rawLifestyleUrl || "").trim();
  if (raw) {
    if (raw.startsWith("[")) {
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          for (const item of parsed) {
            pushUnique(item);
          }
        }
      } catch {
        // Si no es JSON válido, ignorar silenciosamente
      }
    } else {
      pushUnique(raw);
    }
  }

  return out;
}

export function serializeCharacterVariantUrls(
  urls?: string[] | null,
  fallbackSingleUrl?: string | null,
): string | null {
  const clean = parseCharacterVariantUrls(fallbackSingleUrl, urls);
  if (clean.length === 0) return null;
  if (clean.length === 1) return clean[0];
  return JSON.stringify(clean.slice(0, MAX_CHARACTER_VARIANTS));
}

/**
 * Reordena la lista de variantes moviendo el elemento de `fromIndex` a `toIndex`.
 * La posición `0` siempre representa la imagen Principal.
 */
export function reorderCharacterVariants(
  urls: string[],
  fromIndex: number,
  toIndex: number,
): string[] {
  const clean = parseCharacterVariantUrls(null, urls);
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= clean.length ||
    toIndex >= clean.length ||
    fromIndex === toIndex
  ) {
    return clean;
  }
  const next = [...clean];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

/**
 * Promueve la variante en `index` a la posición `0` (imagen Principal).
 */
export function promoteVariantToPrimary(
  urls: string[],
  index: number,
): string[] {
  return reorderCharacterVariants(urls, index, 0);
}

/**
 * Sincroniza la imagen de referencia / personaje subida por defecto dentro de la lista
 * de variantes del personaje:
 * - Si no había variantes, pasa automáticamente a ser #1 (Principal).
 * - Si la imagen de referencia anterior ya estaba en variantes, la reemplaza en su misma posición.
 * - Si había otras variantes y hay espacio (< MAX_CHARACTER_VARIANTS), la agrega al final sin alterar la Principal actual.
 */
export function syncDefaultCharacterImageIntoVariants(
  currentVariants: string[],
  newCharacterImageUrl: string,
  previousCharacterImageUrl?: string | null,
): string[] {
  const nextUrl = (newCharacterImageUrl || "").trim();
  const cleanCurrent = parseCharacterVariantUrls(null, currentVariants);
  if (!nextUrl) return cleanCurrent;
  if (cleanCurrent.includes(nextUrl)) return cleanCurrent;

  if (cleanCurrent.length === 0) {
    return [nextUrl];
  }

  const prevUrl = (previousCharacterImageUrl || "").trim();
  if (prevUrl) {
    const prevIdx = cleanCurrent.indexOf(prevUrl);
    if (prevIdx !== -1) {
      const next = [...cleanCurrent];
      next[prevIdx] = nextUrl;
      return next;
    }
  }

  if (cleanCurrent.length < MAX_CHARACTER_VARIANTS) {
    return [...cleanCurrent, nextUrl];
  }

  return cleanCurrent;
}

export interface HomeCarouselVariantGallery {
  /** Primera imagen visible en la tarjeta del carrusel Home (#1 Principal). */
  primaryImage: string;
  /** Variantes restantes (#2..#N) en orden ascendente para hover y tap. */
  extraVariantImages: string[];
  /** Lista completa de variantes en orden ascendente (#1..#N). */
  allVariantImages: string[];
  /** Indica si el personaje cuenta con variantes propias guardadas. */
  hasVariants: boolean;
}

/**
 * Resuelve las imágenes a mostrar en el carrusel de la Home page:
 * - Si el personaje tiene variantes, muestra EXCLUSIVAMENTE sus variantes en orden ascendente
 *   (`variants[0]` como imagen principal y `variants.slice(1)` al hacer hover/tap).
 * - Solo si aún no tiene variantes registradas usa la imagen de referencia como respaldo seguro.
 */
export function resolveHomeCarouselVariantGallery(input: {
  lifestylePreviewUrl?: string | null;
  variantPreviewUrls?: string[] | null;
  fusionSampleUrl?: string | null;
  characterImageUrl?: string | null;
}): HomeCarouselVariantGallery {
  const allVariantImages = parseCharacterVariantUrls(
    input.lifestylePreviewUrl,
    input.variantPreviewUrls,
  );

  if (allVariantImages.length > 0) {
    return {
      primaryImage: allVariantImages[0],
      extraVariantImages: allVariantImages.slice(1),
      allVariantImages,
      hasVariants: true,
    };
  }

  const fallbackImage = (
    input.fusionSampleUrl ||
    input.characterImageUrl ||
    ""
  ).trim();

  return {
    primaryImage: fallbackImage,
    extraVariantImages: [],
    allVariantImages: [],
    hasVariants: false,
  };
}

/**
 * Devuelve la imagen principal visible en tienda (#1 Principal de Variantes).
 * `characterImageUrl` queda reservada como guía visual para el motor IA y solo se usa
 * como respaldo técnico si un personaje todavía no tiene ninguna variante registrada.
 */
export function getCharacterPrimaryVariantUrl(input: {
  lifestylePreviewUrl?: string | null;
  variantPreviewUrls?: string[] | null;
  fusionSampleUrl?: string | null;
  characterImageUrl?: string | null;
}): string {
  return resolveHomeCarouselVariantGallery(input).primaryImage;
}

/**
 * Adjunta una imagen (p. ej. retrato generado de una orden desde "Mostrar en galería")
 * al FINAL de las variantes del personaje (última posición en orden ascendente),
 * preservando la imagen Principal (#1) y respetando el límite máximo de variantes.
 */
export function appendVariantImageToEnd(
  currentVariants: string[],
  imageUrl: string,
  fallbackCharacterImageUrl?: string | null,
): { urls: string[]; added: boolean; limitReached: boolean } {
  const base = parseCharacterVariantUrls(null, currentVariants);
  const cleanFallback = (fallbackCharacterImageUrl || "").trim();
  if (base.length === 0 && cleanFallback) {
    base.push(cleanFallback);
  }

  const cleanUrl = (imageUrl || "").trim();
  if (!cleanUrl) {
    return { urls: base, added: false, limitReached: false };
  }
  if (base.includes(cleanUrl)) {
    return { urls: base, added: false, limitReached: false };
  }
  if (base.length >= MAX_CHARACTER_VARIANTS) {
    return { urls: base, added: false, limitReached: true };
  }

  return {
    urls: [...base, cleanUrl],
    added: true,
    limitReached: false,
  };
}

export function removeVariantImageUrl(
  currentVariants: string[],
  imageUrl: string,
): string[] {
  const cleanUrl = (imageUrl || "").trim();
  const base = parseCharacterVariantUrls(null, currentVariants);
  if (!cleanUrl) return base;
  return base.filter((u) => u !== cleanUrl);
}

/**
 * Garantiza que un personaje siempre tenga al menos 1 imagen en variantes
 * (siempre que exista una imagen de referencia de respaldo) para evitar tarjetas
 * vacías en Home, Catálogo y Estudios.
 */
export function ensureAtLeastOneVariant(
  variants: string[],
  fallbackCharacterImageUrl?: string | null,
): string[] {
  const clean = parseCharacterVariantUrls(null, variants);
  if (clean.length > 0) return clean;
  const fallback = (fallbackCharacterImageUrl || "").trim();
  return fallback ? [fallback] : [];
}
