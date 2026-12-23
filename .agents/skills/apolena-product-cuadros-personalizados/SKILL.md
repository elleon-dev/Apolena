---
name: apolena-product-cuadros-personalizados
description: Especificación completa de inicio a fin del producto Estilos Personalizados / Cuadros Personalizados (/products/cuadros-personalizados): 3 pasos, validación visual IA de mascota, fusión dual OpenAI + Gemini, marca de agua en 3 capas, personalización, checkout, aislamiento en Storage e imprenta 300 DPI +5 cm.
---

# Especificación de Producto: Estilos Personalizados (`cuadros-personalizados`)

Este skill documenta el proceso completo de inicio a fin del producto **Estilos Personalizados (Cuadros Artísticos Personalizados para Mascotas)** en Apolena.

> [!IMPORTANT]
> **REGLA DE GUARDIA DE PRODUCTO:** Este flujo es independiente de otros productos (como `fotolienzo`). No mezclar lógica de generación IA, marcas de agua ni validaciones de personajes dentro de otros productos. Si un cambio afecta componentes compartidos en `src/components/canvas/`, consultar obligatoriamente `apolena-shared-components` y advertir el impacto cruzado antes de editar.

---

## 1. Identidad del Producto y Rutas

- **Slug en PostgreSQL (`products`):** `cuadros-personalizados` (ID por defecto `00000000-0000-4000-8000-000000000101`).
- **Ruta principal:** `/products/cuadros-personalizados` ([page.tsx](file:///Users/noel/Desktop/ELLEONDEV/projects/Apolena/src/app/products/cuadros-personalizados/page.tsx)).
- **Deep-linking desde Home (`#estilos`):** `/products/cuadros-personalizados?character=<slug>` preselecciona el personaje y avanza a carga de foto.
- **Regreso desde Checkout:** `/products/cuadros-personalizados?step=3` restaura el borrador de estudio desde `sessionStorage` (`apolena_studio_state`).
- **Mobile App Shell dedicado:** `src/components/MobileStep3AppShell.tsx` (selector táctil inferior para medidas, marcos, nombre y vista previa en sala).

---

## 2. Flujo Completo de Inicio a Fin (3 Pasos)

### Paso 1 — Selección de Estilo / Personaje
- Consume `character_templates` vía `/api/templates` y `/api/products`, ordenados en 3 niveles (`sortCharactersByPriority`: Pines manuales -> Likes DESC -> Recientes DESC).
- **Categorización Oficial (`character_templates.category` + `src/lib/character-categories.ts`):** Todos los personajes pertenecen a una categoría oficial (`Navidad`, `Culturas`, `Personajes`, `Realeza`, `Profesiones`, `Tendencias`) editable desde `/dashboard`, y el Paso 1 expone pestañas de filtro (`Todos`, `Tendencias`, `Navidad`, `Culturas`, `Personajes`, `Realeza`, `Profesiones`) con contadores en vivo (`Tendencias` incluye los marcados como `Tendencias` + top 8 por prioridad/likes).
- **Avance directo en 1 toque:** Al tocar cualquier tarjeta de personaje en Paso 1 se selecciona el estilo y avanza automáticamente al Paso 2 (manteniendo aislados con `stopPropagation` la vista ampliada `Maximize2` y las interacciones sociales `CharacterSocialActions`).
- Interacciones sociales (`CharacterSocialActions` + `useCharacterEngagement`): Likes sin login y Compartir nativo/portapapeles.
- Soporta selección de personaje del catálogo o carga de referencia de vestuario personalizada.

### Paso 2 — Carga de Fotografía(s) de Mascota y Validación Visual IA
- Permite 1 mascota (con hasta 2 fotos adicionales opcionales de la misma mascota en distintos ángulos, colapsadas por defecto tras un botón desplegable para mantener compacto el flujo móvil) o 2 mascotas (retrato dúo horizontal).
- El botón CTA principal (`Ver Vista Previa GRATIS`) se muestra antes de la guía visual de ejemplo para asegurar visibilidad inmediata tras cargar la foto en pantallas móviles.
- **Validación estricta obligatoria (`POST /api/validate-pet`):** envía miniatura ligera de `512 px` para verificar que exista una mascota real con rostro claro; rechaza personas, paisajes, objetos o dibujos y sincroniza la especie (`dog`, `cat`, `other`).
- **Cuota Anti-Abuso para Invitados (`POST /api/generate`):** Los usuarios sin sesión pueden generar libremente hasta **5 creaciones gratuitas cada 24 horas** (validado en servidor combinando cookie de ventana móvil `apolena_guest_gen_window` + conteo en `generation_jobs` por hash SHA-256 de IP en `settings.client_ip_hash`, omitido en la respuesta pública `GET /api/jobs/[id]`). Al alcanzar el tope (`429 GUEST_GENERATION_LIMIT_REACHED`), se muestra el modal invitando a iniciar sesión gratis para crear sin límites. Los usuarios autenticados no tienen este tope.

### Paso 3 — Generación Dual de Atelier, Protección y Personalización
1. **Generación Dual (`POST /api/generate` -> `src/lib/queue.ts` -> `src/lib/ai-providers.ts`):**
   - Ejecuta en paralelo Propuesta 1 (OpenAI) y Propuesta 2 (Google Gemini) mediante **Auto-Descubrimiento Dinámico de Modelos** (`src/lib/ai-model-registry.ts`, caché 6 h + invalidación y failover automático si un modelo es retirado) y gestión centralizada de credenciales cifradas AES-256-GCM en `api_integrations` (`src/lib/integrations-service.ts`, módulo `/dashboard` → **Integraciones & APIs** exclusivo `super_admin`, con auto-resolución de alertas al recuperarse un motor), evaluadas por `evaluatePortraitQuality` (`src/lib/ai-quality-judge.ts`) con detección anti-rechazo y 1 auto-reintento si puntúa `< 7/10`.
   - Enmascaramiento de proveedor técnico en UI ("Atelier Apolena").
2. **Protección Anti-Fuga en 3 Capas (`src/lib/server-watermark.ts` + `ProtectedArtworkCanvas.tsx`):**
   - Las variantes enviadas al navegador llevan marca de agua quemada con `sharp` (máx. `1080 px` JPEG 82%) y se pintan en `<canvas>` HTML5.
   - Los archivos maestros limpios quedan en bóveda privada del servidor (`resolveCleanMasterArtwork`).
3. **Personalización (consumiendo Componentes Genéricos de `src/components/canvas/`):**
   - **Visor WYSIWYG con Proporción Física Real + Encuadre Interactivo + Lightbox Protegido (idéntico a Fotolienzo):** Tanto en desktop (`page.tsx`) como en mobile (`MobileStep3AppShell.tsx`), el marco adopta el `aspect-ratio` físico exacto de la medida seleccionada (`widthCm / heightCm`, invertido automáticamente en retratos dúo horizontales) manteniendo la protección `<canvas>` de `ProtectedArtworkCanvas` (`cover` + `objectPosition`). Incluye botón **`Ampliar`** (Lightbox fullscreen portaled a `document.body`, `z-[120]`, con `<ProtectedArtworkCanvas>` y bloqueo anti-descarga). Cuando la proporción de la medida difiere de la obra (ej. `30 × 40 cm` o `50 × 70 cm` sobre obra `2:3`), permite arrastrar para encuadrar (`cropPosition`, default `{ x: 0.5, y: 0.22 }`, botón `Encuadrar` en mobile y arrastre directo en desktop con guías de tercios + `Centrar`) con paridad 100% en Vista en Sala, Zoom, Tarjeta Compartible y exportación `300 DPI + 5 cm`.
   - `SizeSelectorGrid`: medidas oficiales 300 DPI (`20×30` S/ 160, `30×40` S/ 190, `40×60` S/ 210, `50×70` S/ 240, `60×90` S/ 275).
   - `FrameSelectorList` + `FramePreviewModal`: Bastidor 3D (`+S/ 0`), Minimalista Negro/Natural/Blanco (`+S/ 45`), Madera Gold (`+S/ 55`).
   - Nombre de mascota opcional (`font-brush`, blanco/dorado/verde/oscuro en esquina inferior derecha con escalado proporcional `cqw`) configurable directamente en el paso de personalización (sin popup bloqueante al continuar).
   - `OrderSummaryCard` (desktop) y `MobileStep3AppShell` (mobile): tiempos de entrega, cupón (`CouponInputBox`), CTA principal **`Continuar`** (o `"Guardar cambios en el carrito"` al editar un ítem existente). Al presionar **Continuar**, agrega el cuadro al carrito sin abrir el drawer lateral y abre el modal de decisión rápida `PostAddToCartModal` (**Ir a pagar ahora** directo a `/checkout`, **Seguir agregando productos** o **Ver mi carrito**). Incluye acciones exclusivas (`extraActions`: tarjeta viral `SocialShareModal` y descarga de muestra con marca de agua `exportWatermarkedPreviewImage`).

---

## 3. Checkout, Orden, Aislamiento en Storage e Imprenta

1. **Borrador (`localStorage.apolena_checkout_draft`):**
   - `product_id`: UUID del producto `cuadros-personalizados`.
   - `generation_job_id`: UUID del job generado.
   - `customizations`: `theme_id`, `theme_name`, `size_id`, `size_label`, `cm_dimensions`, `dpi`, `finish_mode`, `frame_id`, `frame_name`, `frame_price_pen`, `pet_count`, `selected_variant_id`, `pet_inscription`.
2. **Analítica:**
   - `trackPortraitGenerated` -> GA4 `portrait_generated` + Meta Híbrido `CustomizeProduct`.
   - `trackBeginCheckout` -> GA4 `begin_checkout` + Meta Híbrido `InitiateCheckout`.
3. **Creación de Orden (`POST /api/orders` -> `createOrderWithSplitPayment`):**
   - Resuelve `master_art_url` limpio desde la bóveda del servidor (`resolveCleanMasterArtwork`).
   - Aísla activos en `apolena-media/orders/<orderId>/{pet,artwork,master,proof}` (Master hasta `2048 px` calidad 88%).
   - Oculta `master_art_url` al comprador hasta estado `delivered`/`completed` + `paid_full` (desbloqueo de Recuerdo Digital HD).
   - Redirige a `/checkout/success?order=<order_code>` disparando `Purchase` deduplicado (solo si `total_amount > 0`).
4. **Imprenta y Proveedor (`/dashboard` + `SendToSupplierModal` + `src/lib/print-export.ts`):**
   - Exporta Archivo Maestro HD con **+5 cm de remangado espejo** en los 4 lados (`CANVAS_WRAP_BLEED_CM = 5`) e inscripción `pet_inscription` si fue activada.
