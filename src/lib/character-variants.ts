/**
 * Utilidad compartida para almacenar y leer múltiples "Mejores Variantes del Personaje"
 * (límite de hasta 10 imágenes) de forma retrocompatible sobre `character_templates.lifestyle_preview_url`.
 *
 * Formato en BD:
 * - 0 imágenes  -> `null`
 * - 1 imagen    -> `"https://..."` (retrocompatible 100% con el formato previo)
 * - 2..10 imgs  -> `'["https://...","https://..."]'`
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
