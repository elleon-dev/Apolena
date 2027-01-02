/**
 * Registro Dinámico Anti-Obsolescencia de Modelos IA (OpenAI + Google Gemini)
 *
 * - Descubre automáticamente los modelos de generación/edición de imágenes vigentes
 *   desde las APIs oficiales de OpenAI (/v1/models) y Google Gemini (/v1beta/models).
 * - Descarta modelos ya retirados (`shutdown_date` vencido) y ordena del más reciente
 *   y estable hacia los respaldos automáticos.
 * - Respeta overrides opcionales configurados por Super Admin en `platform_settings`
 *   (`AI_MODEL_CONFIG`), manteniendo siempre el failover automático detrás del modelo fijado.
 * - Incluye alerta automática con enfriamiento (6 h) al correo administrativo cuando uno
 *   de los proveedores falla durante una generación dual.
 */

import { prisma, isDatabaseConfigured } from "@/lib/prisma";
import { getPlatformSettings } from "@/lib/db-service";
import { dispatchEmailWithResend } from "@/lib/email-service";
import { resolveAppUrl } from "@/lib/app-url";
import type { AiProviderHealthState } from "@/app/api/ai-quota-alert/route";
import {
  recordIntegrationFailure,
  resolveIntegrationCredential,
} from "@/lib/integrations-service";

export type AiImageProvider = "openai" | "gemini";

export interface DiscoveredAiModel {
  id: string;
  provider: AiImageProvider;
  displayName?: string;
  createdAt?: number | null;
  shutdownDate?: string | null;
}

export interface AiModelConfigSetting {
  openaiImageModel: string; // "auto" | explicit model id
  geminiImageModel: string; // "auto" | explicit model id
  updatedAt?: string;
  updatedBy?: string;
}

export const DEFAULT_AI_MODEL_CONFIG: AiModelConfigSetting = {
  openaiImageModel: "auto",
  geminiImageModel: "auto",
};

export const FALLBACK_OPENAI_IMAGE_MODELS: string[] = [
  "gpt-image-2.6-sunburst",
  "gpt-image-2.6-flare",
  "gpt-image-2",
];

export const FALLBACK_GEMINI_IMAGE_MODELS: string[] = [
  "gemini-nano-banana-3",
  "gemini-nano-banana-2.1",
  "gemini-3.1-flash-image",
  "gemini-3-pro-image",
  "gemini-2.5-flash-image",
];

const MODEL_CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 horas
const CONFIG_CACHE_TTL_MS = 60 * 1000; // 60 segundos
const SHUTDOWN_GRACE_MS = 24 * 60 * 60 * 1000; // Evitar modelos que vencen en < 24 h
const DEGRADATION_EMAIL_COOLDOWN_MS = 6 * 60 * 60 * 1000; // Máx 1 correo cada 6 horas

interface CacheEntry<T> {
  value: T;
  fetchedAt: number;
}

const discoveredCache: Partial<
  Record<AiImageProvider, CacheEntry<DiscoveredAiModel[]>>
> = {};
let configCache: CacheEntry<AiModelConfigSetting> | null = null;

function isFresh<T>(entry: CacheEntry<T> | null | undefined, ttlMs: number): boolean {
  return Boolean(entry && Date.now() - entry.fetchedAt < ttlMs);
}

/**
 * Devuelve instantáneamente los modelos descubiertos desde caché en memoria (0 ms, sin HTTP externo),
 * o la lista de respaldo vigente si el caché aún está frío.
 */
export function getCachedImageModelsSnapshot(provider: AiImageProvider): {
  discovered: DiscoveredAiModel[];
  orderedModels: string[];
  fromLiveCache: boolean;
} {
  const entry = discoveredCache[provider];
  if (isFresh(entry, MODEL_CACHE_TTL_MS) && entry!.value.length > 0) {
    return {
      discovered: entry!.value,
      orderedModels: entry!.value.map((m) => m.id),
      fromLiveCache: true,
    };
  }
  const fallbacks =
    provider === "openai"
      ? FALLBACK_OPENAI_IMAGE_MODELS
      : FALLBACK_GEMINI_IMAGE_MODELS;
  return {
    discovered: fallbacks.map((id) => ({ id, provider })),
    orderedModels: [...fallbacks],
    fromLiveCache: false,
  };
}

/**
 * Invalida el caché de modelos descubiertos (ej. tras error 404/410 o al pulsar Actualizar en Dashboard).
 */
export function invalidateAiModelCache(provider?: AiImageProvider): void {
  if (provider) {
    delete discoveredCache[provider];
  } else {
    delete discoveredCache.openai;
    delete discoveredCache.gemini;
  }
}

export function invalidateAiModelConfigCache(): void {
  configCache = null;
}

/**
 * Extrae versión numérica comparable (ej. "gpt-image-2.6-sunburst" -> 2.6, "gemini-3.1-flash-image" -> 3.1).
 */
function parseModelVersion(id: string): number {
  const match = id.match(/(\d+(?:\.\d+)?)/);
  return match ? parseFloat(match[1]) : 0;
}

function isDatedSnapshot(id: string): boolean {
  return /-\d{4}-\d{2}-\d{2}$/.test(id);
}

function isShutdownExpired(shutdownDate?: string | null): boolean {
  if (!shutdownDate) return false;
  const parsed = Date.parse(shutdownDate);
  if (Number.isNaN(parsed)) return false;
  return parsed <= Date.now() + SHUTDOWN_GRACE_MS;
}

function scoreOpenAiImageModel(m: DiscoveredAiModel): number {
  const id = m.id.toLowerCase();
  const version = parseModelVersion(id);
  let score = version * 1000;

  // Priorizar modelos sin fecha de retiro anunciada
  if (!m.shutdownDate) score += 200;
  // Priorizar alias estables sobre snapshots con fecha
  if (!isDatedSnapshot(id)) score += 120;
  // Priorizar sunburst (máxima fidelidad artística, pincelada, geometría multi-panel y
  // perspectiva de cámara tipo Frame & Tail); flare queda inmediatamente detrás como failover
  // automático instantáneo ante cualquier error o falso positivo de moderación.
  if (id.includes("sunburst")) score += 65;
  else if (id.includes("flare")) score += 50;
  else if (id.includes("mini")) score -= 40;

  // Desempate por fecha de creación
  if (typeof m.createdAt === "number" && m.createdAt > 0) {
    score += Math.min(20, m.createdAt / 1e8);
  }
  return score;
}

function scoreGeminiImageModel(m: DiscoveredAiModel): number {
  const id = m.id.toLowerCase();
  const version = parseModelVersion(id);
  let score = version * 1000;

  // Familia Nano Banana dedicada (v3 flagship > v2.1 > 3.1-flash-image > 3-pro-image > lite)
  if (id.includes("nano-banana-3")) score += 2500;
  else if (id.includes("nano-banana-2.1")) score += 2200;
  else if (id.includes("nano-banana")) score += 1600;
  else if (id.includes("flash-lite")) score -= 80;
  else if (id.includes("flash-image")) score += 80;
  else if (id.includes("pro-image")) score += 60;

  // Preferir release estable sobre preview/exp en la misma versión
  if (!id.includes("preview") && !id.includes("exp")) score += 40;

  return score;
}

export function isModelRetiredOrMissingError(
  status: number,
  bodyText: string,
): boolean {
  if (status === 404 || status === 410) return true;
  const lower = (bodyText || "").toLowerCase();
  return (
    lower.includes("does not exist") ||
    lower.includes("model_not_found") ||
    lower.includes("not found for api version") ||
    lower.includes("is not supported for generatecontent") ||
    lower.includes("has been deprecated") ||
    lower.includes("shutdown")
  );
}

/**
 * Descubre modelos vigentes de edición/generación de imágenes en OpenAI (`GET /v1/models`).
 */
export async function discoverOpenAIImageModels(
  apiKey: string,
  options?: { forceRefresh?: boolean },
): Promise<DiscoveredAiModel[]> {
  if (!options?.forceRefresh && isFresh(discoveredCache.openai, MODEL_CACHE_TTL_MS)) {
    return discoveredCache.openai!.value;
  }

  const key = apiKey?.trim();
  if (!key || key.includes("your_")) {
    return FALLBACK_OPENAI_IMAGE_MODELS.map((id) => ({ id, provider: "openai" }));
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const res = await fetch("https://api.openai.com/v1/models", {
      headers: { Authorization: `Bearer ${key}` },
      signal: controller.signal,
      cache: "no-store",
    });
    clearTimeout(timer);

    if (!res.ok) {
      throw new Error(`OpenAI /v1/models HTTP ${res.status}`);
    }

    const json = await res.json();
    const rawModels: Array<{
      id?: string;
      created?: number;
      shutdown_date?: string | null;
    }> = Array.isArray(json?.data) ? json.data : [];

    const filtered: DiscoveredAiModel[] = rawModels
      .filter((m) => {
        const id = (m.id || "").toLowerCase();
        if (!id.startsWith("gpt-image-")) return false;
        if (isShutdownExpired(m.shutdown_date)) return false;
        return true;
      })
      .map((m) => ({
        id: String(m.id),
        provider: "openai" as const,
        createdAt: typeof m.created === "number" ? m.created : null,
        shutdownDate: m.shutdown_date ?? null,
      }))
      .sort((a, b) => scoreOpenAiImageModel(b) - scoreOpenAiImageModel(a));

    // Priorizar alias sin fecha; dejar snapshots fechados solo al final si no hay suficientes
    const nonDated = filtered.filter((m) => !isDatedSnapshot(m.id));
    const dated = filtered.filter((m) => isDatedSnapshot(m.id));
    const ordered = nonDated.length > 0 ? [...nonDated, ...dated.slice(0, 2)] : filtered;

    if (ordered.length > 0) {
      discoveredCache.openai = { value: ordered, fetchedAt: Date.now() };
      return ordered;
    }
  } catch (err) {
    console.warn("[ai-model-registry] OpenAI discovery fallback:", err);
  }

  const fallback = FALLBACK_OPENAI_IMAGE_MODELS.map((id) => ({
    id,
    provider: "openai" as const,
  }));
  discoveredCache.openai = { value: fallback, fetchedAt: Date.now() };
  return fallback;
}

/**
 * Descubre modelos vigentes de generación/edición de imágenes en Google Gemini (`GET /v1beta/models`).
 */
export async function discoverGeminiImageModels(
  apiKey: string,
  options?: { forceRefresh?: boolean },
): Promise<DiscoveredAiModel[]> {
  if (!options?.forceRefresh && isFresh(discoveredCache.gemini, MODEL_CACHE_TTL_MS)) {
    return discoveredCache.gemini!.value;
  }

  const key = apiKey?.trim();
  if (!key || key.includes("your_")) {
    return FALLBACK_GEMINI_IMAGE_MODELS.map((id) => ({ id, provider: "gemini" }));
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(key)}&pageSize=100`,
      { signal: controller.signal, cache: "no-store" },
    );
    clearTimeout(timer);

    if (!res.ok) {
      throw new Error(`Gemini /v1beta/models HTTP ${res.status}`);
    }

    const json = await res.json();
    const rawModels: Array<{
      name?: string;
      displayName?: string;
      supportedGenerationMethods?: string[];
    }> = Array.isArray(json?.models) ? json.models : [];

    const filtered: DiscoveredAiModel[] = rawModels
      .filter((m) => {
        const cleanId = String(m.name || "").replace(/^models\//, "");
        const lower = cleanId.toLowerCase();
        const isGeminiFamily =
          lower.startsWith("gemini-") || lower.startsWith("nano-banana");
        if (!isGeminiFamily) return false;
        if (!lower.includes("image") && !lower.includes("nano-banana")) return false;
        const methods = Array.isArray(m.supportedGenerationMethods)
          ? m.supportedGenerationMethods
          : [];
        return methods.includes("generateContent");
      })
      .map((m) => ({
        id: String(m.name || "").replace(/^models\//, ""),
        provider: "gemini" as const,
        displayName: m.displayName || undefined,
      }))
      .sort((a, b) => scoreGeminiImageModel(b) - scoreGeminiImageModel(a));

    if (filtered.length > 0) {
      discoveredCache.gemini = { value: filtered, fetchedAt: Date.now() };
      return filtered;
    }
  } catch (err) {
    console.warn("[ai-model-registry] Gemini discovery fallback:", err);
  }

  const fallback = FALLBACK_GEMINI_IMAGE_MODELS.map((id) => ({
    id,
    provider: "gemini" as const,
  }));
  discoveredCache.gemini = { value: fallback, fetchedAt: Date.now() };
  return fallback;
}

/**
 * Lee la configuración opcional de override de modelos en `platform_settings` (`AI_MODEL_CONFIG`).
 */
export async function getAiModelConfig(options?: {
  forceRefresh?: boolean;
}): Promise<AiModelConfigSetting> {
  if (!options?.forceRefresh && isFresh(configCache, CONFIG_CACHE_TTL_MS)) {
    return configCache!.value;
  }

  if (!isDatabaseConfigured()) {
    return { ...DEFAULT_AI_MODEL_CONFIG };
  }

  try {
    const row = await prisma.platformSetting.findUnique({
      where: { key: "AI_MODEL_CONFIG" },
    });
    if (row?.value && typeof row.value === "object") {
      const val = row.value as Partial<AiModelConfigSetting>;
      const merged: AiModelConfigSetting = {
        openaiImageModel:
          typeof val.openaiImageModel === "string" && val.openaiImageModel.trim()
            ? val.openaiImageModel.trim()
            : "auto",
        geminiImageModel:
          typeof val.geminiImageModel === "string" && val.geminiImageModel.trim()
            ? val.geminiImageModel.trim()
            : "auto",
        updatedAt: val.updatedAt,
        updatedBy: val.updatedBy,
      };
      configCache = { value: merged, fetchedAt: Date.now() };
      return merged;
    }
  } catch (err) {
    console.warn("[ai-model-registry] Failed to read AI_MODEL_CONFIG:", err);
  }

  configCache = { value: { ...DEFAULT_AI_MODEL_CONFIG }, fetchedAt: Date.now() };
  return { ...DEFAULT_AI_MODEL_CONFIG };
}

export async function saveAiModelConfig(
  next: Pick<AiModelConfigSetting, "openaiImageModel" | "geminiImageModel">,
  updatedBy: string,
): Promise<AiModelConfigSetting> {
  const normalized: AiModelConfigSetting = {
    openaiImageModel: next.openaiImageModel?.trim() || "auto",
    geminiImageModel: next.geminiImageModel?.trim() || "auto",
    updatedAt: new Date().toISOString(),
    updatedBy,
  };

  if (isDatabaseConfigured()) {
    await prisma.platformSetting.upsert({
      where: { key: "AI_MODEL_CONFIG" },
      update: {
        value: normalized as any,
        category: "ai",
        description:
          "Configuración de modelos de imagen IA (auto-descubrimiento o modelo fijado manualmente)",
      },
      create: {
        key: "AI_MODEL_CONFIG",
        value: normalized as any,
        category: "ai",
        description:
          "Configuración de modelos de imagen IA (auto-descubrimiento o modelo fijado manualmente)",
      },
    });
  }

  configCache = { value: normalized, fetchedAt: Date.now() };
  return normalized;
}

/**
 * Devuelve la lista ordenada de modelos a intentar para un proveedor:
 * 1) Modelo fijado por Super Admin (si no es "auto")
 * 2) Modelos descubiertos en vivo desde la API oficial (ordenados por versión/estabilidad)
 * 3) Fallbacks estáticos de seguridad (deduplicados)
 */
export async function resolveOrderedImageModels(
  provider: AiImageProvider,
  apiKey: string,
  options?: { forceRefresh?: boolean; maxCandidates?: number },
): Promise<string[]> {
  const [integrationCred, config] = await Promise.all([
    resolveIntegrationCredential(provider, {
      forceRefresh: options?.forceRefresh,
    }),
    getAiModelConfig({ forceRefresh: options?.forceRefresh }),
  ]);

  let discovered: DiscoveredAiModel[];
  if (options?.forceRefresh) {
    discovered =
      provider === "openai"
        ? await discoverOpenAIImageModels(apiKey, { forceRefresh: true })
        : await discoverGeminiImageModels(apiKey, { forceRefresh: true });
  } else {
    // Non-blocking fast path: return cached/fallback snapshot in 0 ms and refresh in background if cold
    const snap = getCachedImageModelsSnapshot(provider);
    discovered = snap.discovered;
    if (!snap.fromLiveCache) {
      const refreshFn =
        provider === "openai"
          ? discoverOpenAIImageModels
          : discoverGeminiImageModels;
      void refreshFn(apiKey).catch(() => {});
    }
  }

  const pinnedFromIntegration =
    integrationCred.modelMode === "pinned" && integrationCred.pinnedModel
      ? integrationCred.pinnedModel
      : null;
  const pinnedFromLegacy =
    provider === "openai" ? config.openaiImageModel : config.geminiImageModel;
  const pinned = pinnedFromIntegration || pinnedFromLegacy;
  const fallbacks =
    provider === "openai"
      ? FALLBACK_OPENAI_IMAGE_MODELS
      : FALLBACK_GEMINI_IMAGE_MODELS;

  const seen = new Set<string>();
  const ordered: string[] = [];

  const pushUnique = (id?: string) => {
    const clean = (id || "").trim();
    if (!clean || clean === "auto" || seen.has(clean)) return;
    seen.add(clean);
    ordered.push(clean);
  };

  if (pinned && pinned !== "auto") {
    pushUnique(pinned);
  }
  for (const m of discovered) {
    pushUnique(m.id);
  }
  for (const fb of fallbacks) {
    pushUnique(fb);
  }

  const limit = options?.maxCandidates ?? 4;
  return ordered.slice(0, limit);
}

/**
 * Registra en `AI_PROVIDER_HEALTH` y envía una alerta por correo al admin (máx 1 cada 6 h)
 * cuando un proveedor falla durante la generación dual de retratos.
 */
export async function reportAiProviderDegradation(params: {
  provider: AiImageProvider;
  reason: string;
}): Promise<void> {
  if (!isDatabaseConfigured()) return;

  try {
    const nowIso = new Date().toISOString();
    const cleanReason = (params.reason || "Error desconocido en proveedor IA")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 320);

    const isHardAuthOrQuota =
      cleanReason.includes("401") ||
      cleanReason.toLowerCase().includes("insufficient_quota") ||
      cleanReason.toLowerCase().includes("api_key_invalid");
    await recordIntegrationFailure(
      params.provider,
      cleanReason,
      isHardAuthOrQuota ? "error" : "degraded",
    );

    const existing = await prisma.platformSetting
      .findUnique({ where: { key: "AI_PROVIDER_HEALTH" } })
      .catch(() => null);

    const current: AiProviderHealthState = {
      activeAlert: false,
      alertCount: 0,
      lastAlertAt: null,
      lastEmailSentAt: null,
      lastProvider: params.provider,
      lastReason: "",
      lastReporterEmail: null,
      resolvedAt: null,
      resolvedBy: null,
      ...((existing?.value && typeof existing.value === "object"
        ? existing.value
        : {}) as Partial<AiProviderHealthState>),
    };

    const lastEmailTime = current.lastEmailSentAt
      ? new Date(current.lastEmailSentAt).getTime()
      : 0;
    const shouldSendEmail =
      !lastEmailTime || Date.now() - lastEmailTime >= DEGRADATION_EMAIL_COOLDOWN_MS;

    const nextState: AiProviderHealthState = {
      ...current,
      activeAlert: true,
      alertCount: (current.alertCount || 0) + 1,
      lastAlertAt: nowIso,
      lastEmailSentAt: shouldSendEmail ? nowIso : current.lastEmailSentAt,
      lastProvider: params.provider,
      lastReason: cleanReason,
      lastReporterEmail: "Monitor Automático IA",
    };

    await prisma.platformSetting.upsert({
      where: { key: "AI_PROVIDER_HEALTH" },
      update: {
        value: nextState as any,
        category: "notifications",
        description:
          "Estado y alertas de créditos/cuota y modelos de los motores de IA (OpenAI / Gemini)",
      },
      create: {
        key: "AI_PROVIDER_HEALTH",
        value: nextState as any,
        category: "notifications",
        description:
          "Estado y alertas de créditos/cuota y modelos de los motores de IA (OpenAI / Gemini)",
      },
    });

    if (!shouldSendEmail) return;

    const settings = await getPlatformSettings();
    const adminEmails =
      settings.ADMIN_NOTIFICATION_EMAILS.emails?.filter((e) =>
        e.includes("@"),
      ) || [];
    const adminEmail = adminEmails[0] || "apolenaperu@gmail.com";
    const ccEmails = adminEmails.slice(1);
    const appUrl = resolveAppUrl();
    const subject = `[ALERTA MOTOR IA] Fallo en ${params.provider.toUpperCase()} — Apolena`;
    const emailData = {
      provider: params.provider,
      reason: cleanReason,
      alert_count: nextState.alertCount,
      reporter: "Monitor Automático de Generación Dual",
      reported_at: nowIso,
      app_url: appUrl,
    };

    const queueRow = await prisma.emailQueue.create({
      data: {
        to_email: adminEmail,
        cc: ccEmails,
        subject,
        template: "ai_quota_alert",
        data: emailData,
        status: "pending",
      },
    });

    const dispatch = await dispatchEmailWithResend({
      to: adminEmail,
      cc: ccEmails,
      subject,
      template: "ai_quota_alert",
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
  } catch (err) {
    console.warn("[ai-model-registry] Degradation alert warning:", err);
  }
}
