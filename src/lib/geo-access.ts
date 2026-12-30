/**
 * Control centralizado de países habilitados para operar en Apolena.
 * Edge-safe (sin dependencias de Node.js) para uso directo en middleware, APIs y UI.
 *
 * Para habilitar nuevos países en el futuro:
 * 1. Agrega el código ISO-3166-1 alpha-2 en DEFAULT_ACTIVE_COUNTRIES (ej. ["PE", "CO", "CL", "MX"])
 *    o configúralo en la variable de entorno NEXT_PUBLIC_ACTIVE_COUNTRIES="PE,CO,CL".
 * 2. Opcionalmente dispara POST /api/admin/country-launch { countryCode: "CO" } para notificar
 *    por correo a todos los usuarios registrados en la lista de espera de ese país.
 */

export const DEFAULT_ACTIVE_COUNTRIES: readonly string[] = ["PE"];

export const WAITLIST_SOURCE_PREFIX = "country_waitlist:";

export const COUNTRY_NAMES_ES: Record<string, string> = {
  PE: "Perú",
  AR: "Argentina",
  BO: "Bolivia",
  BR: "Brasil",
  CA: "Canadá",
  CL: "Chile",
  CO: "Colombia",
  CR: "Costa Rica",
  CU: "Cuba",
  DO: "República Dominicana",
  EC: "Ecuador",
  ES: "España",
  FR: "Francia",
  GB: "Reino Unido",
  GT: "Guatemala",
  HN: "Honduras",
  IT: "Italia",
  MX: "México",
  NI: "Nicaragua",
  PA: "Panamá",
  PY: "Paraguay",
  SV: "El Salvador",
  US: "Estados Unidos",
  UY: "Uruguay",
  VE: "Venezuela",
};

/**
 * Catálogo ISO-3166-1 alpha-2 completo de países del mundo (Edge-safe, sin dependencias externas).
 */
export const WORLD_COUNTRY_CODES: readonly string[] = [
  "AF", "AL", "DE", "AD", "AO", "AG", "SA", "DZ", "AR", "AM", "AU", "AT", "AZ",
  "BS", "BD", "BB", "BH", "BE", "BZ", "BJ", "BY", "BO", "BA", "BW", "BR", "BN",
  "BG", "BF", "BI", "BT", "CV", "KH", "CM", "CA", "QA", "TD", "CL", "CN", "CY",
  "CO", "KM", "CG", "CD", "KP", "KR", "CR", "CI", "HR", "CU", "DK", "DM", "EC",
  "EG", "SV", "AE", "ER", "SK", "SI", "ES", "US", "EE", "SZ", "ET", "PH", "FI",
  "FJ", "FR", "GA", "GM", "GE", "GH", "GD", "GR", "GT", "GN", "GQ", "GW", "GY",
  "HT", "HN", "HU", "IN", "ID", "IQ", "IR", "IE", "IS", "IL", "IT", "JM", "JP",
  "JO", "KZ", "KE", "KG", "KI", "KW", "LA", "LS", "LV", "LB", "LR", "LY", "LI",
  "LT", "LU", "MK", "MG", "MY", "MW", "MV", "ML", "MT", "MA", "MH", "MU", "MR",
  "MX", "FM", "MD", "MC", "MN", "ME", "MZ", "MM", "NA", "NR", "NP", "NI", "NE",
  "NG", "NO", "NZ", "OM", "NL", "PK", "PW", "PS", "PA", "PG", "PY", "PE", "PL",
  "PT", "PR", "GB", "CF", "CZ", "DO", "RW", "RO", "RU", "WS", "KN", "SM", "VC",
  "LC", "ST", "SN", "RS", "SC", "SL", "SG", "SY", "SO", "LK", "ZA", "SD", "SS",
  "SE", "CH", "SR", "TH", "TW", "TZ", "TJ", "TL", "TG", "TO", "TT", "TN", "TM",
  "TR", "TV", "UA", "UG", "UY", "UZ", "VU", "VA", "VE", "VN", "YE", "DJ", "ZM",
  "ZW",
];

let spanishRegionNames: Intl.DisplayNames | null = null;
function resolveSpanishRegionName(code: string): string {
  if (COUNTRY_NAMES_ES[code]) return COUNTRY_NAMES_ES[code];
  try {
    if (!spanishRegionNames && typeof Intl !== "undefined" && Intl.DisplayNames) {
      spanishRegionNames = new Intl.DisplayNames(["es"], { type: "region" });
    }
    const label = spanishRegionNames?.of(code);
    if (label && label !== code) return label;
  } catch {}
  return code;
}

export function getWorldCountriesCatalog(): Array<{ code: string; name: string }> {
  return WORLD_COUNTRY_CODES.map((code) => ({
    code,
    name: resolveSpanishRegionName(code),
  })).sort((a, b) => a.name.localeCompare(b.name, "es"));
}

const TRUSTED_CRAWLER_PATTERN =
  /googlebot|apis-google|google-safety|adsbot-google|googleother|google-inspectiontool|google-extended|mediapartners-google|chrome-lighthouse|bingbot|slurp|duckduckbot|baiduspider|yandexbot|facebookexternalhit|facebot|meta-externalagent|meta-externalfetcher|whatsapp|twitterbot|linkedinbot|telegrambot|slackbot|discordbot|applebot|pinterest|gptbot|oai-searchbot|chatgpt-user|claudebot|claude-web|anthropic-ai|perplexitybot|perplexity-user|amazonbot|cohere-ai|youbot/i;

export function normalizeCountryCode(code?: string | null): string | null {
  if (!code) return null;
  const clean = code.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(clean)) return null;
  return clean;
}

export function getActiveCountries(): string[] {
  const raw = process.env.NEXT_PUBLIC_ACTIVE_COUNTRIES?.trim();
  if (!raw) {
    return [...DEFAULT_ACTIVE_COUNTRIES];
  }
  const parsed = raw
    .split(",")
    .map((item) => normalizeCountryCode(item))
    .filter((item): item is string => Boolean(item));

  return parsed.length > 0 ? Array.from(new Set(parsed)) : [...DEFAULT_ACTIVE_COUNTRIES];
}

export function isCountryAllowed(countryCode?: string | null): boolean {
  const normalized = normalizeCountryCode(countryCode);
  if (!normalized) return true;
  return getActiveCountries().includes(normalized);
}

export function getCountryNameEs(countryCode?: string | null): string {
  const normalized = normalizeCountryCode(countryCode);
  if (!normalized) return "tu país";
  return resolveSpanishRegionName(normalized);
}

export function extractRequestCountry(headers: Headers): string | null {
  const candidates = [
    headers.get("x-vercel-ip-country"),
    headers.get("cf-ipcountry"),
    headers.get("x-country-code"),
  ];
  for (const candidate of candidates) {
    const normalized = normalizeCountryCode(candidate);
    if (normalized && normalized !== "XX" && normalized !== "T1") {
      return normalized;
    }
  }
  return null;
}

export function isTrustedCrawler(userAgent?: string | null): boolean {
  if (!userAgent) return false;
  return TRUSTED_CRAWLER_PATTERN.test(userAgent);
}

export function buildWaitlistSource(countryCode?: string | null): string {
  const normalized = normalizeCountryCode(countryCode) || "INTL";
  return `${WAITLIST_SOURCE_PREFIX}${normalized}`;
}

export function parseCountryFromWaitlistSource(source?: string | null): string | null {
  if (!source || !source.startsWith(WAITLIST_SOURCE_PREFIX)) return null;
  return normalizeCountryCode(source.slice(WAITLIST_SOURCE_PREFIX.length));
}
