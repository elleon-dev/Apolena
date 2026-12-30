import { revalidatePath } from "next/cache";

/**
 * Revalida de forma centralizada todas las rutas públicas de la tienda v2
 * (Home, catálogo en español `/productos` y subrutas, páginas de diseño `/producto/[slug]`,
 * Fotolienzo `/productos/fotolienzo` y alias heredados) tras cualquier cambio en `/dashboard`.
 */
export function revalidateStorefrontCatalog(characterSlug?: string | null) {
  try {
    revalidatePath("/");
    revalidatePath("/productos");
    revalidatePath("/productos/[...slug]", "page");
    revalidatePath("/producto/[slug]", "page");
    revalidatePath("/productos/fotolienzo");
    revalidatePath("/products");
    revalidatePath("/products/[...slug]", "page");
    revalidatePath("/products/cuadros-personalizados");
    revalidatePath("/products/cuadros-duo");
    revalidatePath("/products/retrato-a-lapiz");
    revalidatePath("/products/fotolienzo");

    const cleanSlug = (characterSlug || "").trim();
    if (cleanSlug) {
      revalidatePath(`/producto/${encodeURIComponent(cleanSlug)}`);
      revalidatePath(`/product/${encodeURIComponent(cleanSlug)}`);
    }
  } catch {
    // Ignorar en entornos de prueba fuera del runtime de Next.js
  }
}
