export const CHARACTER_CATEGORIES = [
  "Navidad",
  "Culturas",
  "Personajes",
  "Realeza",
  "Profesiones",
  "Tendencias",
] as const;

export type CharacterCategory = (typeof CHARACTER_CATEGORIES)[number];

export const CHARACTER_FILTER_TABS = [
  "Todos",
  "Tendencias",
  "Navidad",
  "Culturas",
  "Personajes",
  "Realeza",
  "Profesiones",
] as const;

export type CharacterFilterTab = (typeof CHARACTER_FILTER_TABS)[number];

const OFFICIAL_SET = new Set<string>(CHARACTER_CATEGORIES);

/**
 * Normaliza o infiere una categoría oficial limpia para cualquier personaje
 * a partir de su categoría guardada, slug, nombre o universo editorial.
 */
export function inferCharacterCategory(input: {
  category?: string | null;
  slug?: string | null;
  name?: string | null;
  universe?: string | null;
}): CharacterCategory {
  if (input.category && OFFICIAL_SET.has(input.category.trim())) {
    return input.category.trim() as CharacterCategory;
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
