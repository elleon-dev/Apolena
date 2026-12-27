---
name: apolena-business-notifications-invoicing
description: Reglas de Negocio Oficiales para la Cola de Emails (email_queue), Notificaciones a Usuario y Administradores, Comprobantes (order_invoices), Reseñas (reviews) y Configuración de Plataforma (platform_settings) en Apolena.
---

# 📧 Reglas de Negocio Oficiales: Notificaciones, Facturación, Reseñas y Configuración en Apolena

Este skill define las reglas para las notificaciones transaccionales vía `email_queue`, facturación en `order_invoices`, reseñas en `reviews` y parámetros dinámicos en `platform_settings`.

> [!IMPORTANT]
> **REGLA DE GUARDIA:** Si algún cambio solicitado por el usuario requiere modificar las reglas de este skill, el agente DEBE emitir una alerta explícita informando que se está alterando la lógica de negocio establecida y solicitar confirmación antes de aplicar el cambio.

---

## 1. Cola de Correos (`email_queue`) y Notificaciones Obligatorias

Toda notificación por correo electrónico se registra primero en la tabla `email_queue` (`to_email`, `subject`, `template`, `data`, `cc`, `status`, `attempts`, `max_attempts`, `last_error`) y se despacha de forma resiliente:

1. **Al Crearse una Orden (Doble Notificación Obligatoria, parametrizada por `product_type`):**
   - **Email 1 — Al Usuario Comprador (`template = "order_created_buyer"`):**
     - Confirma que su orden ha sido generada exitosamente bajo la modalidad de **Pago Total 100% al Ordenar**.
     - Adapta título y ficha técnica según `product_type` (`Fotolienzo Personalizado` + orientación vs `Estilos Personalizados` + temática IA), incluye el monto total abonado (100%), dirección/Pin GPS y enlace directo de rastreo.
   - **Email 2 — A los Administradores (`template = "order_created_admin"`):**
     - Se envía al correo de administración configurado en `platform_settings` (y/o usuarios con `role = "admin"`).
     - Incluye etiqueta de producto en asunto (`[NUEVA ORDEN · FOTOLIENZO]` o `[NUEVA ORDEN · CUADRO IA]`) y en la ficha de especificaciones, junto con datos del cliente, teléfono/WhatsApp, Pin GPS, método de pago (`yape`, `plin`, `bank_transfer`) y enlace directo al Panel Admin (`/dashboard`).

2. **Al Cambiar el Estado del Tracking (`template = "order_status_updated"`):**
   - Notifica al comprador cuando su pedido avanza de **Pendiente (`pending`)** a **En Fabricación (`manufacturing`, disparado automáticamente al enviar la orden al proveedor)**, **En camino (`in_transit`)** y **Entregado (`delivered`)** con pago 100% verificado, adaptando los textos por `product_type` (`fotolienzo` vs `cuadros_personalizados`).

3. **Al Despachar Orden al Proveedor de Fabricación (`template = "supplier_production_order"`):**
   - Disparado desde el Dashboard Administrativo (`POST /api/admin/orders/[id]/send-to-supplier`) únicamente cuando `payment_status === "paid_full"`.
   - Soporta adjuntos binarios en Resend (`attachments` en `dispatchEmailWithResend` / `src/lib/email-service.ts`), enviando la ficha técnica completa y el Archivo Maestro HD con +5 cm por lado.
   - Se registra en `email_queue` y actualiza `production_dispatch` + `production_dispatch_history` en `order_items.customizations`.

4. **Al Registrarse una Hoja de Reclamación Virtual (`/libro-de-reclamaciones`):**
   - **Email 1 — Al Consumidor Reclamante (`template = "claim_registered_consumer"`):** Envío formal de copia y código único correlativo (`REC-YYYYMMDD-XXXX`) conforme a la Ley N° 29571 y D.S. N° 011-2011-PCM (plazo de 15 días hábiles).
   - **Email 2 — Al Equipo Legal de Apolena (`template = "claim_registered_admin"`):** Notificación inmediata con todos los detalles y pedido concreto del consumidor para su atención.

5. **Recuperación Automática de Retratos y Carritos Abandonados (`template = "abandoned_portrait_recovery"`):**
   - Servicio: `src/lib/abandoned-portrait-recovery.ts` · Plantilla: `src/emails/AbandonedPortraitRecoveryEmail.tsx` · Endpoint Cron: `GET/POST /api/cron/abandoned-portraits` (`vercel.json` cron diario `0 23 * * *` + disparo manual y vista previa integrados en `/dashboard` → **Carritos y Embudo** mediante `AdminAbandonedRecoveryPanel` sincronizado con `AdminAbandonedCartsPanel`).
   - **Captura de Correo + WhatsApp Opcional de Primera Vez (`LeadEmailGateModal` + `POST /api/lead-capture` + `GET /api/lead-capture/recover`):**
     - En `/products/cuadros-personalizados`, `/products/cuadros-duo`, `/products/retrato-a-lapiz` y `/products/fotolienzo`, **únicamente la primera vez** que el visitante llega a su vista previa sin sesión activa ni correo conocido (`apolena_lead_email` / `apolena_pending_checkout`), se muestra `LeadEmailGateModal` (`react-hook-form` + `zod` + `FormInput`) sobre la vista previa difuminada solicitando correo electrónico (obligatorio) y **WhatsApp opcional** (9 dígitos Perú, normalizado en `localStorage` `apolena_lead_phone` + columna nullable `lead_recovery_carts.phone`).
     - Al guardarlo, se vincula en $O(1)$ a `generation_jobs.guest_email`, se registra en `newsletter_subscribers` y se sincroniza en `lead_recovery_carts` (incluyendo `phone`). Al llegar a `/checkout` (directo o vía `?recover=<cartId>`), correo y WhatsApp se prellenan automáticamente sin doble tipeo; los cambios posteriores en `CartProvider` o `/checkout` (incluyendo `phone` ingresado en checkout) se sincronizan silenciosamente.
     - Al crear una orden en `POST /api/orders`, `lead_recovery_carts.converted_at` se marca automáticamente para detener cualquier recordatorio futuro.
   - Elegibilidad: unifica `generation_jobs` completados de clientes registrados (`user_id`) **y** visitantes con `guest_email`, más sesiones no convertidas de `lead_recovery_carts` (incluyendo **Fotolienzo** y carritos multi-producto), excluyendo cuentas `admin` / `super_admin`, correos administrativos y cualquier correo con orden no cancelada posterior (por `buyer_id` o `order_shippings.email`), dentro de la ventana configurable (`2 h` a `7 días`).
   - Idempotencia y Anti-Spam: registra `job_id` (o `cart:<id>`) dentro de `email_queue.data`; nunca reenvía el mismo ítem, limita a 1 correo por destinatario por lote y aplica enfriamiento (`cooldownHours = 72 h`) por correo destino.
   - **Invariante de Marca de Agua, Respaldo Completo y Persistencia Blindada:** solo incluye vista previa segura/protegida (jamás `hd_output_image_url` ni `/masters/`); `lead_recovery_carts` almacena además `shipping_draft` (datos de entrega + Pin GPS), `coupon_code` y `converted_order_code`. Al abrir `/checkout?recover=<cartId>` se restauran todos los ítems, el formulario de entrega, el Pin GPS y las creaciones generadas en `apolena_saved_creations_v1` (o redirige a `/track/<converted_order_code>` si ya fue completada). Adicionalmente, `GET /api/lead-capture/recover?mine=1` restaura el carrito pendiente al iniciar sesión en otro dispositivo, `GET /api/jobs` reclama y devuelve creaciones hechas como invitado con el mismo correo, y `/api/cron/cleanup-unpurchased-jobs` excluye de purga todos los `generation_jobs` referenciados en carritos activos (`converted_at IS NULL`).
   - **Panel de Carritos y Embudo (`/dashboard` → Operación → Carritos y Embudo):** `AdminAbandonedCartsPanel.tsx` + `AdminCompleteManualOrderModal.tsx` + `GET/POST /api/admin/abandoned-carts` + `POST /api/admin/abandoned-carts/complete-order` (solo `admin` / `super_admin`) muestra KPIs del embudo, solicitudes **`Pidió por WhatsApp`** priorizadas (`source: "whatsapp_checkout"`), `#Ref` de carrito, toggle `Incluir pruebas admin`, monto recuperable en `S/`, copiado de enlace mágico, **botón verde `WhatsApp` en 1 clic**, **botón `Registrar pago`** (Yape/Plin/Transferencia BCP 100% verificado con voucher opcional y creación de orden oficial con maestros 300 DPI) y envío individual de correo de recuperación respetando `newsletter_subscribers.is_active === false`.

6. **Alertas Preventivas de Saldo Bajo en Motores IA (`template = "ai_low_balance_alert"`):**
   - Servicios: `src/lib/ai-balance-shared.ts` + `src/lib/ai-balance-monitor.ts` · UI: `AdminIntegrationsPanel.tsx` + `AiBudgetModal.tsx` (`/dashboard` → Integraciones & APIs) y banner preventivo en `/dashboard` (Gestión de Órdenes).
   - Persistencia: bloque `config.budget` dentro de `api_integrations` por proveedor `ai_image` (OpenAI, Gemini y futuros motores IA) sin requerir tablas adicionales; soporta moneda configurable (`USD` / `PEN`), saldo actual o recarga sumable, costo estimado por imagen generada y umbral mínimo de alerta.
   - Descuento en tiempo real: `src/lib/ai-providers.ts` invoca `recordAiImageSpend(slug, 1)` de forma no bloqueante cada vez que un proveedor genera una imagen (incluyendo auto-reintentos del Juez IA).
   - Anti-spam: envía 1 correo automático (a todos los correos en `ADMIN_NOTIFICATION_EMAILS`, `to` + `cc`) al cruzar el umbral mínimo (`low`) y 1 aviso crítico (`critical`) cuando el saldo está próximo a cero; los avisos se rearman automáticamente al registrar una recarga o sincronizar el saldo en `/dashboard`.

7. **Autenticación DNS del Remitente (`notificaciones@apolena.shop` vía Resend) y Baja Legal en 1 Clic (`GET/POST /api/unsubscribe`):**
   - Para evitar entregas a Spam en Gmail y otros proveedores, el dominio `apolena.shop` (gestionado en GoDaddy DNS) mantiene publicados y verificados los registros **DKIM** (`TXT resend._domainkey`), **SPF** (`CNAME rsend` y `CNAME send`) y **DMARC** (`TXT _dmarc`).
   - **Pie legal obligatorio en todos los correos (`src/lib/email-unsubscribe.ts` + `dispatchEmailWithResend`):** todo correo saliente inyecta automáticamente al pie el aviso y enlace firmado con HMAC-SHA256 (`?email=...&token=...`) para darse de baja en 1 clic, junto con los encabezados RFC 8058 (`List-Unsubscribe` y `List-Unsubscribe-Post: List-Unsubscribe=One-Click`). Al darse de baja, se marca `newsletter_subscribers.is_active = false` y se excluye automáticamente de futuras campañas y correos de recuperación.

---

## 2. Comprobantes de Pago (`order_invoices`)

- Relación 1:1 inmutable con `orders` (`order_id @unique`).
- Soporta:
  - `type`: `"boleta"` (con DNI) o `"factura"` (con RUC, `legal_name` y `tax_address`).
  - `sunat_status`: `"pending" | "submitted" | "accepted" | "rejected"`.
  - `sunat_pdf_url`: Enlace al PDF del comprobante emitido.

---

## 3. Reseñas de Clientes (`reviews`)

- Un usuario comprador (`buyer_id`) puede registrar una reseña (`rating` de 1 a 5, `comment` e imagen opcional del cuadro recibido con su mascota) asociada a su `order_id` y `product_id` una vez que la orden alcance los estados `delivered` o `completed`.
- Restricción de unicidad: `@@unique([buyer_id, order_id, product_id])`.

---

## 4. Configuración Dinámica (`platform_settings`)

- Ningún dato operativo cambiante debe estar hardcodeado en el frontend o backend.
- Claves estándar en `platform_settings`:
  - `PAYMENT_METHODS_CONFIG`: Números de celular titulares de **Yape** y **Plin**, configuración bancaria con campos desagregados (**Banco / Moneda**, **Número de Cuenta**, **Código de Cuenta Interbancario `cci`** y **Nombre Completo del Titular `holder_name`**), y porcentaje de pago al ordenar (`advance_percentage: 1.0`, Pago Total 100%). Estos datos alimentan dinámicamente las tarjetas de pago con copiado en `/checkout`, las transacciones en `payment_transactions` y el email `order_created_buyer`.
  - `SHIPPING_RATES_CONFIG`: Tarifas de delivery por Lima Metropolitana / Provincias y tiempo estimado de fabricación.
  - `ADMIN_NOTIFICATION_EMAILS`: Lista de correos de los administradores que reciben alertas de nuevas órdenes (`emails`), número de soporte WhatsApp (`whatsapp_support`) y correo predeterminado del proveedor de fabricación (`supplier_email`, por defecto `mariano260996@gmail.com`, editable y persistente desde `/dashboard` → Parámetros Operativos).

---

## 5. Suscriptores de Boletín y Novedades (`newsletter_subscribers`)

- Almacena correos electrónicos de usuarios interesados en promociones, descuentos exclusivos y novedades del atelier.
- Tabla relacional en Prisma: `newsletter_subscribers` (`id`, `email @unique`, `source`, `is_active`, `created_at`, `updated_at`).
- Reglas:
  - `email`: Normalizado en minúsculas y validado bajo formato RFC.
  - `source`: Canal de procedencia (`"footer"` por defecto, `"checkout"`, `"popup"`, o `"country_waitlist:<ISO2>"` para la pantalla `/no-disponible` de visitantes fuera de Perú).
  - Manejo idempotente: Si el correo ya existe, se reactiva (`is_active: true`) sin duplicar registros.
  - Endpoints públicos: `POST /api/newsletter` (footer/web) y `POST /api/geo-waitlist` (lista de espera internacional).
  - Gestión administrativa (`/dashboard` → **Clientes y Marketing → Suscriptores**): Consumido desde `GET /api/admin/orders` (`subscribers`) vía `AdminSubscribersTab.tsx` con KPIs, filtro por canal/país, búsqueda, copiado masivo, exportación CSV y notificación de lanzamiento por país (`POST /api/admin/country-launch`).

---

## 6. Analítica y Atribución Meta Conversions API (CAPI) + Pixel Híbrido

- **Arquitectura Híbrida sin Duplicidad (`event_id` compartido):**
  - Servicio servidor: `src/lib/meta-capi.ts` (Meta Graph API `v21.0`, timeout 4s, fail-safe no bloqueante, filtrado de bots, hashing SHA-256 de `em`, `ph` normalizado Perú `51`, `fn`, `ln`, `ct`, `st`, `country`, `external_id`, más IP, User-Agent, `_fbp` y `_fbc`; registra telemetría throttled cada 60 s en `api_integrations.meta_capi` vía `recordIntegrationSuccess` y reporta `401`/`403` vía `recordIntegrationFailure`).
  - Variables de entorno: `NEXT_PUBLIC_FACEBOOK_PIXEL_ID` (cliente y servidor), `FACEBOOK_PIXEL_ACCESS_TOKEN` (solo servidor) y opcional `FACEBOOK_TEST_EVENT_CODE` (solo pruebas en Meta Events Manager).
  - Cliente: `src/components/MetaPixel.tsx` (montado en `src/app/layout.tsx`, sin `PageView` inline para evitar duplicidad; persiste `_fbc` desde `?fbclid=...` por 90 días) + `src/lib/meta-pixel-client.ts` + puente `POST /api/analytics/meta` validado con Zod.
- **Eventos del Embudo:**
  - Híbridos (navegador `fbq` + servidor CAPI con el mismo `event_id`): `PageView`, `ViewContent` (`/products/*`), `CustomizeProduct` (`trackPortraitGenerated`), `InitiateCheckout` (`trackBeginCheckout`).
  - **`Purchase` (Autoritativo y solo monto > 0) + Página de Conversión `/checkout/success`:** Disparado desde el servidor en `POST /api/orders` únicamente cuando `total_amount > 0` (excluye órdenes de cortesía `S/ 0.00` con cupón 100%) usando `event_id = purchase_<order_code>`, devuelto como `metaEventId` al cliente. Al completar la orden, `/checkout` redirige a `/checkout/success?order=<order_code>` (ruta dedicada para conversiones personalizadas por URL en Meta/GA4/TikTok con `robots: noindex`), donde se dispara una sola vez `trackPurchase` (`fbq` + GA4 con el mismo `event_id` y guardia en `sessionStorage` para evitar duplicidad al recargar).
  - Solo servidor: `CompleteRegistration` (`POST /api/auth/register` y cuentas nuevas en `GET /api/auth/google/callback`) y `Lead` (`POST /api/newsletter` solo si `isNew === true`, y `POST /api/contact`).
