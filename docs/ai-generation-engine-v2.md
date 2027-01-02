# APOLENA — Universal AI Template & Generation Engine v2.0
**Especificación arquitectónica pulida y plan de implementación sobre el repositorio real**

- **Rama de trabajo:** `feat/ai-generation-engine-v2`
- **Versión:** 2.0 (refinada sobre análisis v1.0 + pruebas reales en vivo)
- **Fecha:** 31 de diciembre de 2026
- **Stack real:** Next.js 14 (App Router / Vercel Serverless) · TypeScript · Prisma · Supabase PostgreSQL & Storage
- **Estrategia IA primaria:** Google Gemini Nano Banana 3 (`gemini-nano-banana-3` en salida nativa **2K `1664×2496`**, respaldo `gemini-nano-banana-2.1` → `gemini-3.1-flash-image`) con failover automático y transparente a OpenAI (`gpt-image-2.6-sunburst` → `gpt-image-2.6-flare`)

---

## 1. Principio arquitectónico rector

> **Las plantillas son manifiestos declarativos JSON, nunca código específico por diseño.**
> **Incorporar el diseño #676 o #2,000 debe requerir exactamente cero cambios en el motor de generación.**

### Evolución no destructiva sobre producción
Dado que desarrollo y producción comparten la misma base de datos PostgreSQL en Supabase, esta arquitectura **evoluciona las tablas y rutas existentes sin romper ningún flujo vivo**:
- **NO** se crean copias paralelas de `character_templates` ni `generation_jobs`.
- **SÍ** se agregan campos aditivos compatibles hacia atrás (`template_manifest` JSONB + `manifest_version` en `character_templates`, más telemetría estructurada en `generation_jobs` / `design_learning_profiles`).
- **NO** se exige mantener 4 máscaras PNG manuales por diseño (2,700+ archivos obsoletos); se aprovecha la edición semántica multimodal nativa de **Gemini Nano Banana** y **OpenAI `gpt-image-2.6`** (las máscaras quedan solo como extensión opcional de Nivel 3).

---

## 2. Arquitectura modular (`src/lib/ai-engine/`)

El monolito actual (`src/lib/ai-providers.ts`) se descompone en 8 módulos independientes, tipados con `zod` y cubiertos por pruebas unitarias:

```text
src/lib/ai-engine/
├── manifest-schema.ts        # Contrato JSON tipado TemplateManifest v2 + clasificador de Nivel 1/2/3
├── manifest-extractor.ts     # Extracción automática del TemplateManifest desde los píxeles de la plantilla
├── subject-intelligence.ts   # Análisis biológico estructurado (pose-free) + detección de fotos inválidas
├── random-pet-engine.ts      # Generador determinista de mascota aleatoria (Opción B, semilla = jobId)
├── composition-planner.ts    # Cruza TemplateManifest + SubjectAnalysis -> CompositionPlan + prompt quirúrgico
├── model-router.ts           # Enrutador por Nivel de Complejidad (Nano Banana 3/2.1/2 -> OpenAI Sunburst/Flare)
├── providers/
│   ├── types.ts              # Interfaz uniforme ImageGenerationProviderAdapter
│   ├── gemini-adapter.ts     # Adaptador nativo Gemini Nano Banana (gemini-nano-banana-3 2K / 2.1 / 3.1-flash-image)
│   └── openai-adapter.ts     # Adaptador failover OpenAI (gpt-image-2.6-sunburst / gpt-image-2.6-flare)
├── quality-controller.ts     # Evaluación ponderada manifest-aware (35/25/20/15/5) + cierre con design_learning_profiles
└── orchestrator.ts           # GenerationOrchestrator con presupuesto de latencia < 50s (Vercel-safe) y trazabilidad
```

---

## 3. Flujo de procesamiento (End-to-End)

```text
USER REQUEST (templateId + 1..4 photos + optional customPrompt)
      │
      ▼
1. ASSET LOADER (paralelo: template master + customer photos)
      │
      ▼
2. SUBJECT INTELLIGENCE ENGINE (cache LRU 30 min por hash de fotos)
      │  ├─ Extrae SubjectAnalysis JSON (estrictamente biológico: SIN pose/jadeo/collar)
      │  ├─ Doble verificación si hay baja confianza (foto borrosa/parcial NO es inválida)
      │  │
      │  ├─► [VÁLIDA: >= 1 mascota o sujeto admitido] ──► Usa fotos reales + SubjectAnalysis
      │  └─► [INVÁLIDA: 0 mascotas / objeto / paisaje] ──► RANDOM PET ENGINE (Opción B)
      │         • Genera RandomPetProfile determinista (seed = jobId)
      │         • Descarta la foto inválida como referencia visual (evita pegar objetos/autos)
      │         • Marca `settings.random_pet_fallback = { triggered: true, ... }` para banner UI
      ▼
3. TEMPLATE ENGINE
      │  ├─ Lee `character_templates.template_manifest` (0 ms en caliente)
      │  └─ Si falta o es versión antigua -> auto-extrae vía `manifest-extractor.ts` y persiste en BD
      ▼
4. COMPOSITION PLANNER
      │  ├─ Adapta anatomía por especie (perro, gato, conejo, cobaya, loro, tortuga, reptil, etc.)
      │  ├─ Aplica `composition_policy`:
      │  │    • `single_scene_adapt` -> exactamente N mascotas del cliente (cero clonado)
      │  │    • `multi_panel_repeat` -> repite la mascota con poses distintas por recuadro
      │  │    • `strict_slots`       -> mapeo explícito izquierda/derecha o dueño+mascota
      │  ├─ Protege `decorative_figures` (querubines, estatuas) + inyecta `safety_profile`
      │  ├─ Aplica `camera_signature` (fisheye/close-up/peeking) + unificación total de pincelada
      │  └─ Inyecta `active_rules` de `design_learning_profiles` (si existen)
      ▼
5. MODEL ROUTER (Nano Banana 3 2K Primary + Failover Resiliente)
      │  ├─ Todos los niveles: gemini-nano-banana-3 (2K 1664×2496, ~$0.0504) -> gemini-nano-banana-2.1 -> gemini-3.1-flash-image
      │  ├─ Failover automático: OpenAI gpt-image-2.6-sunburst / gpt-image-2.6-flare (circuit breaker 5 min ante 402/429)
      │  └─ Ante `moderation_blocked` (output en OpenAI): reintento inmediato con adaptación clásica manteniendo IMAGE 1
      ▼
6. QUALITY CONTROLLER (ponderación configurable)
      │  ├─ Identidad 35% · Composición 25% · Estilo/Pincelada 20% · Anatomía 15% · Técnica 5%
      │  ├─ Penaliza recortes fotográficos, pérdida de lente/pose, colapso de collage y clonado
      │  ├─ Si no pasa umbral y queda presupuesto de latencia -> 1 auto-reintento quirúrgico (con modelo alterno si aplica)
      │  └─ Alimenta `design_learning_profiles` (fire-and-forget, 0 ms extra) + guarda trazabilidad completa
      ▼
7. WATERMARK VAULT + DELIVERY
      └─ Preview con marca sutil `"APOLENA"` + Master HD limpio en bóveda (listo para 300 DPI + 5 cm)
```

---

## 4. Contrato `TemplateManifest` v2.0 (JSON tipado con Zod)

Cada diseño en `character_templates.template_manifest` almacena una estructura determinista y auto-validada:

```json
{
  "schema_version": "2.0",
  "complexity_tier": 3,
  "composition_mode": "single_scene_adapt",
  "art_direction": {
    "style_family": "illustration_painterly",
    "medium_description": "Soft acrylic and watercolor illustration with visible blended brushwork and vibrant warm tones",
    "lighting": "Bright soft diffused studio daylight",
    "color_palette": "Vibrant fresh lime-green painterly gradient background with warm natural highlights",
    "style_unification": "full_re_render_no_photo_cutout"
  },
  "camera_signature": {
    "lens": "ultra_wide_fisheye",
    "framing": "extreme_closeup",
    "perspective_description": "Ultra-wide 0.5x close-up lens pushing center subject's giant glossy nose right into the lens while left and right subjects lean inward closely",
    "expression_policy": "template_first",
    "pose_transfer": "strict"
  },
  "subjects": {
    "expected_slots": 3,
    "min_count": 1,
    "max_count": 4,
    "allows_humans": false,
    "species": "any",
    "slots": [
      { "id": "center_hero", "role": "primary", "position": "center_foreground", "scale": "large", "accessories": [] },
      { "id": "left_companion", "role": "secondary", "position": "left_midground", "scale": "medium", "accessories": [] },
      { "id": "right_companion", "role": "secondary", "position": "right_midground", "scale": "medium", "accessories": ["pink ribbon bow on top of head"] }
    ]
  },
  "decorative_figures": [],
  "layout": {
    "panel_count": 1,
    "panel_structure": "single_full_bleed",
    "has_white_dividers": false,
    "background_description": "Soft bright green painterly gradient with loose brushstrokes"
  },
  "wardrobe_policy": {
    "is_bare_fur_default": false,
    "visible_items": ["Right subject wears a pink ribbon bow on top of the head; left and center subjects are bare-fur"],
    "strip_customer_collars": true
  },
  "typography": {
    "mode": "fixed_slogan",
    "text": "BOOP!",
    "placement": "Centered at top in hand-painted white playful uppercase letters"
  },
  "safety_profile": "standard",
  "print_output": {
    "aspect_ratio": "2:3",
    "full_bleed": true
  }
}
```

### Reglas de clasificación automática de Complejidad (`complexity_tier`)
- **Nivel 1 (`standard`):** 1 mascota, lente `standard`, `panel_count === 1`, sin figuras decorativas complejas ni interacciones complejas → **rutea a `gemini-nano-banana-3` (2K nativo)** (~10–12 s, `$0.0504`/img; failover a `gpt-image-2.6-flare`).
- **Nivel 2 (`complex`):** 2+ mascotas, dueño+mascota (`allows_humans: true`), vestuario/accesorios elaborados o interacciones con objetos → **rutea a `gemini-nano-banana-3` (2K nativo)** (respaldo `gemini-nano-banana-2.1` → `gemini-3.1-flash-image` → failover `gpt-image-2.6-sunburst`).
- **Nivel 3 (`special`):** lente extremo (`ultra_wide_fisheye`, `macro_closeup`, peeking), collages multi-panel (`panel_count >= 2`), escenas narrativas con `decorative_figures` (querubines/ángeles/estatuas) o `safety_profile !== "standard"` → **rutea a `gemini-nano-banana-3` (2K nativo)** + guardia estricta de Quality Control.

---

## 5. `Subject Intelligence` + `Random Pet Engine` (Opción B)

### 5.1. Perfil biológico estricto (`SubjectAnalysis`)
Separación absoluta entre **identidad permanente** y **artefactos de la fotografía**:
- **SÍ extrae:** `status` (`"valid" | "uncertain" | "invalid_no_pet"`), `confidence` (0–1), `unique_pets_count`, `unique_humans_count`, y por cada sujeto: `species`, `breed_or_mix`, `coat_colors`, `unique_markings`, `fur_length`, `eye_color`, `nose_color`, `ear_shape` (y para humanos solo si están presentes: presentación aproximada, tono de piel, cabello, lentes/barba).
- **PROHIBIDO extraer:** postura, ángulo de cámara, boca abierta/jadeo/lengua/baba, expresión facial, collares/correas/arneses cotidianos, ropa diaria ni fondo.
- **Doble verificación ante incertidumbre:** si `confidence < 0.65` o hay posible mascota borrosa/parcial, se re-evalúa con `detail: "auto"` antes de clasificarla como inválida. Nunca se descarta una mascota real por baja luz.

### 5.2. `Random Pet Engine` (Opción B — activación automática sin bloquear al usuario)
Cuando se confirma `invalid_no_pet` (paisaje, objeto, vehículo, captura de pantalla o persona sola en diseño exclusivo de mascotas):
1. Usa `jobId` como semilla determinista (`hash(jobId)`) para elegir un perfil coherente y atractivo (especie variada — perro, gato, conejo, etc. —, raza, pelaje, ojos y orejas) compatible con la plantilla.
2. **Regla crítica:** NO se adjunta la foto inválida al modelo de generación (evita que un auto o mueble contamine la obra); se genera la obra sobre `IMAGE 1` usando el `RandomPetProfile` determinista.
3. Persiste `settings.random_pet_fallback = { triggered: true, reason, seed: jobId, generatedProfile }` en `generation_jobs`.
4. La vista `/preview/[jobId]` muestra una barra sutil e informativa:
   > *"No detectamos una mascota en tu foto, así que generamos una muestra aleatoria para que veas este estilo. Sube la foto de tu mascota para personalizarlo."* + botón directo **Subir foto real**.

---

## 6. Model Router (Gemini Nano Banana + Failover OpenAI)

| Nivel | Primario (Gemini Nano Banana 2) | Respaldo 1 (Nano Banana Pro) | Respaldo 2 (Failover OpenAI) |
|---|---|---|---|
| **Nivel 1 (Estándar)** | `gemini-3.1-flash-image` (~$0.039) | `gemini-3-pro-image` (~$0.067) | `gpt-image-2.6-flare` → `gpt-image-2.6-sunburst` |
| **Nivel 2 (Complejo)** | `gemini-3.1-flash-image` (~$0.039) | `gemini-3-pro-image` (~$0.067) | `gpt-image-2.6-sunburst` → `gpt-image-2.6-flare` |
| **Nivel 3 (Especial)** | `gemini-3.1-flash-image` (~$0.039) | `gemini-3-pro-image` (~$0.067) | `gpt-image-2.6-sunburst` → `gpt-image-2.6-flare` |

> *Validado empíricamente en el Golden Benchmark v2:* `gemini-3.1-flash-image` (generación 3.1 Nano Banana 2) superó a `gemini-3-pro-image` (3.0) en fidelidad píxel a píxel sobre `IMAGE 1`, velocidad y costo (~42% más económico), sin falsos positivos de moderación en arte barroco con querubines. `gemini-3-pro-image` y `gpt-image-2.6-sunburst` quedan inmediatamente detrás como respaldo y variación alterna.

- **Detección inteligente de cuota agotada (`HTTP 402` / `429` / `RESOURCE_EXHAUSTED`):** si Gemini no tiene créditos activos (como ocurrió en la prueba reciente con `HTTP 402`), el router activa un *circuit breaker* temporal (5 min) en memoria, registra alerta administrativa con enfriamiento de 6 h y enruta al instante a **OpenAI (`gpt-image-2.6-sunburst` / `flare`)** con **0 ms de demora desperdiciada** hasta que se recarguen créditos en AI Studio.
- **Respeto de overrides del Dashboard:** si el Super Admin fija manualmente un modelo en `api_integrations` (`model_mode = "pinned"`), ese modelo tiene prioridad absoluta conservando la cascada detrás.
- **Presupuesto de latencia Serverless (< 50 s):**
  - `Subject Intelligence`: ≤ 2.5 s (0 ms en caché)
  - Generación primaria: ≤ 25 s
  - `Quality Controller`: ≤ 3.5 s
  - Auto-reintento condicional (solo si falla umbral y queda tiempo `> 18 s`): ≤ 20 s
- **Variaciones (`Reintentar`, máx. 3–4 bajo demanda):**
  - `v1`: fidelidad canónica al manifiesto (`initial_variations = 1` para mantener costo óptimo).
  - `v2`: ejecución fresca con micro-variación de pincelada/luz manteniendo bloqueados lente, pose y layout.
  - `v3`: intento con motor/modelo alterno de alta calidad (ej. si `v1` fue `gemini-3-pro-image`, `v3` puede refrescar con `gpt-image-2.6-sunburst` o nueva semilla controlada).

---

## 7. Quality Controller v2 + Telemetría y Trazabilidad

### Ponderación configurable (`quality-controller.ts`)
| Eje | Peso | Qué verifica contra el `TemplateManifest` |
|---|---:|---|
| **Identidad visual** | **35%** | Especie, raza, manchas, ojos, orejas exactos; cero sangrado del pelaje de muestra |
| **Composición y perspectiva** | **25%** | Lente/escorzo (`camera_signature`), conteo exacto (cero clonado), paneles/divisores intactos, figuras decorativas conservadas |
| **Estilo y unificación** | **20%** | Pincelada/técnica exacta de `IMAGE 1`; penalización dura (`<= 4.5`) ante efecto recorte fotográfico |
| **Anatomía y adaptación** | **15%** | Proporciones cabeza-cuerpo naturales y postura coherente con la especie real del cliente |
| **Calidad técnica / imprenta** | **5%** | Arte 2D *full-bleed* sin marcos, sin esquinas redondeadas, sin artefactos ni texto basura |

### Trazabilidad por generación (`generation_jobs.settings.telemetry`)
Cada variante generada registra de forma estructurada:
- `manifestVersion`, `complexityTier`, `provider`, `modelId`, `usedFailover`, `randomPetFallback`
- `latencyMs` desglosado (`analysisMs`, `generationMs`, `qualityMs`, `totalMs`)
- `estimatedCostUsd`, `qualityScore`, `qualityBreakdown` (5 ejes), `wasAutoRetried`

---

## 8. Evolución de base de datos (100% aditiva y segura en producción)

En `prisma/schema.prisma` (sin alterar ni eliminar columnas existentes):
1. **`character_templates`:**
   - `template_manifest Json?` — Almacena el `TemplateManifest` v2.0 validado con `zod`.
   - `manifest_version Int @default(0)` — Permite hidratación incremental (`0` = pendiente, `2` = hidratado v2.0) y re-extracción limpia si evoluciona el esquema.
2. **`generation_jobs`:**
   - Reutiliza `variants` (JSONB) y `settings` (JSONB) para almacenar `telemetry`, `subject_analysis_summary` y `random_pet_fallback` sin migraciones pesadas.
3. **`design_learning_profiles`:**
   - Ya existente en producción; se alimenta directamente de los 5 ejes del `Quality Controller v2`.

---

## 9. Plan de implementación en `feat/ai-generation-engine-v2`

| Fase | Alcance concreto | Criterio de salida (Definition of Done) |
|---|---|---|
| **Fase 1 — Manifiesto y BD** | Agregar `template_manifest` + `manifest_version` en Prisma/Supabase; crear `manifest-schema.ts` (Zod + puente desde `[VISUAL_SPEC_V3]`) y `manifest-extractor.ts`; conectar `/api/admin/analyze-character`. | Esquema validado, pruebas unitarias pasando y 10 arquetipos piloto hidratados a `manifest_version = 2`. |
| **Fase 2 — Subject Intelligence + Random Pet Engine** | Crear `subject-intelligence.ts` (JSON biológico pose-free + doble verificación) y `random-pet-engine.ts` (Opción B determinista con `seed = jobId`); conectar banner amigable en `/preview/[jobId]`. | Pruebas unitarias de especies diversas + fotos inválidas activando `Random Pet Engine` sin inyectar objetos inválidos. |
| **Fase 3 — Composition Planner + Model Router (Nano Banana)** | Crear `composition-planner.ts`, `model-router.ts`, `providers/gemini-adapter.ts` (`gemini-3-pro-image` / `gemini-3.1-flash-image`) y `providers/openai-adapter.ts` (`sunburst` / `flare`) con *circuit breaker* de cuota y recuperación `moderation_blocked`. | Enrutamiento por Nivel 1/2/3 verificado en tests y failover automático 402/429 sin latencia desperdiciada. |
| **Fase 4 — Quality Controller v2 + Orchestrator** | Crear `quality-controller.ts` (5 ejes ponderados 35/25/20/15/5 manifest-aware) y `orchestrator.ts` con telemetría completa; conectar `queue.ts`, `/api/jobs/[id]/variation` y `/api/admin/test-design`. | Generación end-to-end funcionando con trazabilidad completa y presupuesto < 50 s. |
| **Fase 5 — Golden Benchmark (10 Arquetipos) + Hidratación 675** | Ejecutar suite automatizada sobre los 10 arquetipos (§21) × especies diversas (perro, gato, conejo, cobaya, loro, foto inválida) midiendo puntajes y tiempos; una vez aprobada, hidratar las 675 plantillas a `manifest_version = 2`. | Promedio `>= 8.5/10` en los 10 arquetipos, 0 recortes fotográficos, 0 clonados indebidos, 675/675 hidratadas. |
| **Fase 6 — Visibilidad en Dashboard (Template Studio Lite)** | Mostrar nivel de complejidad, `TemplateManifest` estructurado (editable/re-analizable en 1 clic), proveedor/modelo y métricas de costo/calidad en el modal **Probar** y editor de diseños. | Admin puede inspeccionar, probar (incluyendo modo foto inválida) y ajustar cualquier diseño sin tocar código. |

---

> [!IMPORTANT]
> **Nota operativa sobre créditos de Gemini Nano Banana:** durante las pruebas técnicas previas la `GEMINI_API_KEY` actual devolvió `HTTP 402` (*créditos prepago agotados en Google AI Studio*). El `Model Router` funcionará desde el primer minuto con failover automático a OpenAI (`gpt-image-2.6-sunburst` / `flare`), pero para que **Gemini Nano Banana Pro / Flash** corran como motor primario en vivo será necesario recargar saldo en AI Studio antes del benchmark de Fase 5.
