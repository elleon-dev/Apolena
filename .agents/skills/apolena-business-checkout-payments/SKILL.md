---
name: apolena-business-checkout-payments
description: Reglas de Negocio Oficiales para el Checkout, Esquema de Pago Total 100% al Ordenar, Métodos de Pago (Yape, Plin, Transferencia Bancaria) y Registro de Transacciones (payment_transactions) en Apolena.
---

# 💳 Reglas de Negocio Oficiales: Checkout y Pago 100% al Ordenar en Apolena

Este skill define la lógica financiera y de checkout inalterable de Apolena, basada en el modelo de **pago único del 100% al confirmar el pedido** (sin cobros pendientes contraentrega).

> [!IMPORTANT]
> **REGLA DE GUARDIA:** Si algún cambio solicitado por el usuario requiere modificar las reglas de este skill, el agente DEBE emitir una alerta explícita informando que se está alterando la lógica de negocio establecida y solicitar confirmación antes de aplicar el cambio.

---

## 1. Flujo de Checkout del Comprador

Una vez que el usuario genera y selecciona el retrato de su mascota:

1. **Carrito Multi-Producto y Flujo Único de Compra (`apolena_cart_v1`):**
   - Todos los productos (`Estilos Personalizados`, `Fotolienzo` y futuros productos) convergen en un solo flujo: botón `"Agregar al carrito"` → `CartProvider` + `CartDrawer` → botón `"Ir a pagar ahora"` hacia `/checkout`.
   - `/checkout` y `POST /api/orders` (`createOrderWithSplitPayment`) aceptan `items[]` (manteniendo 100% retrocompatibilidad con borradores de 1 ítem), aíslan los archivos de cada ítem en `orders/<orderId>/` con prefijos únicos (`item-2-*`, etc.), aplican un solo delivery y validan en servidor cupones y reglas `allow_coupon_stacking` sobre el carrito completo.
2. **Checkout como Invitado (sin registro obligatorio) y Flujo Autenticado:**
   - Para maximizar la conversión, cualquier visitante puede completar `/checkout` y generar su orden en `POST /api/orders` sin necesidad de registrarse ni iniciar sesión.
   - **Usuario autenticado:** conserva exactamente el flujo existente (`orders.buyer_id = sessionUser.id`, datos prellenados del perfil, acceso en `/orders`, edición mientras está `pending`, y descarga HD al completarse).
   - **Usuario invitado (`orders.buyer_id = null`):** no crea perfiles fantasma en `profiles`. La orden utiliza directamente los datos de contacto ingresados en el formulario (`order_shippings.name`, `phone`, `email`, dirección, documento y Pin GPS), dispara todos los correos transaccionales (`order_created_buyer`, `order_status_updated`, `order_created_admin`) usando `order_shippings.email` y se rastrea únicamente por `order_code` o `tracking_id` en `/track` y `/track/[trackingId]`.
   - En `/checkout`, si el visitante no tiene sesión activa se muestra una barra informativa opcional (*"Compra rápida como invitado · ¿Ya tienes cuenta? Iniciar sesión"*). Además, el formulario de `/checkout` auto-persiste en tiempo real en `localStorage` (`apolena_pending_checkout`: datos de entrega, pin GPS, comprobante, método de pago y voucher) para que el comprador no pierda lo escrito al editar un producto del carrito, volver atrás o iniciar sesión voluntariamente; se limpia automáticamente al completar la orden o cerrar sesión.
   - En `/checkout/success`, los pedidos de invitados muestran su `Order ID` con botón de copia y el CTA principal `Rastrear Orden en Vivo` (`/track/<order_code>`) sin mostrar `/orders`; los usuarios autenticados mantienen ambos CTAs (`Rastrear Orden en Vivo` y `Ver Mis Órdenes y Steps`).
   - En `/dashboard` y `OrderCustomerShippingCard`, las órdenes con `buyer_id = null` muestran el distintivo **`Invitado`**.
2. **Datos de Contacto y Ubicación para Delivery (`order_shippings`):**
   - Se solicita: Nombre completo (`name`), Teléfono/WhatsApp (`phone`), Email (`email`), Dirección exacta (`address`), Departamento (`department`), Provincia (`province`), Distrito / Ciudad (`district`), Referencia de ubicación (`reference`) y Documento (`document_type`: DNI/CE/RUC, `document_number`). Pre-llenados automáticamente con los datos del perfil activo.
   - **Mapa Interactivo con Pin Exacto (`DeliveryMapPicker`):** Incluye un mapa interactivo (con vista Satélite + Calles y Mapa de Calles, buscador de dirección, geolocalización GPS y auto-centrado por distrito) donde el usuario puede colocar o arrastrar un pin en su puerta exacta. Las coordenadas se guardan directamente en las columnas relacionales de PostgreSQL `order_shippings` (`latitude`, `longitude`, `map_url`), además de respaldarse en `customizations.delivery_location` y `order_shippings.reference`, mostrándose tanto al comprador (`/checkout`, `/orders`, `/track/[trackingId]`, email `order_created_buyer`) como al administrador (`/dashboard`, `EditOrderModal`, email `order_created_admin`).
3. **Datos de Comprobante (`order_invoices`):**
   - Selección de Boleta o Factura con sus datos respectivos.
4. **Cálculo de Importes en la Orden (`orders`) y Cupones de Descuento (`src/lib/coupons.ts`):**
   - `subtotal`: Suma de los `order_items`.
   - `discount_amount` (opcional vía cupón en `platform_settings.DISCOUNT_COUPONS`):
     - Soporta cupones por **porcentaje (`percentage`, 1%–100%)** o **monto fijo (`fixed`, S/)**, con controles opcionales de pedido mínimo (`minOrderAmount`), límite de usos (`maxUses` / `usedCount`), fecha de vencimiento (`expiresAt`) y estado `isActive`.
     - Validación en vivo en `POST /api/coupons/validate` (disponible en Estilos Personalizados Paso 3, Fotolienzo Paso 2 y `/checkout`, sincronizado vía `apolena_checkout_draft` y `apolena_cart_v1`).
     - **Regla de Alcance (`applyScope`) y Mejor Beneficio sin Acumulación (`resolveBestDiscountOrder` en `src/lib/pricing-discounts.ts`):**
       - **Alcance por defecto (`applyScope = "single_unit"`):** Todo cupón (incluyendo cortesías `-100%` y códigos de influencers) aplica por defecto a **1 sola unidad de 1 solo producto** del carrito (seleccionando automáticamente la unidad donde genera mayor ahorro neto extra). Si el comprador sube la cantidad a 2, 4 o 5 unidades en `CartDrawer` o `/checkout`, las unidades adicionales mantienen su precio promocional o regular vigente (evitando multiplicar el cupón gratis o con descuento sobre múltiples unidades con un solo uso). Opcionalmente, el admin puede configurar `"entire_order"` (*Todo el pedido / carrito*) en `/dashboard` → **Cupones** para campañas corporativas especiales.
       - La caja de cupón (`CouponInputBox`) **siempre permanece habilitada**, incluso cuando una medida tiene promoción de catálogo no acumulable (`allow_coupon_stacking = false`).
       - Si el ítem objetivo permite acumulación (`allow_coupon_stacking = true`) o no tiene promoción: el cupón se acumula normalmente sobre su precio promocional/regular (1 unidad en `single_unit`, o todo el subtotal en `entire_order`).
       - Si un ítem tiene promoción no acumulable (`catalog_discount_pen > 0 && allow_coupon_stacking === false`): el motor evalúa el cupón contra su **precio base sin esa promo** (y valida `minOrderAmount` contra el subtotal base del pedido).
         - Si el cupón ahorra **estrictamente más** que la promoción no acumulable en la unidad elegible: el cupón **reemplaza** la promoción únicamente en esa unidad (nunca se suman ambos). En `createOrderWithSplitPayment`, si `quantity > 1` en ese ítem y `applyScope === "single_unit"`, se separa automáticamente en 2 filas de `order_items` (1 unidad a precio lista con `catalog_discount_pen = 0` + `replaced_catalog_discount_pen`, y `quantity - 1` unidades con su precio promocional intacto) preservando exactamente `unit_price * quantity === subtotal` y `sum(item.subtotal) - discount_amount + shipping === total_amount`.
         - Si ningún ítem logra mayor ahorro que su promoción vigente: se mantienen todas las promociones sin consumir el cupón; en ingreso manual se explica el ahorro al cliente, en auto-aplicado `?coupon=` se omite silenciosamente y en servidor `createOrderWithSplitPayment` rechaza la solicitud sin incrementar `usedCount`.
     - **Revalidación automática y validación temprana autoritativa:** `CartProvider` y `/checkout` revalidan en vivo contra `POST /api/coupons/validate` cualquier cupón cacheado en `localStorage`; si fue eliminado, desactivado o vencido en `/dashboard`, se retira automáticamente antes de pagar mostrando un aviso claro con el nuevo total. Al emitir la orden (`POST /api/orders` → `createOrderWithSplitPayment`), el backend valida el cupón **antes** de subir activos a Storage y responde HTTP `400` con `code: "INVALID_COUPON"` (`OrderValidationError`), permitiendo al cliente limpiarlo de inmediato; además `/checkout` comprime el voucher en navegador (`máx. 1400 px`, JPEG 82%) para evitar errores `413` en móvil. Al aprobarse la orden, guarda el snapshot en `order_items.customizations.coupon` e incrementa `usedCount`.
     - **Órdenes de Cortesía (Cupón 100% / Total S/ 0.00):** Cuando el cupón cubre el 100% del total (`total_amount === 0`), `/checkout` oculta el bloque de Yape/Plin/Transferencia y no exige subir voucher; el servidor crea la orden en estado logístico `pending` con `payment_status = "paid_full"` y `payment_transactions[0].status = "verified"` (`verified_at = now`, `verified_by = null` por ser `@db.Uuid`), lista para que el administrador revise el arte y despache a fabricación.
     - Gestión completa para administradores en `GET/POST/PATCH/DELETE /api/admin/coupons` y pestaña dedicada **`Cupones`** en `/dashboard` (`src/components/AdminCouponsTab.tsx`).
   - `shipping_cost`: Costo de delivery según ubicación (obtenido de `platform_settings`; Lima Metropolitana = S/ 0.00 incluido, Provincias = S/ 20.00).
   - `total_amount`: $\max(0,\; \text{subtotal} - \text{discount\_amount} + \text{shipping\_cost})$.
   - `advance_amount`: $\text{total\_amount}$ (**100% del total** a pagar al confirmar la orden).
   - `remaining_amount`: $0$ (sin saldos pendientes contraentrega).

---

## 2. Métodos de Pago Soportados (`payment_method`)

Todos los pagos operan bajo modalidad verificable al confirmar el pedido usando exclusivamente:

- `yape`: Pago vía Yape (Número de celular y titular configurados en `platform_settings`).
- `plin`: Pago vía Plin (Número de celular y titular configurados en `platform_settings`).
- `bank_transfer`: Transferencia bancaria (Banco, Número de Cuenta, Código de Cuenta Interbancario `cci` y Nombre del Titular `holder_name` configurados por separado en `platform_settings`).

En el checkout (`/checkout`), cada dato se muestra en bloques interactivos individuales con botones de copiado rápido al portapapeles para evitar errores de digitación del comprador, acompañado del botón contextual de cierre asistido por WhatsApp (`WhatsappAssistButton`) que precarga el resumen y monto del pedido usando `platform_settings.ADMIN_NOTIFICATION_EMAILS.whatsapp_support`.

---

## 3. Ciclo de Pagos y Tabla `payment_transactions`

Cada nueva orden tiene un ciclo financiero de **pago único del 100%** respaldado en la tabla `payment_transactions` (manteniendo compatibilidad retroactiva en lectura y gestión para órdenes históricas creadas con `remaining_amount > 0`):

### Pago Único del 100% al Ordenar (`payment_stage = "advance_50"`)

- Al generar la orden en el checkout, el usuario abona el **100% del total** (`advance_amount = total_amount`, `remaining_amount = 0`) con Yape, Plin o Transferencia Bancaria.
- Se crea un registro en `payment_transactions` con:
  - `order_id`: ID de la orden.
  - `payment_stage`: `"advance_50"` (se conserva el identificador interno para mantener 100% compatibilidad de esquema y consultas con órdenes históricas).
  - `payment_method`: `"yape" | "plin" | "bank_transfer"`.
  - `amount`: Monto equivalente al **100% del total** (`total_amount`).
  - `operation_number`: Número de operación ingresado por el cliente (opcional).
  - `proof_image_url`: Captura o voucher de pago (requerido en checkout; visible con zoom y descarga para los administradores en `/dashboard`).
  - `status`: `"pending_verification"` (o `"verified"` una vez validado por el Admin).
- Estado de pago en `orders.payment_status`:
  - Inicia en `"partial_pending"` (Pago por verificar) al enviar la orden.
  - Cuando el Admin valida el pago (`verify_advance_50`), como `remaining_amount === 0`, `orders.payment_status` pasa automáticamente a **`"paid_full"` (100% Pagado)**.
- **Compatibilidad Retroactiva (Órdenes Históricas 50%/50%):**
  - Si una orden antigua posee `remaining_amount > 0`, la interfaz y `updateOrderAdminLifecycle` siguen mostrando el saldo pendiente y permitiendo la verificación en dos etapas (`partial_paid` → `paid_full` con `final_50`) sin errores ni pérdida de datos.

---

## 6. Cupones de Descuento, Comisiones a Influencers / Empresas y Liquidaciones

- **Persistencia:** Los cupones se almacenan en `platform_settings` (`DISCOUNT_COUPONS`) y las liquidaciones pagadas a socios en `platform_settings` (`COUPON_PAYOUTS`), con soporte para imagen opcional de campaña externalizada en Supabase Storage (`apolena-media/coupons/`).
- **Esquemas de Comisión Configurables por Cupón (`commissionType`):**
  - `none`: Cupón interno sin comisión.
  - `percentage`: Porcentaje sobre la **venta neta** (`subtotal - descuento`, sin incluir envío).
  - `fixed`: Monto fijo en Soles (`S/`) por cada conversión válida.
- **Regla de Conversión Válida (Comisionable):** Una orden genera comisión únicamente cuando cumple **todas** las condiciones:
  1. `payment_status === "paid_full"` (pago 100% verificado por administración).
  2. `status !== "cancelled"`.
  3. Venta neta `> S/ 0.00` (las cortesías de 100% = `S/ 0.00` no generan comisión).
- **Protección contra Doble Pago (`POST /api/admin/coupons/payouts`):** Cada liquidación registra `orderIds[]`, monto, método, N° de operación y voucher opcional; el backend rechaza (`409`) cualquier intento de volver a liquidar una orden ya pagada.
- **Atribución Automática por Enlace (`?coupon=CODIGO`):** `CouponUrlListener` guarda el código en `localStorage` (`apolena_pending_coupon`, vigencia 7 días) y `CouponInputBox` lo valida y auto-aplica automáticamente en Estilos Personalizados, Fotolienzo y Checkout.
- **Portal Privado de Solo Lectura para Socios (`/partner/[code]?key=<partnerToken>`):** Servido por `GET /api/partner/[code]` (no indexado en `robots.ts` ni SEO); muestra métricas, conversiones anonimizadas (cero PII de compradores) e historial de pagos recibidos.
