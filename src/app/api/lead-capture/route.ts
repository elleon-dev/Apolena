import crypto from "crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { isDatabaseConfigured, prisma } from "@/lib/prisma";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const shippingDraftSchema = z
  .object({
    name: z.string().trim().max(120).nullable().optional(),
    phone: z.string().trim().max(30).nullable().optional(),
    email: z.string().trim().max(160).nullable().optional(),
    docType: z.string().trim().max(12).nullable().optional(),
    docNumber: z.string().trim().max(30).nullable().optional(),
    department: z.string().trim().max(80).nullable().optional(),
    province: z.string().trim().max(80).nullable().optional(),
    district: z.string().trim().max(100).nullable().optional(),
    address: z.string().trim().max(260).nullable().optional(),
    reference: z.string().trim().max(260).nullable().optional(),
    notes: z.string().trim().max(500).nullable().optional(),
    invoiceType: z.string().trim().max(20).nullable().optional(),
    rucNumber: z.string().trim().max(20).nullable().optional(),
    legalName: z.string().trim().max(160).nullable().optional(),
    taxAddress: z.string().trim().max(260).nullable().optional(),
    latitude: z.number().min(-90).max(90).nullable().optional(),
    longitude: z.number().min(-180).max(180).nullable().optional(),
    map_url: z.string().trim().max(400).nullable().optional(),
  })
  .optional();

const leadCaptureSchema = z.object({
  email: z.string().trim().email("Ingresa un correo electrónico válido.").optional(),
  cartId: z.string().trim().optional(),
  name: z.string().trim().max(120).optional(),
  phone: z.string().trim().max(30).optional(),
  source: z
    .enum([
      "studio_gate",
      "studio_auto",
      "fotolienzo",
      "retrato_lapiz",
      "cuadros_duo",
      "checkout",
      "whatsapp_checkout",
    ])
    .optional()
    .default("studio_gate"),
  jobIds: z.array(z.string().trim()).max(25).optional(),
  cartItems: z.array(z.record(z.string(), z.any())).max(15).optional(),
  shippingDraft: shippingDraftSchema,
  couponCode: z.string().trim().max(60).optional(),
  lastProductType: z
    .enum(["cuadros_personalizados", "cuadros_duo", "fotolienzo", "retrato_lapiz"])
    .optional(),
  lastJobId: z.string().trim().optional(),
});

const PLACEHOLDER_EMAIL_SUFFIX = "@pendiente.apolena.shop";

function isPlaceholderLeadEmail(email: string): boolean {
  return email.toLowerCase().endsWith(PLACEHOLDER_EMAIL_SUFFIX);
}

function getFunnelSourceRank(src?: string | null): number {
  if (src === "whatsapp_checkout") return 3;
  if (src === "checkout") return 2;
  return 1;
}

function sanitizeLeadPhone(raw?: string | null): string | null {
  if (!raw || typeof raw !== "string") return null;
  const digits = raw.replace(/\D/g, "");
  if (!digits) return null;
  const local =
    digits.length === 11 && digits.startsWith("519") ? digits.slice(2) : digits;
  if (/^9\d{8}$/.test(local)) return local;
  if (digits.length >= 9 && digits.length <= 15) return digits;
  return null;
}

function sanitizeRecoveryItems(items: Array<Record<string, any>>) {
  return items
    .map((it) => {
      const artUrl =
        typeof it.generated_art_url === "string"
          ? it.generated_art_url.trim()
          : "";
      const petUrl =
        typeof it.pet_photo_url === "string" ? it.pet_photo_url.trim() : null;
      const safeArtUrl =
        artUrl &&
        !artUrl.startsWith("data:") &&
        !artUrl.toLowerCase().includes("/masters/")
          ? artUrl
          : "";
      const safePetUrl =
        petUrl && !petUrl.startsWith("data:") ? petUrl : null;

      return {
        id: String(it.id || `item-${Date.now()}`),
        product_id: String(it.product_id || ""),
        generation_job_id:
          typeof it.generation_job_id === "string"
            ? it.generation_job_id
            : null,
        selected_variant_id:
          typeof it.selected_variant_id === "string"
            ? it.selected_variant_id
            : null,
        pet_photo_url: safePetUrl,
        generated_art_url: safeArtUrl,
        quantity: Math.max(1, Math.min(20, Number(it.quantity || 1))),
        unit_price: Number(it.unit_price || 0),
        customizations:
          it.customizations && typeof it.customizations === "object"
            ? it.customizations
            : {},
      };
    })
    .filter((it) => Boolean(it.generated_art_url || it.generation_job_id));
}

export async function POST(request: Request) {
  try {
    const raw = await request.json().catch(() => null);
    const parsed = leadCaptureSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ||
            "Ingresa un correo electrónico válido.",
        },
        { status: 400 },
      );
    }

    const {
      cartId: requestedCartId,
      name,
      phone,
      source,
      jobIds,
      cartItems,
      shippingDraft,
      couponCode,
      lastProductType,
      lastJobId,
    } = parsed.data;
    const cleanPhone = sanitizeLeadPhone(phone || shippingDraft?.phone);
    const cleanCouponCode = couponCode?.trim().toUpperCase() || null;
    const validCartId =
      requestedCartId && UUID_REGEX.test(requestedCartId)
        ? requestedCartId
        : null;

    const cleanItems = cartItems ? sanitizeRecoveryItems(cartItems) : null;
    const hasCartItems = Boolean(cleanItems && cleanItems.length > 0);
    const rawEmail = parsed.data.email?.toLowerCase() || null;

    if (!rawEmail && !hasCartItems && !validCartId) {
      return NextResponse.json(
        { error: "Ingresa un correo electrónico válido." },
        { status: 400 },
      );
    }

    if (!isDatabaseConfigured()) {
      return NextResponse.json({
        ok: true,
        email: rawEmail,
        cartId: validCartId,
      });
    }

    // Resolver email final: usar email real si viene; si es checkout/WhatsApp sin email aún, reutilizar el carrito existente o crear clave temporal
    let existingByCartId: { id: string; email: string } | null = null;
    if (validCartId) {
      existingByCartId = await prisma.leadRecoveryCart
        .findUnique({
          where: { id: validCartId },
          select: { id: true, email: true },
        })
        .catch(() => null);
    }

    const email =
      rawEmail ||
      existingByCartId?.email ||
      `whatsapp-${cleanPhone || crypto.randomBytes(4).toString("hex")}${PLACEHOLDER_EMAIL_SUFFIX}`;
    const isRealEmail = !isPlaceholderLeadEmail(email);

    // 1. Vincular todos los generation_jobs conocidos a guest_email en O(1) (solo si hay email real)
    const validUuidJobIds = Array.from(
      new Set(
        [...(jobIds || []), ...(lastJobId ? [lastJobId] : [])].filter((id) =>
          UUID_REGEX.test(id),
        ),
      ),
    );

    if (isRealEmail && validUuidJobIds.length > 0) {
      try {
        await prisma.generationJob.updateMany({
          where: {
            id: { in: validUuidJobIds },
            guest_email: null,
          },
          data: { guest_email: email },
        });
      } catch {
        for (const jid of validUuidJobIds) {
          await prisma
            .$executeRaw`
              UPDATE generation_jobs
              SET guest_email = ${email}
              WHERE id = ${jid}::uuid AND guest_email IS NULL
            `
            .catch(() => {});
        }
      }
    }

    // 2. Registrar / reactivar en newsletter_subscribers (idempotente, solo email real)
    if (isRealEmail) {
      await prisma.newsletterSubscriber
        .upsert({
          where: { email },
          update: { is_active: true },
          create: {
            email,
            source:
              source === "checkout" || source === "whatsapp_checkout"
                ? "checkout"
                : "studio_gate",
            is_active: true,
          },
        })
        .catch(() => {});
    }

    // 3. Persistir snapshot completo en lead_recovery_carts (ítems + envío + cupón + WhatsApp)
    const firstItemType = cleanItems?.[0]?.customizations?.product_type;
    const resolvedProductType =
      lastProductType ||
      (firstItemType === "fotolienzo" ||
      firstItemType === "cuadros_duo" ||
      firstItemType === "retrato_lapiz"
        ? firstItemType
        : "cuadros_personalizados");

    const resolvedLastJobId =
      lastJobId && UUID_REGEX.test(lastJobId)
        ? lastJobId
        : validUuidJobIds[0] || null;

    const cleanShippingDraft = shippingDraft
      ? {
          ...shippingDraft,
          ...(name && !shippingDraft.name ? { name } : {}),
          ...(cleanPhone && !shippingDraft.phone ? { phone: cleanPhone } : {}),
          ...(isRealEmail && !shippingDraft.email ? { email } : {}),
        }
      : undefined;

    let persistedCartId: string | null = existingByCartId?.id || validCartId;

    if (hasCartItems || resolvedLastJobId || cleanPhone || cleanShippingDraft) {
      try {
        // Si existía un carrito temporal por cartId y ahora el usuario ingresó su correo real, migrar/fusionar limpiamente
        if (
          existingByCartId &&
          isRealEmail &&
          isPlaceholderLeadEmail(existingByCartId.email)
        ) {
          const existingByRealEmail = await prisma.leadRecoveryCart.findUnique({
            where: { email },
            select: { id: true },
          });
          if (existingByRealEmail) {
            await prisma.leadRecoveryCart
              .delete({ where: { id: existingByCartId.id } })
              .catch(() => {});
          } else {
            await prisma.leadRecoveryCart
              .update({
                where: { id: existingByCartId.id },
                data: { email },
              })
              .catch(() => {});
          }
        }

        // Preservar la etapa más avanzada del embudo (whatsapp_checkout > checkout > estudio)
        // para que un sync silencioso de CartProvider jamás degrade una solicitud WhatsApp o Checkout.
        const currentByEmail = await prisma.leadRecoveryCart
          .findUnique({
            where: { email },
            select: { source: true, converted_at: true },
          })
          .catch(() => null);
        const effectiveSource =
          currentByEmail &&
          !currentByEmail.converted_at &&
          getFunnelSourceRank(currentByEmail.source) >
            getFunnelSourceRank(source)
            ? currentByEmail.source
            : source;

        const upserted = await prisma.leadRecoveryCart.upsert({
          where: { email },
          update: {
            ...(name ? { name } : {}),
            ...(cleanPhone ? { phone: cleanPhone } : {}),
            ...(hasCartItems ? { items: cleanItems as any } : {}),
            ...(cleanShippingDraft
              ? { shipping_draft: cleanShippingDraft as any }
              : {}),
            ...(cleanCouponCode !== null
              ? { coupon_code: cleanCouponCode }
              : {}),
            last_product_type: resolvedProductType,
            ...(resolvedLastJobId ? { last_job_id: resolvedLastJobId } : {}),
            source: effectiveSource,
            converted_at: null,
            converted_order_code: null,
          },
          create: {
            email,
            name: name || null,
            phone: cleanPhone,
            items: (cleanItems || []) as any,
            shipping_draft: (cleanShippingDraft || null) as any,
            coupon_code: cleanCouponCode,
            last_product_type: resolvedProductType,
            last_job_id: resolvedLastJobId,
            source: effectiveSource,
          },
          select: { id: true },
        });
        persistedCartId = upserted.id;
      } catch {
        const itemsJson = JSON.stringify(cleanItems || []);
        const shippingJson = cleanShippingDraft
          ? JSON.stringify(cleanShippingDraft)
          : null;
        await prisma
          .$executeRaw`
            INSERT INTO lead_recovery_carts (id, email, name, phone, items, shipping_draft, coupon_code, last_product_type, last_job_id, source, converted_at, converted_order_code, created_at, updated_at)
            VALUES (gen_random_uuid(), ${email}, ${name || null}, ${cleanPhone}, ${itemsJson}::jsonb, ${shippingJson}::jsonb, ${cleanCouponCode}, ${resolvedProductType}, ${resolvedLastJobId}, ${source}, NULL, NULL, NOW(), NOW())
            ON CONFLICT (email) DO UPDATE SET
              name = COALESCE(EXCLUDED.name, lead_recovery_carts.name),
              phone = COALESCE(EXCLUDED.phone, lead_recovery_carts.phone),
              items = CASE WHEN jsonb_array_length(EXCLUDED.items) > 0 THEN EXCLUDED.items ELSE lead_recovery_carts.items END,
              shipping_draft = COALESCE(EXCLUDED.shipping_draft, lead_recovery_carts.shipping_draft),
              coupon_code = COALESCE(EXCLUDED.coupon_code, lead_recovery_carts.coupon_code),
              last_product_type = EXCLUDED.last_product_type,
              last_job_id = COALESCE(EXCLUDED.last_job_id, lead_recovery_carts.last_job_id),
              source = EXCLUDED.source,
              converted_at = NULL,
              converted_order_code = NULL,
              updated_at = NOW()
          `
          .catch(() => {});
      }
    }

    return NextResponse.json({
      ok: true,
      email: isRealEmail ? email : null,
      cartId: persistedCartId,
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || "No se pudo guardar tu correo." },
      { status: 500 },
    );
  }
}
