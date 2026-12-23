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

export const dynamic = "force-dynamic";

export type FunnelRangeKey = "7d" | "30d" | "90d" | "all";
export type LeadJourneyStage =
  | "preview_generated"
  | "in_cart"
  | "in_checkout"
  | "converted";

export interface LeadJourneyItem {
  id: string;
  email: string;
  name: string | null;
  stage: LeadJourneyStage;
  productType: "cuadros_personalizados" | "fotolienzo" | "mixto";
  styleName: string;
  petName: string | null;
  sizeLabel: string | null;
  frameLabel: string | null;
  itemCount: number;
  portraitsGeneratedCount: number;
  estimatedTotalPen: number;
  previewImageUrl: string | null;
  resumeUrl: string;
  lastActivityAt: string;
  recoveryEmailStatus: "none" | "queued" | "sent" | "failed";
  recoveryEmailAt: string | null;
  unsubscribed: boolean;
  orderCode: string | null;
  isGuest: boolean;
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

function sanitizeImageUrl(url: unknown): string | null {
  if (typeof url !== "string") return null;
  const trimmed = url.trim();
  if (!trimmed || trimmed.startsWith("data:")) return null;
  if (trimmed.toLowerCase().includes("/masters/")) return null;
  return trimmed;
}

interface ParsedCartItem {
  product_type?: string;
  theme_name?: string;
  pet_name?: string;
  size_label?: string;
  frame_label?: string;
  quantity: number;
  unit_price: number;
  preview_url: string | null;
  generation_job_id?: string | null;
}

function parseCartItems(raw: unknown): ParsedCartItem[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((it): it is Record<string, any> => Boolean(it && typeof it === "object"))
    .map((it) => {
      const cust =
        it.customizations && typeof it.customizations === "object"
          ? it.customizations
          : {};
      return {
        product_type:
          typeof cust.product_type === "string"
            ? cust.product_type
            : undefined,
        theme_name:
          typeof cust.theme_name === "string"
            ? cust.theme_name
            : typeof cust.character_name === "string"
              ? cust.character_name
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
            : typeof cust.frame_label === "string"
              ? cust.frame_label
              : undefined,
        quantity: Math.max(1, Number(it.quantity || 1)),
        unit_price: Math.max(0, Number(it.unit_price || 0)),
        preview_url:
          sanitizeImageUrl(it.generated_art_url) ||
          sanitizeImageUrl(it.pet_photo_url),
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
            output_image_url: true,
            created_at: true,
            user: {
              select: {
                email: true,
                name: true,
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
              },
            },
            shipping: {
              select: {
                email: true,
                name: true,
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
          select: { id: true, slug: true, name: true },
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
      adminProfiles
        .map((p) => (p.email || "").trim().toLowerCase())
        .filter(Boolean),
    );

    const templateNameByKey = new Map<string, string>();
    for (const t of templates) {
      templateNameByKey.set(t.id.toLowerCase(), t.name);
      if (t.slug) {
        templateNameByKey.set(t.slug.toLowerCase(), t.name);
      }
    }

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
          orderCode: ord.order_code,
          previewUrl: orderPreviewUrl,
          styleName: orderStyleName,
          petName: orderPetName,
          sizeLabel: orderSizeLabel,
          frameLabel: orderFrameLabel,
        });
      }
    }

    // Agrupar generation_jobs por email
    let anonymousPortraits = 0;
    const loadedJobIds = new Set<string>(jobs.map((j) => j.id));
    const UUID_RE =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

    // Si algún carrito activo referencia un last_job_id creado fuera del rango de fechas (ej. filtro 7d),
    // cargarlo en 1 consulta batch para mostrar siempre su miniatura, estilo y enlace exacto.
    const missingLastJobIds = Array.from(
      new Set(
        carts
          .map((c) => c.last_job_id)
          .filter(
            (id): id is string =>
              typeof id === "string" &&
              UUID_RE.test(id) &&
              !loadedJobIds.has(id),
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
              output_image_url: true,
              created_at: true,
              user: {
                select: {
                  email: true,
                  name: true,
                },
              },
              orderItems: {
                select: { id: true },
                take: 1,
              },
            },
          })
        : [];

    const extraJobById = new Map<string, (typeof jobs)[number]>();
    for (const ej of extraReferencedJobs) {
      extraJobById.set(ej.id, ej);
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
    let convertedCount = 0;
    let potentialRevenuePen = 0;

    for (const email of Array.from(allEmails)) {
      const cart = cartByEmail.get(email);
      const referencedJob =
        cart?.last_job_id ? extraJobById.get(cart.last_job_id) || null : null;
      const jobGroup =
        jobsByEmail.get(email) ||
        (referencedJob
          ? {
              count: 1,
              latestJob: referencedJob,
              hasOrderItem: referencedJob.orderItems.length > 0,
            }
          : undefined);
      const order = latestOrderByEmail.get(email);
      const parsedCartItems = cart ? parseCartItems(cart.items) : [];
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

      // Detectar producto, estilo, medida, marco, precio y preview
      const firstCartItem = parsedCartItems[0];
      const hasFotolienzo = parsedCartItems.some(
        (i) => i.product_type === "fotolienzo",
      );
      const hasCuadros =
        parsedCartItems.some((i) => i.product_type !== "fotolienzo") ||
        Boolean(jobGroup);

      const productType: LeadJourneyItem["productType"] =
        hasFotolienzo && hasCuadros
          ? "mixto"
          : hasFotolienzo || cart?.last_product_type === "fotolienzo"
            ? "fotolienzo"
            : "cuadros_personalizados";

      const styleName =
        (stage === "converted" ? order?.styleName : null) ||
        firstCartItem?.theme_name ||
        (jobGroup?.latestJob.template_id
          ? templateNameByKey.get(jobGroup.latestJob.template_id.toLowerCase()) ||
            "Estilo Personalizado"
          : productType === "fotolienzo"
            ? "Fotolienzo Personalizado"
            : "Cuadro Personalizado");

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

      if (stage === "in_cart" || stage === "in_checkout") {
        potentialRevenuePen += cartSubtotal;
      }

      const previewImageUrl =
        (stage === "converted" ? order?.previewUrl : null) ||
        firstCartItem?.preview_url ||
        sanitizeImageUrl(jobGroup?.latestJob.output_image_url) ||
        null;

      const resumeUrl =
        cart && parsedCartItems.length > 0
          ? `${appUrl}/checkout?recover=${encodeURIComponent(cart.id)}&utm_medium=abandoned_portrait&utm_campaign=recovery`
          : jobGroup
            ? `${appUrl}/products/cuadros-personalizados?step=3&job=${encodeURIComponent(jobGroup.latestJob.id)}&utm_medium=abandoned_portrait&utm_campaign=recovery`
            : `${appUrl}/products/cuadros-personalizados`;

      const recoveryInfo = latestRecoveryByEmail.get(email);
      const isGuest = !jobGroup?.latestJob.user_id;

      leads.push({
        id: cart?.id || jobGroup?.latestJob.id || email,
        email,
        name:
          cart?.name ||
          jobGroup?.latestJob.user?.name ||
          order?.name ||
          null,
        stage,
        productType,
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
        itemCount,
        portraitsGeneratedCount: jobGroup?.count || 0,
        estimatedTotalPen: Math.round(estimatedTotalPen * 100) / 100,
        previewImageUrl,
        resumeUrl,
        lastActivityAt: latestActivityDate.toISOString(),
        recoveryEmailStatus: recoveryInfo?.status || "none",
        recoveryEmailAt: recoveryInfo?.createdAt || null,
        unsubscribed: unsubscribedSet.has(email),
        orderCode: stage === "converted" ? order?.orderCode || null : null,
        isGuest,
      });
    }

    // Ordenar: más reciente primero
    leads.sort(
      (a, b) =>
        new Date(b.lastActivityAt).getTime() -
        new Date(a.lastActivityAt).getTime(),
    );

    const identifiedCreators = allEmails.size;
    const reachedCartOrBeyond = inCartCount + inCheckoutCount + convertedCount;
    const recoverableCount = previewOnlyCount + inCartCount + inCheckoutCount;

    return NextResponse.json<AbandonedCartsFunnelResponse>({
      range,
      funnel: {
        totalPortraitsGenerated: nonAdminPortraitsCount,
        identifiedCreators,
        anonymousPortraits,
        previewOnlyCount,
        inCartCount,
        inCheckoutCount,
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
