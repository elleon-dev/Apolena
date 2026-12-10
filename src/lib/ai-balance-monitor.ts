/**
 * Monitor Preventivo de Saldo y Presupuesto para Motores IA (`api_integrations.config.budget`)
 * (Solo servidor: persistencia en PostgreSQL + despacho de correos preventivos vía Resend)
 */

import { prisma, isDatabaseConfigured } from "@/lib/prisma";
import { invalidateIntegrationCache } from "@/lib/integrations-service";
import { getPlatformSettings } from "@/lib/db-service";
import { dispatchEmailWithResend } from "@/lib/email-service";
import { resolveAppUrl } from "@/lib/app-url";
import {
  computeBudgetSnapshot,
  extractBudgetFromConfig,
  formatBudgetMoney,
  roundBudgetMoney,
  type AiBudgetCurrency,
  type AiProviderBudgetConfig,
  type AiProviderBudgetSnapshot,
} from "@/lib/ai-balance-shared";

export {
  computeBudgetSnapshot,
  extractBudgetFromConfig,
  formatBudgetMoney,
  getCurrencySymbol,
  getDefaultBudgetConfig,
  normalizeBudgetConfig,
  roundBudgetMoney,
  type AiBudgetCurrency,
  type AiBudgetStatus,
  type AiProviderBudgetConfig,
  type AiProviderBudgetSnapshot,
} from "@/lib/ai-balance-shared";

/**
 * Envía correo preventivo de saldo bajo / crítico a todos los correos admin configurados.
 */
async function dispatchLowBalanceEmailAlert(
  snapshot: AiProviderBudgetSnapshot,
  severity: "low" | "critical",
): Promise<boolean> {
  if (!isDatabaseConfigured()) return false;
  try {
    const settings = await getPlatformSettings();
    const adminEmails =
      settings.ADMIN_NOTIFICATION_EMAILS.emails?.filter((e) =>
        e.includes("@"),
      ) || [];
    const primaryAdmin = adminEmails[0] || "apolenaperu@gmail.com";
    const ccEmails = adminEmails.slice(1);
    const appUrl = resolveAppUrl();

    const remainingFormatted = formatBudgetMoney(
      snapshot.remainingBalance,
      snapshot.budget.currency,
    );
    const thresholdFormatted = formatBudgetMoney(
      snapshot.budget.lowBalanceThreshold,
      snapshot.budget.currency,
    );
    const costPerImageFormatted = formatBudgetMoney(
      snapshot.budget.costPerImage,
      snapshot.budget.currency,
    );

    const subject =
      severity === "critical"
        ? `[SALDO CRITICO IA] ${snapshot.name} casi agotado (${remainingFormatted}) — Apolena`
        : `[SALDO BAJO IA] Recargar ${snapshot.name} (quedan ${remainingFormatted}) — Apolena`;

    const emailData = {
      provider_slug: snapshot.slug,
      provider_name: snapshot.name,
      severity,
      currency: snapshot.budget.currency,
      remaining_balance: snapshot.remainingBalance,
      remaining_formatted: remainingFormatted,
      threshold_formatted: thresholdFormatted,
      cost_per_image_formatted: costPerImageFormatted,
      remaining_images_estimate: snapshot.remainingImagesEstimate,
      images_since_recharge: snapshot.budget.imagesSinceRecharge,
      billing_url: snapshot.billingUrl,
      app_url: appUrl,
    };

    const queueRow = await prisma.emailQueue.create({
      data: {
        to_email: primaryAdmin,
        cc: ccEmails,
        subject,
        template: "ai_low_balance_alert",
        data: emailData,
        status: "pending",
      },
    });

    const dispatch = await dispatchEmailWithResend({
      to: primaryAdmin,
      cc: ccEmails,
      subject,
      template: "ai_low_balance_alert",
      data: emailData,
    });

    await prisma.emailQueue.update({
      where: { id: queueRow.id },
      data: dispatch.sent
        ? { status: "sent", attempts: 1 }
        : {
            attempts: 1,
            last_error: dispatch.error || "Pendiente de despacho",
          },
    });

    return dispatch.sent;
  } catch (err) {
    console.warn("[ai-balance-monitor] Error enviando correo de alerta:", err);
    return false;
  }
}

/**
 * Descuenta el gasto estimado de `imagesGenerated` imágenes exitosas (incluyendo reintentos)
 * y dispara alerta preventiva por correo si cruzó el mínimo configurado.
 */
export async function recordAiImageSpend(
  slug: string,
  imagesGenerated = 1,
): Promise<AiProviderBudgetSnapshot | null> {
  const safeImages = Math.max(1, Math.floor(Number(imagesGenerated) || 1));
  if (!isDatabaseConfigured()) return null;

  const key = slug.trim().toLowerCase();
  try {
    const txResult = await prisma.$transaction(async (tx) => {
      const row = await tx.apiIntegration.findUnique({
        where: { slug: key },
      });
      if (!row) return null;

      const existingConfig =
        row.config &&
        typeof row.config === "object" &&
        !Array.isArray(row.config)
          ? (row.config as Record<string, unknown>)
          : {};
      const currentBudget = extractBudgetFromConfig(key, existingConfig);
      if (!currentBudget.enabled) {
        return null;
      }

      const addedSpend = roundBudgetMoney(
        safeImages * currentBudget.costPerImage,
        4,
      );
      const updatedBudget: AiProviderBudgetConfig = {
        ...currentBudget,
        imagesSinceRecharge: currentBudget.imagesSinceRecharge + safeImages,
        spentSinceRecharge: roundBudgetMoney(
          currentBudget.spentSinceRecharge + addedSpend,
          4,
        ),
      };

      const previewSnapshot = computeBudgetSnapshot({
        slug: row.slug,
        name: row.name,
        billingUrl: row.billing_url,
        rawBudget: updatedBudget,
      });

      const nowIso = new Date().toISOString();
      let alertToSend: "low" | "critical" | null = null;

      if (
        previewSnapshot.status === "critical" &&
        !updatedBudget.criticalAlertSentAt
      ) {
        alertToSend = "critical";
        updatedBudget.criticalAlertSentAt = nowIso;
        if (!updatedBudget.lowAlertSentAt) {
          updatedBudget.lowAlertSentAt = nowIso;
        }
      } else if (
        previewSnapshot.status === "low" &&
        !updatedBudget.lowAlertSentAt
      ) {
        alertToSend = "low";
        updatedBudget.lowAlertSentAt = nowIso;
      }

      await tx.apiIntegration.update({
        where: { slug: key },
        data: {
          config: {
            ...existingConfig,
            budget: updatedBudget,
          } as any,
        },
      });

      return {
        alertToSend,
        snapshot: computeBudgetSnapshot({
          slug: row.slug,
          name: row.name,
          billingUrl: row.billing_url,
          rawBudget: updatedBudget,
        }),
      };
    });

    if (!txResult) return null;
    invalidateIntegrationCache(key);

    if (txResult.alertToSend) {
      await dispatchLowBalanceEmailAlert(
        txResult.snapshot,
        txResult.alertToSend,
      );
    }

    return txResult.snapshot;
  } catch (err) {
    console.warn(`[ai-balance-monitor] recordAiImageSpend(${key}) error:`, err);
    return null;
  }
}

export interface UpdateAiBudgetInput {
  mode: "configure" | "recharge_add" | "sync_exact";
  enabled?: boolean;
  currency?: AiBudgetCurrency;
  amount?: number;
  costPerImage?: number;
  lowBalanceThreshold?: number;
  resetBalance?: boolean;
}

export async function updateAiProviderBudget(
  slug: string,
  input: UpdateAiBudgetInput,
  updatedBy: string,
): Promise<AiProviderBudgetSnapshot> {
  if (!isDatabaseConfigured()) {
    throw new Error("Base de datos no configurada.");
  }

  const key = slug.trim().toLowerCase();
  const row = await prisma.apiIntegration.findUnique({ where: { slug: key } });
  if (!row) {
    throw new Error(`No existe la integración "${key}".`);
  }

  const existingConfig =
    row.config && typeof row.config === "object" && !Array.isArray(row.config)
      ? (row.config as Record<string, unknown>)
      : {};
  const current = extractBudgetFromConfig(key, existingConfig);
  const currentSnapshot = computeBudgetSnapshot({
    slug: row.slug,
    name: row.name,
    billingUrl: row.billing_url,
    rawBudget: current,
  });

  const nowIso = new Date().toISOString();
  const nextCurrency: AiBudgetCurrency =
    input.currency === "PEN" || input.currency === "USD"
      ? input.currency
      : current.currency;
  const nextCostPerImage =
    typeof input.costPerImage === "number" &&
    Number.isFinite(input.costPerImage) &&
    input.costPerImage > 0
      ? roundBudgetMoney(input.costPerImage, 4)
      : current.costPerImage;
  const nextThreshold =
    typeof input.lowBalanceThreshold === "number" &&
    Number.isFinite(input.lowBalanceThreshold) &&
    input.lowBalanceThreshold >= 0
      ? roundBudgetMoney(input.lowBalanceThreshold, 2)
      : current.lowBalanceThreshold;

  let nextBudget: AiProviderBudgetConfig = {
    ...current,
    enabled:
      typeof input.enabled === "boolean" ? input.enabled : current.enabled,
    currency: nextCurrency,
    costPerImage: nextCostPerImage,
    lowBalanceThreshold: nextThreshold,
  };

  if (input.mode === "recharge_add") {
    const addAmount = roundBudgetMoney(Number(input.amount || 0), 2);
    if (addAmount <= 0) {
      throw new Error("Ingresa un monto de recarga mayor a 0.");
    }
    const newTotal = roundBudgetMoney(
      currentSnapshot.remainingBalance + addAmount,
      2,
    );
    nextBudget = {
      ...nextBudget,
      enabled: true,
      rechargedBalance: newTotal,
      spentSinceRecharge: 0,
      imagesSinceRecharge: 0,
      rechargedAt: nowIso,
      lowAlertSentAt: null,
      criticalAlertSentAt: null,
    };
  } else if (input.mode === "sync_exact") {
    const exactAmount = roundBudgetMoney(Number(input.amount || 0), 2);
    if (exactAmount < 0) {
      throw new Error("El saldo actual no puede ser negativo.");
    }
    nextBudget = {
      ...nextBudget,
      enabled:
        typeof input.enabled === "boolean" ? input.enabled : true,
      rechargedBalance: exactAmount,
      spentSinceRecharge: 0,
      imagesSinceRecharge: 0,
      rechargedAt: nowIso,
      lowAlertSentAt: null,
      criticalAlertSentAt: null,
    };
  } else if (input.resetBalance && typeof input.amount === "number") {
    nextBudget = {
      ...nextBudget,
      rechargedBalance: roundBudgetMoney(input.amount, 2),
      spentSinceRecharge: 0,
      imagesSinceRecharge: 0,
      rechargedAt: nowIso,
      lowAlertSentAt: null,
      criticalAlertSentAt: null,
    };
  }

  await prisma.apiIntegration.update({
    where: { slug: key },
    data: {
      config: {
        ...existingConfig,
        budget: nextBudget,
      } as any,
      updated_by: updatedBy,
    },
  });
  invalidateIntegrationCache(key);

  return computeBudgetSnapshot({
    slug: row.slug,
    name: row.name,
    billingUrl: row.billing_url,
    rawBudget: nextBudget,
  });
}

/**
 * Devuelve snapshots de presupuesto de todos los motores IA activos para el Dashboard.
 */
export async function listAiBudgetSnapshots(): Promise<
  AiProviderBudgetSnapshot[]
> {
  if (!isDatabaseConfigured()) return [];
  try {
    const rows = await prisma.apiIntegration.findMany({
      where: { category: "ai_image", is_enabled: true },
      orderBy: [{ priority: "asc" }, { name: "asc" }],
      select: {
        slug: true,
        name: true,
        billing_url: true,
        config: true,
      },
    });
    return rows.map((row) =>
      computeBudgetSnapshot({
        slug: row.slug,
        name: row.name,
        billingUrl: row.billing_url,
        rawConfig: row.config,
      }),
    );
  } catch (err) {
    console.warn("[ai-balance-monitor] listAiBudgetSnapshots error:", err);
    return [];
  }
}
