---
name: apolena-product-retrato-lapiz
description: Especificación completa de inicio a fin del producto Retrato a Lápiz (/products/retrato-a-lapiz): flujo de 2 pasos, dibujo hiperrealista a grafito/carboncillo fiel a la foto real (sin disfraces), nombre caligráfico negro + dedicatoria opcional a 300 DPI, captura de correo única, carrito, checkout e imprenta 300 DPI +5 cm.
---

# Especificación Oficial del Producto: Retrato a Lápiz (`/products/retrato-a-lapiz`)

Este documento define las reglas de negocio y el flujo completo del producto **Retrato a Lápiz** (`slug: "retrato-a-lapiz"`, `product_type: "retrato_lapiz"`, `template_id: "retrato-a-lapiz"`).

---

## 1. Propuesta de Valor y Reglas Inalterables de Calidad
- **Dibujo fiel a la foto real (sin vestuario ni cambio de cuerpo):** el motor (`src/lib/pencil-portrait.ts` + `src/lib/ai-providers.ts` + `src/lib/queue.ts`) genera inicialmente **1 propuesta ultra-rápida (~10–14 s)** en grafito/carboncillo hiperrealista sobre papel de algodón blanco puro + botón bajo demanda **"Probar otra variación"** (`ProposalVariationBar` → `POST /api/jobs/[id]/variation`, hasta 3 variaciones alternando Gemini ↔ OpenAI), aislando únicamente a la mascota (omitiendo personas/fondo) y preservando pose, mirada, pelaje pelo a pelo y accesorios reales (collar/arnés) de 1 o más mascotas.
- **Juez de calidad dedicado (`src/lib/ai-quality-judge.ts`):** evalúa con `isPencilPortrait: true` fidelidad de mascota, monocromo estricto (descarta fotos a color/óleos), papel blanco limpio, ausencia de texto/marcos y auto-reintento exclusivamente en grafito.
- **Cero texto generado por IA:** el prompt exige papel blanco limpio en el ~18% inferior y prohíbe texto, firmas, marcos o mesas en la imagen generada.
- **Nombre + Dedicatoria vectorial a 300 DPI:** `drawPencilDedicationOnCanvas` (`src/lib/pet-inscription.ts`) y `exportPrintReadyImage` (`inscriptionLayout: "bottom-centered"`, `dedicationQuote`) estampan el nombre caligráfico en tinta negra (`dark`) y la dedicatoria opcional (máx. 110 caracteres, con 4 frases sugeridas de 1 clic en `PencilDedicationCard.tsx`) con paridad 1:1 entre la vista previa en vivo y el archivo de imprenta 300 DPI +5 cm.

---

## 2. Flujo de Usuario en 2 Pasos (`src/app/products/retrato-a-lapiz/page.tsx`)
1. **Paso 1 — Sube la foto de tu mascota:**
   - Una sola foto que puede incluir **1 o más mascotas juntas** en la misma imagen (sin botón separado de 2da mascota), con alerta informativa de consejos para subir la foto, validación visual vía `POST /api/validate-pet`, y generación dual vía `POST /api/generate` (`templateId: "retrato-a-lapiz"`).
   - Marca de agua protegida en `previews/` y máster HD limpio en `masters/`.
2. **Paso 2 — Personaliza y Pide (Paridad 1:1 de UI/UX y Marcos con Fotolienzo):**
   - Puerta de correo única (`LeadEmailGateModal`, solo primera vez si no hay sesión ni correo conocido).
   - **Desktop (`lg+`):** `CanvasStagePreview` (`lg:col-span-7` sticky con Vista Cuadro / Vista en Sala, Zoom con gesto Atrás y `belowStageSlot` con `ProposalVariationBar` para alternar propuestas y pedir **"Probar otra variación"**) + configurador `lg:col-span-5` (`SizeSelectorGrid`, `FrameSelectorList`, `PencilDedicationCard`, `OrderSummaryCard`, `WhatsappAssistButton` y tarjeta `SocialShareModal`). Incluye `StudioFormatBar` y memoria de foto (`studio-photo-cache.ts`).
   - **Mobile (`< lg`):** `MobileFotolienzoAppShell` con `productType="retrato_lapiz"`, `inscriptionLayout="bottom-centered"`, hoja de nombre/dedicatoria con presets y `proposalsSlot`.
   - Carrito (`useCart().addItem` con `product_type: "retrato_lapiz"`), edición desde carrito (`?editCartItem=...`), recuperación por `?job=...` y Checkout 100% integrado.

---

## 3. Catálogo, Dashboard y Proveedor
- Sembrado idempotente en `src/lib/db-service.ts` tanto como producto (`DEFAULT_PENCIL_PORTRAIT_PRODUCT`, `slug: "retrato-a-lapiz"`) como **diseño administrable en `character_templates`** (`slug: "retrato-a-lapiz"`, `art_mode: "pencil_graphite"`, `subject_mode: "adaptive"`, `supports_dedication: true`, colección `Fine Art`).
- Visible y editable en `/dashboard` → **Cuadros → Retratos Artísticos → Diseños** (nombre, descripción, variantes, categorías/subcategorías, colección, orden, visibilidad y botón *Probar*) sin duplicarse en la tienda (`buildCombinedHomeCatalogItems` deduplica automáticamente).
- Accesible en `/producto/retrato-a-lapiz` (flujo unificado `/preview/[jobId]` → `/personalizar/[jobId]` → `/cart`) y registrado en `ORDER_PRODUCT_REGISTRY` (`orderProductRegistry.ts`) con exportación 300 DPI +5 cm en `/dashboard`.
