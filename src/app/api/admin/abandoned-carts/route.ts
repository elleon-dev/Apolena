import { NextResponse } from "next/server";
import { z } from "zod";
import { isAdminRole } from "@/lib/auth";
import { getAuthoritativeSessionUser, getPlatformSettings } from "@/lib/db-service";
import { isDatabaseConfigured, prisma } from "@/lib/prisma";
import {
  dispatchEmailWithResend,
  isResendConfiguredAsync,
} from "@/lib/email-service";
import { ABANDONED_RECOVERY_TEMPLATE } from "@/lib/abandoned-portrait-recovery";
import { DEFAULT_DUO_CHARACTERS, isDuoCharacterId } from "@/lib/duo-wall-art";
import { isPencilPortraitTemplate } from "@/lib/pencil-portrait";
import { humanizeSlugOrType } from "@/lib/product-registry";

export const dynamic = "force-dynamic";

export type FunnelRangeKey = "7d" | "30d" | "90d" | "all";
export type LeadJourneyStage =
  | "preview_generated"
  | "in_cart"
  | "in_checkout"
  | "whatsapp_requested"
  | "converted";

export interface LeadRawCartItemSnapshot {
  id: string;
  product_id: string;
  generation_job_id?: string | null;
  selected_variant_id?: string | null;
  pet_photo_url?: string | null;
  generated_art_url: string;
  quantity: number;
  unit_price: number;
  customizations: Record<string, any>;
}

export interface LeadLatestJobSnapshot {
  id: string;
  templateId: string | null;
  petName: string | null;
  petImageUrl: string | null;
  outputImageUrl: string | null;
  selectedVariantId: string | null;
}

export interface LeadJourneyItem {
  id: string;
  cartId: string | null;
  source: string | null;
  email: string;
  isPlaceholderEmail: boolean;
  name: string | null;
  phone: string | null;
  stage: LeadJourneyStage;
  /** Grupo comercial del producto ("retratos_artisticos" | "fotolienzo" | "mixto" | futuro slug) */
  productType: string;
  /** Etiqueta legible para UI (ej. "Retratos Artísticos", "Fotolienzo", "Mixto", "Tazas") */
  productLabel: string;
  styleName: string;
  petName: string | null;
  sizeLabel: string | null;
  frameLabel: string | null;
  /** Resumen de variantes seleccionadas para productos multi-familia (`selected_options`) */
  variantSummary: string | null;
  itemCount: number;
  portraitsGeneratedCount: number;
  estimatedTotalPen: number;
  previewImageUrl: string | null;
  previewFallbackUrls?: string[];
  resumeUrl: string;
  lastActivityAt: string;
  recoveryEmailStatus: "none" | "queued" | "sent" | "failed";
  recoveryEmailAt: string | null;
  unsubscribed: boolean;
  orderCode: string | null;
  isGuest: boolean;
  couponCode: string | null;
  shippingDraft: Record<string, any> | null;
  cartItems: LeadRawCartItemSnapshot[];
  latestJob: LeadLatestJobSnapshot | null;
}

export interface AbandonedCartsFunnelResponse {
  range: FunnelRangeKey;
  funnel: {
    totalPortraitsGenerated: number;
    identifiedCreators: number;
    anonymousPortraits: number;
    previewOnlyCount: number;
    inCartCount: number;
    inCheckoutCount: number;
    whatsappRequestedCount: number;
    convertedCount: number;
    recoverableCount: number;
    potentialRevenuePen: number;
    previewToCartPct: number;
    cartToOrderPct: number;
    overallConversionPct: number;
  };
  leads: LeadJourneyItem[];
}

function resolveSinceDate(range: FunnelRangeKey): Date | null {
  const now = Date.now();
  if (range === "7d") return new Date(now - 7 * 24 * 60 * 60 * 1000);
  if (range === "30d") return new Date(now - 30 * 24 * 60 * 60 * 1000);
  if (range === "90d") return new Date(now - 90 * 24 * 60 * 60 * 1000);
  return null;
}

function resolveAppBaseUrl(request: Request): string {
  const forwardedHost = request.headers.get("x-forwarded-host")?.trim();
  const forwardedProto = request.headers.get("x-forwarded-proto")?.trim() || "https";
  if (forwardedHost) {
    return `${forwardedProto}://${forwardedHost}`.replace(/\/+$/, "");
  }
  try {
    const reqOrigin = new URL(request.url).origin;
    if (reqOrigin && reqOrigin !== "null") {
      return reqOrigin.replace(/\/+$/, "");
    }
  } catch {}
  const envUrl =
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.NEXT_PUBLIC_SITE_URL ||
    "https://apolena.shop";
  return envUrl.replace(/\/+$/, "");
}

function safePercent(num: number, den: number): number {
  if (!den || den <= 0) return 0;
  return Math.round((num / den) * 1000) / 10;
}

function sanitizeImageUrl(url: unknown, isProductionOrigin = false): string | null {
  if (typeof url !== "string") return null;
  const trimmed = url.trim();
  if (!trimmed || trimmed.startsWith("data:")) return null;
  const lower = trimmed.toLowerCase();
  if (lower.includes("/masters/")) return null;
  // Evitar rutas locales efímeras (/uploads/... o localhost) cuando se visualiza en producción
  if (
    isProductionOrigin &&
    (lower.startsWith("/uploads/") ||
      lower.includes("localhost") ||
      lower.includes("127.0.0.1"))
  ) {
    return null;
  }
  return trimmed;
}

function extractJobImageCandidates(
  job:
    | {
        output_image_url?: string | null;
        pet_image_url?: string | null;
        variants?: unknown;
      }
    | null
    | undefined,
  isProductionOrigin: boolean,
): string[] {
  if (!job) return [];
  const urls: string[] = [];
  const push = (u: unknown) => {
    const clean = sanitizeImageUrl(u, isProductionOrigin);
    if (clean && !urls.includes(clean)) urls.push(clean);
  };
  push(job.output_image_url);
  if (Array.isArray(job.variants)) {
    for (const v of job.variants) {
      if (v && typeof v === "object") {
        push((v as Record<string, unknown>).imageUrl);
      }
    }
  }
  push(job.pet_image_url);
  return urls;
}

interface ParsedCartItem {
  product_type?: string;
  theme_id?: string;
  theme_name?: string;
  pet_name?: string;
  size_label?: string;
  frame_label?: string;
  variant_summary?: string;
  quantity: number;
  unit_price: number;
  preview_url: string | null;
  pet_photo_url: string | null;
  generation_job_id?: string | null;
}

function normalizeLeadProductGroup(rawType?: string | null): string {
  const clean = String(rawType || "")
    .trim()
    .toLowerCase()
    .replace(/-/g, "_");
  if (
    !clean ||
    clean === "cuadros_personalizados" ||
    clean === "cuadros_duo" ||
    clean === "retrato_lapiz" ||
    clean === "retrato_a_lapiz" ||
    clean === "retratos_artisticos"
  ) {
    return "retratos_artisticos";
  }
  if (clean === "fotolienzo") return "fotolienzo";
  return clean;
}

function resolveLeadProductLabel(groupKey: string): string {
  if (groupKey === "retratos_artisticos") return "Retratos Artísticos";
  if (groupKey === "fotolienzo") return "Fotolienzo";
  if (groupKey === "mixto") return "Mixto";
  return humanizeSlugOrType(groupKey);
}

function parseCartItems(
  raw: unknown,
  isProductionOrigin = false,
): ParsedCartItem[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((it): it is Record<string, any> => Boolean(it && typeof it === "object"))
    .map((it) => {
      const cust =
        it.customizations && typeof it.customizations === "object"
          ? it.customizations
          : {};
      const selectedOpts = Array.isArray(cust.selected_options)
        ? (cust.selected_options as Array<{
            group_name?: string;
            value_label?: string;
          }>)
            .map((o) => o?.value_label)
            .filter((v): v is string => typeof v === "string" && v.trim().length > 0)
        : [];
      return {
        product_type:
          typeof cust.product_type === "string"
            ? cust.product_type
            : typeof it.product_type === "string"
              ? it.product_type
              : undefined,
        theme_id:
          typeof cust.theme_id === "string"
            ? cust.theme_id
            : typeof cust.character_id === "string"
              ? cust.character_id
              : undefined,
        theme_name:
          typeof cust.theme_name === "string"
            ? cust.theme_name
            : typeof cust.character_name === "string"
              ? cust.character_name
              : typeof it.title === "string"
                ? it.title
                : undefined,
        pet_name:
          typeof cust.pet_name === "string" ? cust.pet_name.trim() : undefined,
        size_label:
          typeof cust.size === "string"
            ? cust.size
            : typeof cust.size_label === "string"
              ? cust.size_label
              : undefined,
        frame_label:
          typeof cust.frame === "string"
            ? cust.frame
            : typeof cust.frame_name === "string"
              ? cust.frame_name
              : typeof cust.frame_label === "string"
                ? cust.frame_label
                : undefined,
        variant_summary:
          selectedOpts.length > 0 ? selectedOpts.join(" · ") : undefined,
        quantity: Math.max(1, Number(it.quantity || 1)),
        unit_price: Math.max(0, Number(it.unit_price || 0)),
        preview_url:
          sanitizeImageUrl(it.generated_art_url, isProductionOrigin) ||
          sanitizeImageUrl(it.pet_photo_url, isProductionOrigin),
        pet_photo_url: sanitizeImageUrl(it.pet_photo_url, isProductionOrigin),
        generation_job_id:
          typeof it.generation_job_id === "string"
            ? it.generation_job_id
            : null,
      };
    });
}

export async function GET(request: Request) {
  try {
    const user = await getAuthoritativeSessionUser(request);
    if (!user || !isAdminRole(user.role)) {
      return NextResponse.json(
        { error: "Acceso denegado. Se requieren permisos de Administrador." },
        { status: 403 },
      );
    }

    const url = new URL(request.url);
    const rawRange = (url.searchParams.get("range") || "30d").toLowerCase();
    const includeAdmins = url.searchParams.get("includeAdmins") === "1";
    const range: FunnelRangeKey =
      rawRange === "7d" || rawRange === "90d" || rawRange === "all"
        ? rawRange
        : "30d";
    const sinceDate = resolveSinceDate(range);

    if (!isDatabaseConfigured()) {
      return NextResponse.json<AbandonedCartsFunnelResponse>({
        range,
        funnel: {
          totalPortraitsGenerated: 0,
          identifiedCreators: 0,
          anonymousPortraits: 0,
          previewOnlyCount: 0,
          inCartCount: 0,
          inCheckoutCount: 0,
          whatsappRequestedCount: 0,
          convertedCount: 0,
          recoverableCount: 0,
          potentialRevenuePen: 0,
          previewToCartPct: 0,
          cartToOrderPct: 0,
          overallConversionPct: 0,
        },
        leads: [],
      });
    }

    const dateFilter = sinceDate ? { gte: sinceDate } : undefined;
    const appUrl = resolveAppBaseUrl(request);

    const [
      jobs,
      carts,
      orders,
      recoveryEmails,
      templates,
      unsubscribedRows,
      adminProfiles,
    ] = await Promise.all([
        prisma.generationJob.findMany({
          where: {
            status: "completed",
            ...(dateFilter ? { created_at: dateFilter } : {}),
          },
          orderBy: { created_at: "desc" },
          take: 500,
          select: {
            id: true,
            user_id: true,
            guest_email: true,
            template_id: true,
            pet_name: true,
            pet_image_url: true,
            output_image_url: true,
            variants: true,
            created_at: true,
            user: {
              select: {
                email: true,
                name: true,
                phone: true,
              },
            },
            orderItems: {
              select: { id: true },
              take: 1,
            },
          },
        }),
        prisma.leadRecoveryCart
          .findMany({
            where: dateFilter ? { updated_at: dateFilter } : undefined,
            orderBy: { updated_at: "desc" },
            take: 300,
          })
          .catch(() => []),
        prisma.order.findMany({
          where: {
            status: { not: "cancelled" },
            ...(dateFilter ? { created_at: dateFilter } : {}),
          },
          orderBy: { created_at: "desc" },
          take: 500,
          select: {
            id: true,
            order_code: true,
            total_amount: true,
            created_at: true,
            buyer: {
              select: {
                email: true,
                name: true,
                phone: true,
              },
            },
            shipping: {
              select: {
                email: true,
                name: true,
                phone: true,
              },
            },
            packages: {
              take: 1,
              select: {
                items: {
                  take: 1,
                  select: {
                    generated_art_url: true,
                    pet_photo_url: true,
                    customizations: true,
                    quantity: true,
                  },
                },
              },
            },
          },
        }),
        prisma.emailQueue.findMany({
          where: {
            template: ABANDONED_RECOVERY_TEMPLATE,
          },
          orderBy: { created_at: "desc" },
          take: 400,
          select: {
            to_email: true,
            status: true,
            created_at: true,
          },
        }),
        prisma.characterTemplate.findMany({
          select: {
            id: true,
            slug: true,
            name: true,
            character_image_url: true,
          },
        }),
        prisma.newsletterSubscriber.findMany({
          where: { is_active: false },
          select: { email: true },
        }),
        prisma.profile.findMany({
          where: { role: { in: ["admin", "super_admin"] } },
          select: { email: true },
        }),
      ]);

    const adminEmailSet = new Set<string>(
      includeAdmins
        ? []
        : adminProfiles
            .map((p) => (p.email || "").trim().toLowerCase())
            .filter(Boolean),
    );

    const isProductionOrigin =
      !appUrl.includes("localhost") && !appUrl.includes("127.0.0.1");

    const templateNameByKey = new Map<string, string>();
    const templateImageByKey = new Map<string, string>();
    for (const t of templates) {
      templateNameByKey.set(t.id.toLowerCase(), t.name);
      const tImg = sanitizeImageUrl(t.character_image_url, isProductionOrigin);
      if (tImg) {
        templateImageByKey.set(t.id.toLowerCase(), tImg);
        templateImageByKey.set(t.name.trim().toLowerCase(), tImg);
      }
      if (t.slug) {
        templateNameByKey.set(t.slug.toLowerCase(), t.name);
        if (tImg) templateImageByKey.set(t.slug.toLowerCase(), tImg);
      }
    }
    for (const duoChar of DEFAULT_DUO_CHARACTERS) {
      templateNameByKey.set(duoChar.id.toLowerCase(), duoChar.name);
      if (duoChar.characterImageUrl) {
        templateImageByKey.set(duoChar.id.toLowerCase(), duoChar.characterImageUrl);
        templateImageByKey.set(
          duoChar.name.trim().toLowerCase(),
          duoChar.characterImageUrl,
        );
      }
    }
    templateNameByKey.set("retrato-a-lapiz", "Retrato a Lápiz");
    templateImageByKey.set("retrato-a-lapiz", "/images/services/retrato-a-lapiz.webp");

    const unsubscribedSet = new Set<string>(
      unsubscribedRows.map((r) => r.email.trim().toLowerCase()),
    );

    const latestRecoveryByEmail = new Map<
      string,
      { status: "queued" | "sent" | "failed"; createdAt: string }
    >();
    for (const row of recoveryEmails) {
      const em = row.to_email.trim().toLowerCase();
      if (!latestRecoveryByEmail.has(em)) {
        const mappedStatus =
          row.status === "sent"
            ? "sent"
            : row.status === "failed"
              ? "failed"
              : "queued";
        latestRecoveryByEmail.set(em, {
          status: mappedStatus,
          createdAt: row.created_at.toISOString(),
        });
      }
    }

    // Órdenes por email (para determinar si un usuario ya convirtió después de su último intento)
    const latestOrderByEmail = new Map<
      string,
      {
        createdAt: Date;
        totalAmount: number;
        name: string | null;
        phone: string | null;
        orderCode: string;
        previewUrl: string | null;
        styleName: string | null;
        petName: string | null;
        sizeLabel: string | null;
        frameLabel: string | null;
      }
    >();
    for (const ord of orders) {
      const em = (ord.shipping?.email || ord.buyer?.email || "")
        .trim()
        .toLowerCase();
      if (!em) continue;
      if (!latestOrderByEmail.has(em)) {
        const firstOrderItem = ord.packages?.[0]?.items?.[0];
        const cust =
          firstOrderItem?.customizations &&
          typeof firstOrderItem.customizations === "object"
            ? (firstOrderItem.customizations as Record<string, any>)
            : {};
        const orderPreviewUrl =
          sanitizeImageUrl(firstOrderItem?.generated_art_url) ||
          sanitizeImageUrl(firstOrderItem?.pet_photo_url);
        const orderStyleName =
          typeof cust.theme_name === "string"
            ? cust.theme_name
            : typeof cust.character_name === "string"
              ? cust.character_name
              : typeof cust.style_name === "string"
                ? cust.style_name
                : null;
        const orderPetName =
          typeof cust.pet_name === "string" ? cust.pet_name.trim() : null;
        const orderSizeLabel =
          typeof cust.size === "string"
            ? cust.size
            : typeof cust.size_label === "string"
              ? cust.size_label
              : null;
        const orderFrameLabel =
          typeof cust.frame === "string"
            ? cust.frame
            : typeof cust.frame_label === "string"
              ? cust.frame_label
              : null;

        latestOrderByEmail.set(em, {
          createdAt: ord.created_at,
          totalAmount: Number(ord.total_amount || 0),
          name: ord.shipping?.name || ord.buyer?.name || null,
          phone: ord.shipping?.phone || ord.buyer?.phone || null,
          orderCode: ord.order_code,
          previewUrl: orderPreviewUrl,
          styleName: orderStyleName,
          petName: orderPetName,
          sizeLabel: orderSizeLabel,
          frameLabel: orderFrameLabel,
        });
      }
    }

    // Índice unificado de jobs por ID (incluye tanto los jobs cargados en el rango como los referenciados en carritos)
    let anonymousPortraits = 0;
    const allJobsById = new Map<string, (typeof jobs)[number]>();
    for (const j of jobs) {
      allJobsById.set(j.id, j);
    }
    const UUID_RE =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

    const referencedJobIdsFromCarts: string[] = [];
    for (const c of carts) {
      if (c.last_job_id) referencedJobIdsFromCarts.push(c.last_job_id);
      if (Array.isArray(c.items)) {
        for (const it of c.items as any[]) {
          if (it && typeof it.generation_job_id === "string") {
            referencedJobIdsFromCarts.push(it.generation_job_id);
          }
        }
      }
    }

    const missingLastJobIds = Array.from(
      new Set(
        referencedJobIdsFromCarts.filter(
          (id) => UUID_RE.test(id) && !allJobsById.has(id),
        ),
      ),
    );

    const extraReferencedJobs =
      missingLastJobIds.length > 0
        ? await prisma.generationJob.findMany({
            where: { id: { in: missingLastJobIds } },
            select: {
              id: true,
              user_id: true,
              guest_email: true,
              template_id: true,
              pet_name: true,
              pet_image_url: true,
              output_image_url: true,
              variants: true,
              created_at: true,
              user: {
                select: {
                  email: true,
                  name: true,
                  phone: true,
                },
              },
              orderItems: {
                select: { id: true },
                take: 1,
              },
            },
          })
        : [];

    for (const ej of extraReferencedJobs) {
      allJobsById.set(ej.id, ej);
    }

    const jobsByEmail = new Map<
      string,
      {
        count: number;
        latestJob: (typeof jobs)[number];
        hasOrderItem: boolean;
      }
    >();

    let nonAdminPortraitsCount = 0;

    for (const job of jobs) {
      const email = (job.user?.email || job.guest_email || "")
        .trim()
        .toLowerCase();
      if (email && adminEmailSet.has(email)) {
        continue;
      }
      nonAdminPortraitsCount++;
      if (!email) {
        anonymousPortraits++;
        continue;
      }
      const existing = jobsByEmail.get(email);
      const hasOrderItem = job.orderItems.length > 0;
      if (!existing) {
        jobsByEmail.set(email, {
          count: 1,
          latestJob: job,
          hasOrderItem,
        });
      } else {
        existing.count += 1;
        if (hasOrderItem) existing.hasOrderItem = true;
      }
    }

    // Mapear carritos por email (excluyendo cuentas admin / super_admin)
    const cartByEmail = new Map<string, (typeof carts)[number]>();
    for (const c of carts) {
      const em = c.email.trim().toLowerCase();
      if (adminEmailSet.has(em)) continue;
      if (!cartByEmail.has(em)) {
        cartByEmail.set(em, c);
      }
    }

    // Unión de todos los emails de clientes reales (excluyendo admin y super_admin)
    const allEmails = new Set<string>(
      [
        ...Array.from(jobsByEmail.keys()),
        ...Array.from(cartByEmail.keys()),
        ...Array.from(latestOrderByEmail.keys()),
      ].filter((em) => !adminEmailSet.has(em)),
    );

    const leads: LeadJourneyItem[] = [];
    let previewOnlyCount = 0;
    let inCartCount = 0;
    let inCheckoutCount = 0;
    let whatsappRequestedCount = 0;
    let convertedCount = 0;
    let potentialRevenuePen = 0;

    for (const email of Array.from(allEmails)) {
      const cart = cartByEmail.get(email);
      const parsedCartItems = cart
        ? parseCartItems(cart.items, isProductionOrigin)
        : [];
      const candidateJobIds = [
        cart?.last_job_id,
        ...parsedCartItems.map((it) => it.generation_job_id),
      ].filter((id): id is string => typeof id === "string" && UUID_RE.test(id));

      const referencedJobs = candidateJobIds
        .map((id) => allJobsById.get(id))
        .filter((j): j is (typeof jobs)[number] => Boolean(j));
      const referencedJob = referencedJobs[0] || null;

      const jobGroup =
        jobsByEmail.get(email) ||
        (referencedJob
          ? {
              count: Math.max(1, referencedJobs.length),
              latestJob: referencedJob,
              hasOrderItem: referencedJobs.some((j) => j.orderItems.length > 0),
            }
          : undefined);
      const order = latestOrderByEmail.get(email);
      const hasActiveCartItems = parsedCartItems.length > 0 && !cart?.converted_at;

      const latestActivityDate = new Date(
        Math.max(
          jobGroup?.latestJob.created_at.getTime() || 0,
          cart?.updated_at.getTime() || 0,
          order?.createdAt.getTime() || 0,
        ),
      );

      // ¿Ya compró?
      const orderedAfterActivity =
        Boolean(order && order.createdAt.getTime() >= latestActivityDate.getTime() - 10 * 60 * 1000);
      const isConverted =
        Boolean(cart?.converted_at) ||
        Boolean(jobGroup?.hasOrderItem && !hasActiveCartItems) ||
        orderedAfterActivity;

      let stage: LeadJourneyStage;
      if (isConverted) {
        stage = "converted";
        convertedCount++;
      } else if (hasActiveCartItems && cart?.source === "whatsapp_checkout") {
        stage = "whatsapp_requested";
        whatsappRequestedCount++;
      } else if (hasActiveCartItems && cart?.source === "checkout") {
        stage = "in_checkout";
        inCheckoutCount++;
      } else if (hasActiveCartItems) {
        stage = "in_cart";
        inCartCount++;
      } else {
        stage = "preview_generated";
        previewOnlyCount++;
      }

      // Detectar grupo comercial del producto (100% compatible con productos actuales y futuros)
      const firstCartItem = parsedCartItems[0];
      const detectedGroups = new Set<string>();
      for (const it of parsedCartItems) {
        detectedGroups.add(normalizeLeadProductGroup(it.product_type));
      }
      if (detectedGroups.size === 0) {
        if (cart?.last_product_type) {
          detectedGroups.add(normalizeLeadProductGroup(cart.last_product_type));
        } else {
          detectedGroups.add("retratos_artisticos");
        }
      }

      const productType: LeadJourneyItem["productType"] =
        detectedGroups.size > 1
          ? "mixto"
          : Array.from(detectedGroups)[0] || "retratos_artisticos";
      const productLabel = resolveLeadProductLabel(productType);

      const isLatestPencil = Boolean(
        jobGroup?.latestJob.template_id &&
          isPencilPortraitTemplate(jobGroup.latestJob.template_id),
      );
      const isLatestDuo = Boolean(
        jobGroup?.latestJob.template_id &&
          isDuoCharacterId(jobGroup.latestJob.template_id),
      );

      const styleName =
        (stage === "converted" ? order?.styleName : null) ||
        firstCartItem?.theme_name ||
        (jobGroup?.latestJob.template_id
          ? templateNameByKey.get(jobGroup.latestJob.template_id.toLowerCase()) ||
            (isLatestPencil
              ? "Retrato a Lápiz"
              : isLatestDuo
                ? "Retrato Dúo"
                : "Retrato Artístico")
          : productType === "fotolienzo"
            ? "Fotolienzo Personalizado"
            : productLabel);

      const rawPetName =
        (stage === "converted" ? order?.petName : null) ||
        firstCartItem?.pet_name ||
        jobGroup?.latestJob.pet_name ||
        null;
      const normalizedPet = (rawPetName || "").trim().toLowerCase();
      const petName =
        rawPetName &&
        normalizedPet !== "mi mascota" &&
        normalizedPet !== "mascota" &&
        normalizedPet !== "sin nombre"
          ? rawPetName.trim()
          : null;

      const itemCount = parsedCartItems.reduce((acc, i) => acc + i.quantity, 0);
      const cartSubtotal = parsedCartItems.reduce(
        (acc, i) => acc + i.unit_price * i.quantity,
        0,
      );
      const estimatedTotalPen =
        stage === "converted"
          ? order?.totalAmount || cartSubtotal
          : cartSubtotal > 0
            ? cartSubtotal
            : 112; // Precio base referencial cuando solo generó vista previa

      if (
        stage === "in_cart" ||
        stage === "in_checkout" ||
        stage === "whatsapp_requested"
      ) {
        potentialRevenuePen += cartSubtotal;
      }

      // Cadena priorizada y deduplicada de imágenes (evita imágenes rotas si una URL local o purgada falla)
      const previewCandidates: string[] = [];
      const addCandidate = (u: string | null | undefined) => {
        if (!u) return;
        const clean = sanitizeImageUrl(u, isProductionOrigin);
        if (clean && !previewCandidates.includes(clean)) {
          previewCandidates.push(clean);
        }
      };
      if (stage === "converted") addCandidate(order?.previewUrl);
      addCandidate(firstCartItem?.preview_url);
      for (const u of extractJobImageCandidates(
        jobGroup?.latestJob,
        isProductionOrigin,
      )) {
        addCandidate(u);
      }
      addCandidate(firstCartItem?.pet_photo_url);
      if (jobGroup?.latestJob.template_id) {
        addCandidate(
          templateImageByKey.get(jobGroup.latestJob.template_id.toLowerCase()),
        );
      }
      if (firstCartItem?.theme_id) {
        addCandidate(
          templateImageByKey.get(firstCartItem.theme_id.toLowerCase()),
        );
      }
      if (styleName) {
        addCandidate(templateImageByKey.get(styleName.trim().toLowerCase()));
      }
      if (isLatestPencil) {
        addCandidate("/images/services/retrato-a-lapiz.webp");
      } else if (isLatestDuo) {
        addCandidate("/images/services/cuadros-duo.webp");
      }

      const previewImageUrl = previewCandidates[0] || null;
      const previewFallbackUrls = previewCandidates.slice(1);

      const resumeUrl =
        cart && parsedCartItems.length > 0
          ? `${appUrl}/cart/${encodeURIComponent(cart.id)}?utm_medium=abandoned_portrait&utm_campaign=recovery`
          : jobGroup
            ? `${appUrl}/preview/${encodeURIComponent(jobGroup.latestJob.id)}?utm_medium=abandoned_portrait&utm_campaign=recovery`
            : `${appUrl}/productos`;

      const recoveryInfo = latestRecoveryByEmail.get(email);
      const isGuest = !jobGroup?.latestJob.user_id;

      const shippingDraft =
        cart?.shipping_draft && typeof cart.shipping_draft === "object"
          ? (cart.shipping_draft as Record<string, any>)
          : null;

      const resolvedPhone =
        (
          cart?.phone ||
          (typeof shippingDraft?.phone === "string" ? shippingDraft.phone : "") ||
          jobGroup?.latestJob.user?.phone ||
          order?.phone ||
          ""
        ).trim() || null;

      const isPlaceholderEmail = email.endsWith("@pendiente.apolena.shop");

      const rawCartItemsSnapshot: LeadRawCartItemSnapshot[] = Array.isArray(
        cart?.items,
      )
        ? (cart.items as any[])
            .filter(
              (it) =>
                Boolean(it && typeof it === "object") &&
                Boolean(
                  it.generated_art_url ||
                    it.generation_job_id ||
                    it.product_id,
                ),
            )
            .map((it, idx) => ({
              id: String(it.id || `cart-item-${idx}`),
              product_id: String(it.product_id || ""),
              generation_job_id:
                typeof it.generation_job_id === "string"
                  ? it.generation_job_id
                  : null,
              selected_variant_id:
                typeof it.selected_variant_id === "string"
                  ? it.selected_variant_id
                  : null,
              pet_photo_url: sanitizeImageUrl(it.pet_photo_url, isProductionOrigin),
              generated_art_url:
                sanitizeImageUrl(it.generated_art_url, isProductionOrigin) ||
                previewImageUrl ||
                "",
              quantity: Math.max(1, Math.min(10, Number(it.quantity || 1))),
              unit_price: Math.max(0, Number(it.unit_price || 0)),
              customizations:
                it.customizations && typeof it.customizations === "object"
                  ? it.customizations
                  : {},
            }))
        : [];

      const latestJobSnapshot: LeadLatestJobSnapshot | null = jobGroup?.latestJob
        ? {
            id: jobGroup.latestJob.id,
            templateId: jobGroup.latestJob.template_id || null,
            petName,
            petImageUrl: sanitizeImageUrl(
              jobGroup.latestJob.pet_image_url,
              isProductionOrigin,
            ),
            outputImageUrl:
              extractJobImageCandidates(
                jobGroup.latestJob,
                isProductionOrigin,
              )[0] || null,
            selectedVariantId: Array.isArray(jobGroup.latestJob.variants)
              ? String(
                  (jobGroup.latestJob.variants[0] as Record<string, any>)?.id ||
                    "variant-1",
                )
              : null,
          }
        : null;

      leads.push({
        id: cart?.id || jobGroup?.latestJob.id || email,
        cartId: cart?.id || null,
        source: cart?.source || null,
        email,
        isPlaceholderEmail,
        name:
          cart?.name ||
          (typeof shippingDraft?.name === "string" && shippingDraft.name.trim()
            ? shippingDraft.name.trim()
            : null) ||
          jobGroup?.latestJob.user?.name ||
          order?.name ||
          null,
        phone: resolvedPhone,
        stage,
        productType,
        productLabel,
        styleName,
        petName,
        sizeLabel:
          (stage === "converted" ? order?.sizeLabel : null) ||
          firstCartItem?.size_label ||
          null,
        frameLabel:
          (stage === "converted" ? order?.frameLabel : null) ||
          firstCartItem?.frame_label ||
          null,
        variantSummary: firstCartItem?.variant_summary || null,
        itemCount,
        portraitsGeneratedCount: jobGroup?.count || 0,
        estimatedTotalPen: Math.round(estimatedTotalPen * 100) / 100,
        previewImageUrl,
        previewFallbackUrls,
        resumeUrl,
        lastActivityAt: latestActivityDate.toISOString(),
        recoveryEmailStatus: recoveryInfo?.status || "none",
        recoveryEmailAt: recoveryInfo?.createdAt || null,
        unsubscribed: unsubscribedSet.has(email),
        orderCode:
          stage === "converted"
            ? order?.orderCode || cart?.converted_order_code || null
            : null,
        isGuest,
        couponCode: cart?.coupon_code || null,
        shippingDraft,
        cartItems: rawCartItemsSnapshot,
        latestJob: latestJobSnapshot,
      });
    }

    // Ordenar: solicitudes WhatsApp pendientes primero, luego más reciente primero
    leads.sort((a, b) => {
      const aWa = a.stage === "whatsapp_requested" ? 1 : 0;
      const bWa = b.stage === "whatsapp_requested" ? 1 : 0;
      if (aWa !== bWa) return bWa - aWa;
      return (
        new Date(b.lastActivityAt).getTime() -
        new Date(a.lastActivityAt).getTime()
      );
    });

    const identifiedCreators = allEmails.size;
    const reachedCartOrBeyond =
      inCartCount + inCheckoutCount + whatsappRequestedCount + convertedCount;
    const recoverableCount =
      previewOnlyCount + inCartCount + inCheckoutCount + whatsappRequestedCount;

    return NextResponse.json<AbandonedCartsFunnelResponse>({
      range,
      funnel: {
        totalPortraitsGenerated: nonAdminPortraitsCount,
        identifiedCreators,
        anonymousPortraits,
        previewOnlyCount,
        inCartCount,
        inCheckoutCount,
        whatsappRequestedCount,
        convertedCount,
        recoverableCount,
        potentialRevenuePen: Math.round(potentialRevenuePen * 100) / 100,
        previewToCartPct: safePercent(reachedCartOrBeyond, identifiedCreators),
        cartToOrderPct: safePercent(convertedCount, reachedCartOrBeyond),
        overallConversionPct: safePercent(convertedCount, identifiedCreators),
      },
      leads: leads.slice(0, 150),
    });
  } catch (error) {
    console.error("[admin/abandoned-carts] GET error:", error);
    return NextResponse.json(
      { error: "No se pudo cargar el embudo de carritos abandonados." },
      { status: 500 },
    );
  }
}

const sendSingleRecoverySchema = z.object({
  email: z.string().trim().email(),
  name: z.string().trim().max(120).nullable().optional(),
  petName: z.string().trim().max(80).nullable().optional(),
  themeName: z.string().trim().max(120).optional().default("Tu diseño"),
  previewImageUrl: z.string().trim().nullable().optional(),
  resumeUrl: z.string().trim().url(),
  referenceId: z.string().trim().max(120).optional(),
});

export async function POST(request: Request) {
  try {
    const user = await getAuthoritativeSessionUser(request);
    if (!user || !isAdminRole(user.role)) {
      return NextResponse.json(
        { error: "Acceso denegado. Se requieren permisos de Administrador." },
        { status: 403 },
      );
    }

    if (!isDatabaseConfigured()) {
      return NextResponse.json(
        { error: "Base de datos no configurada." },
        { status: 503 },
      );
    }

    const raw = await request.json().catch(() => null);
    const parsed = sendSingleRecoverySchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Datos inválidos para enviar el correo de recuperación." },
        { status: 400 },
      );
    }

    const normalizedEmail = parsed.data.email.toLowerCase();

    // Respetar baja legal (unsubscribe)
    const unsub = await prisma.newsletterSubscriber.findUnique({
      where: { email: normalizedEmail },
      select: { is_active: true },
    });
    if (unsub && unsub.is_active === false) {
      return NextResponse.json(
        { error: "Este usuario solicitó darse de baja de correos de Apolena." },
        { status: 409 },
      );
    }

    const settings = await getPlatformSettings();
    const appUrl = resolveAppBaseUrl(request);
    const rawWa = String(
      settings.ADMIN_NOTIFICATION_EMAILS?.whatsapp_support || "51993920853",
    ).replace(/\D/g, "");
    const whatsappUrl = `https://wa.me/${rawWa || "51993920853"}?text=${encodeURIComponent(
      "Hola Apolena, necesito ayuda para retomar mi pedido.",
    )}`;

    const recipientName =
      parsed.data.name || normalizedEmail.split("@")[0] || "Hola";
    const petName = parsed.data.petName || "tu mascota";
    const themeName = parsed.data.themeName;
    const hasRealPetName = Boolean(parsed.data.petName);

    const subject = hasRealPetName
      ? `El cuadro de ${petName} sigue guardado en Apolena`
      : `Tu diseño estilo ${themeName} sigue guardado en Apolena`;

    const templateData = {
      job_id: parsed.data.referenceId || normalizedEmail,
      recipient_name: recipientName,
      pet_name: petName,
      theme_name: themeName,
      preview_image_url: sanitizeImageUrl(parsed.data.previewImageUrl),
      resume_url: parsed.data.resumeUrl,
      promo_badge: "Promo de Lanzamiento",
      starting_price_pen: 112,
      original_price_pen: 160,
      promo_ends_label: null,
      whatsapp_url: whatsappUrl,
      app_url: appUrl,
    };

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

    const resendReady = await isResendConfiguredAsync();
    if (!resendReady) {
      return NextResponse.json({
        ok: true,
        status: "queued",
        message: "Correo encolado (Resend no configurado en este entorno).",
      });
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
      return NextResponse.json({
        ok: true,
        status: "sent",
        message: `Correo de recuperación enviado a ${normalizedEmail}.`,
      });
    }

    await prisma.emailQueue.update({
      where: { id: queueRow.id },
      data: {
        status: "failed",
        attempts: 1,
        last_error: dispatch.error || "Error al enviar correo",
        updated_at: new Date(),
      },
    });

    return NextResponse.json(
      { error: dispatch.error || "No se pudo enviar el correo." },
      { status: 502 },
    );
  } catch (error) {
    console.error("[admin/abandoned-carts] POST error:", error);
    return NextResponse.json(
      { error: "Error inesperado al enviar correo de recuperación." },
      { status: 500 },
    );
  }
}
