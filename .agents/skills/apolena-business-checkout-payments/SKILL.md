---
name: apolena-business-checkout-payments
description: Reglas de Negocio Oficiales para el Checkout, Esquema de Pago Total 100% al Ordenar, Arquitectura Multiproveedor y Multimoneda (Culqi activo y pasarelas futuras), Órdenes de Cortesía y Registro de Transacciones (payment_transactions) en Apolena.
---

# Reglas de Negocio Oficiales: Checkout y Pago 100% al Ordenar en Apolena

Este skill define la lógica financiera y de checkout inalterable de Apolena, basada en el modelo de **pago único del 100% al confirmar el pedido** (sin cobros pendientes contraentrega).

> [!IMPORTANT]
> **REGLA DE GUARDIA:** Si algún cambio solicitado por el usuario requiere modificar las reglas de este skill, el agente DEBE emitir una alerta explícita informando que se está alterando la lógica de negocio establecida y solicitar confirmación antes de aplicar el cambio.

---

## 1. Flujo de Checkout del Comprador

Una vez que el usuario genera y selecciona el retrato de su mascota:

1. **Carrito Multi-Producto y Flujo Único de Compra (`apolena_cart_v1` + `/cart/[cartId]`):**
   - Todos los productos (`Estilos Personalizados`, `Fotolienzo` y futuros productos) convergen en un solo flujo: botón `"Añadir al carrito"` → `CartProvider` → página dedicada `/cart` (y alias `/checkout`, sin drawer lateral).
   - Al cargar `/cart` con ítems (autenticado o invitado), se sincroniza automáticamente con `lead_recovery_carts` (`POST /api/lead-capture`) y la URL se actualiza silenciosamente a **`/cart/<UUID>`** (`src/app/cart/[cartId]/page.tsx`) con botón **`Compartir carrito`** para retomar el avance o compartirlo en cualquier dispositivo sin duplicar cantidades al recargar. Los enlaces de recuperación de correos y Dashboard apuntan a `/cart/<UUID>` (manteniendo compatibilidad con `/checkout?recover=<UUID>`).
   - `/cart`, `/checkout` y `POST /api/orders` (`createOrderWithSplitPayment`) aceptan `items[]` (manteniendo 100% retrocompatibilidad con borradores de 1 ítem), aíslan los archivos de cada ítem en `orders/<orderId>/` con prefijos únicos (`item-2-*`, etc.), aplican un solo delivery y validan en servidor cupones y reglas `allow_coupon_stacking` sobre el carrito completo.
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
     - **Revalidación automática y validación temprana autoritativa:** `CartProvider` y `/checkout` revalidan en vivo contra `POST /api/coupons/validate` cualquier cupón cacheado en `localStorage`; si fue eliminado, desactivado o vencido en `/dashboard`, se retira automáticamente antes de pagar mostrando un aviso claro con el nuevo total. Al emitir la orden (`POST /api/payments/charge` o `POST /api/orders` de cortesía), el backend valida el cupón **antes** de subir activos a Storage y responde HTTP `400` con `code: "INVALID_COUPON"` (`OrderValidationError`), permitiendo al cliente limpiarlo de inmediato; al aprobarse la orden, reserva y confirma el cupo atómicamente (`reserveCouponUsageTx`) y guarda el snapshot en `order_items.customizations.coupon`.
     - **Órdenes de Cortesía (Cupón 100% / Total S/ 0.00):** Cuando el cupón cubre el 100% del total (`total_amount === 0`), `/checkout` oculta el selector de pasarelas en línea y procesa la orden directamente contra `POST /api/orders` con `payment_method = "courtesy"`; el servidor valida autoritativamente el total en S/ 0.00 desde PostgreSQL y crea la orden en estado logístico `pending` con `payment_status = "paid_full"` y `payment_transactions[0].status = "verified"` (`verified_at = now`, `verified_by = null` por ser `@db.Uuid`), lista para que el administrador revise el arte y despache a fabricación.
     - Gestión completa para administradores en `GET/POST/PATCH/DELETE /api/admin/coupons` y pestaña dedicada **`Cupones`** en `/dashboard` (`src/components/AdminCouponsTab.tsx`).
   - `shipping_cost`: Costo de delivery según ubicación (obtenido de `platform_settings`; Lima Metropolitana = S/ 0.00 incluido, Provincias = S/ 20.00).
   - `total_amount`: $\max(0,\; \text{subtotal} - \text{discount\_amount} + \text{shipping\_cost})$.
   - `advance_amount`: $\text{total\_amount}$ (**100% del total** a pagar al confirmar la orden).
   - `remaining_amount`: $0$ (sin saldos pendientes contraentrega).

---

## 2. Arquitectura Multiproveedor, Multimoneda y Métodos de Pago (`payment_method`)

Apolena opera con una arquitectura extensible basada en adaptadores (`src/lib/payments/`) que permite conectar múltiples pasarelas de pago sin alterar el flujo de órdenes ni los precios autoritativos del servidor:

- **Adaptadores registrados (`src/lib/payments/registry.ts`):**
  - `culqi`: **Activo** mediante `Culqi Checkout v4` + `Culqi 3DS` + `POST https://api.culqi.com/v2/charges` (`src/lib/payments/providers/culqi.ts`). Soporta tarjetas de crédito/débito, Yape automático en `PEN` hasta `S/ 2,000.00` (sin cuotas) y cuotas en tarjeta; credenciales y `webhookSecret` cifrados con AES-256-GCM en `api_integrations` (`CULQI_SECRET_KEY`, `publicKey`, `webhookSecretEncrypted`, modos Sandbox `sk_test_`/`pk_test_` y Producción `sk_live_`/`pk_live_`). En entornos no productivos (`localhost` y Previews de Vercel, `VERCEL_ENV !== "production"`), si se definen `CULQI_SANDBOX_PUBLIC_KEY` y `CULQI_SANDBOX_SECRET_KEY` (y opcionalmente `CULQI_SANDBOX_WEBHOOK_SECRET`), tienen prioridad automática sobre las llaves Live de BD; si no se definen y la BD contiene llaves Live, el adaptador bloquea cobros Live en dev/preview (`live_blocked_in_dev`, salvo `ALLOW_LIVE_CULQI_IN_DEV=true`). En Producción (`VERCEL_ENV === "production"`), `CULQI_SANDBOX_*` siempre se ignora.
  - `paypal`, `mercadopago`, `pagoefectivo`: Adaptadores tipados en `src/lib/payments/providers/stubs.ts`, listos para implementar sin cambiar `/checkout` ni `/api/payments/charge`.
  - `courtesy`: Orden de cortesía autorizada únicamente cuando el cálculo autoritativo de servidor resulta en `S/ 0.00`.
- **Multimoneda (`src/lib/payments/currencies.ts`):**
  - Moneda por defecto: **`PEN`** (Soles Peruanos). `ACTIVE_PUBLIC_CURRENCIES` habilita inicialmente `PEN` mientras el backend, cotizador (`computeAuthoritativeCheckoutQuote`), adaptadores, `payment_transactions.currency`, `/checkout/success`, `/orders`, `/track` y Meta CAPI ya soportan conversión y registro en monedas adicionales (como `USD`).
- **Seguridad, Atomicidad End-to-End (Saga + `payment_intents` + Outbox) e Idempotencia:**
  - `POST /api/payments/quote` y `POST /api/payments/charge` recalculan en el servidor precios, promociones vigentes, cupones y envío desde PostgreSQL (`computeAuthoritativeCheckoutQuote`), sobrescribiendo precios y snapshots de descuento recibidos del cliente; en `/checkout`, si el total oficial cambió respecto a lo mostrado en pantalla, se detiene y alerta antes de abrir la pasarela.
  - **Tabla `payment_intents` e Idempotencia Distribuida (`src/lib/payments/payment-orchestrator.ts`):** Antes de cobrar en pasarela, el servidor aísla los activos en Supabase Storage (`prepareOrderAssetsBeforePayment`) y abre una transacción PostgreSQL (`acquireOrResumePaymentIntent`) con bloqueo `SELECT ... FOR UPDATE` sobre `payment_intents.idempotency_key` (`UNIQUE`), evitando dobles cobros incluso entre múltiples instancias de Vercel Serverless. En reintentos 3DS (`requires_action`), reutiliza el snapshot y montos congelados sin re-subir imágenes ni fallar sobre `maxUses` del cupón ya reservado; al cancelar 3DS, `POST /api/payments/cancel` libera el cupón al instante.
  - **Reserva Atómica de Cupones (`reserveCouponUsageTx` / `releaseCouponUsageTx`):** El cupo del cupón (`DISCOUNT_COUPONS`) se bloquea y reserva con `SELECT ... FOR UPDATE` en PostgreSQL dentro de la misma transacción previa al cobro (tanto en `POST /api/payments/charge` como en `POST /api/orders` de cortesía). Si el pago es rechazado, falla o expira, el cupo se libera automáticamente.
  - **Outbox Transaccional y Compensación Automática (Saga):** Tras aprobar la pasarela (`authorized_pending_order`), una única `prisma.$transaction` (`materializeOrderInTransaction`) crea la orden completa (`paid_full`), `payment_transactions` (`verified`), los correos en `email_queue` (`status = "pending"`) y marca `payment_intents.status = "succeeded"`, despachando los correos externos después del commit (`runPostOrderSideEffects`). Si la base de datos fallara tras el cobro, la Saga ejecuta reembolso compensatorio automático en la pasarela (`adapter.refund` → `POST /v2/refunds` en Culqi) o marca `needs_reconciliation` con alerta urgente al administrador.
  - **Auto-reconciliación y Webhooks (Fail-Closed + Verificación Live):** `POST /api/payments/webhooks/[provider]` exige `webhookSecret` configurado (acepta `?secret=`, `Authorization: Basic`, `Authorization: Bearer` y `x-culqi-webhook-secret` con comparación `timingSafeEqual`), verifica el cargo en vivo contra `GET /v2/charges/{id}` (confirmando `paid`, `amount_minor` y `currency`) antes de recuperar órdenes (`authorizeIntentFromWebhookAndFinalize`) y sincroniza reembolsos atómicamente (`markIntentRefundedFromWebhook`: marca `payment_status = "refunded"`, transiciona `orders`, `order_packages` y `order_items` a `"cancelled"` cuando aún no han sido entregados, libera el cupón una sola vez y emite evento realtime a `/dashboard`); además `reconcilePaymentIntents()` corre dentro del cron `/api/cron/cleanup-unpurchased-jobs` y manualmente en `POST /api/admin/payments/reconcile`.
  - Redirección a `/checkout/success` tras pago verificado y `/checkout/failed` con detalle de rechazo, sugerencias de solución y flujo de reintento (`?retry=1`) conservando carrito y formulario.
- **Cierre Asistido por WhatsApp y Pago Manual Administrativo (`yape`, `plin`, `bank_transfer`):**
  - En `/checkout`, los métodos manuales permanecen ocultos en el flujo online (exclusivo Culqi + cortesía 100%), pero el comprador dispone del botón `¿Prefieres pedirlo por WhatsApp?` que respalda su carrito completo, dirección, Pin GPS y cupón en `lead_recovery_carts` (`source = "whatsapp_checkout"`) sin borrar su carrito ni sus creaciones locales.
  - Exclusivamente desde `/dashboard` → **Carritos y Embudo** (`AdminCompleteManualOrderModal.tsx` → `POST /api/admin/abandoned-carts/complete-order`, RBAC `admin` / `super_admin`), el administrador puede registrar **1 o múltiples pagos manuales en partes** (`payments[]` con `yape`, `plin` o `bank_transfer`, monto en `S/`, N° de operación obligatorio y voucher opcional independiente por pago, ej. tope diario de Yape + saldo en Plin/BCP). Si la suma cubre el 100%, la orden nace `payment_status = "paid_full"` (`remaining_amount = 0`, lista para imprenta); si cubre un abono parcial, nace `payment_status = "partial_paid"` con su `remaining_amount` exacto y el administrador puede registrar los pagos restantes directamente desde el expediente de la orden (`OrderFinanceBillingCard.tsx` → `PATCH /api/admin/orders/[id]` con `action = "add_manual_payment"`) hasta completar el 100% (`paid_full`). Toda transacción manual queda auditable (`verified_by = adminUser.id`, `raw_metadata.channel = "whatsapp_admin_assisted"`), con archivos maestros 300 DPI resueltos vía `enrichOrderItemsWithMasterArt`, correos `order_created_buyer`/`order_created_admin`, evento realtime y Meta CAPI `Purchase`.
  - Los pedidos históricos `yape`, `plin` y `bank_transfer` se conservan plenamente compatibles en `/dashboard`, `/orders`, `/track/[trackingId]` y `EditOrderModal`.

---

## 3. Ciclo de Pagos y Tabla `payment_transactions`

Cada nueva orden tiene un ciclo financiero de **pago único del 100%** respaldado en la tabla `payment_transactions` (manteniendo compatibilidad retroactiva en lectura y gestión para órdenes históricas creadas con `remaining_amount > 0` o vouchers manuales):

### Pago Único del 100% al Ordenar (`payment_stage = "advance_50"`)

- Al confirmar una compra pagada en `/checkout`, el cobro se verifica primero con la pasarela seleccionada en `POST /api/payments/charge` (`100%` del total autoritativo) antes de crear la orden (`preverified_payment = true`).
- Se crea un registro en `payment_transactions` con:
  - `order_id`: ID de la orden.
  - `payment_stage`: `"advance_50"` (se conserva el identificador interno para mantener 100% compatibilidad de esquema y consultas con órdenes históricas).
  - `payment_method`: `"culqi" | "paypal" | "mercadopago" | "pagoefectivo" | "courtesy"` (además de `"yape" | "plin" | "bank_transfer"` en órdenes históricas).
  - `currency`: Código ISO de moneda cobrada (`"PEN"` por defecto).
  - `amount`: Monto equivalente al **100% del total** (`total_amount`).
  - `operation_number`: ID de cargo de la pasarela (ej. `chr_...` en Culqi) o número de operación histórico.
  - `proof_image_url`: `null` en pasarelas en línea / cortesía; captura de voucher en órdenes históricas manuales.
  - `raw_metadata`: JSON auditable del cobro (`idempotencyKey`, `provider`, `authorizationCode`, `referenceCode`, `cardBrand`, `cardLast4`, `installments`, `environment`).
  - `status`: `"verified"` automáticamente en cobros confirmados por pasarela y órdenes de cortesía (`verified_at = now`), o `"pending_verification"` en órdenes históricas manuales.
- Estado de pago en `orders.payment_status`:
  - En pasarelas en línea verificadas y cortesías `S/ 0.00`, inicia directamente en **`"paid_full"` (100% Pagado)** con `status = "pending"` listo para despacho de taller.
  - En órdenes históricas manuales, inicia en `"partial_pending"` y pasa a `"paid_full"` al ser verificado por el administrador.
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
