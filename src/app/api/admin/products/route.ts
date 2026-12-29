import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { isAdminRole } from "@/lib/auth";
import {
  assignOptionGroupsToProduct,
  createCatalogProduct,
  getAuthoritativeSessionUser,
  getCatalogCategories,
  getProductOptionGroups,
  getProducts,
  type CreateCatalogProductInput,
} from "@/lib/db-service";
import { listAllProductFamilies } from "@/lib/product-registry";

/**
 * API administrativa de productos multi-familia (`wall_art`, `drinkware`, `home_decor`, `apparel`, `accessories`, `digital`).
 */
export async function GET(request: Request) {
  const user = await getAuthoritativeSessionUser(request);
  if (!user || !isAdminRole(user.role)) {
    return NextResponse.json({ error: "Acceso denegado." }, { status: 403 });
  }
  const [products, optionGroups, categories] = await Promise.all([
    getProducts(false),
    getProductOptionGroups(),
    getCatalogCategories(),
  ]);
  return NextResponse.json({
    products,
    optionGroups,
    categories,
    families: listAllProductFamilies(),
  });
}

export async function POST(request: Request) {
  try {
    const user = await getAuthoritativeSessionUser(request);
    if (!user || !isAdminRole(user.role)) {
      return NextResponse.json({ error: "Acceso denegado." }, { status: 403 });
    }
    const body = (await request.json()) as Partial<CreateCatalogProductInput>;
    if (!body.title?.trim() || !body.category?.trim()) {
      return NextResponse.json(
        { error: "Título y familia de producto son obligatorios." },
        { status: 400 },
      );
    }
    const product = await createCatalogProduct({
      title: body.title,
      slug: body.slug || body.title,
      description: body.description,
      category: body.category,
      product_type: body.product_type,
      variant_schema: body.variant_schema,
      creation_mode: body.creation_mode,
      fulfillment_type: body.fulfillment_type,
      base_price: Number(body.base_price) || 0,
      status: body.status || "inactive",
      stock: typeof body.stock === "number" ? body.stock : 999,
      priceDeltaPen: body.priceDeltaPen,
      optionGroupIds: Array.isArray(body.optionGroupIds)
        ? body.optionGroupIds
        : [],
    });
    const products = await getProducts(false);
    try {
      revalidatePath("/products");
    } catch {}
    return NextResponse.json({ product, products }, { status: 201 });
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || "No se pudo crear el producto." },
      { status: 500 },
    );
  }
}

export async function PUT(request: Request) {
  try {
    const user = await getAuthoritativeSessionUser(request);
    if (!user || !isAdminRole(user.role)) {
      return NextResponse.json({ error: "Acceso denegado." }, { status: 403 });
    }
    const body = await request.json();
    if (!body.productId || !Array.isArray(body.assignments)) {
      return NextResponse.json(
        { error: "Se requiere productId y assignments." },
        { status: 400 },
      );
    }
    const product = await assignOptionGroupsToProduct(
      body.productId,
      body.assignments,
    );
    const products = await getProducts(false);
    try {
      revalidatePath("/products");
    } catch {}
    return NextResponse.json({ product, products });
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || "No se pudieron asignar los grupos." },
      { status: 500 },
    );
  }
}
