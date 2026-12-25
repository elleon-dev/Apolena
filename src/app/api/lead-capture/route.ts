import { NextResponse } from "next/server";
import { z } from "zod";
import { isDatabaseConfigured, prisma } from "@/lib/prisma";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const leadCaptureSchema = z.object({
  email: z.string().trim().email("Ingresa un correo electrónico válido."),
  name: z.string().trim().max(120).optional(),
  source: z
    .enum([
      "studio_gate",
      "studio_auto",
      "fotolienzo",
      "retrato_lapiz",
      "cuadros_duo",
      "checkout",
    ])
    .optional()
    .default("studio_gate"),
  jobIds: z.array(z.string().trim()).max(25).optional(),
  cartItems: z.array(z.record(z.string(), z.any())).max(15).optional(),
  lastProductType: z
    .enum(["cuadros_personalizados", "cuadros_duo", "fotolienzo", "retrato_lapiz"])
    .optional(),
  lastJobId: z.string().trim().optional(),
});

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

    const email = parsed.data.email.toLowerCase();
    const { name, source, jobIds, cartItems, lastProductType, lastJobId } =
      parsed.data;

    if (!isDatabaseConfigured()) {
      return NextResponse.json({ ok: true, email });
    }

    // 1. Vincular todos los generation_jobs conocidos a guest_email en O(1)
    const validUuidJobIds = Array.from(
      new Set(
        [...(jobIds || []), ...(lastJobId ? [lastJobId] : [])].filter((id) =>
          UUID_REGEX.test(id),
        ),
      ),
    );

    if (validUuidJobIds.length > 0) {
      try {
        await prisma.generationJob.updateMany({
          where: {
            id: { in: validUuidJobIds },
            guest_email: null,
          },
          data: { guest_email: email },
        });
      } catch {
        // Respaldo SQL si el proceso dev tiene un Prisma Client previo en memoria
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

    // 2. Registrar / reactivar en newsletter_subscribers (idempotente)
    await prisma.newsletterSubscriber
      .upsert({
        where: { email },
        update: { is_active: true },
        create: {
          email,
          source: source === "checkout" ? "checkout" : "studio_gate",
          is_active: true,
        },
      })
      .catch(() => {});

    // 3. Persistir snapshot de recuperación en lead_recovery_carts (incluye Fotolienzo y Estilos)
    const cleanItems = cartItems ? sanitizeRecoveryItems(cartItems) : null;
    const resolvedProductType =
      lastProductType ||
      (cleanItems?.some(
        (it) => (it.customizations as any)?.product_type === "fotolienzo",
      )
        ? "fotolienzo"
        : "cuadros_personalizados");

    const resolvedLastJobId =
      lastJobId && UUID_REGEX.test(lastJobId)
        ? lastJobId
        : validUuidJobIds[0] || null;

    if ((cleanItems && cleanItems.length > 0) || resolvedLastJobId) {
      try {
        await prisma.leadRecoveryCart.upsert({
          where: { email },
          update: {
            ...(name ? { name } : {}),
            ...(cleanItems && cleanItems.length > 0
              ? { items: cleanItems as any }
              : {}),
            last_product_type: resolvedProductType,
            ...(resolvedLastJobId ? { last_job_id: resolvedLastJobId } : {}),
            source,
            converted_at: null,
          },
          create: {
            email,
            name: name || null,
            items: (cleanItems || []) as any,
            last_product_type: resolvedProductType,
            last_job_id: resolvedLastJobId,
            source,
          },
        });
      } catch {
        // Respaldo SQL parametrizado si dev server aún no recargó Prisma Client
        const itemsJson = JSON.stringify(cleanItems || []);
        await prisma
          .$executeRaw`
            INSERT INTO lead_recovery_carts (id, email, name, items, last_product_type, last_job_id, source, converted_at, created_at, updated_at)
            VALUES (gen_random_uuid(), ${email}, ${name || null}, ${itemsJson}::jsonb, ${resolvedProductType}, ${resolvedLastJobId}, ${source}, NULL, NOW(), NOW())
            ON CONFLICT (email) DO UPDATE SET
              name = COALESCE(EXCLUDED.name, lead_recovery_carts.name),
              items = CASE WHEN jsonb_array_length(EXCLUDED.items) > 0 THEN EXCLUDED.items ELSE lead_recovery_carts.items END,
              last_product_type = EXCLUDED.last_product_type,
              last_job_id = COALESCE(EXCLUDED.last_job_id, lead_recovery_carts.last_job_id),
              source = EXCLUDED.source,
              converted_at = NULL,
              updated_at = NOW()
          `
          .catch(() => {});
      }
    }

    return NextResponse.json({ ok: true, email });
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || "No se pudo guardar tu correo." },
      { status: 500 },
    );
  }
}
