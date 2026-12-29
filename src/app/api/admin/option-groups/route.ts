import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { isAdminRole } from "@/lib/auth";
import {
  deleteProductOptionGroup,
  getAuthoritativeSessionUser,
  getProductOptionGroups,
  upsertProductOptionGroup,
  type UpsertProductOptionGroupInput,
} from "@/lib/db-service";
import { listAllProductFamilies } from "@/lib/product-registry";

/**
 * Gestión de Grupos de Variantes aislados por familia de producto
 * (`drinkware` = tazas, `home_decor` = almohadas, `apparel` = polos, `accessories` = tote bags).
 */
export async function GET(request: Request) {
  const user = await getAuthoritativeSessionUser(request);
  if (!user || !isAdminRole(user.role)) {
    return NextResponse.json({ error: "Acceso denegado." }, { status: 403 });
  }
  const { searchParams } = new URL(request.url);
  const category = searchParams.get("category") || undefined;
  const optionGroups = await getProductOptionGroups(category);
  return NextResponse.json({
    optionGroups,
    families: listAllProductFamilies(),
  });
}

export async function POST(request: Request) {
  try {
    const user = await getAuthoritativeSessionUser(request);
    if (!user || !isAdminRole(user.role)) {
      return NextResponse.json({ error: "Acceso denegado." }, { status: 403 });
    }
    const body = (await request.json()) as Partial<UpsertProductOptionGroupInput>;
    if (!body.name?.trim() || !body.product_category?.trim()) {
      return NextResponse.json(
        { error: "Nombre y categoría de producto son obligatorios." },
        { status: 400 },
      );
    }
    const saved = await upsertProductOptionGroup({
      id: body.id,
      name: body.name,
      product_category: body.product_category,
      selection_type: body.selection_type,
      ui_style: body.ui_style,
      is_required: body.is_required,
      position: body.position,
      is_active: body.is_active,
      values: Array.isArray(body.values) ? body.values : [],
    });
    try {
      revalidatePath("/products");
    } catch {}
    const optionGroups = await getProductOptionGroups();
    return NextResponse.json({ optionGroup: saved, optionGroups });
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || "No se pudo guardar el grupo de opciones." },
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
        { error: "ID de grupo requerido." },
        { status: 400 },
      );
    }
    await deleteProductOptionGroup(id);
    try {
      revalidatePath("/products");
    } catch {}
    const optionGroups = await getProductOptionGroups();
    return NextResponse.json({ deleted: true, optionGroups });
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || "No se pudo eliminar el grupo de opciones." },
      { status: 500 },
    );
  }
}
