---
name: apolena-shared-components
description: Inventario oficial y Matriz de Impacto Cruzado de todos los componentes genéricos y librerías compartidas entre productos en Apolena. OBLIGATORIO consultar antes de modificar cualquier componente compartido para advertir al usuario qué otros productos se verán afectados.
---

# Componentes Genéricos Compartidos y Matriz de Impacto Cruzado

Este skill documenta **todos los componentes UI y utilidades compartidas entre múltiples productos** de Apolena (`cuadros-personalizados`, `fotolienzo` y futuros productos).

> [!CAUTION]
> **REGLA OBLIGATORIA DE ADVERTENCIA DE IMPACTO CRUZADO:**
> Antes de modificar, rediseñar o cambiar la lógica de **CUALQUIER** archivo listado en la matriz inferior, la IA **DEBE DETENERSE Y ADVERTIR EXPLÍCITAMENTE AL USUARIO**:
> 1. Qué componente genérico se va a tocar.
> 2. **En qué otros productos o pantallas también se reflejará automáticamente ese cambio.**
> 3. Preguntar si el cambio debe aplicarse **de forma global a todos los productos** o si debe aislarse mediante una **prop/slot opcional** para afectar únicamente al producto solicitado.
>
> **Excepción:** Si el usuario ya indicó explícitamente *"cámbialo en todos los productos"* o *"hazlo global"*, se puede proceder indicando en el resumen los productos impactados.

---

## 1. Matriz de Impacto Cruzado — Componentes de Personalización de Cuadros (`src/components/canvas/` y `src/lib/canvas-visuals.ts`)

| Archivo | Responsabilidad | Productos / Pantallas que lo consumen | Cómo aislar cambios para 1 solo producto |
| :--- | :--- | :--- | :--- |
| `src/lib/canvas-visuals.ts` | Estilos visuales de marcos (`getVisualFramePresentation`), dimensiones orientadas (`formatOrientedDimensions`), semáforo DPI (`evaluatePrintResolutionQuality`) y escala en sala (`getRoomFrameCoordsForSize`). | **Estilos Personalizados** (`/products/cuadros-personalizados`, `MobileStep3AppShell`), **Fotolienzo** (`/products/fotolienzo`). | Usar parámetros opcionales (`orientation`, opciones de estilo) sin cambiar defaults existentes. |
| `src/components/canvas/SizeSelectorGrid.tsx` | Grid de 2 columnas de medidas 300 DPI, precios, ahorro y badge opcional de calidad DPI. | **Estilos Personalizados**, **Fotolienzo**. | Controlar badges/etiquetas mediante props opcionales (`orientation`, `photoDimensions`). |
| `src/components/canvas/FrameSelectorList.tsx` | Lista de Bastidor 3D y Marcos con miniaturas, precio modificador y acceso a vista previa ampliada. | **Estilos Personalizados**, **Fotolienzo**. | Pasar `frames` filtrados o props de presentación por producto. |
| `src/components/canvas/FramePreviewModal.tsx` | Modal de galería ampliada de fotos de cada marco con botón "Elegir este marco". | **Estilos Personalizados**, **Fotolienzo**. | Mantener contrato genérico (`frame`, `selectedFrameId`, `onSelect`, `onClose`). |
| `src/components/canvas/OrderSummaryCard.tsx` | Tarjeta **"Detalles de la orden"**: tiempos de entrega Lima/Provincia, resumen de precio, ahorro, cupón y CTA `Continuar`. | **Estilos Personalizados**, **Fotolienzo**. | Usar `productPriceLabel`, `continueLabel` y el slot `extraActions` para botones exclusivos de un solo producto (ej. Compartir / Muestra con marca de agua). |
| `src/components/canvas/CanvasStagePreview.tsx` | Visor interactivo del lienzo en bastidor/marco, vista en sala proporcional (`portrait`/`landscape`/`square`), nombre opcional en lienzo y zoom lightbox. | **Fotolienzo** (y diseñado para futuros cuadros/productos de pared). | Extender mediante props opcionales sin acoplar lógica de IA ni marcas de agua por defecto. |
| `src/lib/pet-inscription.ts` y `src/components/canvas/PetInscriptionColorPicker.tsx` | Fuente única de colores curados (`white`, `gold`, `green`, `dark`), contraste 3 capas CSS/Canvas (`drawPetInscriptionOnCanvas`) y selector UI de color para la firma del nombre. | **Estilos Personalizados**, **Fotolienzo**, **print-export**, **social-share**, **Dashboard**, **SendToSupplierModal**, **Órdenes/Tracking**. | Agregar nuevos colores únicamente en `PET_INSCRIPTION_COLORS`; retrocompatible con órdenes antiguas (`"white"`). |
| `src/lib/pricing-discounts.ts` y `src/components/AdminProductDiscountPanel.tsx` | Cálculo no destructivo de descuentos promocionales por medida (`%` o `S/` fijo, todas o seleccionadas, vigencia `UTC-5`) y panel admin validado con `react-hook-form` + `zod`. | **Dashboard Admin** (ambos productos), **Estilos Personalizados**, **Fotolienzo**, **Checkout**. | Cada producto mantiene su propia regla independiente en `products.customization_config.pricingDiscount` sin sobrescribir `pricePen`. |

---

## 2. Matriz de Impacto Cruzado — Componentes y Servicios Transversales de Plataforma

| Archivo | Responsabilidad | Productos / Pantallas que lo consumen | Nota de Impacto |
| :--- | :--- | :--- | :--- |
| `src/components/CouponInputBox.tsx` | Input y validación en vivo de cupones (`POST /api/coupons/validate`). | **Estilos Personalizados**, **Fotolienzo**, **Checkout** (`/checkout`). | Cualquier cambio de diseño o validación impacta los 3 flujos. |
| `src/lib/whatsapp-assist.ts` y `src/components/WhatsappAssistButton.tsx` | Cierre asistido por WhatsApp con mensaje pre-llenado contextual (producto, estilo/orientación, medida, marco, nombre, promo/cupón, envío, método de pago y total) leyendo `supportWhatsapp` desde `/api/settings`. | **Estilos Personalizados** (desktop + `MobileStep3AppShell`), **Fotolienzo** (desktop + `MobileFotolienzoAppShell`), **Checkout** (`/checkout`). | Soporta variantes `card` y `compact`; no hardcodear el número de soporte. |
| `src/lib/cart.ts`, `src/components/CartProvider.tsx` y `src/components/CartDrawer.tsx` | Motor global del carrito multi-producto persistente (`apolena_cart_v1`), deduplicación por firma, cantidades y Drawer lateral con consolidación en un solo envío. | **Layout global**, **Header**, **Estilos Personalizados**, **Fotolienzo**, **Checkout** y futuros productos. | Cualquier nuevo producto solo debe llamar `useCart().addItem(...)` con su `product_type` y `customizations`. |
| `src/components/OrderItemsProgressList.tsx` y `src/components/admin/orders/shared/OrderMultiItemPanel.tsx` | Visualización de estados individuales por ítem (`pending` → `manufacturing` → `ready_at_hub` → `in_transit` → `delivered`) y consolidación en oficina Apolena para órdenes multi-producto. | **Dashboard Admin (`/dashboard`)**, **Mis Órdenes (`/orders`)** y **Tracking (`/track/[trackingId]`)**. | Renderiza cada ítem mediante `ORDER_PRODUCT_REGISTRY[item.product_type]`, escalable a nuevos tipos de producto. |
| `src/components/Header.tsx` | Barra superior, menú **Productos** (mega-menú de 2 columnas), menú de usuario y drawer móvil. | **Toda la plataforma** (Home, Productos, Checkout, Tracking, Órdenes). | Verificar siempre desktop + drawer móvil al agregar o editar ítems en `SERVICE_MENU_ITEMS`. |
| `src/components/Footer.tsx` | Pie de página institucional, newsletter (`Lead` CAPI) y enlaces legales. | **Toda la plataforma**. | Cambio global en todas las páginas públicas. |
| `src/components/ui/FormFields.tsx` | Inputs genéricos obligatorios (`FormInput`, `FormTextarea`, `FormSelect`, `FormCheckbox`, `FormFieldError`) con `react-hook-form` + `zod`. | **Auth**, **Perfil**, **Checkout**, **Contacto**, **Libro de Reclamaciones**, **Admin**. | Nunca romper firmas de props ni estilos de error. |
| `src/lib/print-export.ts` | Tabla oficial `PRINT_PRESETS` / `FRAME_OPTIONS`, cálculo de remangado `+4 cm` (`resolvePrintBleedSpec`) y exportación 300 DPI (`exportPrintReadyImage`). | **Estilos Personalizados**, **Fotolienzo**, **Admin Dashboard**, **SendToSupplierModal**, **Órdenes/Tracking**. | Cambiar precios base o lógica de bleed afecta a todos los productos de pared y a la exportación de imprenta. |
| `src/app/checkout/page.tsx`, `src/app/checkout/success/page.tsx` y `src/app/checkout/failed/page.tsx` | Checkout pago 100% online multiproveedor, mapa GPS, comprobantes, cotización/cobro en `/api/payments/*` y vistas de resultado (`/checkout/success`, `/checkout/failed` con reintento `?retry=1`). | **Todos los productos** (`apolena_checkout_draft`, `apolena_cart_v1`). | Cualquier cambio en `CheckoutDraft` debe respetar tanto `cuadros-personalizados` como `fotolienzo` (y el botón de regreso por `product_type`). |
| `src/lib/payments/*` (`types.ts`, `currencies.ts`, `registry.ts`, `authoritative-quote.ts`, `idempotency.ts`, `payment-orchestrator.ts`, `culqi-browser.ts`, `providers/culqi.ts`, `providers/stubs.ts`) y `src/components/checkout/OnlinePaymentSection.tsx` | Arquitectura atómica multiproveedor y multimoneda (`PEN` por defecto) con Saga `payment_intents`, reserva atómica de cupones (`FOR UPDATE`), Outbox transaccional, reembolso compensatorio y reconciliación (`POST /api/admin/payments/reconcile`). | **Checkout** (`/checkout`, `/checkout/success`, `/checkout/failed`), **Admin Dashboard** (`OrderFinanceBillingCard`, `AdminIntegrationsPanel`) y **Orden creación** (`/api/payments/*`, `/api/orders`, `/api/cron/cleanup-unpurchased-jobs`). | Nuevas pasarelas solo añaden un adaptador en `src/lib/payments/providers/` (implementando `charge`, opcional `refund` y `verifyWebhook`) y lo registran en `PAYMENT_PROVIDER_REGISTRY`. |
| `src/lib/meta-capi.ts`, `src/lib/meta-pixel-client.ts`, `src/lib/analytics.ts` | Tracking GA4 + Meta Pixel Híbrido + Conversions API con deduplicación por `event_id`. | **Toda la plataforma** y **Todos los productos**. | Mantener `event_id` compartido y excluir compras `S/ 0.00` del evento `Purchase`. |
| `src/components/admin/orders/shared/*` (`OrderProductBadge`, `OrderCustomerShippingCard`, `OrderFinanceBillingCard`, `OrderSupplierDispatchCard`, `OrderCourierCard`, `OrderDedicationBox`) | Bloques transversales de recepción/gestión de órdenes (cliente + GPS, finanzas 100%/vouchers/boleta, despacho a taller, courier y dedicatoria). | **Dashboard Admin (`/dashboard`)**, **Mis Órdenes (`/orders`)** y **Tracking (`/track`)** para todos los `product_type`. | No acoplar lógica exclusiva de un producto en `shared/`; las especificaciones y resúmenes propios de cada producto viven aislados en `src/components/admin/orders/products/<slug>/` y se despachan vía `orderProductRegistry.ts`. |
| `src/components/admin/orders/orderProductRegistry.ts` y `src/components/SendToSupplierModal.tsx` | Registry extensible por `order_items.product_type` (`cuadros_personalizados`, `fotolienzo`, futuros productos) para tarjeta, ficha técnica y correo al proveedor. | **Dashboard Admin (`/dashboard`)** y **Despacho a Proveedor**. | Al sumar un nuevo producto, crear su carpeta en `products/<slug>/` y registrar 1 nueva entrada en `ORDER_PRODUCT_REGISTRY`. |

---

## 3. Protocolo al Agregar un Nuevo Producto o Nuevo Componente Genérico

1. **Si creas un nuevo producto:**
   - Crea su skill dedicado `.agents/skills/apolena-product-<slug>/SKILL.md` con todo su flujo de inicio a fin.
   - Regístralo en `AGENTS.md`, `apolena-business-rules/SKILL.md` y agrega el producto en la columna *"Productos que lo consumen"* de esta matriz para cada componente genérico que reutilice.
2. **Si creas o extraes un nuevo componente genérico:**
   - Agrégalo inmediatamente a la tabla correspondiente de este `SKILL.md` indicando qué productos lo consumen y cómo extenderlo sin romper a los demás.
