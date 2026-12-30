---
name: apolena-business-logistics-tracking
description: Reglas de Negocio Oficiales para la Logística, Tracking ID único, Tablas de Órdenes (orders, order_shippings, order_packages, order_items) y Máquina de Estados de 3 Pasos (Fabricación -> En Camino -> Entregado) + Culminación en Exitoso (completed) en Apolena.
---

# 🚚 Reglas de Negocio Oficiales: Logística, Tracking ID y Máquina de Estados en Apolena

Este skill define la arquitectura de órdenes, paquetes y el flujo de seguimiento por `tracking_id` en Apolena.

> [!IMPORTANT]
> **REGLA DE GUARDIA:** Si algún cambio solicitado por el usuario requiere modificar las reglas de este skill, el agente DEBE emitir una alerta explícita informando que se está alterando la lógica de negocio establecida y solicitar confirmación antes de aplicar el cambio.

---

## 1. Identificadores de Orden y `tracking_id`

Toda orden generada en `orders` posee:

- `id`: UUID interno.
- `order_code`: Código correlativo legible de orden (ej. `ORD-2026-0001`). **Identificador principal mostrado al comprador inmediatamente después de generar la orden** (en la pantalla de éxito de `/checkout` y en el correo `order_created_buyer`), ya que el `tracking_id` puede ser modificado por administración al momento de despachar con el courier.
- `tracking_id`: Código único e indexado de seguimiento (ej. `APO-2026-849201`), editable por el administrador al registrar la empresa courier y enviado al cliente por correo electrónico (`order_status_updated`) al despachar (`in_transit`) o actualizar el Tracking ID definitivo.
- **Rastreo Dual (`order_code` + `tracking_id` + guía courier) para Invitados y Registrados:** Cualquier usuario (incluyendo compradores invitados con `orders.buyer_id = null`) puede consultar el progreso de su orden en `/track` y `/track/[trackingId]` (resuelto por `findOrderByTrackingId`) ingresando indistintamente su **Código de Orden (`Order ID`)**, su **Tracking ID** o su número de guía courier. Todas las actualizaciones logísticas notifican al correo registrado en `order_shippings.email`.
- **Aislamiento de Órdenes de Invitados (`buyer_id = null`):** Las órdenes de invitados no aparecen en `/orders`, no admiten edición vía `PATCH /api/orders/[id]` y mantienen `canDownloadHdMaster = false` en `/api/orders/track/[trackingId]` (solo el propietario autenticado con `sessionUser.id === order.buyer_id` desbloquea el maestro HD). En `/dashboard` se identifican con el badge **`Invitado`**.

---

## 1.1. Tiempos Oficiales de Entrega

- **Envíos a Lima Metropolitana:** Tu pedido llegará en **3 a 5 días hábiles** luego de realizada la compra.
- **Envíos a provincia y otros distritos:** Tu pedido llegará en **5 a 7 días hábiles** luego de realizada la compra.

---

## 2. Máquina de Estados Oficial y Flujo Guiado Obligatorio (`Pendiente` → `En Fabricación` → `En Camino` → `Entregado`)

El seguimiento visual (`OrderTrackingStepper`, adaptable automáticamente según `resolveOrderFulfillmentMode`: `wall_art`, `physical_generic` o `digital_only`) y los cards KPI superiores del Dashboard (`/dashboard`: `Pendientes` | `En Fabricación` | `En Camino` | `Entregados` | `Canceladas` | `Volumen Total Órdenes`, con filtro dinámico por producto que cubre **Retratos Artísticos**, **Fotolienzo** y cualquier producto futuro multi-familia) operan sobre **4 estados lineales con transiciones estrictamente guiadas** más el estado de excepción `cancelled` (en el encabezado del expediente de orden, los tags `Pendiente`, `En Fabricación` y `En Camino` son solo informativos/no clicables; únicamente el tag `Entregado` es clicable cuando la orden está `En Camino`, abriendo un modal de confirmación). `Volumen Total Órdenes` se calcula mediante `computeOrderDashboardMetrics` (`src/lib/orders-metrics.ts`) con 2 decimales exactos (`formatMoney(totalRevenuePen, "PEN")`) y excluye siempre las órdenes con `status === "cancelled"` o `payment_status === "refunded"`:

### Estado 1 — Pendiente (`status = "pending"`) — Estado Inicial Obligatorio

- **Regla Inalterable:** Toda orden recién creada (`createOrderWithSplitPayment` en `src/lib/db-service.ts`, `@default("pending")` en `orders`, `order_packages` y `order_items`) nace en **`status = "pending"`** con `manufacturing_started_at = null`.
- **Edición habilitada para el cliente autenticado solo en `pending`:** Desde `/orders`, el dueño registrado de la orden (`order.buyer_id === user.id`) puede abrir `EditOrderModal` (`mode="buyer"`, `PATCH /api/orders/[id]` → `updateOrderByBuyer`) únicamente mientras `status === "pending"` para corregir sus datos de contacto/entrega/Pin GPS y, si el pago aún no está verificado (`payment_status !== "paid_full"`), subir un nuevo comprobante adicional (que ingresa como `"pending_verification"` y se aísla en `orders/<orderId>/`). Al pasar a `manufacturing`, la edición queda bloqueada para el cliente tanto en UI como en backend. Las órdenes de invitados (`buyer_id = null`) solo pueden ser editadas por administración.
- **Verificación de pago:** Al verificar el pago del 100% (`payment_status = "paid_full"`), el Paso 01 (`Pendiente`) pasa inmediatamente a **Completado** mostrando la fecha/hora exacta de verificación (`verified_at`) y habilita el despacho al proveedor.

### Estado 2 — En Fabricación (`status = "manufacturing"`)

- **Disparador único:** Se activa automáticamente **al enviar el correo de orden de fabricación con ficha técnica e imagen HD (+4 cm) al proveedor/fabricador** (`POST /api/admin/orders/[id]/send-to-supplier`).
- **Descripción para el usuario:** _"En fabricación — Estamos imprimiendo y preparando el cuadro personalizado de tu mascota con acabado de galería."_
- Timestamps asociados: `manufacturing_started_at`.

### Estado 3 — En Camino (`status = "in_transit"`)

- **Disparador único y bloqueo secuencial estricto:** El modal y tarjeta **Empresa Courier y Despacho** (`EditTrackingModal`, validado con `react-hook-form` + `zod` + `FormInput`, exigiendo Tracking ID, fecha estimada de entrega y celular del chofer en transporte propio o operador + guía/teléfono en courier externo) permanecen **bloqueados mientras la orden está en `pending` o mientras falten ítems por confirmar como `Recibido en Oficina` (`ready_at_hub`)**. Solo cuando todos los ítems están en oficina Apolena se habilita el botón único del paso actual (**`Registrar Courier y Despachar`**) para pasar la orden a `in_transit`.
- **Descripción para el usuario:** _"En camino — Tu pedido ya salió de nuestro taller hacia tu dirección de entrega."_
- Timestamps asociados: `shipped_at`.

### Estado 4 — Entregado (`status = "delivered"`) — Cierre Final

- **Disparador único:** El administrador hace clic en el tag **`Entregado`** (habilitado solo cuando la orden está `in_transit`) y confirma en el modal de confirmación (`ConfirmModal`).
- **Descripción para el usuario:** _"Entregado — Pedido entregado en tu dirección o agencia asignada."_
- **Cierre automático:** Cuando `status === "delivered"` (o el estado histórico `"completed"`) **Y** `payment_status === "paid_full"`, la orden se considera culminada: registra `delivered_at` y `completed_at`, habilita al usuario para dejar su reseña en `reviews` y desbloquea automáticamente la descarga del **Recuerdo Digital HD (sin marca de agua, sin el margen de +4 cm de imprenta y con el nombre de la mascota únicamente si el cliente lo activó)**.
- Las órdenes históricas en estado `completed` se agrupan y cuentan junto con `delivered` en los KPIs y filtros de `/dashboard` y `/orders`.

### Estado de Excepción — Cancelada / Reembolsada (`status = "cancelled"` y/o `payment_status = "refunded"`)

- **Disparadores:** Anulación manual por administración (`cancel_order`) **o** recepción automática de webhook de reembolso de pasarela (`refund.creation.succeeded` → `markIntentRefundedFromWebhook` en `src/lib/payments/payment-orchestrator.ts`).
- **Transición automática por reembolso:** Cuando llega un reembolso de pasarela sobre una orden que aún no fue entregada (`status` distinto de `delivered` / `completed`), la transacción marca `payment_intents.status = "refunded"`, `payment_transactions.status = "refunded"`, `orders.payment_status = "refunded"` y transiciona atómicamente `orders.status`, `order_packages.status` y `order_items.status` a **`"cancelled"`**, emitiendo además `broadcastAdminOrderEvent` para refrescar `/dashboard` en tiempo real. Si una orden ya entregada recibe un reembolso posterior, conserva su historial logístico (`delivered`/`completed`) marcando `payment_status = "refunded"`.
- **Conteo KPI y filtros (`/dashboard`, `/orders`, `/track`):** Las órdenes canceladas o reembolsadas jamás se cuentan en `Pendientes`, `Atención Prioritaria` ni `Volumen Total Órdenes`; se agrupan en el KPI y filtro dedicado **`Canceladas`** y muestran el estado **`Cancelada · Reembolsada`** en tarjetas, `OrderTrackingStepper`, `OrderFinanceBillingCard` y vistas de cliente.

---

## 3. Sincronización entre `orders`, `order_packages` y `order_items`

- Aunque Apolena inicia vendiendo cuadros personalizados despachados desde su propio estudio, la estructura incluye `order_packages` y `order_items` (como en `iubizon`) para permitir:
  - Despachar múltiples cuadros o productos personalizados en uno o varios paquetes.
  - Escalar en el futuro a múltiples talleres o proveedores aliados sin rediseñar la base de datos.
- Cuando el administrador actualiza el paso logístico de la orden (`manufacturing` → `in_transit` → `delivered` → `completed`), se sincroniza el estado en `order_packages` y `order_items` dentro de una misma transacción Prisma (`prisma.$transaction`).

---

## 4. Edición de Tracking ID y Gestión de Empresa Courier

Los administradores pueden editar el `tracking_id` generado y gestionar los datos del operador logístico a través del modal de Tracking & Courier (`EditTrackingModal`):

- **Edición de `tracking_id`:**
  - Puede ser personalizado por el administrador.
  - La plataforma valida de forma obligatoria que el nuevo `tracking_id` sea único en toda la base de datos (tanto en PostgreSQL como en el almacenamiento de desarrollo) antes de persistirlo.
- **Modalidades de Despacho:**
  1. **Transporte Propio Apolena:** Se marca que el transporte es realizado directamente por el equipo interno de Apolena (`courier = "Apolena (Transporte Propio)"`), permitiendo registrar el celular del repartidor (`carrier_phone`), fecha estimada de entrega (`estimated_delivery`) e instrucciones de entrega (`notes`).
  2. **Empresa Courier Externa:** Con accesos directos para couriers en Perú (`Shalom`, `DiDi Entrega`, `inDrive`, `Olva Courier`, `Uber Flash`, u otro operador), registrando:
     - Nombre del operador (`courier`).
     - Nro. de guía o código de envío (`tracking_number`).
     - Enlace web de seguimiento (`tracking_url`).
     - Teléfono de contacto (`carrier_phone`).
     - Fecha estimada de entrega (`estimated_delivery`).
- **Transición inmediata a "En Camino":** El modal incluye la opción de avanzar la orden de `manufacturing` a `in_transit` al momento de registrar los datos del despacho, sincronizando `orders`, `order_packages` y `order_items`.
- **Visibilidad:** Los datos del courier se exponen en las tarjetas de órdenes del dashboard (`/dashboard`), en el expediente completo de la orden, en el listado de pedidos del cliente (`/orders`) y en la página pública de rastreo (`/track/[trackingId]`).

---

## 5. Despacho a Fabricación (Proveedor / Taller)

Una vez que el pago total del 100% de una orden está verificado (`payment_status === "paid_full"`), el Dashboard Administrativo habilita la tarjeta dedicada **`DESPACHO A FABRICACIÓN (PROVEEDOR)`** (ubicada junto a `FINANZAS (PAGO 100%) Y FACTURACIÓN`):

- **Condición obligatoria:** Bloqueada mientras `payment_status !== "paid_full"` (validado tanto en UI como en backend `POST /api/admin/orders/[id]/send-to-supplier`).
- **Modal de Despacho (`src/components/SendToSupplierModal.tsx`):**
  - Prellena automáticamente el correo del proveedor desde `platform_settings.ADMIN_NOTIFICATION_EMAILS.supplier_email` (editable desde Parámetros Operativos en `/dashboard`; por defecto `mariano260996@gmail.com`), asunto estructurado y ficha técnica completa (código de orden, tracking ID, medida visible, medida total de impresión con +4 cm por lado a 300 DPI, marco, acabado, nombre de mascota si aplica, dedicatoria y datos de entrega con Pin GPS).
  - Genera y sube directamente a Supabase Storage (`POST /api/admin/orders/[id]/print-upload-url` → `orders/<orderId>/print-ready/*`) los **Archivos Maestros HD con +4 cm de remangado** sin límite de 3 MB / 4.5 MB serverless, enviándolos a Resend como adjuntos remotos `path` junto con enlaces directos de descarga HD en el cuerpo del correo. Soporta seleccionar 1, varios o todos los ítems de una orden multi-producto en un mismo correo (`itemIds[]`).
- **Trazabilidad Escalable y Transición Automática a Fabricación:** Cada envío se registra en `email_queue` (`template = "supplier_production_order"`), guarda `production_dispatch` (último despacho) junto con `production_dispatch_history` (historial auditable) dentro de `order_items.customizations`, y **si la orden estaba en `pending`, la transiciona automáticamente a `manufacturing`**.
- **Órdenes Multi-Producto (Carrito + Consolidación en Oficina Apolena):**
  - Cada producto (`order_items`) tiene su propio estado independiente: `pending` (Pendiente de taller) → `manufacturing` (En fabricación en su taller, disparado con `itemId` en `POST /api/admin/orders/[id]/send-to-supplier`) → `ready_at_hub` (**Listo en oficina Apolena**, marcado vía `PATCH /api/admin/orders/[id]` con `action = "update_item_status"` y registrado en `customizations.hub_consolidation`) → `in_transit` → `delivered`.
  - Cuando el primer ítem pasa a fabricación, la orden pasa a `manufacturing` preservando el estado individual de los demás ítems.
  - Al consolidar todos los productos en oficina Apolena, el administrador despacha **1 solo envío consolidado** (Courier externo o Transporte Propio Apolena) con 1 solo `tracking_id`, sincronizando orden, paquete y todos los ítems a `in_transit` y luego `delivered`.
  - El expediente del Admin (`OrderMultiItemPanel`), `/orders` y `/track/[trackingId]` (`OrderItemsProgressList`) muestran el estado individual de cada producto y el contador de consolidación en oficina Apolena (`X/N`).

---

## 6. Diferenciación Modular de Órdenes por `product_type`

- Toda orden se clasifica mediante la columna indexada `order_items.product_type` (`"cuadros_personalizados"` | `"fotolienzo"` | futuros tipos), resuelta mediante `getOrderProductType(order)` en `src/components/admin/orders/types.ts`.
- **Dashboard (`/dashboard`):** Incluye filtro dedicado por tipo de producto (`Todos los productos`, `Estilos Personalizados`, `Fotolienzo`), badge visual (`OrderProductBadge`) y arquitectura modular:
  - **Compartidos (`src/components/admin/orders/shared/`):** Cliente/GPS, Finanzas 100%/Vouchers/Comprobante, Despacho a Proveedor, Courier y Dedicatoria.
  - **Aislados por producto (`src/components/admin/orders/products/<slug>/`):** Resumen en tarjeta y ficha técnica de imprenta propios (ej. `cuadros-personalizados/` con retrato IA + foto original de mascota + temática; `fotolienzo/` con foto HD directa + orientación + resolución + descarga directa de foto original), despachados mediante `ORDER_PRODUCT_REGISTRY` (`src/components/admin/orders/orderProductRegistry.ts`) y adaptados en `SendToSupplierModal.tsx`.
- **Vistas de cliente (`/orders` y `/track/[trackingId]`):** Muestran `OrderProductBadge` y textos específicos por `product_type`.
