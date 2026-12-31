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
- **Página de detalle de producto v2 (estilo Frame & Tail):** `/producto/[slug]` (con alias `/product/[slug]`, [page.tsx](file:///Users/noel/Desktop/ELLEONDEV/projects/Apolena/src/app/producto/[slug]/page.tsx) + [ProductDetailClient.tsx](file:///Users/noel/Desktop/ELLEONDEV/projects/Apolena/src/components/studio/ProductDetailClient.tsx)). Muestra hero 2 columnas con bandeja multi-foto (`MultiPhotoDropTray` `emptyVariant="dropzone"` hasta 4 imágenes), *La historia*, *Funciona con*, *Mira lo que hicieron otros*, *Lo que dicen los dueños de mascotas*, *Cómo funciona*, *Te tenemos cubierto*, *Preguntas rápidas* y *También te puede gustar*. Al pulsar **Crea tu obra maestra**, dispara `PortraitPaintingLoaderModal` y redirige a `/preview/[jobId]`.
- **Rutas limpias por paso del creador v2 (`creator-page-loader.ts` + `UnifiedPortraitCreatorClient.tsx`):**
  - Paso 1 (`① Crear`): **`/preview/[jobId]`** (alias `/vista-previa/[jobId]`, más `/crear/[slug]` retrocompatible). Muestra resultado protegido con botones flotantes **Reintentar** (`POST /api/jobs/[id]/variation`) y **Editar** (`EditMasterpieceModal`: estilos + `customPrompt` + fotos), tira **Tus versiones** + modal **Ver todos** y sección **Todo comienza con tu foto.** (`PhotoTipsBand`).
  - Paso 2 (`② Personalizar`): **`/personalizar/[jobId]`** (alias `/customize/[jobId]`). Renderiza `CustomizeStepView` (*Vista Cuadro* / *Vista en Sala*, marcos reales, medidas con `cm`/`pulg`, *Descarga digital HD Gratis*, *Nombre en el lienzo* y CTA único hacia `/checkout`).
  - Paso 3 (`③ Pedido`): **`/checkout`** (carrito limpio + entrega GPS + Culqi).
- **Ruta clásica mantenida por compatibilidad:** `/products/cuadros-personalizados` ([page.tsx](file:///Users/noel/Desktop/ELLEONDEV/projects/Apolena/src/app/products/cuadros-personalizados/page.tsx)).
- **Deep-linking desde Home (`#estilos`) y `/products`:** `/products/cuadros-personalizados?character=<slug>&step=2` preselecciona el personaje y avanza a carga de foto; si el cliente ya cargó su foto en sesión (`studio-photo-cache`), añadir `&autoGenerate=1` dispara validación (si aún no está validada) y revelación inmediata en 1 clic sin detenerse en Paso 2.
- **Regreso desde Checkout:** `/products/cuadros-personalizados?step=3` restaura el borrador de estudio desde `sessionStorage` (`apolena_studio_state`).
- **Regla Universal Adaptativa (`FUNCIONA CON` referencial):** Las etiquetas `FUNCIONA CON` (`audienceTags`) son únicamente una guía referencial para el comprador; el motor IA ([ai-providers.ts](file:///Users/noel/Desktop/ELLEONDEV/projects/Apolena/src/lib/ai-providers.ts) y [pencil-portrait.ts](file:///Users/noel/Desktop/ELLEONDEV/projects/Apolena/src/lib/pencil-portrait.ts)) siempre adapta automáticamente la composición para incluir todos los sujetos reales presentes en las 1–4 fotos subidas (1 mascota, varias mascotas o personas + mascotas), sin bloquear ni omitir sujetos.

---

## 2. Flujo Completo de Inicio a Fin (3 Pasos)

### Paso 1 — Selección de Estilo / Personaje
- Consume `character_templates` vía `/api/templates` y `/api/products`, ordenados en 3 niveles (`sortCharactersByPriority`: Pines manuales -> Likes DESC -> Recientes DESC).
- **Categorización Oficial (`character_templates.category` + `src/lib/character-categories.ts`):** Todos los personajes pertenecen a una categoría oficial (`Navidad`, `Culturas`, `Personajes`, `Realeza`, `Profesiones`, `Tendencias`) editable desde `/dashboard`, y el Paso 1 expone pestañas de filtro (`Todos`, `Tendencias`, `Navidad`, `Culturas`, `Personajes`, `Realeza`, `Profesiones`) con contadores en vivo (`Tendencias` incluye los marcados como `Tendencias` + top 8 por prioridad/likes).
- **Tarjetas Enmarcadas de Galería (`GalleryFrameThumbnail`) y Barra Upload-First (`SessionPhotoQuickBar`):** el Paso 1 permite subir o cambiar la fotografía de la mascota una sola vez en la parte superior (o reutilizar la foto subida desde el Hero de la Home / `/products`). Cuando ya existe foto cargada en sesión, el botón de cada tarjeta cambia a **"Generar"** y el CTA fijo inferior a **"Generar vista previa ahora"**, lanzando validación visual (si aún no está validada) y generación en **1 solo clic** sin pasar por el Paso 2. Al volver desde el Paso 3 con **"Probar otro estilo"**, la foto validada permanece armada para iterar sobre otros diseños al instante.
- Interacciones sociales (`CharacterSocialActions` + `useCharacterEngagement`): Likes sin login y Compartir nativo/portapapeles.
- Soporta selección de personaje del catálogo o carga de referencia de vestuario personalizada.

### Paso 2 — Carga de Fotografía(s) de Mascota y Validación Visual IA
- Permite 1 mascota (con hasta 2 fotos adicionales opcionales de la misma mascota en distintos ángulos, colapsadas por defecto tras un botón desplegable para mantener compacto el flujo móvil) o 2 mascotas (retrato dúo horizontal).
- El botón CTA principal (`Ver Vista Previa GRATIS`) se muestra antes de la guía visual de ejemplo para asegurar visibilidad inmediata tras cargar la foto en pantallas móviles.
- **Validación visual rápida y adaptativa (`POST /api/validate-pet`):** prioriza **OpenAI Vision (`gpt-4o-mini`)** con respaldo automático en Gemini Flash Lite (`thinkingBudget: 0`); envía miniatura de `512 px` y recibe `subjectMode` para aceptar personas + mascotas en diseños `owner_pet` / `couple_pet`, rechazando personas solas en diseños solo de mascota.
- **Memoria de foto en sesión (`src/lib/studio-photo-cache.ts`):** hidrata automáticamente fotos subidas desde el Hero de la Home (`"Sube tu foto ahora"`) o desde otro estilo para evitar re-subidas innecesarias.
- **Cuota Anti-Abuso para Invitados (`POST /api/generate`):** Los usuarios sin sesión pueden generar libremente hasta **50 creaciones gratuitas cada 24 horas** (validado en servidor combinando cookie de ventana móvil `apolena_guest_gen_window` + conteo en `generation_jobs` por hash SHA-256 de IP en `settings.client_ip_hash`, omitido en la respuesta pública `GET /api/jobs/[id]`). Al alcanzar el tope (`429 GUEST_GENERATION_LIMIT_REACHED`), se muestra el aviso invitando a iniciar sesión gratis para crear sin límites. Los usuarios autenticados no tienen este tope.

### Paso 3 — Generación Ultra-Rápida, Variaciones Bajo Demanda, Protección y Personalización
1. **Generación OpenAI Principal + Failover Automático Gemini (`POST /api/generate` -> `src/lib/queue.ts` -> `src/lib/ai-providers.ts` + `POST /api/jobs/[id]/variation`):**
   - Por defecto corre en **Modo Principal (`generationMode: "fast_single"`)**: genera **1 propuesta de máxima calidad artística** priorizando **OpenAI `gpt-image-2.6-sunburst`** (máxima fidelidad de pincelada, geometría multi-panel y perspectiva de cámara, con failover automático instantáneo a `gpt-image-2.6-flare` y a **Google Gemini Image**) en Propuesta 1, **Editar** y **Reintentar**.
   - **Motor Universal "Template-First In-Place Editing" + Unificación Total de Estilo + Ficha `[VISUAL_SPEC_V3]` (`src/lib/template-visual-spec.ts` + `src/lib/ai-providers.ts`):** arquitectura 100% genérica estilo Frame & Tail para **todos** los diseños de galería (los 674 actuales y cualquier diseño futuro, excepto el producto independiente `retrato-a-lapiz`). Envía **`IMAGE 1 = diseño base a editar`** (`character_reference` primero) y **`IMAGES 2..N = fotos del cliente`** (con atención balanceada sin `input_fidelity="high"` sobre el template) tanto en OpenAI como en Gemini. Aplica leyes quirúrgicas: **(1) Unificación total de técnica y pincelada sin recortes fotográficos** (re-pinta/ilustra desde cero en estilos pintados o re-ilumina en estilos fotográficos), **(2) Re-posing activo de cámara, escorzo y expresión** (descartando postura estática, boca abierta/jadeo, fondo y collares cotidianos de las fotos del cliente), **(3) Huella biológica compacta sin pose/expresión + regla anti-clonado en escenas únicas vs. repetición en collages multi-panel**, **(4) Paridad exacta de layout/divisores, vestuario/accesorios y slogans de diseño (`"BOOP!"`, `"KISSES"`)**, y **(5) Protección proactiva + recuperación inmediata ante `moderation_blocked` manteniendo `IMAGE 1`** (viste con túnicas clásicas de seda a querubines/figuras renacentistas decorativas sin caer al respaldo solo-texto). Consume **`[VISUAL_SPEC_V3]`** de 6 campos (`LAYOUT`, `CAMERA_POSE`, `MEDIUM`, `BACKGROUND`, `WARDROBE_ACCESSORIES`, `SAMPLE_TEXT`) cacheado en `character_templates.style_blueprint` (0 ms). El Juez de Calidad (`ai-quality-judge.ts`, `detail: "auto"` en `IMAGE B` e `IMAGE C`) penaliza `characterMatch <= 4.5` si detecta efecto recorte fotográfico, pérdida de perspectiva/expresión, colapso de collage o falta de accesorios, disparando auto-reintento silencioso cuando `characterMatch < 5.5`.
   - **Aprendizaje Automático de Ciclo Cerrado por Diseño (`src/lib/design-learning-engine.ts` + tabla `design_learning_profiles` + `/api/admin/design-learning`):** cada generación (tienda, reintento o prueba en Dashboard), compra confirmada y feedback en 1 clic desde **Probar** (`AdminDesignTestModal` con comparativa lado a lado *Diseño original vs. Resultado generado*, chips de diagnóstico incluyendo `wrong_layout` y errores visibles en UI) alimenta en segundo plano (0 ms de latencia añadida) el perfil del diseño (`avg_score`, métricas por eje, reintentos, compras), con respaldo SQL parametrizado automático si el `PrismaClient` en caliente no expone el delegado nuevo. Ante debilidades recurrentes o feedback de mejora, destila automáticamente 1–3 reglas quirúrgicas (`active_rules`, caché en memoria de 10 min, sanitizadas contra etiquetas internas de imagen) y ejecuta **auto-validación con rollback automático** si tras 3+ generaciones el puntaje promedio cae `>= 0.35` respecto al baseline. Visible en **Probar** y **Insights**.
   - Toda la capa auxiliar de visión (validación `POST /api/validate-pet`, selector automático `auto-design-selector.ts`, huella biológica compacta `v2` en caché LRU de 30 min y Juez de Calidad `ai-quality-judge.ts` sobre miniaturas `512 px` con auto-reintento silencioso ante rechazo, `score < 5.2`, `petFidelity < 5.0` o `characterMatch < 5.5`) también prioriza **OpenAI (`gpt-4o-mini`)** con respaldo automático en Gemini Flash Lite, permitiendo operar al 100% con OpenAI sin depender de saldo activo en Google Gemini.
   - **Variaciones bajo demanda (`POST /api/jobs/[id]/variation`):** el botón **Reintentar** genera una nueva propuesta en **OpenAI** manteniendo bloqueados al 100% el lente de cámara, pose, layout y técnica artística de `IMAGE 1` (hasta 3 variaciones por creación, con failover automático a `flare`/Gemini si el modelo primario falla), aplica marca de agua y guarda su maestro HD en el vault sin perder las versiones previas.
   - Enmascaramiento de proveedor técnico en UI ("Apolena Studio").
2. **Protección Anti-Fuga Sutil (`src/lib/server-watermark.ts` + `ProtectedArtworkCanvas.tsx`):**
   - Las variantes enviadas al navegador llevan una **marca de agua diagonal única y sutil `"APOLENA"`** quemada con `sharp` mediante glifos SVG vectoriales (sin barra verde inferior ni rejilla saturada, con opacidad adaptativa para retratos a color y dibujos en papel blanco, máx. `860 px` JPEG 82%) para proteger la obra sin distraer ni recortar el diseño.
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
