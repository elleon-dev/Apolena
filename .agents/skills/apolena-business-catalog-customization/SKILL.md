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

## 1. Modelo de Catálogo Normalizado Multi-Familia (`products`, `product_images`, `catalog_sizes`, `catalog_frames`, `catalog_finishes`, `portrait_categories`, `portrait_collections`, `product_option_groups`, `product_option_values`, `product_option_assignments`, `character_templates`)

- **Principio de Aislamiento por Familia (`src/lib/product-registry.ts`):**
  - Cada producto pertenece a una familia (`products.category`): `wall_art` (Cuadros), `drinkware` (Tazas/Termos), `home_decor` (Almohadas/Hogar), `apparel` (Polos/Ropa), `accessories` (Tote Bags/Fundas), `digital` (Arte Digital HD).
  - **Solo los productos de la familia `wall_art` (`variant_schema = "wall_art_canvas"`)** comparten las 3 tablas maestras 300 DPI (`catalog_sizes`, `catalog_frames`, `catalog_finishes`) y los componentes `src/components/canvas/*`.
  - **Las demás familias (`variant_schema = "option_groups"` o `"fixed"`)** JAMÁS heredan medidas 300 DPI ni marcos de cuadros: usan sus propios grupos de variantes aislados en `product_option_groups` + `product_option_values` + `product_option_assignments` (administrables vía `/api/admin/option-groups`, `/api/admin/products` y `AdminOptionGroupsPanel.tsx`) y sus propios componentes UI dedicados.
  - Los diseños (`character_templates`) están desacoplados del producto físico mediante `compatible_categories String[]` (por defecto `["wall_art"]`), permitiendo reutilizar un mismo retrato artístico sobre futuros productos (estilo Frame & Tail).
- **Tablas Maestras Normalizadas en PostgreSQL:**
  - **`CatalogSize` (`@@map("catalog_sizes")`):** tabla maestra 300 DPI exclusiva de `wall_art` (`id`, `tier`, `label`, `cm_dimensions`, `inch_dimensions`, `width_px`, `height_px`, `dpi`, `recommended_use`, `price_pen`, `compare_at_price_pen`, `is_available`, `position`).
  - **`CatalogFrame` (`@@map("catalog_frames")`):** tabla maestra de marcos/bastidores exclusiva de `wall_art`.
  - **`CatalogFinish` (`@@map("catalog_finishes")`):** tabla maestra de acabados exclusiva de `wall_art`.
  - **`PortraitCategory` (`@@map("portrait_categories")`):** tabla relacional jerárquica de **Categorías Principales y Subcategorías** (`parent_id` nullable indexado: `null` = categoría circular principal como *Perros, Gatos, Múltiples mascotas, Hombre y mascota, Mujer y mascota, Pareja y mascota*; `parent_id = "<id>"` = subcategorías contextuales como *Mascotas mixtas, Varios perros, Varios gatos, Hombre y perro, Mujer y gato, etc.*) con `id`, `parent_id`, `name`, `description`, `image_url`, `image_position`, `show_on_home`, `position`, `is_active`. Administrable en `/dashboard` → **Cuadros → Retratos Artísticos → Categorías** (`AdminPortraitCategoriesSection.tsx` + `GET/POST/PATCH/DELETE /api/admin/portrait-categories`), alimentando la barra circular **"Elegir por categoría"** de la Home y los filtros de 2 niveles (`?audience=` + `?subcategory=`) en `/products`.
  - **`PortraitCollection` (`@@map("portrait_collections")`):** tabla relacional limpia de **Colecciones Temáticas** (*Realeza, Culturas, Profesiones, Personajes, Baño, Tradición, Navidad, etc.*) con `id`, `name`, `description`, `cover_image_url`, `show_on_home`, `position`, `is_active`, vinculada desde `character_templates.collection_id` (indexada) y administrable en `/dashboard` → **Colecciones** (`AdminCategoriesSection.tsx` + `GET/PATCH /api/admin/categories`). *(La tabla legacy `catalog_categories` fue retirada tras completar la migración a producción).*
  - **`ProductOptionGroup` / `ProductOptionValue` / `ProductOptionAssignment`:** tablas normalizadas de variantes independientes para familias no-cuadro (`drinkware`, `home_decor`, `apparel`, `accessories`) con `selection_type`, `ui_style`, `price_modifier_pen`, `color_hex`, `sku_code`, `metadata` y `price_overrides` por producto.
  - Migración idempotente disponible en `prisma/migrate-normalized-catalog.mjs`.
- **`Product` (`@@map("products")`):**
  - Campos: `id` (UUID), `title`, `slug` (`@unique`), `description`, `category` (familia), `product_type`, **`variant_schema`** (`"wall_art_canvas" | "option_groups" | "fixed"`), **`creation_mode`** (`"ai_templates" | "ai_direct" | "photo_direct" | "artwork_reuse"`), **`fulfillment_type`** (`"physical_wall_art" | "physical_merch" | "digital_only"` — envío automático `S/ 0` si toda la orden es `digital_only`), `base_price` (`Decimal(10, 2)` en PEN), `status`, `stock`, `specifications`, **`customization_config` (JSONB liviano sin redundancia)**.
  - **Regla de Cero Duplicación en `products.customization_config`:** en PostgreSQL solo se persisten metadatos específicos del producto: `priceDeltaPen` (`0` en `cuadros-personalizados` y `retrato-a-lapiz`, `+30` en `cuadros-duo`, `-30` en `fotolienzo`), `sizePriceOverrides` (solo para `wall_art_canvas`) y `pricingDiscount` (promoción no destructiva por formato). Al leer (`getProducts()`), `db-service.ts` hidrata `sizes`/`frames`/`finishes` **únicamente** para productos `wall_art_canvas` y `option_groups` para productos `option_groups`.
  - El cotizador autoritativo (`src/lib/payments/authoritative-quote.ts`), el carrito (`src/lib/cart.ts` con `selected_options`) y el registro de órdenes (`orderProductRegistry.ts` con `GenericMerchOrderCardContent` / `GenericMerchOrderSpecCard`) resuelven dinámicamente tanto `wall_art_canvas` como cualquier producto futuro `option_groups`/`fixed`.
  - Productos oficiales activos en pared (sembrados idempotente en `src/lib/db-service.ts` -> `getProducts()` y `ensureValidProductIdInDatabase()`):
    - `cuadros-personalizados` (`/products/cuadros-personalizados`) -> ver `apolena-product-cuadros-personalizados`.
    - `cuadros-duo` (`/products/cuadros-duo`) -> ver `apolena-product-cuadros-duo`.
    - `retrato-a-lapiz` (`/products/retrato-a-lapiz`) -> ver `apolena-product-retrato-lapiz`.
    - `fotolienzo` (`/products/fotolienzo`) -> ver `apolena-product-fotolienzo`.
  - Gestión dinámica en `/dashboard` bajo la sección lateral **Catálogo de Productos**:
    - **Cuadros**: agrupa exclusivamente la familia `wall_art` simplificada en **2 pestañas superiores limpias**: **`Retratos Artísticos`** (`Diseños`, `Medidas 300 DPI`, `Marcos`, `Acabados`, `Insights`; filtros 100% dinámicos por **`Categoría:`** + **`Subcategoría:`** desde `portrait_categories` y acceso rápido `Ver` → `/producto/[slug]` por diseño) y **`Fotolienzo`** (sin plantillas IA, con ajuste `-S/ 30`, medidas 300 DPI, marcos y acabados; enlace directo `/productos/fotolienzo`).
    - **Categorías** (módulo global independiente `activeTab="categories"`): administra `portrait_categories` (categorías principales + subcategorías vía `parent_id`) reutilizables en todos los productos actuales y futuros.
    - **Colecciones** (módulo global independiente `activeTab="collections"`): administra `portrait_collections` (colecciones temáticas, portadas y visibilidad en Home) reutilizables en todos los productos actuales y futuros.
    - **Revalidación Centralizada (`src/lib/revalidate-storefront.ts`):** todas las mutaciones admin (`/api/admin/settings`, `/api/admin/portrait-categories`, `/api/admin/categories`, `/api/admin/campaigns`, `/api/admin/characters/reorder`) invocan `revalidateStorefrontCatalog(characterSlug?)` para refrescar instantáneamente `/`, `/productos`, `/productos/[...slug]`, `/producto/[slug]`, `/productos/fotolienzo` y rutas legacy.
    - Cualquier futura familia distinta a cuadros (`drinkware`, `home_decor`, `apparel`, `accessories`, `digital`) se enlista automáticamente como ítem independiente (`family:<category>`) con su propio gestor aislado (`AdminOptionGroupsPanel.tsx`).
- **`CharacterTemplate` (`@@map("character_templates")`):**
  - **Tabla única unificada** para todos los diseños/estilos IA de la plataforma — estilos universales/1 mascota, estilos de varias mascotas (`duo-*`), dueño/pareja + mascota y `retrato-a-lapiz` (materializados idempotentemente una sola vez vía `ensureCoreCharacterTemplatesSeeded()` y bandera `CORE_TEMPLATES_SEEDED_V2` en `platform_settings` para que el conteo del sidebar y el catálogo coincidan 100% sin resucitar diseños eliminados). Todas las operaciones CRUD en `/dashboard` (`characterUpsert`, `characterToggle`, `characterDelete` vía `PUT /api/admin/settings`) y el reordenamiento unificado Drag & Drop (`POST /api/admin/characters/reorder`, preservando `catalogPosition` global) operan atómicamente sobre `character_templates`. Prohibido duplicar arreglos `characters` dentro de `products.customization_config`.
  - Columnas base: `slug`, `name`, `character_title`, `category` indexada y **100% dinámica** (con semillas iniciales `Navidad` | `Culturas` | `Personajes` | `Realeza` | `Profesiones` | `Tendencias` y extensible desde `/dashboard` → **Catálogo y Diseños → Categorías** vía `AdminCategoriesSection.tsx` en `customization_config.categories` con soporte de alta, renombrado con actualización en cascada, reordenamiento y eliminación con reasignación segura), `universe`, `description`, `character_image_url` (**guía visual exclusiva para el motor IA** en generación de retratos), `fusion_sample_url`, `lifestyle_preview_url` (almacena retrocompatibilmente las **"Mejores Variantes del Personaje"**, **mínimo 1 imagen obligatoria y hasta 10 imágenes** en formato cuadrado **1:1 `1120 × 1120 px`** recortables al subir o sobre cada tarjeta mediante `PetPhotoCropModal` con `fixedAspect="square"`, externalizadas hasta `1280 px` en `apolena-media/characters/` vía `src/lib/character-variants.ts` — URL única o arreglo JSON en orden ascendente — expuestas como `variantPreviewUrls`, reordenables por **Drag & Drop** o controles táctiles en `/dashboard` donde la posición **`#1` es la imagen Principal** y el botón de eliminar se bloquea cuando solo queda 1 variante además del respaldo `ensureAtLeastOneVariant` en `db-service.ts` y `character-showcase.ts`. Al subir o cambiar la imagen guía del personaje se guarda automáticamente también en variantes sin duplicar archivos en Storage (`syncDefaultCharacterImageIntoVariants`), y la sección 1 incluye el botón `+ Agregar a variantes` por si se desea reincorporarla. En **todas las vistas públicas donde se muestran personajes** — Home (`StyleSelectionSection.tsx`), `/products`, `/products/cuadros-personalizados`, `/products/cuadros-duo` (grillas editoriales de 4 columnas `aspect-square` 1:1), `DuoPetUploadCard` y el buscador/mega-menú del Header (`header-catalog.ts`) — se consumen **siempre las variantes en orden ascendente** vía `resolveHomeCarouselVariantGallery` / `getCharacterPrimaryVariantUrl`: `#1 Principal` como portada y `#2..#N` en hover/tap), `prompt`, `negative_prompt`, `is_available`, `position`.
  - **Columnas Nativas del Modelo Universal de Diseños (`src/lib/studio-templates.ts` y `src/lib/ai-engine/manifest-schema.ts`):** persistidas directamente en `character_templates` (sin sidecars en `platform_settings`): `subject_mode` (`adaptive` | `single_pet` | `duo_pets` | `multi_pets` | `owner_pet` | `couple_pet`, indexado — **`adaptive`** permite que 1 solo diseño se adapte automáticamente a 1 mascota, 2, 3+, dueño + mascota o pareja + mascota según los sujetos detectados en la foto subida por el cliente vía `/api/validate-pet` + `Subject Intelligence`), `art_mode` (`scene_fusion` | `editorial_portrait` | `pencil_graphite` | `watercolor` | `oil_classic` | `pop_art` | `name_drop`, indexado), `audience_tags` (`String[]`, filtrable en `/products?audience=...`), `price_tier` (`standard` | `duo` | `owner_pet`), `supports_pet_name` (`Boolean`), `supports_dedication` (`Boolean`), `slot_labels` (`Json?`), `style_blueprint` (`Text?` pre-calculado en inglés para acelerar generación), `template_manifest` (`Json?` — manifiesto declarativo `TemplateManifestV2` con `complexity_tier`, `layout`, `camera`, `style`, `subject_slots`, `text_overlay` y `preservation_rules`, auto-hidratado en alta/renovación de diseño y fallback 0 ms desde `style_blueprint`), `manifest_version` (`Int @default(0)` indexado, v2 activo en los 674 diseños de galería), `is_featured` (`Boolean`), `is_new` (`Boolean`).
  - **Ordenamiento en 3 Niveles (`sortCharactersByPriority`):** 1) Pines manuales Drag & Drop (`CHARACTER_ORDER_CONFIG.pinnedSlugs` vía `POST /api/admin/characters/reorder`), 2) Likes DESC (`CHARACTER_ENGAGEMENT` vía `/api/characters/engagement`), 3) Fecha de creación DESC (`created_at DESC`).
  - **Galería Curada de Resultados Reales en Hover (`CHARACTER_SHOWCASE_GALLERY`):** administrable con 1 clic desde la ficha de cada orden en `/dashboard` (`OrderMultiItemPanel` / `CuadroOrderSpecCard` → `GET/POST /api/admin/characters/showcase` + `src/lib/character-showcase.ts`, máx. 5 retratos web seguros por personaje, jamás `/masters/` ni base64). Al destacar o retirar un retrato real desde una orden (`toggleCharacterShowcaseItem`), se sincroniza automáticamente en la tabla única `character_templates.lifestyle_preview_url` (tanto estilos universales como `cuadros-duo`, hasta 10 variantes) adjuntándose **siempre como última variante** (`appendVariantImageToEnd`) sin alterar la `#1 Principal`, actualizando el estado local de `/dashboard` al instante para poder previsualizarla y reordenarla por Drag & Drop, además de alimentar `CommunityGallerySection` y `/products/cuadros-personalizados`.
  - Asistente de alta rápida en `/api/admin/analyze-character` (auto-detecta sujeto, técnica, etiquetas, slots, `styleBlueprint` y `templateManifest` v2 con Gemini Flash `thinkingBudget: 0`), **Renovación Sutil de Diseños** (`POST /api/admin/characters/regenerate-image` + `AdminRegenerateDesignImageModal.tsx`, usando el mismo **Model Router v2 con Gemini Nano Banana 3 2K** → failover OpenAI y re-extracción en background del `TemplateManifestV2` al aplicar) + **Laboratorio de Pruebas 1-Clic** (`POST /api/admin/test-design` + `AdminDesignTestModal.tsx`) en `/dashboard` con telemetría en vivo (Nivel 1/2/3, modelo ejecutado, costo estimado USD, failover, `Random Pet Engine` y barras de 4 ejes) para validar fidelidad y tiempo real antes de publicar.
  - **Selección Automática Inteligente desde el Hero de la Home (`characterId: "auto"`):** cuando el cliente sube 1–4 fotos directamente en el Hero de `/` (`BannerCarousel.tsx`) sin haber elegido diseño previo, `POST /api/generate` invoca `resolveAutoDesignForPhotos` (`src/lib/auto-design-selector.ts`) — clasificación visual rápida con Gemini Flash (`5.5 s` timeout, no bloqueante con fallback al diseño por defecto) para detectar cantidad/especie de mascotas y composición humana (`dogs`, `cats`, `multi_pets`, `man_pet`, `woman_pet`, `couple_pet`, `other_pets`), puntuar los diseños activos de `character_templates` por compatibilidad de `audience_tags` + `subject_mode` + `is_featured` + rotación respecto a `excludeTemplateIds` recientes de sesión, persistiendo la trazabilidad en `generation_jobs.settings.auto_selected_design`.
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
- **Campañas Promocionales Unificadas No Destructivas (`PromotionalCampaign` -> `@@map("promotional_campaigns")`):**
  - Centralizadas en tabla relacional `promotional_campaigns` (cero duplicación en `products.customization_config`) y gestionadas en `/dashboard` → **Cupones y Descuentos Promocionales** (`AdminPromotionalDiscountsPanel.tsx` + `/api/admin/campaigns`, validado con `react-hook-form` + `zod`).
  - **1 sola campaña** puede aplicar a `all_store` (Toda la tienda), `family` (ej. `["wall_art"]` cubriendo automáticamente los 4 formatos de Cuadros y cualquier cuadro futuro, o futuras familias como `drinkware`, `home_decor`, `apparel`, `digital`), o `products` (productos puntuales, con filtro opcional `size_scope`/`size_ids` para medidas 300 DPI).
  - Precedencia determinística (`src/lib/promotional-campaigns.ts`): `products` > `family` > `all_store`, luego `priority DESC`, luego `value DESC`. Al hidratar `getProducts()`, se resuelve la campaña vigente e inyecta el contrato `pricingDiscount` para storefront, SEO y `authoritative-quote.ts`. En **Cuadros → Medidas 300 DPI** se muestra solo un banner informativo de acceso rápido.
  - **Regla inalterable:** NUNCA sobrescriben `pricePen` ni `compareAtPricePen` en base de datos; se calculan en tiempo real vía `src/lib/pricing-discounts.ts` (`resolveSizePricing` / `applyPricingDiscountToSizes`).
  - Soporta tipo `percentage` (1%–90%) o `fixed` (`S/`), alcance `all` (todas las medidas activas) o `selected` (`sizeIds[]`), etiqueta opcional, vigencia `endsAt` (hora Perú `UTC-5`) y bandera `allowCouponStacking` (por defecto `false`: no se acumula con cupones, pero aplica la regla de **Mejor Beneficio Automático** en `resolveBestDiscountOrder`, permitiendo que un cupón de mayor ahorro reemplace la promo sobre el precio base).
  - Cada orden guarda el snapshot inmutable (`catalog_discount_label`, `catalog_discount_pen`, `original_size_price_pen`, `allow_coupon_stacking`, y `replaced_catalog_discount_pen` / `replaced_catalog_discount_label` si un cupón mayor reemplazó la promo) dentro de `order_items.customizations`.
