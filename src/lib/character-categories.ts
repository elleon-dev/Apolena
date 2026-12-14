export const CHARACTER_CATEGORIES = [
  "Navidad",
  "Culturas",
  "Personajes",
  "Realeza",
  "Profesiones",
  "Tendencias",
] as const;

export type DefaultCharacterCategory = (typeof CHARACTER_CATEGORIES)[number];
export type CharacterCategory = string;

export const CHARACTER_FILTER_TABS = [
  "Todos",
  "Tendencias",
  "Navidad",
  "Culturas",
  "Personajes",
  "Realeza",
  "Profesiones",
] as const;

export type CharacterFilterTab = string;

const OFFICIAL_LOWER_MAP = new Map<string, string>(
  CHARACTER_CATEGORIES.map((c) => [c.toLowerCase(), c]),
);

/**
 * Limpia y normaliza el nombre de una categoría (sin espacios extra, máx 40 chars).
 */
export function normalizeCategoryName(raw?: string | null): string {
  if (!raw || typeof raw !== "string") return "";
  return raw.trim().replace(/\s+/g, " ").slice(0, 40);
}

/**
 * Construye la lista ordenada y deduplicada de categorías activas del catálogo
 * a partir de `customization_config.categories` (dinámicas en BD) y los personajes actuales.
 */
export function resolveCatalogCategories(
  configuredCategories?: string[] | null,
  characters?: Array<{ category?: string | null }> | null,
): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  const pushUnique = (raw?: string | null) => {
    const clean = normalizeCategoryName(raw);
    if (!clean || clean.toLowerCase() === "todos") return;
    const key = clean.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    result.push(clean);
  };

  if (Array.isArray(configuredCategories) && configuredCategories.length > 0) {
    for (const c of configuredCategories) {
      pushUnique(c);
    }
  } else {
    for (const c of CHARACTER_CATEGORIES) {
      pushUnique(c);
    }
  }

  // Asegurar que ninguna categoría ya asignada a un personaje quede huérfana
  if (Array.isArray(characters)) {
    for (const ch of characters) {
      if (ch?.category) {
        pushUnique(ch.category);
      }
    }
  }

  return result.length > 0 ? result : [...CHARACTER_CATEGORIES];
}

/**
 * Construye las pestañas de filtro para el Estudio IA ("Todos" + "Tendencias" + categorías dinámicas en orden).
 */
export function buildCharacterFilterTabs(categories: string[]): string[] {
  const seen = new Set<string>(["todos", "tendencias"]);
  const tabs: string[] = ["Todos", "Tendencias"];

  for (const raw of categories) {
    const clean = normalizeCategoryName(raw);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    tabs.push(clean);
  }

  return tabs;
}

/**
 * Normaliza o infiere una categoría limpia para cualquier personaje
 * a partir de su categoría guardada (incluyendo categorías dinámicas creadas en /dashboard),
 * slug, nombre o universo editorial.
 */
export function inferCharacterCategory(input: {
  category?: string | null;
  slug?: string | null;
  name?: string | null;
  universe?: string | null;
}): CharacterCategory {
  const cleanSaved = normalizeCategoryName(input.category);
  if (cleanSaved && cleanSaved.toLowerCase() !== "todos") {
    const officialMatch = OFFICIAL_LOWER_MAP.get(cleanSaved.toLowerCase());
    return officialMatch || cleanSaved;
  }

  const text = `${input.slug || ""} ${input.name || ""} ${input.universe || ""}`
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

  if (
    /navidad|papa noel|santa|elfo|grinch|festividad|ano nuevo/.test(text)
  ) {
    return "Navidad";
  }

  if (
    /inca|andino|andina|machu picchu|cusco|faraon|egip|romano|romana|roma|antigua|antiguedad|cultura/.test(
      text,
    )
  ) {
    return "Culturas";
  }

  if (/chef|policia|profesion|culinari|bombero|doctor|piloto/.test(text)) {
    return "Profesiones";
  }

  if (
    /jedi|krueger|terror|galact|7 reinos|reinos|del norte|detective|misterio|pirata|jack sparrow|joker|cine|fantasia/.test(
      text,
    )
  ) {
    return "Personajes";
  }

  if (
    /rey|reina|monarca|general|caballero|victoriano|realeza|medieval|historico|imperio/.test(
      text,
    )
  ) {
    return "Realeza";
  }

  return "Personajes";
}
