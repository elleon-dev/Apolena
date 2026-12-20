---
name: apolena-product-fotolienzo
description: Especificación completa de inicio a fin del producto Fotolienzo Personalizado (/products/fotolienzo): 2 pasos sin fusión IA, validación de calidad de imprenta, subida HD 4096 px en Supabase Storage, adaptación automática de orientación, personalización con componentes genéricos, checkout e imprenta 300 DPI +4 cm.
---

# Especificación de Producto: Fotolienzo Personalizado (`fotolienzo`)

Este skill documenta el proceso completo de inicio a fin del producto **Fotolienzo Personalizado** en Apolena (impresión directa de la fotografía original del cliente sobre lienzo canvas 300 DPI).

> [!IMPORTANT]
> **REGLA DE GUARDIA DE PRODUCTO:** Este flujo es 100% independiente de `cuadros-personalizados`. **NO** ejecutar generación IA, **NO** aplicar marca de agua comercial a la foto del cliente y **NO** bloquear fotos que incluyan personas o familia junto a la mascota. Si un cambio afecta componentes compartidos en `src/components/canvas/`, consultar obligatoriamente `apolena-shared-components` y advertir el impacto cruzado antes de editar.

---

## 1. Identidad del Producto y Rutas

- **Slug en PostgreSQL (`products`):** `fotolienzo` (ID por defecto `00000000-0000-4000-8000-000000000102`, sembrado automáticamente de forma idempotente en `getProducts()` y `ensureValidProductIdInDatabase()`).
- **Ruta principal:** `/products/fotolienzo` ([page.tsx](file:///Users/noel/Desktop/ELLEONDEV/projects/Apolena/src/app/products/fotolienzo/page.tsx) + [layout.tsx](file:///Users/noel/Desktop/ELLEONDEV/projects/Apolena/src/app/products/fotolienzo/layout.tsx)).
- **Regreso desde Checkout:** `/products/fotolienzo?step=2` restaura la fotografía (URLs de Storage, cero Base64) y selecciones desde `sessionStorage` (`apolena_fotolienzo_state`).
- **Precios, Medidas, Marcos y Acabados Independientes (`/dashboard` -> pestaña `Fotolienzo`):** Inicialmente hereda los valores base de `PRINT_PRESETS` y `FRAME_OPTIONS`, pero cuenta con su propia pestaña independiente **Fotolienzo** en `/dashboard` (`PUT /api/admin/settings` con `productId` de `fotolienzo`) para administrar sus propios precios, **Medidas 300 DPI**, **Marcos** y **Acabados** en PostgreSQL sin afectar `cuadros-personalizados`.

---

## 2. Flujo Completo de Inicio a Fin (2 Pasos)

### Paso 1 — Carga y Validación de Calidad para Imprenta (Sin IA)
- **Formatos permitidos:** `JPG`, `PNG`, `WEBP` hasta `50 MB`.
- **Validación estrictamente técnica (NO llama a `/api/validate-pet`):**
  - Verifica dimensiones reales en cliente y servidor: mínimo `lado menor >= 600 px` y `lado mayor >= 800 px`. Si es inferior, muestra alerta inline clara sin usar diálogos nativos.
  - Si el archivo excede `3.8 MB` o `4800 px`, el cliente lo prepara en `<canvas>` hasta `4800 px` (JPEG 0.92 con ajuste adaptativo si supera `3.8 MB`, hasta `4096 px` JPEG 0.86) para aceptar originales de hasta `50 MB` sin exceder el límite serverless ni perder nitidez.
- **Endpoint dedicado (`POST /api/fotolienzo/upload` — [route.ts](file:///Users/noel/Desktop/ELLEONDEV/projects/Apolena/src/app/api/fotolienzo/upload/route.ts)):**
  - Aplica rotación EXIF automática (`sharp(rawBuffer).rotate()`) y aplanado sobre fondo blanco (`flatten({ background: "#FFFFFF" })`) para PNGs con transparencia.
  - Genera y sube a **Supabase Storage** (`apolena-media/fotolienzo/`):
    1. Archivo Maestro HD: hasta **`4800 px`**, JPEG calidad **`94%`**, `chromaSubsampling: "4:4:4"` (`<uuid>-hd.jpg`).
    2. Vista Previa Web: hasta **`1200 px`**, JPEG calidad `84%` (`<uuid>-preview.jpg`).
  - Detecta orientación automáticamente (`ratio > 1.08` -> `landscape`, `ratio < 0.92` -> `portrait`, sino `square`) y retorna `{ hdUrl, previewUrl, width, height, orientation }`.
- Muestra tarjeta de verificación con resolución en píxeles, orientación detectada y botón **Continuar**.

### Paso 2 — Personalización del Fotolienzo y Detalles de la Orden
Consume exclusivamente componentes genéricos compartidos de `src/components/canvas/` y `src/lib/canvas-visuals.ts`:
- **`CanvasStagePreview` y `MobileFotolienzoAppShell` (WYSIWYG con proporción física exacta + encuadre interactivo):**
  - El marco se renderiza con el `aspect-ratio` físico exacto de la medida seleccionada (`widthCm / heightCm`, invertido automáticamente si es horizontal) y `object-cover`, reflejando el recorte real de impresión en Vista Cuadro, Vista en Sala y Zoom Lightbox.
  - Si la fotografía excede la proporción de la medida (`computeCropOverflowInfo`), permite ajustar el encuadre (`cropPosition: { x, y }` normalizado `[0..1]`): arrastre directo en desktop con guías de tercios + botón `Centrar`, y botón `Encuadrar` en mobile (bloquea `touch-none` solo al encuadrar para no interferir con el scroll) + indicador de proporción real (`Proporción real · W × H cm`).
  - Renderiza bastidor 3D o marco seleccionado (`getVisualFramePresentation`) **sin marca de agua**, con zoom lightbox y botón `"Cambiar foto"`.
- **Nombre Opcional en el Cuadro:**
  - Toggle opcional (**desactivado por defecto**, sin costo, máx. 24 caracteres).
  - Si se activa, se previsualiza en tiempo real en la esquina inferior derecha (`font-brush`, blanco diagonal `-6°`) y viaja en `customizations.pet_inscription`. No bloquea el avance a checkout si se deja desactivado.
- **`SizeSelectorGrid`:**
  - Muestra medidas orientadas automáticamente vía `formatOrientedDimensions` (ej. `40 × 30 cm` si la foto es horizontal), precios y badge `Más elegido` sin textos redundantes de semáforo DPI en las tarjetas.
- **`FrameSelectorList` + `FramePreviewModal`:**
  - Selección de Bastidor 3D o Marcos con galería ampliada.
- **`OrderSummaryCard` ("Detalles de la orden"), `MobileFotolienzoAppShell` y Tarjeta Compartible (`SocialShareModal`):**
  - Tiempos de entrega Lima/Provincia, precio del fotolienzo, ahorro, `CouponInputBox` y CTA principal **Continuar** / **Agregar al carrito** (o `"Guardar cambios en el carrito"` al editar un ítem existente). Al continuar, agrega el fotolienzo al carrito sin abrir el drawer lateral y abre `PostAddToCartModal` para decidir en 1 clic entre **Ir a pagar ahora** (`/checkout`), **Seguir agregando productos** o **Ver mi carrito**.
  - Incluye tarjeta **¿Quieres mostrarlo antes?** (`Compartir` en desktop y botón `Compartir` en la barra superior mobile) conectada a `SocialShareModal` (`productType="fotolienzo"`), que genera una tarjeta editorial respetando marco, nombre, medida real (`canvasAspectRatio`) y encuadre exacto (`cropPosition`), con enlace compartible `/share/[id]` apuntando a `/products/fotolienzo`.

---

## 3. Checkout, Orden, Aislamiento HD e Imprenta

1. **Borrador (`localStorage.apolena_checkout_draft`):**
   - `product_id`: UUID del producto `fotolienzo` (nunca guarda Base64; solo URLs de Supabase Storage).
   - `generation_job_id`: `null`.
   - `pet_photo_url`: `hdUrl`, `generated_art_url`: `previewUrl`.
   - `customizations`: `product_type: "fotolienzo"`, `orientation`, `source_dimensions: { width, height }`, `crop_position: { x, y }`, `theme_id: "fotolienzo"`, `theme_name: "Fotolienzo Personalizado"`, `size_id`, `size_label`, `cm_dimensions` (ya orientada), `dpi: 300`, `frame_id`, `frame_name`, `frame_price_pen`, `master_art_url: hdUrl`, `pet_inscription`.
2. **Acceso Sin Registro y Analítica:**
   - Dispara `trackBeginCheckout` (GA4 `begin_checkout` + Meta Híbrido `InitiateCheckout`).
   - Tanto invitados como usuarios autenticados pasan directamente al carrito y a `/checkout` sin bloqueo obligatorio de inicio de sesión.
3. **Creación de Orden (`POST /api/orders` -> `createOrderWithSplitPayment`):**
   - Detecta `product_type === "fotolienzo"` y toma `hdUrl` directamente como `master_art_url` (sin buscar en bóveda IA).
   - Aísla los archivos en `apolena-media/orders/<orderId>/master.jpg` preservando hasta **`4096 px` calidad `94%`** (copia bit-a-bit en Supabase Storage).
   - En `/checkout`, el botón de regreso apunta a `/products/fotolienzo?step=2` y el resumen muestra `"Fotolienzo Personalizado"`.
   - Redirige a `/checkout/success?order=<order_code>` disparando `Purchase` deduplicado (solo si `total_amount > 0`, `content_category: "fotolienzo"`).
4. **Imprenta y Proveedor (`/dashboard` + `SendToSupplierModal` + `src/lib/print-export.ts`):**
   - `resolvePrintBleedSpec` y `exportPrintReadyImage` leen `cm_dimensions` (vertical u horizontal) y `customizations.crop_position` (paridad matemática exacta con CSS `object-position`) para exportar el archivo HD a 300 DPI con **+4 cm de remangado espejo** en los 4 lados e inscripción `pet_inscription` si el cliente la activó.
