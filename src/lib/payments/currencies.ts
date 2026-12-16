import type { SupportedCurrency } from "@/lib/payments/types";

export const DEFAULT_CURRENCY: SupportedCurrency = "PEN";

/**
 * Monedas habilitadas en la UI pública del checkout.
 * Backend, transacciones e integraciones soportan multimoneda desde el día 1.
 */
export const ACTIVE_PUBLIC_CURRENCIES: SupportedCurrency[] = ["PEN"];

export interface CurrencySpec {
  code: SupportedCurrency;
  symbol: string;
  name: string;
  locale: string;
  decimals: number;
  minChargeMajor: number;
  defaultRatePerPen: number;
}

export const CURRENCY_METADATA: Record<SupportedCurrency, CurrencySpec> = {
  PEN: {
    code: "PEN",
    symbol: "S/",
    name: "Soles Peruanos",
    locale: "es-PE",
    decimals: 2,
    minChargeMajor: 3.0,
    defaultRatePerPen: 1,
  },
  USD: {
    code: "USD",
    symbol: "US$",
    name: "Dólares Estadounidenses",
    locale: "en-US",
    decimals: 2,
    minChargeMajor: 1.0,
    defaultRatePerPen: 0.27,
  },
  EUR: {
    code: "EUR",
    symbol: "€",
    name: "Euros",
    locale: "es-ES",
    decimals: 2,
    minChargeMajor: 1.0,
    defaultRatePerPen: 0.25,
  },
  MXN: {
    code: "MXN",
    symbol: "MX$",
    name: "Pesos Mexicanos",
    locale: "es-MX",
    decimals: 2,
    minChargeMajor: 20.0,
    defaultRatePerPen: 5.2,
  },
  CLP: {
    code: "CLP",
    symbol: "CLP$",
    name: "Pesos Chilenos",
    locale: "es-CL",
    decimals: 0,
    minChargeMajor: 1000,
    defaultRatePerPen: 255,
  },
  COP: {
    code: "COP",
    symbol: "COP$",
    name: "Pesos Colombianos",
    locale: "es-CO",
    decimals: 0,
    minChargeMajor: 4000,
    defaultRatePerPen: 1120,
  },
};

export function isSupportedCurrency(value?: string | null): value is SupportedCurrency {
  if (!value || typeof value !== "string") return false;
  return value.trim().toUpperCase() in CURRENCY_METADATA;
}

export function normalizeCurrency(
  value?: string | null,
  fallback: SupportedCurrency = DEFAULT_CURRENCY,
): SupportedCurrency {
  const upper = typeof value === "string" ? value.trim().toUpperCase() : "";
  return isSupportedCurrency(upper) ? upper : fallback;
}

export function formatMoney(
  amountMajor: number,
  currency?: string | null,
): string {
  const code = normalizeCurrency(currency);
  const spec = CURRENCY_METADATA[code];
  const safeVal = Number.isFinite(Number(amountMajor)) ? Number(amountMajor) : 0;
  return `${spec.symbol} ${safeVal.toFixed(spec.decimals)}`;
}

/**
 * Convierte a unidad mínima entera requerida por pasarelas (p. ej. S/ 50.00 -> 5000).
 * Usa Math.round para neutralizar imprecisiones IEEE-754.
 */
export function toMinorUnits(
  amountMajor: number,
  currency?: string | null,
): number {
  const code = normalizeCurrency(currency);
  const spec = CURRENCY_METADATA[code];
  const factor = Math.pow(10, spec.decimals);
  return Math.round(Number(amountMajor || 0) * factor);
}

export function fromMinorUnits(
  amountMinor: number,
  currency?: string | null,
): number {
  const code = normalizeCurrency(currency);
  const spec = CURRENCY_METADATA[code];
  const factor = Math.pow(10, spec.decimals);
  return Number((Number(amountMinor || 0) / factor).toFixed(spec.decimals));
}

export function convertFromPen(
  amountPen: number,
  targetCurrency?: string | null,
  customRates?: Partial<Record<SupportedCurrency, number>>,
): number {
  const code = normalizeCurrency(targetCurrency);
  if (code === "PEN") {
    return Number(Number(amountPen || 0).toFixed(2));
  }
  const spec = CURRENCY_METADATA[code];
  const rawRate = customRates?.[code] ?? spec.defaultRatePerPen;
  const safeRate =
    typeof rawRate === "number" && Number.isFinite(rawRate) && rawRate > 0
      ? rawRate
      : spec.defaultRatePerPen;
  return Number((Number(amountPen || 0) * safeRate).toFixed(spec.decimals));
}
