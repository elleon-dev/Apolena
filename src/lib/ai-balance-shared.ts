/**
 * Tipos y cálculos puros (compatibles con cliente y servidor) para el
 * Monitor Preventivo de Saldo IA (`api_integrations.config.budget`).
 */

export type AiBudgetCurrency = "USD" | "PEN";

export type AiBudgetStatus =
  | "disabled"
  | "unconfigured"
  | "healthy"
  | "low"
  | "critical";

export interface AiProviderBudgetConfig {
  enabled: boolean;
  currency: AiBudgetCurrency;
  /** Saldo cargado / fijado en la última recarga o ajuste manual */
  rechargedBalance: number;
  /** Costo promedio estimado por cada imagen generada en `currency` */
  costPerImage: number;
  /** Umbral mínimo para emitir alerta preventiva (ej. 5 USD o 10 PEN) */
  lowBalanceThreshold: number;
  /** Gasto estimado acumulado desde `rechargedAt` */
  spentSinceRecharge: number;
  /** Imágenes generadas contabilizadas desde `rechargedAt` */
  imagesSinceRecharge: number;
  /** Marca ISO de última recarga o ajuste */
  rechargedAt: string | null;
  /** Anti-spam: fecha ISO en que se envió la alerta de saldo bajo */
  lowAlertSentAt: string | null;
  /** Anti-spam: fecha ISO en que se envió la alerta crítica */
  criticalAlertSentAt: string | null;
}

export interface AiProviderBudgetSnapshot {
  slug: string;
  name: string;
  billingUrl: string | null;
  budget: AiProviderBudgetConfig;
  remainingBalance: number;
  remainingImagesEstimate: number;
  percentRemaining: number;
  status: AiBudgetStatus;
  currencySymbol: string;
}

export function roundBudgetMoney(value: number, decimals = 2): number {
  if (!Number.isFinite(value)) return 0;
  const factor = Math.pow(10, decimals);
  return Math.round(Math.max(0, value) * factor) / factor;
}

export function getCurrencySymbol(currency: AiBudgetCurrency): string {
  return currency === "PEN" ? "S/" : "$";
}

export function formatBudgetMoney(
  amount: number,
  currency: AiBudgetCurrency,
): string {
  const safe = roundBudgetMoney(amount, 2);
  return currency === "PEN"
    ? `S/ ${safe.toFixed(2)}`
    : `$${safe.toFixed(2)} USD`;
}

export function getDefaultBudgetConfig(slug: string): AiProviderBudgetConfig {
  const isGemini = slug.toLowerCase().includes("gemini");
  return {
    enabled: false,
    currency: isGemini ? "PEN" : "USD",
    rechargedBalance: 0,
    costPerImage: isGemini ? 0.15 : 0.08,
    lowBalanceThreshold: isGemini ? 10 : 5,
    spentSinceRecharge: 0,
    imagesSinceRecharge: 0,
    rechargedAt: null,
    lowAlertSentAt: null,
    criticalAlertSentAt: null,
  };
}

export function normalizeBudgetConfig(
  slug: string,
  raw: unknown,
): AiProviderBudgetConfig {
  const defaults = getDefaultBudgetConfig(slug);
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return defaults;
  }
  const obj = raw as Record<string, unknown>;
  const currency: AiBudgetCurrency =
    obj.currency === "PEN" || obj.currency === "USD"
      ? obj.currency
      : defaults.currency;
  const costPerImage =
    typeof obj.costPerImage === "number" &&
    Number.isFinite(obj.costPerImage) &&
    obj.costPerImage > 0
      ? roundBudgetMoney(obj.costPerImage, 4)
      : defaults.costPerImage;

  return {
    enabled: Boolean(obj.enabled),
    currency,
    rechargedBalance:
      typeof obj.rechargedBalance === "number" &&
      Number.isFinite(obj.rechargedBalance)
        ? roundBudgetMoney(obj.rechargedBalance, 2)
        : defaults.rechargedBalance,
    costPerImage,
    lowBalanceThreshold:
      typeof obj.lowBalanceThreshold === "number" &&
      Number.isFinite(obj.lowBalanceThreshold)
        ? roundBudgetMoney(obj.lowBalanceThreshold, 2)
        : defaults.lowBalanceThreshold,
    spentSinceRecharge:
      typeof obj.spentSinceRecharge === "number" &&
      Number.isFinite(obj.spentSinceRecharge)
        ? roundBudgetMoney(obj.spentSinceRecharge, 4)
        : 0,
    imagesSinceRecharge:
      typeof obj.imagesSinceRecharge === "number" &&
      Number.isFinite(obj.imagesSinceRecharge)
        ? Math.max(0, Math.floor(obj.imagesSinceRecharge))
        : 0,
    rechargedAt:
      typeof obj.rechargedAt === "string" && obj.rechargedAt.trim()
        ? obj.rechargedAt
        : null,
    lowAlertSentAt:
      typeof obj.lowAlertSentAt === "string" && obj.lowAlertSentAt.trim()
        ? obj.lowAlertSentAt
        : null,
    criticalAlertSentAt:
      typeof obj.criticalAlertSentAt === "string" &&
      obj.criticalAlertSentAt.trim()
        ? obj.criticalAlertSentAt
        : null,
  };
}

export function extractBudgetFromConfig(
  slug: string,
  config: unknown,
): AiProviderBudgetConfig {
  if (!config || typeof config !== "object" || Array.isArray(config)) {
    return getDefaultBudgetConfig(slug);
  }
  return normalizeBudgetConfig(
    slug,
    (config as Record<string, unknown>).budget,
  );
}

export function computeBudgetSnapshot(params: {
  slug: string;
  name: string;
  billingUrl?: string | null;
  rawConfig?: unknown;
  rawBudget?: unknown;
}): AiProviderBudgetSnapshot {
  const budget =
    params.rawBudget !== undefined
      ? normalizeBudgetConfig(params.slug, params.rawBudget)
      : extractBudgetFromConfig(params.slug, params.rawConfig);

  const remainingBalance = roundBudgetMoney(
    Math.max(0, budget.rechargedBalance - budget.spentSinceRecharge),
    2,
  );
  const remainingImagesEstimate =
    budget.costPerImage > 0
      ? Math.max(0, Math.floor(remainingBalance / budget.costPerImage))
      : 0;
  const percentRemaining =
    budget.rechargedBalance > 0
      ? Math.min(
          100,
          Math.max(
            0,
            Math.round((remainingBalance / budget.rechargedBalance) * 100),
          ),
        )
      : 0;

  let status: AiBudgetStatus = "healthy";
  if (!budget.enabled) {
    status = "disabled";
  } else if (
    budget.rechargedBalance <= 0 &&
    budget.spentSinceRecharge <= 0
  ) {
    status = "unconfigured";
  } else {
    const criticalCutoff = roundBudgetMoney(
      Math.max(budget.costPerImage * 2, budget.lowBalanceThreshold * 0.2),
      2,
    );
    if (remainingBalance <= 0 || remainingBalance <= criticalCutoff) {
      status = "critical";
    } else if (remainingBalance <= budget.lowBalanceThreshold) {
      status = "low";
    } else {
      status = "healthy";
    }
  }

  return {
    slug: params.slug,
    name: params.name,
    billingUrl: params.billingUrl ?? null,
    budget,
    remainingBalance,
    remainingImagesEstimate,
    percentRemaining,
    status,
    currencySymbol: getCurrencySymbol(budget.currency),
  };
}
