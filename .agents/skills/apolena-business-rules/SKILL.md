---
name: apolena-business-rules
description: Protocolo Central y Colección de Skills de Lógica de Negocio de Apolena. OBLIGATORIO consultar antes de realizar cualquier cambio funcional, de base de datos o arquitectónico en la plataforma.
---

# 🛡️ Protocolo Principal de Lógica de Negocio en Apolena

Este skill es la **referencia central e inalterable** para el desarrollo de funcionalidades, base de datos y refactorizaciones en **Apolena** (Plataforma de Productos Personalizados para Mascotas).

> [!CAUTION]
> **REGLA DE GUARDIA OBLIGATORIA DE CAMBIOS DE NEGOCIO:**
> Antes de realizar cualquier modificación en el código, el agente DEBE consultar los skills de negocio aplicables.
> Si una solicitud o cambio requiere modificar o romper alguna regla contenida en estos skills, el agente **NO DEBE APLICAR EL CAMBIO AUTOMÁTICAMENTE**.
> En su lugar, DEBE emitir una **alerta explícita al usuario** indicando:
>
> 1. Qué regla de negocio se estaría modificando.
> 2. Por qué el cambio solicitado afecta la lógica establecida.
> 3. Solicitar la aprobación explícita del usuario para actualizar el skill y la lógica de negocio.

---

## 📚 Skills de Dominio de Negocio Disponibles

### 🔐 Dominio 1: Autenticación, Perfiles y Control de Acceso (RBAC)

1. **`apolena-business-auth-rbac`:**
   - Autenticación persistida con Prisma (`profiles`) + Google OAuth.
   - Tres roles oficiales: `super_admin` (`nmoriano26@gmail.com` siempre `super_admin` con acceso total), `admin` (gestiona órdenes y usuarios con rol `user` y `admin`) y `user` (comprador/cliente).
   - Rutas privadas protegidas por Middleware y validación server-side:
     - `/orders`: Vista común para todo tipo de usuarios autenticados (`user`, `admin`, `super_admin`) donde visualizan su orden y su estado con steps (`1. Fabricación` → `2. En Camino` → `3. Entregado` → `Exitoso`).
     - `/dashboard` (y `/admin`): Dashboard privado **exclusivo** para `super_admin` y `admin` donde gestionan órdenes, usuarios y configuración de Apolena. Invisible e inaccesible para usuarios con rol `user`.

---

### 🎨 Dominio 2: Catálogo Escalable, Fusión IA y Personalizaciones Extensibles

2. **`apolena-business-catalog-customization`:**
   - Tablas centrales: `products`, `product_images`, `generation_jobs`.
   - Productos oficiales en pared (flujos independientes con componentes genéricos compartidos en `src/components/canvas/`):
     - **Cuadros Personalizados para Mascotas** (`slug: "cuadros-personalizados"`, ruta `/products/cuadros-personalizados`): flujo de 3 pasos con validación visual de mascota, selección de personaje y fusión IA dual (OpenAI + Gemini) con marca de agua en preview.
     - **Fotolienzo Personalizado** (`slug: "fotolienzo"`, ruta `/products/fotolienzo`): flujo de 2 pasos sin fusión IA para imprimir directamente la fotografía del cliente hasta `4096 px` (validación mínima `600×800 px`, adaptación automática vertical/horizontal/cuadrada, mismos precios y marcos, nombre opcional en el lienzo).
     - **Retrato a Lápiz** (`slug: "retrato-a-lapiz"`, ruta `/products/retrato-a-lapiz`): flujo de 2 pasos con dibujo hiperrealista a grafito fiel a la foto real, nombre caligráfico y dedicatoria opcional a 300 DPI.
     - **Cuadros Dúo (2 Mascotas)** (`slug: "cuadros-duo"`, ruta `/products/cuadros-duo`): producto independiente editable en Dashboard con 8 estilos precargados para 2 mascotas, carga de 2 fotos separadas o 1 foto grupal con asignación espacial Izquierda/Derecha y fusión vertical 2:3.
   - **Arquitectura Extensible de Personalización:**
     - `products.customization_schema` (JSONB) define los grupos de opciones disponibles para ese tipo de producto (ej. hoy: `size` [XL, L, M, Square, S] y `finish_mode` [lienzo completo, con paspartú]; mañana: `frame_style` [Marco de Madera Roble, Marco Negro Mate, Marco Dorado, Sin Marco], dedicatoria, etc.).
     - `order_items.customizations` (JSONB) congela el snapshot exacto de las personalizaciones elegidas + `generation_job_id` + `generated_image_url` + recargos adicionales por personalización (`frame_price`, `size_price`).

---

### 💳 Dominio 3: Checkout y Pago Total 100% al Ordenar

3. **`apolena-business-checkout-payments`:**
   - Tablas centrales: `orders`, `payment_transactions`, `platform_settings`.
   - **Regla de Pago Total 100% al Ordenar:**
     - El usuario abona el **100% del `total_amount`** (`advance_amount = total_amount`, `remaining_amount = 0`) al confirmar la orden mediante **Yape**, **Plin** o **Transferencia Bancaria** (`yape`, `plin`, `bank_transfer`) adjuntando código de operación y/o captura de comprobante.
     - Se mantiene compatibilidad retroactiva de lectura y cierre para órdenes históricas creadas con `remaining_amount > 0`.
   - Toda transacción queda registrada en `payment_transactions` indicando su etapa (`payment_stage: "advance_50" | "final_50"`), método, monto y estado de verificación.

---

### 🚚 Dominio 4: Logística, Tracking ID y Máquina de Estados (3 Pasos + Cierre Exitoso)

4. **`apolena-business-logistics-tracking`:**
   - Tablas centrales: `orders`, `order_shippings` (con coordenadas GPS `latitude`, `longitude`, `map_url`), `order_packages`, `order_items`.
   - **Tracking ID Único (`tracking_id`):** Cada orden genera un código único de seguimiento público y amigable (ej. `APO-2026-XXXXXX`) con el cual el usuario puede rastrear su pedido en tiempo real.
   - **Flujo de Tracking en 3 Pasos Operativos + Culminación Exitosa:**
     1. **Paso 1 — Fabricación (`manufacturing`):** El cuadro personalizado está en impresión 300 DPI, enmarcado y control de calidad.
     2. **Paso 2 — En Camino (`in_transit`):** El paquete ha salido del taller hacia la dirección de delivery del cliente.
     3. **Paso 3 — Entregado (`delivered`):** El producto fue entregado en manos del cliente.
   - **Culminación del Proceso (`completed` / Exitoso):**
     - Una vez entregado el producto (`delivered`) y confirmado el pago total del **100%** (`payment_status = "paid_full"`), el estatus de la orden cambia a **`completed` ("Exitoso")**, culminando el ciclo de vida de la orden y desbloqueando el Recuerdo Digital HD.

---

### 📧 Dominio 5: Notificaciones por Email, Facturación, Reseñas y Configuración

5. **`apolena-business-notifications-invoicing`:**
   - Tablas centrales: `email_queue`, `order_invoices`, `reviews`, `platform_settings`, `newsletter_subscribers`.
   - **Doble Notificación Obligatoria al Crear Orden:**
     1. Email al **Usuario comprador** confirmando su orden exitosa, resumen del pago total (100%), dirección/Pin GPS de entrega y su `tracking_id`.
     2. Email a los **Administradores** notificando la nueva orden, archivo HD para fabricación, datos de contacto/ubicación (con enlace al Pin GPS en Google Maps) y comprobante de pago.
   - Todos los correos se encolan en `email_queue` con soporte de reintentos (`attempts`, `max_attempts`, `last_error`).

---

## Skills por Producto y Componentes Genéricos Compartidos

- **Producto #1 — `apolena-product-cuadros-personalizados`:** Flujo completo de inicio a fin de **Estilos Personalizados** (`/products/cuadros-personalizados`).
- **Producto #2 — `apolena-product-fotolienzo`:** Flujo completo de inicio a fin de **Fotolienzo Personalizado** (`/products/fotolienzo`).
- **Componentes Compartidos — `apolena-shared-components`:** Matriz de Impacto Cruzado obligatoria para advertir antes de editar componentes compartidos (`src/components/canvas/*`, `canvas-visuals.ts`, `CouponInputBox`, `Header`, `Footer`, `print-export.ts`, `checkout`) qué otros productos se verán afectados.
