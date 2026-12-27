import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { isAdminRole } from "@/lib/auth";
import {
  getAuthoritativeSessionUser,
  getPlatformSettings,
  updatePlatformSettings,
  updateProductCustomizationConfig,
  upsertSingleCharacterTemplate,
} from "@/lib/db-service";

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
      try {
        revalidatePath("/");
        revalidatePath("/products");
        revalidatePath("/products/cuadros-personalizados");
      } catch {}
      return NextResponse.json({ character: savedCharacter });
    }

    if (body.productUpdate && body.productId) {
      const updatedProduct = await updateProductCustomizationConfig(
        body.productId,
        body.productUpdate,
      );
      try {
        revalidatePath("/");
        revalidatePath("/products");
        revalidatePath("/products/cuadros-personalizados");
        revalidatePath("/products/cuadros-duo");
        revalidatePath("/products/retrato-a-lapiz");
        revalidatePath("/products/fotolienzo");
      } catch {}
      return NextResponse.json({ product: updatedProduct });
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
    try {
      revalidatePath("/");
      revalidatePath("/products");
      revalidatePath("/products/cuadros-personalizados");
      revalidatePath("/products/fotolienzo");
    } catch {}
    return NextResponse.json({ settings });
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || "Error al guardar la configuración." },
      { status: 500 },
    );
  }
}
