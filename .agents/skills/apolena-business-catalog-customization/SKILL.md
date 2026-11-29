---
name: apolena-business-catalog-customization
description: Reglas de Negocio Oficiales para el Catálogo de Productos (products, product_images), Fusión IA (generation_jobs) y Arquitectura Extensible de Personalización (medidas, acabados, marcos de cuadros y futuros productos para mascotas) en Apolena.
---

# 🎨 Reglas de Negocio Oficiales: Catálogo y Personalización Extensible en Apolena

Este skill define la arquitectura de productos y personalizaciones en Apolena, garantizando que el primer producto (**Cuadros Personalizados para Mascotas**) funcione de extremo a extremo y que futuras personalizaciones (como **marcos de cuadros**, materiales, orientación, o nuevos productos como tazas, collares o mantas) se agreguen sin romper la base de datos.

> [!IMPORTANT]
> **REGLA DE GUARDIA:** Si algún cambio solicitado por el usuario requiere modificar las reglas de este skill, el agente DEBE emitir una alerta explícita informando que se está alterando la lógica de negocio establecida y solicitar confirmación antes de aplicar el cambio.

---

## 1. Estructura de Productos (`products` y `product_images`)

- **`Product` (`@@map("products")`)**:
  - `id`: UUID.
  - `title`: Nombre comercial (ej. `"Cuadro Artístico Personalizado para Mascota"`).
  - `slug`: Identificador URL único (ej. `"cuadros-personalizados"`).
  - `description`: Descripción detallada.
  - `base_price`: Precio base en Soles (`PEN`, `Decimal(10, 2)`).
  - `status`: `"active" | "inactive" | "archived"`.
  - `stock`: Stock disponible o capacidad operativa.
  - `specifications`: JSONB con especificaciones técnicas (ej. resolución 300 DPI, materiales base).
  - `customization_config`: JSONB extensible que define y persiste en Supabase PostgreSQL todas las opciones dinámicas del servicio **`cuadros-personalizados`**:
    - `characters`: Lista dinámica de Personajes y Escenas IA (`id`, `name`, `characterTitle`, `universe`, `description`, `characterImageUrl`, `fusionSampleUrl`, `prompt`, `negativePrompt`, `isAvailable`).
    - `frames`: Lista dinámica de Marcos y Bastidores (`id`, `name`, `description`, `priceModifierPen`, `colorHex`, `imageUrl`, `images`, `isAvailable`), con soporte para subir, modificar, previsualizar en pantalla completa y eliminar imágenes de referencia almacenadas en Supabase Storage (`apolena-media/products`).
    - `sizes`: Lista dinámica de Medidas de Imprenta 300 DPI (`id`, `tier`, `cmDimensions`, `inchDimensions`, `baseWidthPx`, `baseHeightPx`, `dpi`, `recommendedUse`, `pricePen`, `isAvailable`).
    - `finishes`: Lista dinámica de Acabados de Lienzo (`full-bleed` / `museum-matte` con `name`, `description`, `priceModifierPen`, `isAvailable`).
  - **Gestión Dinámica en `/dashboard`:** Tanto `super_admin` como `admin` pueden crear, editar, activar/ocultar y eliminar personajes IA, marcos, medidas 300 DPI y acabados del servicio `cuadros-personalizados` desde la pestaña **"Cuadros Personalizados"** del Dashboard Administrativo (`PUT /api/admin/settings` con `{ productId, productUpdate }`).
  - **Asistente IA para Alta Rápida de Personajes (`/api/admin/analyze-character`):** En el modal de creación de personajes, el primer paso es la subida de la imagen de vestuario de referencia. Al cargarse, el sistema ejecuta un análisis multimodal con IA (Gemini Flash free-tier y motor heurístico local a costo $0) que deduce automáticamente el nombre, título, universo y descripción para el cliente. No se muestra ni se requiere ningún campo técnico `"Prompt Maestro IA"` en las tarjetas ni en el formulario de personajes. El Estudio IA (`/products/cuadros-personalizados`) y el worker de generación (`src/lib/queue.ts` vía `getWallArtCharacterById`) consumen esta configuración dinámica en tiempo real.
- **`CharacterTemplate` (`@@map("character_templates")`)**:
  - Tabla relacional dedicada para el catálogo de personajes y escenas IA, diseñada para escalar a cientos de temáticas sin deuda técnica.
  - Campos: `id` (UUID), `slug` (único, ej. `joker`, `jack-sparrow`), `name`, `character_title`, `universe` (ej. `Colección Cine`, `Imperio Inca`), `description`, `character_image_url`, `mask_url`, `fusion_sample_url`, `accent_color`, `tag_color`, `prompt`, `negative_prompt`, `is_available` (booleano), `position` (entero de ordenación), `created_at` y `updated_at`.
  - Índices: `[is_available]`, `[universe]`, `[position]` para búsquedas y paginación ultra rápidas.
  - **Ordenamiento Prioritario en 3 Niveles (Manual -> Likes DESC -> Recién agregados DESC):** Todos los listados de personajes (Home `#estilos`, `/api/templates`, Estudio IA Paso 1 y `/dashboard`) usan `sortCharactersByPriority` (`src/lib/character-engagement.ts`) con jerarquía estricta: **1)** Orden manual fijado por el admin mediante Drag & Drop (`platform_settings.CHARACTER_ORDER_CONFIG.pinnedSlugs`), **2)** Cantidad de likes en orden descendente (`platform_settings.CHARACTER_ENGAGEMENT`), y **3)** Fecha de creación en orden descendente (`created_at DESC`, recién agregados primero). En `/dashboard` → **Cuadros Personalizados**, el administrador puede arrastrar tarjetas con actualización optimista instantánea (0 ms) y persistencia en transacción única vía `POST /api/admin/characters/reorder`, soltar pines individuales (`Fijado ×`) o restablecer el orden automático por Likes y recientes.

- **Sección Home "Encuentra su estilo" y Deep-linking (`?character=<slug>`)**:
  - La página de inicio (`/`) cuenta con la sección destacada **"Encuentra su estilo"** (`#estilos`), que consulta dinámicamente la base de datos PostgreSQL (`character_templates` ordenados por `position` y `customization_config.characters`) para renderizar directamente los personajes activos (ej. `realeza`, `jack-sparrow`, `faraon-de-las-arenas-eternas`, `sapa-inca-imperial`, `chef`, etc.).
  - Al hacer clic en cualquier tarjeta, el cliente es redirigido directamente al estudio de personalización (`/products/cuadros-personalizados?character=<id>`), donde el personaje seleccionado se preselecciona de forma automática en el Paso 2 listo para personalizar.
- **Interacciones Sociales en Personajes (Likes + Compartir estilo TikTok):**
  - Barra vertical flotante reutilizable (`src/components/CharacterSocialActions.tsx` + `src/hooks/useCharacterEngagement.ts`) presente en Estudio IA Paso 1, Carrusel Home (`#estilos`) y Vista Ampliada de personaje.
  - Abierta a cualquier visitante sin login (1 like por navegador/personaje guardado en `localStorage` bajo `apolena_liked_characters`) con actualización optimista instantánea y persistencia en PostgreSQL (`platform_settings.CHARACTER_ENGAGEMENT` vía `GET/POST /api/characters/engagement` y `src/lib/character-engagement.ts`). Compartir usa `navigator.share` en móvil o copia el enlace directo `?character=<slug>` al portapapeles en escritorio.

- **`ProductImage` (`@@map("product_images")`)**:
  - Galería de imágenes de muestra del producto (`product_id`, `url`, `position`, `alt_text`).

---

## 2. Almacenamiento Cloud Escalable (Supabase Storage: `apolena-media`)

Para garantizar que el catálogo escale a múltiples tipos de productos y que el repositorio Git no se sobrecargue con archivos binarios ni dependa de sistemas de archivos locales efímeros (como en Vercel o Railway), todas las imágenes se gestionan a través de **Supabase Storage** (`src/lib/image-storage.ts`):

- **Bucket Central (`apolena-media`):**
  - `orders/<orderId>/`: **Aislamiento obligatorio por orden** (`pet`, `artwork`, `master`, `proof`) mediante `isolateOrderAsset` (`src/lib/image-storage.ts`), garantizando que los archivos de cada orden sean 100% independientes y eliminar o modificar una orden jamás afecte a otra orden ni al Estudio IA.
  - `artworks/`: Obras maestras de alta resolución (300 DPI) del Estudio IA.
  - `previews/`: Vistas previas optimizadas para web con marca de agua oficial Apolena.
  - `pets/`: Fotografías originales de las mascotas subidas en el Estudio IA.
  - `proofs/`: Comprobantes de pago históricos (las nuevas órdenes los aíslan dentro de `orders/<orderId>/proof.<ext>`).
  - `characters/`: Diseños y vestuarios de personajes y temáticas del atelier.
  - `products/`: Fotografías de catálogo y recursos de nuevos productos futuros (tazas, collares, mantas, etc.).
- **Aislamiento de Órdenes + Protección de Referencias Cruzadas:** Cada orden nueva copia o sube sus archivos dentro de `orders/<orderId>/`; adicionalmente, `DELETE /api/admin/orders/[id]` verifica referencias cruzadas en `order_items`, `generation_jobs` y `payment_transactions` antes de borrar cualquier ruta de Storage.
- **Fallback Automático:** En entornos de desarrollo local sin credenciales de Supabase, se mantiene un respaldo automático a disco local.

---

## 3. Flujo de Creación de Retratos en el Atelier Digital

1. **Carga de Fotografía de Mascota (hasta 3 ángulos opcionales) y Selección de Especie:** El usuario sube la foto principal de su mascota (obligatoria) y, en retratos individuales, puede añadir **hasta 2 fotos adicionales opcionales de la misma mascota** (máximo 3 ángulos en total para reforzar fidelidad fisonómica; se pasan de forma transitoria en `extraPetImageUrls` a OpenAI y Gemini etiquetadas explícitamente como distintos ángulos de un solo animal para no duplicar mascotas ni guardar Base64 en PostgreSQL). El usuario selecciona o confirma la especie (Perro, Gato, Otra Mascota). Toda fotografía (principal y adicionales) debe validarse antes de aceptarse mediante el modelo local COCO-SSD ejecutado en el navegador (`lite_mobilenet_v2`): se rechazan personas, paisajes, objetos, juguetes, dibujos y fotos sin un animal real claramente visible. Esta validación no utiliza API remota, no consume créditos ni tokens y el procesamiento ocurre localmente en el dispositivo del usuario. La especie detectada puede sincronizarse con el selector para perro, gato u otra mascota. Queda estrictamente prohibido inferir la especie mediante búsquedas de texto (`.includes('cat')`) en cadenas base64 o URLs.
2. **Selección de Personaje o Temática:** El usuario escoge una obra del catálogo de Apolena o sube una referencia personalizada.
3. **Generación Dual de Atelier (Propuesta 1 OpenAI + Propuesta 2 Google Gemini en paralelo):**
   - **Invisibilidad de la IA para el cliente:** La plataforma opera bajo la identidad de un atelier artístico de lujo ("Atelier Apolena"). La interfaz del cliente (`/products/cuadros-personalizados`) **NO** expone selectores técnicos de modelos de IA, nombres de motores ni tarifas por generación.
   - **Transparencia en Modo Contingencia (Cuota de API Excedida 429):** En caso de agotamiento de cuotas o créditos en las cuentas de IA de OpenAI o Google Cloud, el sistema informa con un banner elegante y claro en el Paso 3 que se desplegó una muestra ilustrativa del catálogo, respetando rigurosamente la especie seleccionada (un perro jamás mostrará una muestra de gato).
   - **2 Propuestas Artísticas Simultáneas (1 modelo por propuesta, fieles al personaje y sin oscurecer):** Al presionar "Crear Retrato Ahora", el sistema ejecuta en paralelo ambos motores preservando la luminosidad, paleta de colores, vestuario y escenario originales de la imagen del personaje (sin claroscuro sombrío ni duplicación falsa si uno falla):
     - _Propuesta 1 · Óleo Fine Art_ (**OpenAI** `gpt-image-1.5`, `input_fidelity: "high"` con foto de mascota + blueprint del personaje).
     - _Propuesta 2 · Detalle y Luminosidad_ (**Google Gemini**, priorizando `gemini-3.1-flash-image-preview` con edición directa sobre la imagen base del personaje reemplazando únicamente al animal por la mascota del cliente).
   - **Juez Automático de Calidad y Aprendizaje Continuo (`src/lib/ai-quality-judge.ts`):**
     - Antes de entregar cada propuesta al cliente, un evaluador rápido (`evaluatePortraitQuality` con `gemini-flash-lite-latest`, diseño *fail-open*) califica 4 dimensiones (`petFidelity`, `proportions`, `characterMatch`, `framing`). Si una propuesta puntúa debajo de `7/10` (o falla fidelidad/proporciones), el sistema ejecuta **1 auto-reintento inteligente** inyectando la corrección concreta del juez y conserva la versión con mejor puntaje.
     - **Aprendizaje por Elección y Feedback (`PATCH /api/jobs/[id]` + `GET /api/admin/ai-health`):** El cliente puede enviar feedback discreto en 1 clic (`no_match_pet`, `bad_proportions`, `too_dark`, `cropped_ears`) sin exponer nombres técnicos de proveedores. Las reglas aprendidas por personaje (`getLearnedCharacterPromptHints`) se inyectan automáticamente en futuras generaciones de ese personaje, y el Dashboard muestra Win-Rate (elegidas vs. compradas), puntaje promedio del Juez IA y autocorrecciones por proveedor.
   - **Prioridad Absoluta de la Mascota del Usuario y Personaje como Guía Temática:**
     - Antes de generar la obra, el sistema extrae la huella fisonómica exacta de la mascota del usuario (`extractPetIdentityFingerprint`: especie exacta perro/gato, raza, hocico, orejas, pelaje y mirada) y la coloca como **Prioridad #1 (Protagonista)** al inicio del prompt maestro, junto con el **bloqueo anatómico por especie** (`SPECIES-MATCHED ANATOMY LOCK`): todas las partes visibles del animal (cabeza, cuello, pecho y **patas/extremidades**) deben corresponder 100% a la especie y raza de la mascota subida (patas pequeñas y delicadas de gato para un gato, patas caninas de su raza para un perro, etc.), descartando siempre las patas o extremidades del animal de muestra del personaje.
     - El personaje o temática escogida (`character.prompt` o vestuario personalizado) actúa **únicamente como guía secundaria de vestuario, accesorios, iluminación y escenario** alrededor de la mascota del cliente, prohibiendo que coronas, sombreros o prendas oculten, deformen o reemplacen las orejas, el rostro o las facciones reales de la mascota.
     - Los prompts de catálogo (`character.prompt`) y el analizador de personajes (`/api/admin/analyze-character`) deben ser **100% neutros respecto a la especie** (`"the uploaded pet from the reference photo"`, nunca hardcodear `"cat"`, `"tabby cat"` o `"dog"` aunque la imagen de muestra del vestuario tenga un gato o un perro).
     - En el pipeline de generación (`src/lib/ai-providers.ts`), los endpoints de edición/generación de imágenes reciben como entrada visual (`image[]` / `inlineData`) **únicamente las fotografías de las mascotas subidas por el cliente** (`pet1Data` y `pet2Data`), evitando que la cara o especie del animal de muestra del vestuario de referencia contamine o reemplace al perro o gato real del usuario.
     - **Encuadre Completo de Cabeza, Orejas y Rostro para Lienzo en Bastidor (`1024x1536` vertical con 20-25% de aire superior):** Todo retrato individual se genera en proporción vertical de retrato (`1024x1536`) y retrato doble en horizontal (`1536x1024`), exigiendo explícitamente un plano medio-abierto (pecho hacia arriba) con un **margen libre obligatorio del 20% al 25% sobre la cabeza/orejas/corona** y 15% a los lados para que la cabeza, frente y orejas de cada mascota salgan **100% completas y sin recortes** al tensar el lienzo sobre el bastidor de madera.
4. **Elección de la Propuesta Favorita y Personalización del Cuadro:**
   - En el Paso 3, el cliente visualiza ambas propuestas lado a lado con sus miniaturas y selecciona 1 con un solo clic (`selectedVariantId`).
   - La propuesta elegida se proyecta de inmediato en el marco interactivo, el visor de lienzo y la lupa de inspección.
   - **Protección Anti-Fuga Comercial en 3 Capas y Marca de Agua Oficial Apolena:**
     1. **Capa 1 — Marca de Agua Quemada en Servidor (`sharp`) y Bóveda Master (`src/lib/server-watermark.ts`):**
        - Al finalizar la generación en el backend (`src/lib/queue.ts`), el servidor incrusta a nivel de bytes (con `sharp`) el logotipo oficial de Apolena (`public/logo.png`), un patrón diagonal repetitivo de seguridad y un sello inferior en todas las variantes enviadas al navegador (limitadas a máx. 1080 px JPEG 82%).
        - El navegador y el panel Network (DevTools) **jamás reciben la imagen original sin marca de agua** durante la vista previa; los archivos maestros limpios a resolución completa quedan resguardados exclusivamente en el servidor (`protectAndStoreJobVariants` / `resolveCleanMasterArtwork`).
     2. **Capa 2 — Visor Protegido en `<canvas>` (`src/components/ProtectedArtworkCanvas.tsx`) y Muestra Web:**
        - El visor principal en `/products/cuadros-personalizados` renderiza la obra dentro de un elemento `<canvas>` HTML5 en lugar de una etiqueta `<img>` expuesta, bloqueando el clic derecho (`onContextMenu`), el arrastre (`draggable={false}`) y pintando una capa adicional de protección sobre el buffer de píxeles.
        - El botón de descarga disponible en el estudio (`exportWatermarkedPreviewImage`) genera únicamente una **Muestra Digital con Marca de Agua** con el logotipo oficial de Apolena incrustado (resolución web máx. 900 px JPEG comprimido, no apta para impresión física en bastidor).
     3. **Capa 3 — Custodia del Archivo Master 300 DPI y Desbloqueo Post-Entrega (`completed` + `paid_full`):**
        - Al crearse una orden (`POST /api/orders`), el servidor vincula el archivo maestro limpio en `customizations.master_art_url`.
        - Los administradores en `/dashboard` siempre visualizan y descargan el archivo maestro limpio (`master_art_url`) para enviarlo a imprenta a 300 DPI.
        - Para el comprador (`/orders` y `/track/[trackingId]`), las APIs filtran y ocultan `master_art_url` mientras el pedido está en curso. Únicamente cuando la orden alcanza el estado **`delivered`** (o el estado histórico `completed`) con el 100% pagado (`payment_status === 'paid_full'`), el sistema desbloquea automáticamente el botón **"Descargar Recuerdo Digital HD (Sin Marca de Agua)"** como beneficio exclusivo post-compra.
   - El cliente selecciona la medida de imprenta (300 DPI) según la **Guía de Tamaños y Precios Oficial Apolena** (Tabla "PRICE AND SIZES"):
     - **Foto Lienzo - Estilo 3D (Bastidor de madera maciza incluido, +S/ 0.00):**
       - **20 × 30 cm (`size-20x30`):** Precio **S/ 160.00** | Precio Antes S/ 190.00 | Ahorras S/ 30.00. Ideal para espacios reducidos, repisas o escritorios.
       - **30 × 40 cm (`size-30x40`):** Precio **S/ 190.00** | Precio Antes S/ 210.00 | Ahorras S/ 20.00. Ideal para paredes pequeñas o composiciones tipo galería.
       - **40 × 60 cm (`size-40x60`):** Precio **S/ 210.00** | Precio Antes S/ 230.00 | Ahorras S/ 20.00. La medida más popular. Excelente visibilidad para salas y dormitorios.
       - **50 × 70 cm (`size-50x70`):** Precio **S/ 240.00** | Precio Antes S/ 270.00 | Ahorras S/ 30.00. Gran carácter y presencia sobre sofás y comedores.
       - **60 × 90 cm (`size-60x90`):** Precio **S/ 275.00** | Precio Antes S/ 295.00 | Ahorras S/ 20.00. Cuadro principal protagónico de gran impacto visual.
     - **Medidas Faltantes Desactivadas (`isAvailable: false`):**
       - `45 × 30 cm` (`size-45x30`): Desactivado (fuera de catálogo).
       - `75 × 50 cm` (`size-75x50`): Desactivado (fuera de catálogo).
       - `105 × 70 cm` (`size-105x70`): Desactivado (fuera de catálogo).
       - `120 × 80 cm` (`size-120x80`): Desactivado (fuera de catálogo).
     - **Opciones Oficiales de Marcos y Modificadores de Precio:**
       - **Foto Lienzo - Estilo 3D (`canvas-bastidor`):** + S/ 0.00 (Incluido).
       - **Marco Minimalista Negro / Natural / Blanco (`frame-minimalist-black`, `frame-minimalist-natural`, `frame-minimalist-white`):** + S/ 45.00.
       - **Marco Madera Gold (`frame-wood-gold`):** + S/ 55.00.
     - **Fórmula de Precio Total de Cuadro:**
       - `unit_price = precio_base_medida + modificador_marco` (Pago único del 100% al ordenar).
   - **Margen de Remangado para Bastidor de Madera (+4 cm en los 4 lados al descargar para imprenta):**
     - Cuando `pet_inscription.enabled === true` y exista `pet_inscription.pet_name`, la composición exportada debe reproducir exactamente el diseño definido en `/products/cuadros-personalizados`: tipografía Brush `font-brush` (`Kaushan Script`, con fallback a `Caveat`), texto blanco, esquina inferior derecha y diagonal de -6°/-7°. El nombre debe aparecer al descargar la muestra, el Archivo Maestro HD o el Recuerdo Digital HD. Si está desactivado o el nombre está vacío, no debe renderizarse texto de inscripción. La inscripción debe conservarse al usar remangado, alta resolución o cualquier medida de imprenta.
     - En todas las medidas (`20×30`, `30×40`, `40×60`, `50×70`, `60×90 cm`, etc.), al exportar o descargar el Archivo Maestro HD para imprenta desde el Dashboard Admin (`exportPrintReadyImage` / `resolvePrintBleedSpec` en `src/lib/print-export.ts` con `CANVAS_WRAP_BLEED_CM = 4`), se agregan automáticamente **+4 cm en cada uno de los 4 lados** (arriba, abajo, izquierda y derecha, sumando $+8\text{ cm}$ al ancho total y $+8\text{ cm}$ al alto total) con extensión continua en espejo (*Mirror Gallery Wrap*) para remangar el lienzo sobre el bastidor de madera sin recortar ni perder ninguna parte del retrato frontal. La exportación de imprenta no debe incluir líneas guía, marcas de encuadre ni elementos gráficos adicionales visibles.
     - **Recuerdo Digital HD del Cliente (post-entrega en `/orders` y `/track/[trackingId]`):** se descarga en alta resolución **sin el margen de remangado de +4 cm** (`bleedCm = 0`) e incluye el nombre de la mascota únicamente si el usuario lo activó (`pet_inscription.enabled === true`).
   - **Detalles del Producto y Material:** Los cuadros son elaborados en **lienzo de tela canvas**, tensados artesanalmente sobre bastidor de madera maciza (listos para colgar).
   - Al continuar a checkout, la obra elegida viaja en el borrador de orden (`apolena_checkout_draft`) como `generated_art_url`.
   - **Historial de Creaciones Guardadas (`GET /api/jobs` y `DELETE /api/jobs/[id]`):** Las creaciones recientes del usuario se sincronizan entre PostgreSQL y `localStorage` sin sobrescribir la lista al hidratar una creación individual. Al eliminar una creación desde la barra *"Mis creaciones guardadas"*, `DELETE /api/jobs/[id]` verifica propiedad y protege órdenes compradas: si no está vinculada a ningún `order_item`, la elimina definitivamente de `generation_jobs`; si ya fue comprada, marca `settings.dismissed_from_studio = true` para ocultarla del estudio sin afectar la orden ni su archivo maestro.

---

## 3. Contrato Extensible de Personalización en `OrderItem`

Para que Apolena escale a nuevas personalizaciones (ej. **marcos para cada cuadro**, textos grabados, empaques de regalo) sin requerir migraciones destructivas, cada `OrderItem` (`order_items`) almacena:

- `product_id`: Referencia al producto en `products`.
- `generation_job_id`: Referencia opcional al job de IA en `generation_jobs`.
- `pet_photo_url`: URL de la foto original de la mascota subida por el cliente.
- `generated_art_url`: URL de la imagen final fusionada aprobada por el cliente para fabricación.
- `customizations` (`Json`): Objeto estructurado y extensible con el snapshot inmutable de las opciones elegidas al momento de la compra:
  ```json
  {
    "theme_id": "inca-emperor",
    "theme_name": "Emperador Inca",
    "size_id": "size-l",
    "size_label": "50 × 70 cm (L)",
    "dpi": 300,
    "finish_mode": "full-bleed",
    "frame_id": "canvas-bastidor",
    "frame_name": "Lienzo en Bastidor de Madera",
    "pet_inscription": {
      "enabled": true,
      "pet_name": "Max",
      "style": "brush-white-diagonal"
    },
    "dedication_note": "Con todo el cariño para mamá en su cumpleaños.",
    "notes": "Ojos bien iluminados"
  }
  ```
- **Cálculo de Precio Unitario (`unit_price`):**
  $$\text{unit\_price} = \text{base\_price (según medida)} + \sum \text{price\_modifiers (marco, acabado, extras)}$$
