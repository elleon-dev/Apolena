---
name: apolena-product-cuadros-duo
description: Especificación completa de inicio a fin del producto Cuadros Dúo (2 Mascotas) (/products/cuadros-duo): producto independiente editable en Dashboard, 8 estilos precargados para 2 mascotas, carga flexible (2 fotos separadas o 1 foto grupal), asignación espacial Izquierda/Derecha con intercambio y recorte, fusión dual vertical 2:3, personalización, checkout e imprenta 300 DPI +5 cm.
---

# 🎨 Producto: Cuadros Dúo — 2 Mascotas (`/products/cuadros-duo`)

Este documento define el contrato completo de negocio, UX, generación IA, administración y producción de **Cuadros Dúo (2 Mascotas)**.

---

## 1. Identidad del Producto y Catálogo Independiente

| Propiedad | Valor |
| --- | --- |
| **Nombre comercial** | `Cuadros Dúo (2 Mascotas)` |
| **Slug de URL** | `cuadros-duo` (`/products/cuadros-duo`) |
| **`product_type`** | `cuadros_duo` |
| **ID determinístico fallback** | `00000000-0000-4000-8000-000000000104` |
| **Archivo de configuración base** | `src/lib/duo-wall-art.ts` |
| **Auto-siembra en BD** | `getProducts()` crea el registro `products` de forma idempotente si no existe (`DEFAULT_DUO_WALL_ART_PRODUCT`). |
| **Administración en Dashboard** | Pestaña independiente **Cuadros Dúo (2 Mascotas)** en `/dashboard` (`catalogTab === "cuadros_duo"`): los admins pueden editar precios por medida, promociones, marcos, activar/desactivar estilos, subir nuevos personajes dúo y gestionar **Mejores Variantes del Personaje** (hasta 10 fotos con `#1 Principal`, Drag & Drop, preview completo, auto-guardado de la imagen de referencia y adjunto al final desde el botón **Mostrar en galería** de órdenes). |

---

## 2. Los 8 Estilos Dúo Precargados (`public/images/characters/duo/`)

Todos los personajes dúo tienen `id` con prefijo `duo-*`, `petSlots: 2` y etiquetas espaciales `slotLabels: { left, right }`:

1. `duo-dinastia-inca` — **Dinastía Inca Dúo** (`Culturas`)
2. `duo-coraje-andino` — **Coraje Andino Dúo** (`Culturas`)
3. `duo-policia-halcones` — **Policía Halcones Dúo** (`Profesiones`)
4. `duo-alianza` — **Hinchas Alianza Dúo** (`Deportes`)
5. `duo-u` — **Hinchas Crema Dúo** (`Deportes`)
6. `duo-starwars` — **Héroes Galácticos Dúo** (`Cine`)
7. `duo-magos-biblioteca` — **Magos de la Biblioteca Dúo** (`Fantasía`)
8. `duo-irish-gangster` — **Caballeros de Pub Dúo** (`Clásicos`)

Portada de servicio: `public/images/services/cuadros-duo.webp`.

---

## 3. Flujo de 3 Pasos (`/products/cuadros-duo`)

1. **Paso 1 — Elegir estilo Dúo:**
   - Grid de personajes dúo filtrable por categoría (cargado dinámicamente desde `/api/products` para reflejar cambios del Dashboard). Cada tarjeta muestra exclusivamente las **variantes del estilo en orden ascendente** (`resolveHomeCarouselVariantGallery`: `#1 Principal` como portada y `#2..#N` en hover/tap vía `CharacterHoverGalleryOverlay`), mientras el botón `Elegir este estilo` avanza en 1 clic al Paso 2.
   - Barra superior reutilizable `SavedCreationsBar` (`currentProduct="cuadros_duo"`) para retomar creaciones de cualquier producto sin volver a generarlas.
2. **Paso 2 — Subir fotos y asignar posición (Izquierda / Derecha) con `DuoPetUploadCard`:**
   - **Previsualización dividida del estilo elegido:** muestra el cuadro elegido dividido visualmente en `Posición 1 · Izquierda` (`slotLabels.left`) y `Posición 2 · Derecha` (`slotLabels.right`).
   - **Modo A — 2 fotos separadas:** cada mascota se sube en su tarjeta (Izquierda / Derecha) con botón de 1 clic `⇄ Intercambiar lados` y `Recortar` (`PetPhotoCropModal`) para enfocar rostro/cuerpo.
   - **Modo B — 1 foto con ambas mascotas:** el usuario sube una sola foto grupal y elige con 1 clic:
     - `Mantener orden (Izq → Izq · Der → Der)`, o
     - `⇄ Invertir lados (Izq ↔ Der)`.
     - También incluye la acción rápida `Separar y recortar por lado` (usa `PetPhotoCropModal`) si el cliente desea recortar cada mascota individualmente.
3. **Paso 3 — Personalizar y Ordenar:**
   - Reutiliza `CanvasStagePreview` (desktop) y `MobileFotolienzoAppShell` (`productType="cuadros_duo"` en mobile), además de `SizeSelectorGrid`, `FrameSelectorList`, `FramePreviewModal`, `PetInscriptionCard`, `OrderSummaryCard`, `LeadEmailGateModal`, `PostAddToCartModal`, `SocialShareModal`, `StudioFormatBar` y `ProposalVariationBar`.
   - Generación inicial en **Modo Ultra-Rápido** (`1 propuesta` en ~10–14 s) + botón bajo demanda **"Probar otra variación"** (`POST /api/jobs/[id]/variation`, alternando Gemini ↔ OpenAI hasta 3 variaciones sin perder la anterior). Hidrata foto de sesión (`studio-photo-cache.ts`).

---

## 4. Motor de Fusión IA y Bloqueo Espacial (`src/lib/ai-providers.ts`)

- **Orientación vertical fija (`2:3` / `1024x1536`):** A diferencia de la fusión multi-mascota genérica en `cuadros-personalizados` (que cambia a horizontal `3:2`), los personajes `isDuoCharacter(character)` mantienen siempre formato **vertical 2:3** para respetar la composición original de las referencias dúo.
- **Directiva espacial estricta (`buildDuoSpatialDirective`):**
  - En modo 2 fotos: `IMAGE 1` → sujeto izquierdo (`slotLabels.left`), `IMAGE 2` → sujeto derecho (`slotLabels.right`), prohibiendo cruzar o fusionar rasgos entre ambas mascotas.
  - En modo 1 foto grupal: instruye explícitamente conservar orden natural (`normal`) o intercambiar posiciones (`swapped`) respecto al lado izquierdo y derecho de la foto original.

---

## 5. Carrito, Checkout, Pedidos e Imprenta

- `src/lib/cart.ts`: título de carrito `Cuadro Dúo · <estilo>` y ruta de edición `/products/cuadros-duo`.
- `src/lib/payments/authoritative-quote.ts`: resuelve precios y promociones del producto `cuadros_duo` de forma autoritativa en servidor.
- `src/components/admin/orders/orderProductRegistry.ts`: registrado como `Cuadros Dúo (2 Mascotas)` en gestión de pedidos y hoja de imprenta 300 DPI +5 cm.
- Copy orientado al cliente: nunca mencionar `"IA"` ni `"inteligencia artificial"` en textos visibles.
