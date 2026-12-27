---
name: apolena-business-catalog-customization
description: Contrato transversal del Catálogo de Productos (products, product_images, character_templates), Almacenamiento Cloud (apolena-media), Tabla Oficial de Precios/Medidas 300 DPI +5 cm y Contrato Extensible de OrderItem en Apolena. Para flujos paso a paso de cada producto, consultar apolena-product-*.
---

# Reglas de Negocio Oficiales: Catálogo Transversal y Personalización Extensible

Este skill define la arquitectura **transversal** del catálogo de productos, precios base, almacenamiento cloud y contrato extensible de `OrderItem`.

> [!IMPORTANT]
> **REGLA DE GUARDIA:** Si un cambio requiere alterar las reglas de este skill, la IA debe emitir una alerta explícita y solicitar confirmación previa al usuario.
> **FUENTE ÚNICA DE VERDAD:** El detalle operativo de cada producto vive en su skill dedicado (`apolena-product-cuadros-personalizados`, `apolena-product-fotolienzo`), y el mapa de componentes compartidos vive en `apolena-shared-components`.

---

## 1. Modelo de Catálogo (`products`, `product_images`, `character_templates`)

- **`Product` (`@@map("products")`):**
  - Campos: `id` (UUID), `title`, `slug` (`@unique`), `description`, `category` (`"wall_art"` | futuros), **`product_type`** (columna indexada para reportes y filtrado rápido: `"cuadros_personalizados"` | `"fotolienzo"` | futuros), `base_price` (`Decimal(10, 2)` en PEN), `status` (`"active" | "inactive" | "archived"`), `stock`, `specifications` (JSONB), `customization_config` (JSONB extensible con `sizes`, `frames`, `finishes`, y `characters` + `categories` dinámicas cuando aplica).
  - Productos oficiales activos en pared (sembrados idempotente en `src/lib/db-service.ts` -> `getProducts()` y `ensureValidProductIdInDatabase()`):
    - `cuadros-personalizados` (`/products/cuadros-personalizados`) -> ver `apolena-product-cuadros-personalizados`.
    - `fotolienzo` (`/products/fotolienzo`) -> ver `apolena-product-fotolienzo`.
  - Gestión dinámica en `/dashboard` (`PUT /api/admin/settings` con `{ productId, productUpdate }`).
- **`CharacterTemplate` (`@@map("character_templates")`):**
  - Catálogo relacional de personajes IA para `cuadros-personalizados` (`slug`, `name`, `character_title`, `category` indexada y **100% dinámica**, con semillas iniciales `Navidad` | `Culturas` | `Personajes` | `Realeza` | `Profesiones` | `Tendencias` y extensible desde `/dashboard` → **Cuadros Personalizados → Categorías** vía `AdminCategoriesSection.tsx` en `customization_config.categories` con soporte de alta, renombrado con actualización en cascada, reordenamiento y eliminación con reasignación segura), `universe`, `description`, `character_image_url` (**guía visual exclusiva para el motor IA** en generación de retratos), `fusion_sample_url`, `lifestyle_preview_url` (almacena retrocompatibilmente las **"Mejores Variantes del Personaje"**, **mínimo 1 imagen obligatoria y hasta 10 imágenes** en formato cuadrado **1:1 `1120 × 1120 px`** recortables al subir o sobre cada tarjeta mediante `PetPhotoCropModal` con `fixedAspect="square"`, externalizadas hasta `1280 px` en `apolena-media/characters/` vía `src/lib/character-variants.ts` — URL única o arreglo JSON en orden ascendente — expuestas como `variantPreviewUrls`, reordenables por **Drag & Drop** o controles táctiles en `/dashboard` donde la posición **`#1` es la imagen Principal** y el botón de eliminar se bloquea cuando solo queda 1 variante además del respaldo `ensureAtLeastOneVariant` en `db-service.ts` y `character-showcase.ts`. Al subir o cambiar la imagen guía del personaje se guarda automáticamente también en variantes sin duplicar archivos en Storage (`syncDefaultCharacterImageIntoVariants`), y la sección 1 incluye el botón `+ Agregar a variantes` por si se desea reincorporarla. En **todas las vistas públicas donde se muestran personajes** — Home (`StyleSelectionSection.tsx`), `/products`, `/products/cuadros-personalizados`, `/products/cuadros-duo` (grillas editoriales de 4 columnas `aspect-square` 1:1), `DuoPetUploadCard` y el buscador/mega-menú del Header (`header-catalog.ts`) — se consumen **siempre las variantes en orden ascendente** vía `resolveHomeCarouselVariantGallery` / `getCharacterPrimaryVariantUrl`: `#1 Principal` como portada y `#2..#N` en hover/tap), `prompt`, `negative_prompt`, `is_available`, `position`.
  - **Ordenamiento en 3 Niveles (`sortCharactersByPriority`):** 1) Pines manuales Drag & Drop (`CHARACTER_ORDER_CONFIG.pinnedSlugs` vía `POST /api/admin/characters/reorder`), 2) Likes DESC (`CHARACTER_ENGAGEMENT` vía `/api/characters/engagement`), 3) Fecha de creación DESC (`created_at DESC`).
  - **Galería Curada de Resultados Reales en Hover (`CHARACTER_SHOWCASE_GALLERY`):** administrable con 1 clic desde la ficha de cada orden en `/dashboard` (`OrderMultiItemPanel` / `CuadroOrderSpecCard` → `GET/POST /api/admin/characters/showcase` + `src/lib/character-showcase.ts`, máx. 5 retratos web seguros por personaje, jamás `/masters/` ni base64). Al destacar o retirar un retrato real desde una orden (`toggleCharacterShowcaseItem`), se sincroniza automáticamente también en las variantes del personaje correspondiente (`character_templates.lifestyle_preview_url` y `products.customization_config.characters` para `cuadros-personalizados` y `cuadros-duo`, hasta 10) adjuntándose **siempre como última variante** (`appendVariantImageToEnd`) sin alterar la `#1 Principal`, actualizando el estado local de `/dashboard` al instante para poder previsualizarla y reordenarla por Drag & Drop, además de alimentar `CommunityGallerySection` y `/products/cuadros-personalizados`.
  - Asistente de alta rápida en `/api/admin/analyze-character` (100% neutro respecto a especie, sin exponer campo técnico de prompt al admin).
- **`ProductImage` (`@@map("product_images")`):** galería por `product_id` ordenada por `position`.

---

## 2. Almacenamiento Cloud Escalable (Supabase Storage: `apolena-media`)

Gestionado desde `src/lib/image-storage.ts` (prohibido persistir Base64 en PostgreSQL o binarios de producción en `public/`):

- `orders/<orderId>/`: **Aislamiento obligatorio por orden** (`pet`, `artwork`, `master`, `proof`) mediante `isolateOrderAsset()`. Eliminar o modificar una orden jamás afecta otra orden ni el estudio. `DELETE /api/admin/orders/[id]` valida referencias cruzadas antes de borrar rutas.
- `artworks/`, `previews/`, `pets/`: activos del Estudio IA (`cuadros-personalizados`).
- `fotolienzo/`: fotografías HD originales (`4096 px`, JPEG 94%) y vistas previas (`1200 px`) subidas vía `POST /api/fotolienzo/upload`.
- `characters/`, `products/`, `proofs/`: catálogo y comprobantes históricos.

---

## 3. Tabla Oficial de Medidas, Marcos y Regla de Imprenta 300 DPI (`src/lib/print-export.ts`)

1. **Medidas Oficiales Activas (`PRINT_PRESETS`, Lienzo Canvas 300 DPI sobre Bastidor 3D incluido):**
   - `20 × 30 cm` (`size-20x30`): **S/ 160.00** (Antes S/ 190.00)
   - `30 × 40 cm` (`size-30x40`): **S/ 190.00** (Antes S/ 210.00)
   - `40 × 60 cm` (`size-40x60`): **S/ 210.00** (Antes S/ 230.00)
   - `50 × 70 cm` (`size-50x70`): **S/ 240.00** (Antes S/ 270.00)
   - `60 × 90 cm` (`size-60x90`): **S/ 275.00** (Antes S/ 295.00)
   - Desactivadas (`isAvailable: false`): `45×30`, `75×50`, `105×70`, `120×80`.
2. **Marcos Oficiales (`FRAME_OPTIONS`):**
   - **Foto Lienzo - Estilo 3D (`canvas-bastidor`):** + S/ 0.00 (Incluido).
   - **Marco Minimalista Negro / Natural / Blanco:** + S/ 45.00.
   - **Marco Madera Gold (`frame-wood-gold`):** + S/ 55.00.
3. **Regla de Remangado de Imprenta (`CANVAS_WRAP_BLEED_CM = 5`):**
   - Al exportar el Archivo Maestro HD para imprenta desde `/dashboard` (`exportPrintReadyImage` / `resolvePrintBleedSpec`), se agregan automáticamente **+5 cm en espejo (*Mirror Gallery Wrap*) en los 4 lados** (+10 cm ancho, +10 cm alto), sin líneas guía visibles, respetando orientación vertical u horizontal (`cm_dimensions`).
   - El **Recuerdo Digital HD** para el cliente post-entrega (`delivered`/`completed` + `paid_full`) se exporta con `bleedCm = 0`.
4. **Inscripción Opcional de Nombre (`pet_inscription`):**
   - Si `pet_inscription.enabled === true` y `pet_name` no está vacío, se renderiza en tipografía Brush (`Kaushan Script` / `Caveat`), esquina inferior derecha en diagonal `-6°/-7°` con contraste de 3 capas (halo difuso + trazo fino detrás del relleno + relleno principal) gestionado de forma centralizada en `src/lib/pet-inscription.ts` y `PetInscriptionColorPicker.tsx`.
   - Colores curados soportados en `pet_inscription.color`: `"white"` (por defecto, retrocompatible con órdenes históricas), `"gold"` (Dorado Apolena), `"green"` (Verde Apolena `#174B3D` con halo marfil) y `"dark"` (Negro / Grafito con halo claro). Se aplica de forma idéntica en vista previa, muestra, tarjeta compartible, Archivo Maestro HD 300 DPI y Recuerdo Digital HD.
   - **Regla de no-espejo en imprenta:** En `exportPrintReadyImage`, el nombre se dibuja **después** de generar los bordes en espejo de `+5 cm` y recortado al área frontal útil `(bleedPxX, bleedPxY, faceW, faceH)`, evitando que el texto aparezca reflejado al revés en los bordes laterales/inferior del bastidor.

---

## 4. Contrato Extensible de Personalización en `OrderItem`

Cada `order_items` almacena `product_id`, **`product_type`** (columna indexada inmutable: `"cuadros_personalizados"` | `"fotolienzo"` | futuros para reportes SQL y filtrado rápido sin leer JSONB), `generation_job_id` (opcional, `null` en productos sin IA), `pet_photo_url`, `generated_art_url` y `customizations` (JSONB inmutable):

```json
{
  "product_type": "cuadros_personalizados | fotolienzo",
  "orientation": "portrait | landscape | square",
  "theme_id": "inca-emperor | fotolienzo",
  "theme_name": "Emperador Inca | Fotolienzo Personalizado",
  "size_id": "size-40x60",
  "size_label": "40 × 60 cm (16 × 24\")",
  "cm_dimensions": "40 × 60 cm",
  "dpi": 300,
  "finish_mode": "full-bleed",
  "frame_id": "canvas-bastidor",
  "frame_name": "Foto Lienzo - Estilo 3D",
  "frame_price_pen": 0,
  "pet_inscription": {
    "enabled": true,
    "pet_name": "Max",
    "style": "brush-white-diagonal"
  }
}
```

- **Fórmula de Precio Unitario:** $\text{unit\_price} = \text{precio\_efectivo\_medida} + \sum \text{modificadores (marco, acabado, extras)}$.
- **Descuentos Promocionales No Destructivos por Medida (`customization_config.pricingDiscount`):**
  - Configurables independientemente para `cuadros-personalizados` y `fotolienzo` desde `/dashboard` (`AdminProductDiscountPanel.tsx`), validados con `react-hook-form` + `zod`.
  - **Regla inalterable:** NUNCA sobrescriben `pricePen` ni `compareAtPricePen` en base de datos; se calculan en tiempo real vía `src/lib/pricing-discounts.ts` (`resolveSizePricing` / `applyPricingDiscountToSizes`).
  - Soporta tipo `percentage` (1%–90%) o `fixed` (`S/`), alcance `all` (todas las medidas activas) o `selected` (`sizeIds[]`), etiqueta opcional, vigencia `endsAt` (hora Perú `UTC-5`) y bandera `allowCouponStacking` (por defecto `false`: no se acumula con cupones, pero aplica la regla de **Mejor Beneficio Automático** en `resolveBestDiscountOrder`, permitiendo que un cupón de mayor ahorro reemplace la promo sobre el precio base).
  - Cada orden guarda el snapshot inmutable (`catalog_discount_label`, `catalog_discount_pen`, `original_size_price_pen`, `allow_coupon_stacking`, y `replaced_catalog_discount_pen` / `replaced_catalog_discount_label` si un cupón mayor reemplazó la promo) dentro de `order_items.customizations`.
