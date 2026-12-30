import { NextResponse } from "next/server";
import { isAdminRole } from "@/lib/auth";
import {
  deleteSingleCharacterTemplate,
  getAuthoritativeSessionUser,
  getPlatformSettings,
  getProducts,
  toggleSingleCharacterTemplate,
  updatePlatformSettings,
  updateProductCustomizationConfig,
  upsertSingleCharacterTemplate,
} from "@/lib/db-service";
import { revalidateStorefrontCatalog } from "@/lib/revalidate-storefront";

export async function GET(request: Request) {
  const user = await getAuthoritativeSessionUser(request);
  if (!user || !isAdminRole(user.role)) {
    return NextResponse.json({ error: "Acceso denegado." }, { status: 403 });
  }
  const settings = await getPlatformSettings();
  return NextResponse.json({ settings });
}

export async function PUT(request: Request) {
  try {
    const user = await getAuthoritativeSessionUser(request);
    if (!user || !isAdminRole(user.role)) {
      return NextResponse.json(
        {
          error:
            "Acceso denegado. Se requieren permisos de Administrador o Super Admin.",
        },
        { status: 403 },
      );
    }

    const body = await request.json();

    if (body.characterUpsert?.character) {
      const savedCharacter = await upsertSingleCharacterTemplate(
        body.characterUpsert.character,
      );
      const products = await getProducts(false);
      revalidateStorefrontCatalog(savedCharacter.id);
      return NextResponse.json({ character: savedCharacter, products });
    }

    if (body.characterToggle?.id) {
      const updatedChar = await toggleSingleCharacterTemplate(
        String(body.characterToggle.id),
        typeof body.characterToggle.isAvailable === "boolean"
          ? body.characterToggle.isAvailable
          : undefined,
      );
      const products = await getProducts(false);
      revalidateStorefrontCatalog(String(body.characterToggle.id));
      return NextResponse.json({ character: updatedChar, products });
    }

    if (body.characterDelete?.id) {
      const deleted = await deleteSingleCharacterTemplate(
        String(body.characterDelete.id),
      );
      if (!deleted) {
        return NextResponse.json(
          { error: "No se pudo eliminar el diseño especificado." },
          { status: 404 },
        );
      }
      const products = await getProducts(false);
      revalidateStorefrontCatalog(String(body.characterDelete.id));
      return NextResponse.json({ deleted: true, products });
    }

    if (body.productUpdate && body.productId) {
      const updatedProduct = await updateProductCustomizationConfig(
        body.productId,
        body.productUpdate,
      );
      const products = await getProducts(false);
      revalidateStorefrontCatalog();
      return NextResponse.json({ product: updatedProduct, products });
    }

    if (user.role !== "super_admin") {
      return NextResponse.json(
        {
          error:
            "Acceso denegado. Solo el Super Admin puede modificar la configuración global de Apolena.",
        },
        { status: 403 },
      );
    }

    const settings = await updatePlatformSettings(body.settings, user.id);
    revalidateStorefrontCatalog();
    return NextResponse.json({ settings });
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || "Error al guardar la configuración." },
      { status: 500 },
    );
  }
}
