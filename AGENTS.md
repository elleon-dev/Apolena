# 🛡️ Guía Global de Agentes e Inmutabilidad de Reglas de Negocio en Apolena

Este archivo define las directrices obligatorias para **CUALQUIER MODELO DE IA** (Gemini, Claude, GPT, etc.) que trabaje en la plataforma **Apolena** (E-commerce de Productos Personalizados para Mascotas con IA).

---

## 📌 Protocolo de Consulta Obligatoria de Skills

Antes de realizar cualquier investigación, refactorización, creación o modificación de código en este repositorio, la IA **DEBE** consultar obligatoriamente los skills ubicados en la carpeta `.agents/skills/`:

1. **Protocolo Maestro:**
   - [`apolena-business-rules`](.agents/skills/apolena-business-rules/SKILL.md): Protocolo de Guardia Inalterable y listado maestro de dominios de negocio.
   - [`apolena-engineering-standards`](.agents/skills/apolena-engineering-standards/SKILL.md): Estándar de desarrollo de 9 fases, auto-auditoría exhaustiva, código limpio, reutilización, consistencia con Prisma y verificación automatizada.

2. **Skills de Dominio de Negocio:**
   - [`apolena-business-auth-rbac`](.agents/skills/apolena-business-auth-rbac/SKILL.md): Autenticación con Prisma, Perfiles (`profiles`), Roles (`user` / `admin`) y Rutas Privadas (`/dashboard`, `/admin`).
   - [`apolena-business-catalog-customization`](.agents/skills/apolena-business-catalog-customization/SKILL.md): Catálogo Escalable (`products`, `product_images`), Fusión IA (`generation_jobs`) y Arquitectura Extensible de Personalizaciones (tamaños, acabados, marcos futuros y nuevos productos).
   - [`apolena-business-checkout-payments`](.agents/skills/apolena-business-checkout-payments/SKILL.md): Checkout, Modalidad Pago Total 100% al Ordenar, Mapa con Pin GPS, Métodos de Pago (`yape`, `plin`, `bank_transfer`) y Transacciones (`payment_transactions`).
   - [`apolena-business-logistics-tracking`](.agents/skills/apolena-business-logistics-tracking/SKILL.md): Ciclo de Vida de la Orden, `tracking_id`, 3 Pasos Logísticos (`manufacturing` → `in_transit` → `delivered`) y Cierre Exitoso (`completed`) con pago 100% verificado.
   - [`apolena-business-notifications-invoicing`](.agents/skills/apolena-business-notifications-invoicing/SKILL.md): Cola de Correos (`email_queue`) al Usuario y Administradores, Comprobantes (`order_invoices`), Reseñas (`reviews`), Configuración Dinámica (`platform_settings`) y Meta CAPI / Pixel Híbrido.

3. **Skills por Producto (Flujos Independientes de Inicio a Fin):**
   - [`apolena-product-cuadros-personalizados`](.agents/skills/apolena-product-cuadros-personalizados/SKILL.md): Proceso completo del producto **Estilos Personalizados** (`/products/cuadros-personalizados`: 3 pasos, validación visual IA, fusión dual OpenAI + Gemini, marca de agua en 3 capas, personalización, checkout e imprenta 300 DPI +4 cm).
   - [`apolena-product-fotolienzo`](.agents/skills/apolena-product-fotolienzo/SKILL.md): Proceso completo del producto **Fotolienzo Personalizado** (`/products/fotolienzo`: 2 pasos sin IA, validación de resolución mínima, subida HD `4096 px`, orientación automática vertical/horizontal/cuadrada, nombre opcional, checkout e imprenta 300 DPI +4 cm).
   - [`apolena-product-retrato-lapiz`](.agents/skills/apolena-product-retrato-lapiz/SKILL.md): Proceso completo del producto **Retrato a Lápiz** (`/products/retrato-a-lapiz`: 2 pasos, dibujo hiperrealista a grafito/carboncillo fiel a la foto real sin disfraces, nombre caligráfico negro + dedicatoria opcional a 300 DPI, carrito, checkout e imprenta 300 DPI +5 cm).
   - [`apolena-product-cuadros-duo`](.agents/skills/apolena-product-cuadros-duo/SKILL.md): Proceso completo del producto **Cuadros Dúo (2 Mascotas)** (`/products/cuadros-duo`: producto independiente editable en Dashboard, 8 estilos precargados para 2 mascotas, carga flexible de 2 fotos o 1 foto grupal con asignación Izquierda/Derecha e intercambio, fusión dual vertical 2:3, checkout e imprenta 300 DPI +5 cm).

4. **Skill de Componentes Genéricos Compartidos (Alerta Obligatoria de Impacto Cruzado):**
   - [`apolena-shared-components`](.agents/skills/apolena-shared-components/SKILL.md): Inventario y Matriz de Impacto Cruzado de los componentes y librerías compartidas entre productos (`src/components/canvas/*`, `src/lib/canvas-visuals.ts`, `CouponInputBox`, `Header`, `Footer`, `print-export.ts`, `checkout`). **OBLIGATORIO advertir al usuario antes de modificar cualquiera de ellos qué otros productos también mostrarán ese cambio.**

---

## 🚨 Regla de Guardia Inalterable

1. **Regla de Negocio:** Si una solicitud requiere alterar o romper alguna regla de negocio plasmada en los skills anteriores, la IA **NO DEBE APLICAR EL CAMBIO AUTOMÁTICAMENTE**. En su lugar, emitirá una alerta explícita informando el impacto en la lógica de negocio y solicitará confirmación previa al usuario.
2. **Regla de Impacto Cruzado en Componentes Compartidos:** Antes de modificar un componente genérico documentado en `apolena-shared-components`, la IA **DEBE advertir explícitamente qué otros productos lo comparten** y confirmar si el cambio debe aplicarse a todos los productos o aislarse mediante props/slots para un solo producto.

---

## 📝 Regla Obligatoria de Formularios (`react-hook-form` + `zod` + Componentes Genéricos)

Todo formulario **nuevo o actualizado** en Apolena **DEBE** cumplir sin excepción:

1. **Validación con `react-hook-form` + `zod` (`@hookform/resolvers/zod`):** Prohibido depender de validación nativa del navegador (`required`, tooltips `"Please fill out this field."`). Todo `<form>` debe llevar `noValidate` y mostrar mensajes de error claros en español junto a cada campo.
2. **Componentes Genéricos Reutilizables (`src/components/ui/FormFields.tsx`):** Reutilizar `FormInput`, `FormTextarea`, `FormSelect`, `FormCheckbox` y `FormFieldError` (o ampliar dicha librería genérica si surge un nuevo tipo de control) en lugar de duplicar markup de inputs y errores.

---

## 🔄 Protocolo de Sincronización Obligatoria de Skills (Post-Cambio / Pre-Commit)

Ninguna tarea, implementación, actualización o commit se considera terminado sin ejecutar la **sincronización de skills en el mismo ciclo**:

1. **Antes de implementar (Lectura Obligatoria):** Consultar los `SKILL.md` de los dominios involucrados para respetar arquitectura, contratos y reglas vigentes.
2. **Al finalizar — Si se modificó o amplió un dominio existente:**
   - La IA **DEBE** actualizar inmediatamente el archivo `SKILL.md` del dominio correspondiente en `.agents/skills/` reflejando fórmulas, estados, endpoints, columnas, límites o contratos nuevos **antes de hacer commit/push**.
3. **Al finalizar — Si se creó un nuevo dominio de negocio o módulo (ej. nuevo tipo de producto, rol o pasarela):**
   - La IA **DEBE** crear la carpeta `.agents/skills/apolena-business-[nuevo-dominio]/SKILL.md` con su frontmatter YAML, descripción, reglas inalterables y registrarlo en este `AGENTS.md` y en `apolena-business-rules/SKILL.md`.
4. **Si el cambio fue meramente visual / cosmético:**
   - No se requiere modificar skills, pero debe indicarse explícitamente en el resumen final.
