/**
 * Servicio Centralizado de Integraciones & APIs Externas (`api_integrations`)
 *
 * - Gestiona credenciales cifradas (AES-256-GCM) con fallback transparente a `.env`.
 * - Soporta categorías extensibles (ai_image, email, marketing, payments, logistics, messaging, other).
 * - Provee resolución cacheada en memoria (60 s), auto-resolución de alertas cuando un
 *   motor vuelve a responder con éxito y pruebas de conectividad en vivo por proveedor.
 */

import { prisma, isDatabaseConfigured } from "@/lib/prisma";
import {
  decryptSecret,
  encryptSecret,
  maskSecretHint,
} from "@/lib/crypto-secrets";
import type { AiProviderHealthState } from "@/app/api/ai-quota-alert/route";

export type IntegrationCategory =
  | "ai_image"
  | "email"
  | "marketing"
  | "auth"
  | "payments"
  | "logistics"
  | "messaging"
  | "other";

export type IntegrationHealthStatus =
  | "healthy"
  | "degraded"
  | "error"
  | "unconfigured";

export type IntegrationKeySource = "database" | "env" | "none";

export interface SafeApiIntegrationDto {
  id: string;
  slug: string;
  name: string;
  category: IntegrationCategory;
  description: string | null;
  isEnabled: boolean;
  isSystem: boolean;
  priority: number;
  hasDatabaseKey: boolean;
  hasEnvKey: boolean;
  keySource: IntegrationKeySource;
  maskedKey: string | null;
  envVarName: string | null;
  modelMode: "auto" | "pinned";
  pinnedModel: string | null;
  activeModel: string | null;
  billingUrl: string | null;
  docsUrl: string | null;
  config: Record<string, unknown>;
  healthStatus: IntegrationHealthStatus;
  lastCheckedAt: string | null;
  lastUsedAt: string | null;
  lastError: string | null;
  lastErrorAt: string | null;
  errorCount: number;
  updatedBy: string | null;
  updatedAt: string;
}

export interface ResolvedIntegrationCredential {
  slug: string;
  isEnabled: boolean;
  apiKey: string;
  source: IntegrationKeySource;
  modelMode: "auto" | "pinned";
  pinnedModel: string | null;
  config: Record<string, unknown>;
}

export const INTEGRATION_CATEGORY_META: Record<
  IntegrationCategory,
  { label: string; shortLabel: string }
> = {
  ai_image: { label: "Motores IA", shortLabel: "IA" },
  email: { label: "Correo Transaccional", shortLabel: "Correo" },
  marketing: { label: "Marketing y Tracking", shortLabel: "Marketing" },
  auth: { label: "Autenticación", shortLabel: "Auth" },
  payments: { label: "Pasarelas de Pago", shortLabel: "Pagos" },
  logistics: { label: "Logística y Couriers", shortLabel: "Logística" },
  messaging: { label: "Mensajería y WhatsApp", shortLabel: "Mensajería" },
  other: { label: "Otras Herramientas", shortLabel: "Otros" },
};

interface SystemSeedSpec {
  slug: string;
  name: string;
  category: IntegrationCategory;
  description: string;
  priority: number;
  envVarName: string;
  billingUrl: string;
  docsUrl: string;
}

const SYSTEM_INTEGRATIONS_SEED: SystemSeedSpec[] = [
  {
    slug: "openai",
    name: "OpenAI Studio",
    category: "ai_image",
    description:
      "Propuesta 1 (Óleo Fine Art) y análisis fisonómico de mascotas.",
    priority: 1,
    envVarName: "OPENAI_API_KEY",
    billingUrl:
      "https://platform.openai.com/settings/organization/billing/overview",
    docsUrl: "https://platform.openai.com/docs/guides/image-generation",
  },
  {
    slug: "gemini",
    name: "Google Gemini",
    category: "ai_image",
    description:
      "Propuesta 2 (Detalle y Luminosidad), validación visual de fotos y Juez de Calidad IA.",
    priority: 2,
    envVarName: "GEMINI_API_KEY",
    billingUrl: "https://aistudio.google.com/apikey",
    docsUrl: "https://ai.google.dev/gemini-api/docs/image-generation",
  },
  {
    slug: "resend",
    name: "Resend Email",
    category: "email",
    description:
      "Envío de correos transaccionales de órdenes, tracking, recuperación de retratos y taller.",
    priority: 10,
    envVarName: "RESEND_API_KEY",
    billingUrl: "https://resend.com/overview",
    docsUrl: "https://resend.com/docs",
  },
  {
    slug: "meta_capi",
    name: "Meta Conversions API",
    category: "marketing",
    description:
      "Tracking híbrido (Meta Pixel + CAPI server-side) de eventos Purchase, InitiateCheckout y ViewContent.",
    priority: 20,
    envVarName: "FACEBOOK_PIXEL_ACCESS_TOKEN",
    billingUrl: "https://business.facebook.com/events_manager2",
    docsUrl: "https://developers.facebook.com/docs/marketing-api/conversions-api",
  },
  {
    slug: "google_analytics",
    name: "Google Analytics & GTM",
    category: "marketing",
    description:
      "Google Tag Manager (GTM) y Google Analytics 4 (GA4) para analítica de tráfico y embudo de conversión.",
    priority: 21,
    envVarName: "",
    billingUrl: "https://analytics.google.com/",
    docsUrl: "https://tagmanager.google.com/",
  },
  {
    slug: "google_oauth",
    name: "Google OAuth 2.0",
    category: "auth",
    description:
      "Inicio de sesión directo con Google sobre el dominio oficial de Apolena.",
    priority: 30,
    envVarName: "GOOGLE_CLIENT_SECRET",
    billingUrl: "https://console.cloud.google.com/apis/credentials",
    docsUrl: "https://developers.google.com/identity/protocols/oauth2",
  },
];

const CREDENTIAL_CACHE_TTL_MS = 60 * 1000; // 60 s
const credentialCache = new Map<
  string,
  { value: ResolvedIntegrationCredential; fetchedAt: number }
>();
let seededOnce = false;
let seedPromise: Promise<void> | null = null;

export function invalidateIntegrationCache(slug?: string): void {
  if (slug) {
    credentialCache.delete(slug.toLowerCase());
  } else {
    credentialCache.clear();
  }
}

function readValidEnvVar(envVarName?: string | null): string {
  if (!envVarName) return "";
  const val = (process.env[envVarName] || "").trim();
  if (!val || val.includes("your_") || val.includes("YOUR_") || val.includes("...")) {
    return "";
  }
  return val;
}

/**
 * Garantiza de forma idempotente que existan las integraciones base de Apolena en `api_integrations`.
 * Usa una sola lectura de slugs + createMany para evitar 13 round-trips secuenciales en arranque frío.
 */
export async function ensureDefaultIntegrationsSeeded(): Promise<void> {
  if (seededOnce || !isDatabaseConfigured()) return;
  if (seedPromise) return seedPromise;

  seedPromise = (async () => {
    try {
      const existing = await prisma.apiIntegration.findMany({
        select: { slug: true },
      });
      const existingSlugs = new Set(existing.map((r) => r.slug));
      const missing = SYSTEM_INTEGRATIONS_SEED.filter(
        (spec) => !existingSlugs.has(spec.slug),
      );
      if (missing.length > 0) {
        await prisma.apiIntegration.createMany({
          data: missing.map((spec) => {
            const hasEnv = Boolean(readValidEnvVar(spec.envVarName));
            return {
              slug: spec.slug,
              name: spec.name,
              category: spec.category,
              description: spec.description,
              is_enabled: true,
              is_system: true,
              priority: spec.priority,
              env_var_name: spec.envVarName,
              model_mode: "auto",
              billing_url: spec.billingUrl,
              docs_url: spec.docsUrl,
              health_status: hasEnv ? "healthy" : "unconfigured",
              config: {},
            };
          }),
          skipDuplicates: true,
        });
      }
      seededOnce = true;
    } catch (err) {
      console.warn("[integrations-service] Seed warning:", err);
    } finally {
      seedPromise = null;
    }
  })();

  return seedPromise;
}

function toSafeDto(row: any): SafeApiIntegrationDto {
  const envVal = readValidEnvVar(row.env_var_name);
  const hasDatabaseKey = Boolean(row.api_key_encrypted);
  const hasEnvKey = Boolean(envVal);
  const cfg =
    row.config && typeof row.config === "object" && !Array.isArray(row.config)
      ? (row.config as Record<string, unknown>)
      : {};

  // Integraciones basadas en IDs públicos (sin secreto API Key obligatorio)
  const isPublicIdIntegration = row.slug === "google_analytics";
  const effectiveGtmId =
    (typeof cfg.gtmId === "string" && cfg.gtmId.trim()) ||
    process.env.NEXT_PUBLIC_GTM_ID?.trim() ||
    "";
  const effectiveGaId =
    (typeof cfg.gaMeasurementId === "string" && cfg.gaMeasurementId.trim()) ||
    process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID?.trim() ||
    "";

  const keySource: IntegrationKeySource = isPublicIdIntegration
    ? typeof cfg.gtmId === "string" || typeof cfg.gaMeasurementId === "string"
      ? "database"
      : effectiveGtmId || effectiveGaId
        ? "env"
        : "none"
    : hasDatabaseKey
      ? "database"
      : hasEnvKey
        ? "env"
        : "none";

  const maskedKey = isPublicIdIntegration
    ? [effectiveGtmId, effectiveGaId].filter(Boolean).join(" · ") || null
    : hasDatabaseKey
      ? row.api_key_hint || "••••••••"
      : hasEnvKey
        ? maskSecretHint(envVal)
        : null;

  const rawStatus = String(row.health_status || "unconfigured");
  let healthStatus: IntegrationHealthStatus =
    rawStatus === "healthy" ||
    rawStatus === "degraded" ||
    rawStatus === "error" ||
    rawStatus === "unconfigured"
      ? rawStatus
      : "unconfigured";

  if (keySource === "none") {
    healthStatus = "unconfigured";
  } else if (healthStatus === "unconfigured") {
    healthStatus = "healthy";
  }

  const rawCat = String(row.category || "other") as IntegrationCategory;
  const category: IntegrationCategory =
    rawCat in INTEGRATION_CATEGORY_META ? rawCat : "other";

  const safeConfig: Record<string, unknown> = { ...cfg };
  const hasWebhookSecret = Boolean(
    (typeof cfg.webhookSecretEncrypted === "string" &&
      cfg.webhookSecretEncrypted.trim()) ||
      (typeof cfg.webhookSecret === "string" && cfg.webhookSecret.trim()),
  );
  const webhookSecretHint =
    typeof cfg.webhookSecretHint === "string" && cfg.webhookSecretHint.trim()
      ? cfg.webhookSecretHint.trim()
      : typeof cfg.webhookSecret === "string" && cfg.webhookSecret.trim()
        ? maskSecretHint(cfg.webhookSecret.trim())
        : null;
  delete safeConfig.webhookSecret;
  delete safeConfig.webhookSecretEncrypted;
  if (hasWebhookSecret) {
    safeConfig.hasWebhookSecret = true;
    safeConfig.webhookSecretHint = webhookSecretHint;
  } else {
    delete safeConfig.hasWebhookSecret;
    delete safeConfig.webhookSecretHint;
  }

  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    category,
    description: row.description ?? null,
    isEnabled: Boolean(row.is_enabled),
    isSystem: Boolean(row.is_system),
    priority: Number(row.priority || 0),
    hasDatabaseKey,
    hasEnvKey,
    keySource,
    maskedKey,
    envVarName: row.env_var_name ?? null,
    modelMode: row.model_mode === "pinned" ? "pinned" : "auto",
    pinnedModel: row.pinned_model ?? null,
    activeModel: row.active_model ?? null,
    billingUrl: row.billing_url ?? null,
    docsUrl: row.docs_url ?? null,
    config: safeConfig,
    healthStatus,
    lastCheckedAt: row.last_checked_at
      ? new Date(row.last_checked_at).toISOString()
      : null,
    lastUsedAt: row.last_used_at
      ? new Date(row.last_used_at).toISOString()
      : null,
    lastError: row.last_error ?? null,
    lastErrorAt: row.last_error_at
      ? new Date(row.last_error_at).toISOString()
      : null,
    errorCount: Number(row.error_count || 0),
    updatedBy: row.updated_by ?? null,
    updatedAt: row.updated_at
      ? new Date(row.updated_at).toISOString()
      : new Date().toISOString(),
  };
}

export async function listApiIntegrations(): Promise<SafeApiIntegrationDto[]> {
  if (!isDatabaseConfigured()) return [];
  await ensureDefaultIntegrationsSeeded();
  const rows = await prisma.apiIntegration.findMany({
    orderBy: [{ priority: "asc" }, { created_at: "asc" }],
  });
  return rows.map(toSafeDto);
}

/**
 * Resuelve la credencial activa de una integración en runtime (BD cifrada -> fallback .env).
 * Cachea 60 segundos en memoria y se invalida al guardar cambios desde /dashboard.
 */
export async function resolveIntegrationCredential(
  slug: string,
  options?: { forceRefresh?: boolean },
): Promise<ResolvedIntegrationCredential> {
  const key = slug.trim().toLowerCase();
  const cached = credentialCache.get(key);
  if (
    !options?.forceRefresh &&
    cached &&
    Date.now() - cached.fetchedAt < CREDENTIAL_CACHE_TTL_MS
  ) {
    return cached.value;
  }

  const defaultSpec = SYSTEM_INTEGRATIONS_SEED.find((s) => s.slug === key);

  if (isDatabaseConfigured()) {
    try {
      await ensureDefaultIntegrationsSeeded();
      const row = await prisma.apiIntegration.findUnique({
        where: { slug: key },
      });
      if (row) {
        const dbSecret = row.api_key_encrypted
          ? decryptSecret(row.api_key_encrypted)
          : null;
        const envSecret = readValidEnvVar(
          row.env_var_name || defaultSpec?.envVarName,
        );
        const apiKey = dbSecret || envSecret || "";
        const source: IntegrationKeySource = dbSecret
          ? "database"
          : envSecret
            ? "env"
            : "none";

        const resolvedConfig: Record<string, unknown> =
          row.config &&
          typeof row.config === "object" &&
          !Array.isArray(row.config)
            ? { ...(row.config as Record<string, unknown>) }
            : {};
        if (
          typeof resolvedConfig.webhookSecretEncrypted === "string" &&
          resolvedConfig.webhookSecretEncrypted.trim()
        ) {
          const decryptedWebhookSecret = decryptSecret(
            resolvedConfig.webhookSecretEncrypted,
          );
          if (decryptedWebhookSecret) {
            resolvedConfig.webhookSecret = decryptedWebhookSecret;
          }
        }

        const resolved: ResolvedIntegrationCredential = {
          slug: key,
          isEnabled: Boolean(row.is_enabled),
          apiKey: row.is_enabled ? apiKey : "",
          source,
          modelMode: row.model_mode === "pinned" ? "pinned" : "auto",
          pinnedModel: row.pinned_model ?? null,
          config: resolvedConfig,
        };
        credentialCache.set(key, { value: resolved, fetchedAt: Date.now() });
        return resolved;
      }
    } catch (err) {
      console.warn(`[integrations-service] Resolve ${key} warning:`, err);
    }
  }

  const fallbackEnv = readValidEnvVar(defaultSpec?.envVarName);
  const fallback: ResolvedIntegrationCredential = {
    slug: key,
    isEnabled: true,
    apiKey: fallbackEnv,
    source: fallbackEnv ? "env" : "none",
    modelMode: "auto",
    pinnedModel: null,
    config: {},
  };
  credentialCache.set(key, { value: fallback, fetchedAt: Date.now() });
  return fallback;
}

export async function upsertApiIntegration(
  payload: {
    id?: string;
    slug: string;
    name: string;
    category: IntegrationCategory;
    description?: string | null;
    isEnabled?: boolean;
    priority?: number;
    apiKey?: string; // si se envía no vacío, cifra y guarda en BD
    clearDatabaseKey?: boolean; // vuelve a usar .env
    envVarName?: string | null;
    modelMode?: "auto" | "pinned";
    pinnedModel?: string | null;
    billingUrl?: string | null;
    docsUrl?: string | null;
    config?: Record<string, unknown>;
  },
  updatedBy: string,
): Promise<SafeApiIntegrationDto> {
  await ensureDefaultIntegrationsSeeded();

  const normalizedSlug = payload.slug
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "_")
    .replace(/^_+|_+$/g, "");

  if (!normalizedSlug || normalizedSlug.length < 2) {
    throw new Error("El identificador (slug) debe tener al menos 2 caracteres.");
  }

  const existing = payload.id
    ? await prisma.apiIntegration.findUnique({ where: { id: payload.id } })
    : await prisma.apiIntegration.findUnique({
        where: { slug: normalizedSlug },
      });

  if (!payload.id && existing) {
    throw new Error(
      `Ya existe una integración registrada con el identificador "${normalizedSlug}". Edítala o elige otro identificador.`,
    );
  }

  const keyPatch: {
    api_key_encrypted?: string | null;
    api_key_hint?: string | null;
  } = {};

  if (payload.clearDatabaseKey) {
    keyPatch.api_key_encrypted = null;
    keyPatch.api_key_hint = null;
  } else if (typeof payload.apiKey === "string" && payload.apiKey.trim()) {
    const rawKey = payload.apiKey.trim();
    keyPatch.api_key_encrypted = encryptSecret(rawKey);
    keyPatch.api_key_hint = maskSecretHint(rawKey);
  }

  const envVarName =
    payload.envVarName !== undefined
      ? payload.envVarName?.trim() || null
      : existing?.env_var_name ?? null;

  const modelMode =
    payload.modelMode === "pinned" && payload.pinnedModel?.trim()
      ? "pinned"
      : "auto";
  const pinnedModel =
    modelMode === "pinned" ? payload.pinnedModel?.trim() || null : null;

  const hasAnyKey = Boolean(
    keyPatch.api_key_encrypted !== undefined
      ? keyPatch.api_key_encrypted
      : existing?.api_key_encrypted,
  ) || Boolean(readValidEnvVar(envVarName));

  const existingCfg =
    existing?.config &&
    typeof existing.config === "object" &&
    !Array.isArray(existing.config)
      ? (existing.config as Record<string, unknown>)
      : {};
  const nextPersistedConfig: Record<string, unknown> =
    payload.config !== undefined ? { ...payload.config } : { ...existingCfg };
  delete nextPersistedConfig.hasWebhookSecret;
  delete nextPersistedConfig.webhookSecretHint;
  delete nextPersistedConfig.webhookSecretEncrypted;

  const incomingWebhookSecret =
    typeof nextPersistedConfig.webhookSecret === "string"
      ? nextPersistedConfig.webhookSecret.trim()
      : "";
  delete nextPersistedConfig.webhookSecret;

  if (incomingWebhookSecret) {
    nextPersistedConfig.webhookSecretEncrypted = encryptSecret(
      incomingWebhookSecret,
    );
    nextPersistedConfig.webhookSecretHint = maskSecretHint(
      incomingWebhookSecret,
    );
  } else if (
    typeof existingCfg.webhookSecretEncrypted === "string" &&
    existingCfg.webhookSecretEncrypted.trim()
  ) {
    nextPersistedConfig.webhookSecretEncrypted =
      existingCfg.webhookSecretEncrypted;
    if (typeof existingCfg.webhookSecretHint === "string") {
      nextPersistedConfig.webhookSecretHint = existingCfg.webhookSecretHint;
    }
  } else if (
    typeof existingCfg.webhookSecret === "string" &&
    existingCfg.webhookSecret.trim()
  ) {
    nextPersistedConfig.webhookSecretEncrypted = encryptSecret(
      existingCfg.webhookSecret.trim(),
    );
    nextPersistedConfig.webhookSecretHint = maskSecretHint(
      existingCfg.webhookSecret.trim(),
    );
  }

  const saved = existing
    ? await prisma.apiIntegration.update({
        where: { id: existing.id },
        data: {
          name: payload.name.trim(),
          category: payload.category,
          description:
            payload.description !== undefined
              ? payload.description?.trim() || null
              : existing.description,
          is_enabled:
            payload.isEnabled !== undefined
              ? payload.isEnabled
              : existing.is_enabled,
          priority:
            payload.priority !== undefined
              ? payload.priority
              : existing.priority,
          ...keyPatch,
          env_var_name: envVarName,
          model_mode: modelMode,
          pinned_model: pinnedModel,
          billing_url:
            payload.billingUrl !== undefined
              ? payload.billingUrl?.trim() || null
              : existing.billing_url,
          docs_url:
            payload.docsUrl !== undefined
              ? payload.docsUrl?.trim() || null
              : existing.docs_url,
          config: nextPersistedConfig as any,
          health_status: hasAnyKey
            ? existing.health_status === "unconfigured"
              ? "healthy"
              : existing.health_status
            : "unconfigured",
          updated_by: updatedBy,
        },
      })
    : await prisma.apiIntegration.create({
        data: {
          slug: normalizedSlug,
          name: payload.name.trim(),
          category: payload.category,
          description: payload.description?.trim() || null,
          is_enabled: payload.isEnabled ?? true,
          is_system: false,
          priority: payload.priority ?? 50,
          api_key_encrypted: keyPatch.api_key_encrypted ?? null,
          api_key_hint: keyPatch.api_key_hint ?? null,
          env_var_name: envVarName,
          model_mode: modelMode,
          pinned_model: pinnedModel,
          billing_url: payload.billingUrl?.trim() || null,
          docs_url: payload.docsUrl?.trim() || null,
          config: nextPersistedConfig as any,
          health_status: hasAnyKey ? "healthy" : "unconfigured",
          updated_by: updatedBy,
        },
      });

  invalidateIntegrationCache(saved.slug);
  return toSafeDto(saved);
}

export async function deleteCustomApiIntegration(id: string): Promise<void> {
  const existing = await prisma.apiIntegration.findUnique({ where: { id } });
  if (!existing) {
    throw new Error("La integración no existe.");
  }
  if (existing.is_system) {
    throw new Error(
      "Las integraciones nativas de Apolena no se pueden eliminar; puedes pausarlas o cambiar su API Key.",
    );
  }
  await prisma.apiIntegration.delete({ where: { id } });
  invalidateIntegrationCache(existing.slug);
}

/**
 * Registra éxito en un proveedor y auto-resuelve cualquier alerta previa del mismo proveedor.
 */
export async function recordIntegrationSuccess(
  slug: string,
  options?: { activeModel?: string; checked?: boolean },
): Promise<void> {
  if (!isDatabaseConfigured()) return;
  const key = slug.trim().toLowerCase();
  const now = new Date();

  try {
    await ensureDefaultIntegrationsSeeded();
    await prisma.apiIntegration
      .update({
        where: { slug: key },
        data: {
          health_status: "healthy",
          last_error: null,
          error_count: 0,
          ...(options?.checked
            ? { last_checked_at: now }
            : { last_used_at: now }),
          ...(options?.activeModel
            ? { active_model: options.activeModel }
            : {}),
        },
      })
      .catch(() => null);

    // Auto-resolver banner AI_PROVIDER_HEALTH si la alerta activa correspondía a este proveedor
    if (key === "openai" || key === "gemini") {
      const setting = await prisma.platformSetting
        .findUnique({ where: { key: "AI_PROVIDER_HEALTH" } })
        .catch(() => null);
      if (setting?.value && typeof setting.value === "object") {
        const current = setting.value as Partial<AiProviderHealthState>;
        if (
          current.activeAlert &&
          (current.lastProvider || "").toLowerCase().includes(key)
        ) {
          const resolved: AiProviderHealthState = {
            activeAlert: false,
            alertCount: 0,
            lastAlertAt: current.lastAlertAt ?? null,
            lastEmailSentAt: current.lastEmailSentAt ?? null,
            lastProvider: current.lastProvider || key,
            lastReason: "",
            lastReporterEmail: current.lastReporterEmail ?? null,
            resolvedAt: now.toISOString(),
            resolvedBy: "Auto-recuperación del motor",
          };
          await prisma.platformSetting
            .update({
              where: { key: "AI_PROVIDER_HEALTH" },
              data: { value: resolved as any },
            })
            .catch(() => null);
        }
      }
    }
  } catch (err) {
    console.warn(`[integrations-service] recordSuccess(${key}) warning:`, err);
  }
}

export async function recordIntegrationFailure(
  slug: string,
  reason: string,
  severity: "degraded" | "error" = "degraded",
): Promise<void> {
  if (!isDatabaseConfigured()) return;
  const key = slug.trim().toLowerCase();
  const cleanReason = (reason || "Error en proveedor externo")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 320);

  try {
    await ensureDefaultIntegrationsSeeded();
    await prisma.apiIntegration
      .update({
        where: { slug: key },
        data: {
          health_status: severity,
          last_error: cleanReason,
          last_error_at: new Date(),
          error_count: { increment: 1 },
        },
      })
      .catch(() => null);
  } catch (err) {
    console.warn(`[integrations-service] recordFailure(${key}) warning:`, err);
  }
}

/**
 * Ejecuta una prueba de conectividad real (solo lectura, costo $0) contra el proveedor.
 */
export async function testIntegrationConnection(slug: string): Promise<{
  ok: boolean;
  message: string;
  activeModel?: string | null;
  discoveredModels?: Array<{
    id: string;
    displayName?: string;
    shutdownDate?: string | null;
  }>;
}> {
  const key = slug.trim().toLowerCase();
  const cred = await resolveIntegrationCredential(key, { forceRefresh: true });

  if (!cred.isEnabled) {
    return {
      ok: false,
      message: "La integración está pausada. Actívala para probar la conexión.",
    };
  }

  if (key === "google_analytics") {
    const gtmId =
      (typeof cred.config?.gtmId === "string" ? cred.config.gtmId.trim() : "") ||
      process.env.NEXT_PUBLIC_GTM_ID?.trim() ||
      "";
    const gaId =
      (typeof cred.config?.gaMeasurementId === "string"
        ? cred.config.gaMeasurementId.trim()
        : "") ||
      process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID?.trim() ||
      "";
    if (!gtmId && !gaId) {
      await recordIntegrationFailure(
        key,
        "Falta configurar GTM ID o GA4 Measurement ID.",
        "degraded",
      );
      return {
        ok: false,
        message: "Configura al menos GTM ID (GTM-...) o GA4 ID (G-...).",
      };
    }
    if (gtmId && !/^GTM-[A-Z0-9]+$/i.test(gtmId)) {
      return { ok: false, message: `Formato inválido de GTM ID: "${gtmId}".` };
    }
    if (gaId && !/^G-[A-Z0-9]+$/i.test(gaId)) {
      return { ok: false, message: `Formato inválido de GA4 ID: "${gaId}".` };
    }
    await recordIntegrationSuccess(key, { checked: true });
    return {
      ok: true,
      message: `IDs válidos activos (${[gtmId, gaId].filter(Boolean).join(" · ")}).`,
    };
  }

  if (key === "google_oauth") {
    const clientId =
      (typeof cred.config?.clientId === "string"
        ? cred.config.clientId.trim()
        : "") ||
      process.env.GOOGLE_CLIENT_ID?.trim() ||
      "";
    if (!clientId || !cred.apiKey) {
      await recordIntegrationFailure(
        key,
        "Falta GOOGLE_CLIENT_ID o GOOGLE_CLIENT_SECRET.",
        "error",
      );
      return {
        ok: false,
        message:
          "Falta configurar Client ID o Client Secret para Google OAuth 2.0.",
      };
    }
    await recordIntegrationSuccess(key, { checked: true });
    return {
      ok: true,
      message: `Credenciales de Google OAuth 2.0 activas (Client ID: ${clientId.slice(0, 14)}…).`,
    };
  }

  if (!cred.apiKey) {
    await recordIntegrationFailure(
      key,
      "No hay API Key configurada en base de datos ni en variables de entorno.",
      "error",
    );
    return {
      ok: false,
      message:
        "No hay API Key configurada (ni en base de datos ni en .env).",
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);

  try {
    if (key === "culqi") {
      const publicKey =
        (typeof cred.config?.publicKey === "string"
          ? cred.config.publicKey.trim()
          : "") ||
        process.env.NEXT_PUBLIC_CULQI_PUBLIC_KEY?.trim() ||
        "";
      if (!publicKey) {
        clearTimeout(timer);
        await recordIntegrationFailure(
          key,
          "Falta la Llave Pública de Culqi (pk_test_... o pk_live_...).",
          "error",
        );
        return {
          ok: false,
          message:
            "Ingresa tu Llave Pública de Culqi (pk_test_... o pk_live_...) en Configurar.",
        };
      }
      const pkTest = publicKey.startsWith("pk_test_");
      const pkLive = publicKey.startsWith("pk_live_");
      const skTest = cred.apiKey.startsWith("sk_test_");
      const skLive = cred.apiKey.startsWith("sk_live_");
      if ((pkTest && skLive) || (pkLive && skTest)) {
        clearTimeout(timer);
        await recordIntegrationFailure(
          key,
          "Llave pública y llave secreta pertenecen a ambientes distintos (Test vs Live).",
          "error",
        );
        return {
          ok: false,
          message:
            "Las llaves de Culqi no coinciden: usa ambas de Sandbox (pk_test / sk_test) o ambas de Producción (pk_live / sk_live).",
        };
      }

      const res = await fetch("https://api.culqi.com/v2/charges?limit=1", {
        headers: { Authorization: `Bearer ${cred.apiKey}` },
        signal: controller.signal,
        cache: "no-store",
      });
      clearTimeout(timer);
      if (!res.ok) {
        const errBody = await res.json().catch(() => null);
        const msg =
          errBody?.merchant_message ||
          errBody?.user_message ||
          `Culqi HTTP ${res.status}`;
        await recordIntegrationFailure(
          key,
          msg,
          res.status === 401 || res.status === 403 ? "error" : "degraded",
        );
        return {
          ok: false,
          message:
            res.status === 401 || res.status === 403
              ? "Llave secreta de Culqi (sk_*) inválida o sin permisos."
              : `Culqi respondió HTTP ${res.status}: ${msg}`,
        };
      }
      const envLabel =
        pkLive || skLive ? "Producción (Live)" : "Sandbox (Pruebas)";
      await recordIntegrationSuccess(key, { checked: true });
      return {
        ok: true,
        message: `Conexión exitosa con Culqi en modo ${envLabel}.`,
      };
    }

    if (key === "openai") {
      const res = await fetch("https://api.openai.com/v1/models", {
        headers: { Authorization: `Bearer ${cred.apiKey}` },
        signal: controller.signal,
        cache: "no-store",
      });
      clearTimeout(timer);
      if (!res.ok) {
        const errTxt = (await res.text()).slice(0, 220);
        await recordIntegrationFailure(
          key,
          `OpenAI HTTP ${res.status}: ${errTxt}`,
          res.status === 401 ? "error" : "degraded",
        );
        return {
          ok: false,
          message:
            res.status === 401
              ? "API Key de OpenAI inválida o revocada (HTTP 401)."
              : `OpenAI respondió HTTP ${res.status}.`,
        };
      }
      const { discoverOpenAIImageModels, resolveOrderedImageModels } =
        await import("@/lib/ai-model-registry");
      const discovered = await discoverOpenAIImageModels(cred.apiKey, {
        forceRefresh: true,
      });
      const ordered = await resolveOrderedImageModels("openai", cred.apiKey, {
        forceRefresh: false,
      });
      const activeModel = ordered[0] || discovered[0]?.id || null;
      await recordIntegrationSuccess(key, {
        activeModel: activeModel || undefined,
        checked: true,
      });
      return {
        ok: true,
        message: `Conexión exitosa con OpenAI. ${discovered.length} modelo(s) de imagen activos.`,
        activeModel,
        discoveredModels: discovered,
      };
    }

    if (key === "gemini") {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(cred.apiKey)}&pageSize=100`,
        { signal: controller.signal, cache: "no-store" },
      );
      clearTimeout(timer);
      if (!res.ok) {
        const errTxt = (await res.text()).slice(0, 220);
        await recordIntegrationFailure(
          key,
          `Gemini HTTP ${res.status}: ${errTxt}`,
          res.status === 400 || res.status === 401 ? "error" : "degraded",
        );
        return {
          ok: false,
          message: `Google Gemini rechazó la credencial (HTTP ${res.status}).`,
        };
      }
      const { discoverGeminiImageModels, resolveOrderedImageModels } =
        await import("@/lib/ai-model-registry");
      const discovered = await discoverGeminiImageModels(cred.apiKey, {
        forceRefresh: true,
      });
      const ordered = await resolveOrderedImageModels("gemini", cred.apiKey, {
        forceRefresh: false,
      });
      const activeModel = ordered[0] || discovered[0]?.id || null;
      await recordIntegrationSuccess(key, {
        activeModel: activeModel || undefined,
        checked: true,
      });
      return {
        ok: true,
        message: `Conexión exitosa con Google Gemini. ${discovered.length} modelo(s) de imagen activos.`,
        activeModel,
        discoveredModels: discovered,
      };
    }

    if (key === "resend") {
      const res = await fetch("https://api.resend.com/domains", {
        headers: { Authorization: `Bearer ${cred.apiKey}` },
        signal: controller.signal,
        cache: "no-store",
      });
      clearTimeout(timer);
      const bodyText = await res.text();
      // Resend send-only keys return 401/403 with "restricted to only send emails", which confirms key validity
      const isValidSendOnlyKey =
        (res.status === 401 || res.status === 403) &&
        bodyText.toLowerCase().includes("only send");
      if (res.ok || isValidSendOnlyKey) {
        await recordIntegrationSuccess(key, { checked: true });
        return {
          ok: true,
          message: isValidSendOnlyKey
            ? "Clave Resend válida (modo solo envío activo)."
            : "Conexión exitosa con Resend Email API.",
        };
      }
      await recordIntegrationFailure(
        key,
        `Resend HTTP ${res.status}: ${bodyText.slice(0, 180)}`,
        "error",
      );
      return {
        ok: false,
        message: `Resend rechazó la clave (HTTP ${res.status}).`,
      };
    }

    if (key === "meta_capi") {
      clearTimeout(timer);
      const pixelId =
        (typeof cred.config?.pixelId === "string"
          ? cred.config.pixelId.trim()
          : "") ||
        process.env.NEXT_PUBLIC_FACEBOOK_PIXEL_ID?.trim() ||
        process.env.FACEBOOK_PIXEL_ID?.trim() ||
        "";

      if (!pixelId) {
        await recordIntegrationFailure(
          key,
          "Token presente, pero falta configurar NEXT_PUBLIC_FACEBOOK_PIXEL_ID.",
          "degraded",
        );
        return {
          ok: false,
          message:
            "Token detectado, pero falta NEXT_PUBLIC_FACEBOOK_PIXEL_ID para verificar el Pixel en Meta.",
        };
      }

      const metaController = new AbortController();
      const metaTimer = setTimeout(() => metaController.abort(), 8000);
      try {
        const metaRes = await fetch(
          `https://graph.facebook.com/v21.0/${encodeURIComponent(pixelId)}?fields=id,name&access_token=${encodeURIComponent(cred.apiKey)}`,
          { signal: metaController.signal, cache: "no-store" },
        );
        clearTimeout(metaTimer);
        const metaRaw = await metaRes.text();
        let metaJson: any = {};
        try {
          metaJson = JSON.parse(metaRaw);
        } catch {}

        // Los tokens CAPI de Events Manager solo tienen permiso de envío (POST /events),
        // por lo que GET /{pixel_id} devuelve code 100 "Missing Permission" cuando el token SÍ es válido.
        // En cambio, un token inválido o expirado devuelve code 190 (Invalid OAuth access token).
        const metaErrCode = Number(metaJson?.error?.code || 0);
        const isValidSendOnlyMetaToken =
          !metaRes.ok && metaErrCode === 100;

        if (!metaRes.ok && !isValidSendOnlyMetaToken) {
          await recordIntegrationFailure(
            key,
            `Meta Graph HTTP ${metaRes.status}: ${metaRaw.slice(0, 200)}`,
            metaErrCode === 190 || metaRes.status === 401
              ? "error"
              : "degraded",
          );
          return {
            ok: false,
            message:
              metaErrCode === 190
                ? "El token de Meta CAPI es inválido o ha expirado (código 190)."
                : `Meta Graph API rechazó la credencial (HTTP ${metaRes.status}).`,
          };
        }
        await recordIntegrationSuccess(key, { checked: true });
        return {
          ok: true,
          message: isValidSendOnlyMetaToken
            ? `Token Meta CAPI válido para Pixel #${pixelId} (modo envío de eventos activo).`
            : `Conexión exitosa con Meta Pixel${metaJson?.name ? ` (${metaJson.name})` : ` #${pixelId}`}.`,
        };
      } catch (metaNetErr: any) {
        clearTimeout(metaTimer);
        throw metaNetErr;
      }
    }

    // Integraciones personalizadas con healthCheckUrl opcional en config (con protección SSRF)
    clearTimeout(timer);
    const healthCheckUrl =
      typeof cred.config?.healthCheckUrl === "string"
        ? cred.config.healthCheckUrl.trim()
        : "";
    if (healthCheckUrl) {
      let parsedUrl: URL;
      try {
        parsedUrl = new URL(healthCheckUrl);
      } catch {
        return { ok: false, message: "La URL de healthcheck no es válida." };
      }
      const host = parsedUrl.hostname.toLowerCase();
      const isPrivateHost =
        parsedUrl.protocol !== "https:" ||
        host === "localhost" ||
        host === "::1" ||
        host === "0.0.0.0" ||
        host.endsWith(".local") ||
        /^127\./.test(host) ||
        /^10\./.test(host) ||
        /^192\.168\./.test(host) ||
        /^169\.254\./.test(host) ||
        /^172\.(1[6-9]|2\d|3[01])\./.test(host);
      if (isPrivateHost) {
        return {
          ok: false,
          message:
            "URL de healthcheck rechazada por seguridad (solo endpoints públicos HTTPS).",
        };
      }

      const customController = new AbortController();
      const customTimer = setTimeout(() => customController.abort(), 8000);
      try {
        const customRes = await fetch(parsedUrl.toString(), {
          headers: { Authorization: `Bearer ${cred.apiKey}` },
          signal: customController.signal,
          cache: "no-store",
        });
        clearTimeout(customTimer);
        if (!customRes.ok) {
          await recordIntegrationFailure(
            key,
            `Healthcheck HTTP ${customRes.status}`,
            "degraded",
          );
          return {
            ok: false,
            message: `El endpoint de prueba respondió HTTP ${customRes.status}.`,
          };
        }
      } catch (customErr) {
        clearTimeout(customTimer);
        throw customErr;
      }
    }

    await recordIntegrationSuccess(key, { checked: true });
    return {
      ok: true,
      message: `Credencial activa (${cred.source === "database" ? "cifrada en BD" : "variable .env"}) verificada correctamente.`,
    };
  } catch (err: any) {
    clearTimeout(timer);
    const msg = err?.message || "Timeout o error de red al probar conexión.";
    await recordIntegrationFailure(key, msg, "degraded");
    return { ok: false, message: msg };
  }
}

export interface PublicTrackingConfig {
  gtmId: string;
  gaMeasurementId: string;
  metaPixelId: string;
}

/**
 * Resuelve IDs públicos de tracking (GTM, GA4, Meta Pixel) desde `api_integrations`
 * con fallback transparente a variables de entorno y caché de 60 s.
 */
export async function resolvePublicTrackingConfig(): Promise<PublicTrackingConfig> {
  const [gaCred, metaCred] = await Promise.all([
    resolveIntegrationCredential("google_analytics").catch(() => null),
    resolveIntegrationCredential("meta_capi").catch(() => null),
  ]);

  const gtmId =
    gaCred && !gaCred.isEnabled
      ? ""
      : (typeof gaCred?.config?.gtmId === "string" &&
          gaCred.config.gtmId.trim()) ||
        process.env.NEXT_PUBLIC_GTM_ID?.trim() ||
        "GTM-54JPQQK2";

  const gaMeasurementId =
    gaCred && !gaCred.isEnabled
      ? ""
      : (typeof gaCred?.config?.gaMeasurementId === "string" &&
          gaCred.config.gaMeasurementId.trim()) ||
        process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID?.trim() ||
        "G-QK22TGKT0M";

  const metaPixelId =
    metaCred && !metaCred.isEnabled
      ? ""
      : (typeof metaCred?.config?.pixelId === "string" &&
          metaCred.config.pixelId.trim()) ||
        process.env.NEXT_PUBLIC_FACEBOOK_PIXEL_ID?.trim() ||
        process.env.FACEBOOK_PIXEL_ID?.trim() ||
        "";

  return { gtmId, gaMeasurementId, metaPixelId };
}
