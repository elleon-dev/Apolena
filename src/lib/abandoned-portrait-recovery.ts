import { prisma, isDatabaseConfigured } from "@/lib/prisma";
import { isAdminRole, SUPER_ADMIN_EMAIL } from "@/lib/auth";
import { resolveAppUrl } from "@/lib/app-url";
import { getPlatformSettings, getProducts } from "@/lib/db-service";
import {
  applyPricingDiscountToSizes,
  parseDiscountEndTimestamp,
} from "@/lib/pricing-discounts";
import {
  dispatchEmailWithResend,
  isResendConfiguredAsync,
} from "@/lib/email-service";

export const ABANDONED_RECOVERY_TEMPLATE = "abandoned_portrait_recovery";

const DEFAULT_MIN_AGE_HOURS = 2;
const DEFAULT_MAX_AGE_HOURS = 168; // 7 dias
const DEFAULT_COOLDOWN_HOURS = 72; // 3 dias entre envios al mismo correo
const DEFAULT_LIMIT = 30;
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface RunAbandonedRecoveryOptions {
  minAgeHours?: number;
  maxAgeHours?: number;
  cooldownHours?: number;
  limit?: number;
  dryRun?: boolean;
  allowImmediateTesting?: boolean;
  appUrl?: string;
}

export interface AbandonedRecoveryCandidateSummary {
  jobId: string;
  recipientEmail: string;
  recipientName: string;
  petName: string;
  themeName: string;
  previewImageUrl: string | null;
  resumeUrl: string;
  createdAt: string;
  hoursAgo: number;
  emailQueueId?: string;
  dispatchStatus?: "dry_run" | "sent" | "queued" | "failed";
  error?: string;
}

export interface AbandonedRecoveryResult {
  configured: boolean;
  resendConfigured: boolean;
  dryRun: boolean;
  minAgeHours: number;
  maxAgeHours: number;
  cooldownHours: number;
  scannedJobs: number;
  eligibleCount: number;
  dispatchedCount: number;
  sentCount: number;
  queuedCount: number;
  failedCount: number;
  skippedNoPreview: number;
  skippedAlreadyOrdered: number;
  skippedAlreadyNotifiedJob: number;
  skippedCooldown: number;
  skippedDuplicateUser: number;
  funnelMetrics: {
    anonymousCompletedLast7d: number;
    anonymousCompletedLast30d: number;
    registeredCompletedLast7d: number;
  };
  promo: {
    badge: string | null;
    startingPricePen: number | null;
    originalPricePen: number | null;
    endsLabel: string | null;
  };
  candidates: AbandonedRecoveryCandidateSummary[];
  errors: string[];
}

function clampNumber(
  value: unknown,
  fallback: number,
  min: number,
  max: number,
): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

function humanizeSlug(slug: string): string {
  const cleaned = slug
    .replace(/[-_]+/g, " ")
    .trim();
  if (!cleaned) return "Personalizado";
  return cleaned
    .split(/\s+/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

/**
 * Resuelve UNICAMENTE la URL de vista previa con marca de agua.
 * Nunca accede a hd_output_image_url ni a settings.master_variants.
 */
function resolveSafeWatermarkedPreviewUrl(
  job: {
    output_image_url: string | null;
    variants: unknown;
  },
  appUrl: string,
): string | null {
  const rawCandidates: string[] = [];
  if (typeof job.output_image_url === "string" && job.output_image_url.trim()) {
    rawCandidates.push(job.output_image_url.trim());
  }
  if (Array.isArray(job.variants)) {
    for (const v of job.variants as Array<{ imageUrl?: unknown }>) {
      if (typeof v?.imageUrl === "string" && v.imageUrl.trim()) {
        rawCandidates.push(v.imageUrl.trim());
      }
    }
  }

  for (const candidate of rawCandidates) {
    const lower = candidate.toLowerCase();
    if (lower.startsWith("data:") || lower.includes("/masters/")) {
      continue;
    }
    if (candidate.startsWith("https://") || candidate.startsWith("http://")) {
      return candidate;
    }
    if (candidate.startsWith("/")) {
      return `${appUrl}${candidate}`;
    }
  }

  return null;
}

function formatPeruPromoEndsLabel(endsAt?: string | null): string | null {
  if (!endsAt) return null;
  const ms = parseDiscountEndTimestamp(endsAt);
  if (ms === null) return null;
  try {
    const formatted = new Intl.DateTimeFormat("es-PE", {
      timeZone: "America/Lima",
      day: "numeric",
      month: "short",
    }).format(new Date(ms));
    return `Promoción válida hasta el ${formatted}`;
  } catch {
    return null;
  }
}

function buildWhatsappHelpUrl(rawPhone?: string | null): string | null {
  const digits = String(rawPhone || "51993920853").replace(/\D/g, "");
  if (!digits) return null;
  const fullDigits = digits.startsWith("51") ? digits : `51${digits}`;
  const text = encodeURIComponent(
    "Hola Apolena, guardé mi retrato personalizado y tengo una consulta sobre medidas o marcos.",
  );
  return `https://wa.me/${fullDigits}?text=${text}`;
}

export async function runAbandonedPortraitRecovery(
  options: RunAbandonedRecoveryOptions = {},
): Promise<AbandonedRecoveryResult> {
  const minAllowedHours = options.allowImmediateTesting ? 0 : 1;
  const minAgeHours = clampNumber(
    options.minAgeHours,
    DEFAULT_MIN_AGE_HOURS,
    minAllowedHours,
    72,
  );
  const maxAgeHours = clampNumber(
    options.maxAgeHours,
    DEFAULT_MAX_AGE_HOURS,
    Math.max(2, minAgeHours + 1),
    720,
  );
  const cooldownHours = clampNumber(
    options.cooldownHours,
    DEFAULT_COOLDOWN_HOURS,
    1,
    720,
  );
  const limit = Math.floor(
    clampNumber(options.limit, DEFAULT_LIMIT, 1, 50),
  );
  const dryRun = Boolean(options.dryRun);
  const appUrl = resolveAppUrl(options.appUrl);
  const resendConfigured = await isResendConfiguredAsync();

  const emptyResult: AbandonedRecoveryResult = {
    configured: false,
    resendConfigured,
    dryRun,
    minAgeHours,
    maxAgeHours,
    cooldownHours,
    scannedJobs: 0,
    eligibleCount: 0,
    dispatchedCount: 0,
    sentCount: 0,
    queuedCount: 0,
    failedCount: 0,
    skippedNoPreview: 0,
    skippedAlreadyOrdered: 0,
    skippedAlreadyNotifiedJob: 0,
    skippedCooldown: 0,
    skippedDuplicateUser: 0,
    funnelMetrics: {
      anonymousCompletedLast7d: 0,
      anonymousCompletedLast30d: 0,
      registeredCompletedLast7d: 0,
    },
    promo: {
      badge: null,
      startingPricePen: null,
      originalPricePen: null,
      endsLabel: null,
    },
    candidates: [],
    errors: [],
  };

  if (!isDatabaseConfigured()) {
    return {
      ...emptyResult,
      errors: ["Base de datos no configurada."],
    };
  }

  emptyResult.configured = true;

  // Resolver promocion activa del catalogo siempre (incluso si no hay elegibles)
  // para que el Dashboard muestre con precision que promo se incluira en el proximo envio.
  const [products, platformSettings] = await Promise.all([
    getProducts(true).catch(() => []),
    getPlatformSettings().catch(() => null),
  ]);

  const wallArtProduct = products.find(
    (p) =>
      p.slug === "cuadros-personalizados" ||
      p.slug === "personalized-wall-art",
  );
  const cfg = wallArtProduct?.customization_config;
  const activeSizes = Array.isArray(cfg?.sizes)
    ? cfg.sizes.filter((s) => s.isAvailable !== false)
    : [];
  const resolvedSizes =
    activeSizes.length > 0
      ? applyPricingDiscountToSizes(activeSizes, cfg?.pricingDiscount)
      : [];
  const discountedSizes = resolvedSizes.filter((s) => s.isPromoApplied);
  if (discountedSizes.length > 0) {
    const cheapest = discountedSizes.reduce((min, s) =>
      s.pricePen < min.pricePen ? s : min,
    );
    emptyResult.promo = {
      badge:
        cheapest.promoBadgeLabel && cheapest.promoCampaignLabel
          ? `${cheapest.promoBadgeLabel} · ${cheapest.promoCampaignLabel}`
          : cheapest.promoBadgeLabel || cheapest.promoCampaignLabel || null,
      startingPricePen: Number(cheapest.pricePen),
      originalPricePen:
        typeof cheapest.originalPricePen === "number"
          ? Number(cheapest.originalPricePen)
          : null,
      endsLabel: formatPeruPromoEndsLabel(cfg?.pricingDiscount?.endsAt),
    };
  }

  const nowMs = Date.now();
  const newestAllowed = new Date(nowMs - minAgeHours * 60 * 60 * 1000);
  const oldestAllowed = new Date(nowMs - maxAgeHours * 60 * 60 * 1000);
  const cooldownSince = new Date(nowMs - cooldownHours * 60 * 60 * 1000);
  const last7DaysSince = new Date(nowMs - 7 * 24 * 60 * 60 * 1000);
  const last30DaysSince = new Date(nowMs - 30 * 24 * 60 * 60 * 1000);

  // Métricas del embudo IA (anónimas vs registradas de clientes) para visibilidad real en Dashboard
  const [
    anonymousCompletedLast7d,
    anonymousCompletedLast30d,
    registeredCompletedLast7d,
  ] = await Promise.all([
    prisma.generationJob
      .count({
        where: {
          status: "completed",
          user_id: null,
          created_at: { gte: last7DaysSince },
        },
      })
      .catch(() => 0),
    prisma.generationJob
      .count({
        where: {
          status: "completed",
          user_id: null,
          created_at: { gte: last30DaysSince },
        },
      })
      .catch(() => 0),
    prisma.generationJob
      .count({
        where: {
          status: "completed",
          user_id: { not: null },
          created_at: { gte: last7DaysSince },
          user: {
            is_active: true,
            role: { notIn: ["admin", "super_admin"] },
          },
        },
      })
      .catch(() => 0),
  ]);

  emptyResult.funnelMetrics = {
    anonymousCompletedLast7d,
    anonymousCompletedLast30d,
    registeredCompletedLast7d,
  };

  // Correos administrativos a excluir siempre (además del filtro por rol en BD)
  const excludedAdminEmails = new Set<string>([
    SUPER_ADMIN_EMAIL.trim().toLowerCase(),
  ]);
  const configuredAdminEmails =
    platformSettings?.ADMIN_NOTIFICATION_EMAILS?.emails;
  if (Array.isArray(configuredAdminEmails)) {
    for (const rawEmail of configuredAdminEmails) {
      if (typeof rawEmail === "string" && rawEmail.trim()) {
        excludedAdminEmails.add(rawEmail.trim().toLowerCase());
      }
    }
  }

  // 1. Buscar retratos completados de clientes registrados O visitantes con guest_email dentro de la ventana y sin OrderItem directo
  const [jobs, recoveryCarts] = await Promise.all([
    prisma.generationJob.findMany({
      where: {
        status: "completed",
        output_image_url: { not: null },
        created_at: {
          gte: oldestAllowed,
          lte: newestAllowed,
        },
        orderItems: { none: {} },
        OR: [
          {
            user_id: { not: null },
            user: {
              is_active: true,
              role: { notIn: ["admin", "super_admin"] },
            },
          },
          {
            user_id: null,
            guest_email: { not: null },
          },
        ],
      },
      select: {
        id: true,
        user_id: true,
        guest_email: true,
        template_id: true,
        pet_name: true,
        output_image_url: true,
        variants: true,
        created_at: true,
        user: {
          select: {
            id: true,
            email: true,
            name: true,
            role: true,
            is_active: true,
          },
        },
      },
      orderBy: { created_at: "desc" },
      take: Math.min(250, limit * 6),
    }),
    prisma.leadRecoveryCart
      .findMany({
        where: {
          converted_at: null,
          updated_at: {
            gte: oldestAllowed,
            lte: newestAllowed,
          },
        },
        orderBy: { updated_at: "desc" },
        take: Math.min(150, limit * 4),
      })
      .catch(() => []),
  ]);

  interface NormalizedCandidateSource {
    id: string;
    buyerId: string | null;
    email: string;
    name: string | null;
    templateId: string;
    petName: string;
    themeLabelOverride?: string;
    previewUrl: string | null;
    resumeUrl: string;
    createdAt: Date;
  }

  const normalizedSources: NormalizedCandidateSource[] = [];

  for (const j of jobs) {
    const isReg = Boolean(j.user);
    if (isReg && (!j.user!.is_active || isAdminRole(j.user!.role))) {
      continue;
    }
    const rawEmail = (isReg ? j.user!.email : j.guest_email || "").trim();
    if (!rawEmail.includes("@")) continue;
    const lowerEmail = rawEmail.toLowerCase();
    if (excludedAdminEmails.has(lowerEmail)) continue;

    normalizedSources.push({
      id: j.id,
      buyerId: j.user?.id || null,
      email: lowerEmail,
      name: j.user?.name || null,
      templateId: j.template_id,
      petName: j.pet_name || "Mi Mascota",
      previewUrl: resolveSafeWatermarkedPreviewUrl(j, appUrl),
      resumeUrl: `${appUrl}/products/cuadros-personalizados?job=${encodeURIComponent(
        j.id,
      )}&step=3&utm_source=email&utm_medium=abandoned_portrait&utm_campaign=recovery`,
      createdAt: j.created_at,
    });
  }

  for (const cart of recoveryCarts) {
    const lowerEmail = (cart.email || "").trim().toLowerCase();
    if (!lowerEmail.includes("@") || excludedAdminEmails.has(lowerEmail)) {
      continue;
    }
    const rawItems = Array.isArray(cart.items)
      ? (cart.items as Array<Record<string, any>>)
      : [];
    const firstItem = rawItems[0];
    const rawArt =
      typeof firstItem?.generated_art_url === "string"
        ? firstItem.generated_art_url.trim()
        : "";
    const safeCartPreview =
      rawArt &&
      !rawArt.startsWith("data:") &&
      !rawArt.toLowerCase().includes("/masters/")
        ? rawArt.startsWith("/")
          ? `${appUrl}${rawArt}`
          : rawArt
        : null;
    if (!safeCartPreview) continue;

    const isFotolienzo =
      firstItem?.customizations?.product_type === "fotolienzo" ||
      cart.last_product_type === "fotolienzo";
    const themeLabel = isFotolienzo
      ? "Fotolienzo Personalizado"
      : String(
          firstItem?.customizations?.theme_name || "Cuadro Personalizado",
        );

    normalizedSources.push({
      id: `cart:${cart.id}`,
      buyerId: null,
      email: lowerEmail,
      name: cart.name || null,
      templateId: String(
        firstItem?.customizations?.theme_id ||
          (isFotolienzo ? "fotolienzo" : "custom"),
      ),
      petName: String(
        firstItem?.customizations?.pet_inscription?.pet_name || "Mi Mascota",
      ),
      themeLabelOverride: themeLabel,
      previewUrl: safeCartPreview,
      resumeUrl: `${appUrl}/checkout?recover=${encodeURIComponent(
        cart.id,
      )}&utm_source=email&utm_medium=abandoned_cart&utm_campaign=recovery`,
      createdAt: cart.updated_at,
    });
  }

  emptyResult.scannedJobs = normalizedSources.length;
  if (normalizedSources.length === 0) {
    return emptyResult;
  }

  const userIds = Array.from(
    new Set(
      normalizedSources
        .map((s) => s.buyerId)
        .filter((id): id is string => Boolean(id)),
    ),
  );
  const emails = Array.from(new Set(normalizedSources.map((s) => s.email)));

  // 2. Excluir usuarios/invitados que ya realizaron una orden no cancelada (por buyer_id O por shipping.email)
  const recentOrders = await prisma.order.findMany({
    where: {
      status: { not: "cancelled" },
      created_at: { gte: oldestAllowed },
      OR: [
        ...(userIds.length > 0 ? [{ buyer_id: { in: userIds } }] : []),
        {
          shipping: {
            email: { in: emails, mode: "insensitive" },
          },
        },
      ],
    },
    select: {
      buyer_id: true,
      created_at: true,
      shipping: { select: { email: true } },
    },
  });

  const latestOrderByBuyer = new Map<string, number>();
  const latestOrderByEmail = new Map<string, number>();
  for (const order of recentOrders) {
    const orderMs = order.created_at.getTime();
    if (order.buyer_id) {
      const prevMs = latestOrderByBuyer.get(order.buyer_id) ?? 0;
      if (orderMs > prevMs) latestOrderByBuyer.set(order.buyer_id, orderMs);
    }
    const shipEmail = order.shipping?.email?.trim().toLowerCase();
    if (shipEmail) {
      const prevEmailMs = latestOrderByEmail.get(shipEmail) ?? 0;
      if (orderMs > prevEmailMs) latestOrderByEmail.set(shipEmail, orderMs);
    }
  }

  // 3. Auditar idempotencia, cooldown en email_queue y bajas legales (newsletter_subscribers.is_active = false)
  const [priorEmails, unsubscribedRows] = await Promise.all([
    prisma.emailQueue.findMany({
      where: {
        template: ABANDONED_RECOVERY_TEMPLATE,
        to_email: { in: emails },
      },
      select: {
        to_email: true,
        status: true,
        data: true,
        created_at: true,
      },
    }),
    prisma.newsletterSubscriber
      .findMany({
        where: {
          email: { in: emails },
          is_active: false,
        },
        select: { email: true },
      })
      .catch(() => []),
  ]);

  const unsubscribedEmails = new Set(
    unsubscribedRows.map((r) => r.email.trim().toLowerCase()),
  );

  const notifiedJobIds = new Set<string>();
  const emailsInCooldown = new Set<string>();

  for (const row of priorEmails) {
    const normalizedEmail = row.to_email.trim().toLowerCase();
    const payload = row.data as Record<string, unknown> | null;
    const jobIdInData =
      payload && typeof payload.job_id === "string" ? payload.job_id : null;
    if (jobIdInData) {
      notifiedJobIds.add(jobIdInData);
    }
    if (
      (row.status === "sent" || row.status === "pending") &&
      row.created_at >= cooldownSince
    ) {
      emailsInCooldown.add(normalizedEmail);
    }
  }

  // 4. Seleccionar candidatos respetando 1 envio maximo por correo
  const selectedEmails = new Set<string>();
  const eligibleJobs: Array<{
    source: NormalizedCandidateSource;
    normalizedEmail: string;
    previewUrl: string;
  }> = [];

  for (const source of normalizedSources) {
    if (eligibleJobs.length >= limit) break;

    const normalizedEmail = source.email;
    const createdMs = source.createdAt.getTime();
    const latestBuyerOrderMs = source.buyerId
      ? latestOrderByBuyer.get(source.buyerId)
      : undefined;
    const latestEmailOrderMs = latestOrderByEmail.get(normalizedEmail);
    if (
      (latestBuyerOrderMs && latestBuyerOrderMs >= createdMs) ||
      (latestEmailOrderMs && latestEmailOrderMs >= createdMs)
    ) {
      emptyResult.skippedAlreadyOrdered++;
      continue;
    }

    if (notifiedJobIds.has(source.id)) {
      emptyResult.skippedAlreadyNotifiedJob++;
      continue;
    }

    if (
      emailsInCooldown.has(normalizedEmail) ||
      unsubscribedEmails.has(normalizedEmail)
    ) {
      emptyResult.skippedCooldown++;
      continue;
    }

    if (selectedEmails.has(normalizedEmail)) {
      emptyResult.skippedDuplicateUser++;
      continue;
    }

    if (!source.previewUrl) {
      emptyResult.skippedNoPreview++;
      continue;
    }

    selectedEmails.add(normalizedEmail);
    eligibleJobs.push({
      source,
      normalizedEmail,
      previewUrl: source.previewUrl,
    });
  }

  emptyResult.eligibleCount = eligibleJobs.length;
  if (eligibleJobs.length === 0) {
    return emptyResult;
  }

  // 5. Enriquecimiento compartido: nombres de estilo, promo activa y WhatsApp soporte
  const rawTemplateIds = Array.from(
    new Set(
      eligibleJobs
        .map((e) => e.source.templateId?.trim())
        .filter((v): v is string => Boolean(v)),
    ),
  );
  const uuidTemplateIds = rawTemplateIds.filter((v) => UUID_REGEX.test(v));

  const templateMap = new Map<string, string>();
  if (rawTemplateIds.length > 0) {
    const templateRows = await prisma.characterTemplate.findMany({
      where: {
        OR: [
          { slug: { in: rawTemplateIds } },
          ...(uuidTemplateIds.length > 0
            ? [{ id: { in: uuidTemplateIds } }]
            : []),
        ],
      },
      select: {
        id: true,
        slug: true,
        name: true,
      },
    });
    for (const tpl of templateRows) {
      templateMap.set(tpl.slug, tpl.name);
      templateMap.set(tpl.id, tpl.name);
    }
  }

  const whatsappUrl = buildWhatsappHelpUrl(
    platformSettings?.ADMIN_NOTIFICATION_EMAILS?.whatsapp_support,
  );

  // 6. Construir payloads y despachar (o solo reportar si dryRun === true)
  for (const item of eligibleJobs) {
    const { source, normalizedEmail, previewUrl } = item;
    const recipientName =
      source.name?.trim() || normalizedEmail.split("@")[0] || "Hola";
    const petName = source.petName?.trim() || "Mi Mascota";
    const themeName =
      source.themeLabelOverride ||
      templateMap.get(source.templateId) ||
      humanizeSlug(source.templateId);
    const hasRealPetName =
      Boolean(petName) && petName.toLowerCase() !== "mi mascota";
    const hoursAgo = Math.max(
      0,
      Math.round(((nowMs - source.createdAt.getTime()) / (1000 * 60 * 60)) * 10) /
        10,
    );
    const resumeUrl = source.resumeUrl;
    const job = { id: source.id, created_at: source.createdAt };

    const summary: AbandonedRecoveryCandidateSummary = {
      jobId: job.id,
      recipientEmail: normalizedEmail,
      recipientName,
      petName,
      themeName,
      previewImageUrl: previewUrl,
      resumeUrl,
      createdAt: job.created_at.toISOString(),
      hoursAgo,
      dispatchStatus: "dry_run",
    };

    if (dryRun) {
      emptyResult.candidates.push(summary);
      continue;
    }

    const subject = hasRealPetName
      ? `El retrato de ${petName} sigue guardado en Apolena`
      : `Tu retrato estilo ${themeName} sigue guardado en Apolena`;

    const templateData = {
      job_id: job.id,
      recipient_name: recipientName,
      pet_name: petName,
      theme_name: themeName,
      preview_image_url: previewUrl,
      resume_url: resumeUrl,
      promo_badge: emptyResult.promo.badge,
      starting_price_pen: emptyResult.promo.startingPricePen,
      original_price_pen: emptyResult.promo.originalPricePen,
      promo_ends_label: emptyResult.promo.endsLabel,
      whatsapp_url: whatsappUrl,
      app_url: appUrl,
    };

    try {
      const queueRow = await prisma.emailQueue.create({
        data: {
          to_email: normalizedEmail,
          cc: [],
          subject,
          template: ABANDONED_RECOVERY_TEMPLATE,
          data: templateData,
          status: "pending",
          attempts: 0,
          max_attempts: 3,
        },
      });
      summary.emailQueueId = queueRow.id;
      emptyResult.dispatchedCount++;

      if (!resendConfigured) {
        summary.dispatchStatus = "queued";
        emptyResult.queuedCount++;
        emptyResult.candidates.push(summary);
        continue;
      }

      const dispatch = await dispatchEmailWithResend({
        to: normalizedEmail,
        subject,
        template: ABANDONED_RECOVERY_TEMPLATE,
        data: templateData,
      });

      if (dispatch.sent) {
        await prisma.emailQueue.update({
          where: { id: queueRow.id },
          data: {
            status: "sent",
            attempts: 1,
            last_error: null,
            updated_at: new Date(),
          },
        });
        summary.dispatchStatus = "sent";
        emptyResult.sentCount++;
      } else {
        const errMessage = dispatch.error || "Fallo en despacho con Resend";
        await prisma.emailQueue.update({
          where: { id: queueRow.id },
          data: {
            status: "pending",
            attempts: 1,
            last_error: errMessage,
            updated_at: new Date(),
          },
        });
        summary.dispatchStatus = "failed";
        summary.error = errMessage;
        emptyResult.failedCount++;
        emptyResult.errors.push(`[${normalizedEmail}] ${errMessage}`);
      }
    } catch (err: any) {
      const errMessage =
        err?.message || "Error inesperado al encolar recuperación";
      summary.dispatchStatus = "failed";
      summary.error = errMessage;
      emptyResult.failedCount++;
      emptyResult.errors.push(`[${normalizedEmail}] ${errMessage}`);
    }

    emptyResult.candidates.push(summary);
  }

  return emptyResult;
}
