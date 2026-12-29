import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { isAdminRole } from "@/lib/auth";
import {
  deletePromotionalCampaign,
  getAuthoritativeSessionUser,
  getProducts,
  getPromotionalCampaigns,
  togglePromotionalCampaign,
  upsertPromotionalCampaign,
  type UpsertPromotionalCampaignInput,
} from "@/lib/db-service";

function revalidateStorefrontPricingPaths() {
  try {
    revalidatePath("/");
    revalidatePath("/products");
    revalidatePath("/products/cuadros-personalizados");
    revalidatePath("/products/cuadros-duo");
    revalidatePath("/products/retrato-a-lapiz");
    revalidatePath("/products/fotolienzo");
  } catch {}
}

/**
 * API unificada de Campañas Promocionales (`promotional_campaigns`).
 * Una sola campaña puede cubrir Toda la tienda, Familias (ej. `wall_art`, `drinkware`, `apparel`)
 * o Productos específicos sin duplicar reglas en `products.customization_config`.
 */
export async function GET(request: Request) {
  const user = await getAuthoritativeSessionUser(request);
  if (!user || !isAdminRole(user.role)) {
    return NextResponse.json({ error: "Acceso denegado." }, { status: 403 });
  }
  const [campaigns, products] = await Promise.all([
    getPromotionalCampaigns(),
    getProducts(false),
  ]);
  return NextResponse.json({ campaigns, products });
}

export async function POST(request: Request) {
  try {
    const user = await getAuthoritativeSessionUser(request);
    if (!user || !isAdminRole(user.role)) {
      return NextResponse.json({ error: "Acceso denegado." }, { status: 403 });
    }
    const body = (await request.json()) as Partial<UpsertPromotionalCampaignInput> & {
      toggleOnly?: boolean;
    };

    if (body.toggleOnly && body.id && typeof body.is_active === "boolean") {
      const campaign = await togglePromotionalCampaign(body.id, body.is_active);
      revalidateStorefrontPricingPaths();
      const [campaigns, products] = await Promise.all([
        getPromotionalCampaigns(),
        getProducts(false),
      ]);
      return NextResponse.json({ campaign, campaigns, products });
    }

    if (!body.name?.trim() || !(Number(body.value) > 0)) {
      return NextResponse.json(
        { error: "Nombre de campaña y valor de descuento mayor a 0 son obligatorios." },
        { status: 400 },
      );
    }

    const campaign = await upsertPromotionalCampaign({
      id: body.id,
      name: body.name,
      type: body.type === "fixed" ? "fixed" : "percentage",
      value: Number(body.value),
      target_scope: body.target_scope || "family",
      target_families: body.target_families,
      target_product_ids: body.target_product_ids,
      size_scope: body.size_scope,
      size_ids: body.size_ids,
      ends_at: body.ends_at,
      allow_coupon_stacking: body.allow_coupon_stacking,
      is_active: body.is_active,
      priority: body.priority,
    });

    revalidateStorefrontPricingPaths();
    const [campaigns, products] = await Promise.all([
      getPromotionalCampaigns(),
      getProducts(false),
    ]);
    return NextResponse.json({ campaign, campaigns, products });
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || "No se pudo guardar la campaña promocional." },
      { status: 500 },
    );
  }
}

export async function PUT(request: Request) {
  return POST(request);
}

export async function DELETE(request: Request) {
  try {
    const user = await getAuthoritativeSessionUser(request);
    if (!user || !isAdminRole(user.role)) {
      return NextResponse.json({ error: "Acceso denegado." }, { status: 403 });
    }
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id")?.trim();
    if (!id) {
      return NextResponse.json(
        { error: "ID de campaña requerido." },
        { status: 400 },
      );
    }
    await deletePromotionalCampaign(id);
    revalidateStorefrontPricingPaths();
    const [campaigns, products] = await Promise.all([
      getPromotionalCampaigns(),
      getProducts(false),
    ]);
    return NextResponse.json({ deleted: true, campaigns, products });
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || "No se pudo eliminar la campaña promocional." },
      { status: 500 },
    );
  }
}
