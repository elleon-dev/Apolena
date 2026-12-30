import * as React from "react";
import {
  Button,
  Heading,
  Hr,
  Link,
  Section,
  Text,
} from "@react-email/components";
import {
  getPaymentMethodDisplayLabel,
  isOnlinePaymentMethod,
} from "@/lib/payments/display";
import {
  ApolenaEmailLayout,
  EMAIL_TOKENS,
  emailStyles,
} from "./EmailLayout";

export interface OrderCreatedAdminEmailItemSummary {
  product_type?: string;
  theme_name?: string | null;
  orientation?: string | null;
  size_label?: string | null;
  frame_name?: string | null;
  selected_options?: Array<{ group_name?: string; value_label?: string }>;
  quantity?: number;
  unit_price?: number;
  subtotal?: number;
  pet_name?: string | null;
  dedication_note?: string | null;
}

export interface OrderCreatedAdminEmailProps {
  order_code: string;
  tracking_id: string;
  buyer_name: string;
  buyer_phone: string;
  buyer_email: string;
  shipping_address: string;
  payment_method: string;
  operation_number?: string;
  advance_amount: number;
  remaining_amount: number;
  product_type?: string;
  items?: OrderCreatedAdminEmailItemSummary[];
  customizations?: {
    product_type?: string;
    orientation?: string;
    theme_name?: string;
    size_label?: string;
    frame_name?: string;
    dedication_note?: string;
    selected_options?: Array<{ group_name?: string; value_label?: string }>;
    pet_inscription?: {
      pet_name?: string;
    };
    delivery_location?: {
      lat: number;
      lng: number;
      label?: string | null;
      google_maps_url?: string;
    } | null;
  };
  app_url?: string;
}

const ADMIN_ORIENTATION_LABEL_MAP: Record<string, string> = {
  portrait: "Vertical",
  landscape: "Horizontal",
  square: "Cuadrada",
};

function resolveAdminProductLabel(productType?: string): string {
  const clean = String(productType || "")
    .trim()
    .toLowerCase()
    .replace(/-/g, "_");
  if (clean === "fotolienzo") return "Fotolienzo";
  if (
    !clean ||
    clean === "cuadros_personalizados" ||
    clean === "cuadros_duo" ||
    clean === "retrato_lapiz" ||
    clean === "retrato_a_lapiz"
  ) {
    return "Retrato Artístico";
  }
  return clean.replace(/_/g, " ");
}

export default function OrderCreatedAdminEmail({
  order_code = "ORD-2026-0001",
  tracking_id = "APO-2026-94812",
  buyer_name = "Valeria Mendoza",
  buyer_phone = "999 888 777",
  buyer_email = "valeria@gmail.com",
  shipping_address = "Av. Pardo 450, Dpto 802, Miraflores, Lima",
  payment_method = "yape",
  operation_number = "1928374",
  advance_amount = 195,
  remaining_amount = 0,
  product_type,
  items,
  customizations = {
    size_label: "40 × 60 cm",
    frame_name: "Lienzo Estilo 3D",
    pet_inscription: { pet_name: "Firulays" },
  },
  app_url = "https://www.apolena.shop",
}: OrderCreatedAdminEmailProps) {
  const cleanAppUrl = app_url.replace(/\/$/, "");
  const adminUrl = `${cleanAppUrl}/dashboard`;
  const petName = customizations.pet_inscription?.pet_name;
  const resolvedProductType =
    product_type || customizations?.product_type || "cuadros_personalizados";
  const hasMultipleItems = Array.isArray(items) && items.length > 1;
  const totalUnits = hasMultipleItems
    ? items.reduce((sum, it) => sum + Math.max(1, Number(it.quantity) || 1), 0)
    : 1;
  const orientationLabel = customizations?.orientation
    ? ADMIN_ORIENTATION_LABEL_MAP[customizations.orientation] ||
      customizations.orientation
    : null;
  const productBadgeLabel = hasMultipleItems
    ? `MULTI-PRODUCTO (${totalUnits} UNIDADES)`
    : resolveAdminProductLabel(resolvedProductType).toUpperCase();
  const singleSelectedOpts = Array.isArray(customizations?.selected_options)
    ? customizations.selected_options
        .map((o) =>
          o.group_name ? `${o.group_name}: ${o.value_label}` : o.value_label,
        )
        .filter(Boolean)
        .join(" · ")
    : "";

  return (
    <ApolenaEmailLayout
      preview={`[NUEVA ORDEN · ${productBadgeLabel}] ${order_code} · Pago registrado`}
      eyebrow={`Nueva orden · ${productBadgeLabel}`}
      title={`Orden ${order_code}`}
      subtitle={
        <>
          Tracking ID:{" "}
          <strong style={{ fontFamily: EMAIL_TOKENS.fontMono }}>
            {tracking_id}
          </strong>
        </>
      }
      appUrl={cleanAppUrl}
      footerVariant="admin"
    >
      {/* Datos del cliente */}
      <Section style={emailStyles.card}>
        <Heading as="h2" style={emailStyles.sectionTitle}>
          Cliente y dirección de entrega
        </Heading>
        <Hr style={emailStyles.divider} />
        <Text style={emailStyles.bodyLine}>
          <strong>Cliente:</strong> {buyer_name} ({buyer_email})
        </Text>
        <Text style={emailStyles.bodyLine}>
          <strong>WhatsApp / Teléfono:</strong> {buyer_phone}
        </Text>
        <Text style={emailStyles.bodyLine}>
          <strong>Dirección:</strong> {shipping_address}
        </Text>
        {customizations?.delivery_location && (
          <Text style={emailStyles.bodyLine}>
            <strong>Ubicación GPS:</strong>{" "}
            <Link
              href={
                customizations.delivery_location.google_maps_url ||
                `https://www.google.com/maps?q=${customizations.delivery_location.lat},${customizations.delivery_location.lng}`
              }
              style={{
                color: EMAIL_TOKENS.primary,
                textDecoration: "underline",
                fontWeight: "600",
              }}
            >
              Abrir en Google Maps (
              {customizations.delivery_location.lat.toFixed(6)},{" "}
              {customizations.delivery_location.lng.toFixed(6)})
            </Link>
          </Text>
        )}
      </Section>

      {/* Especificaciones */}
      <Section style={emailStyles.card}>
        <Heading as="h2" style={emailStyles.sectionTitle}>
          {hasMultipleItems
            ? `Productos de la orden (${totalUnits} unidades)`
            : "Especificaciones del producto"}
        </Heading>
        <Hr style={emailStyles.divider} />
        {hasMultipleItems ? (
          <>
            {items.map((it, idx) => {
              const itemOrient = it.orientation
                ? ADMIN_ORIENTATION_LABEL_MAP[it.orientation] || it.orientation
                : null;
              const qty = Math.max(1, Number(it.quantity) || 1);
              const lineSub = Number(
                it.subtotal ?? Number(it.unit_price || 0) * qty,
              );
              const optSummary = Array.isArray(it.selected_options)
                ? it.selected_options
                    .map((o) => o.value_label)
                    .filter(Boolean)
                    .join(" · ")
                : "";
              const label = resolveAdminProductLabel(it.product_type);
              return (
                <Text key={idx} style={emailStyles.bodyLine}>
                  <strong>
                    {idx + 1}. {qty}x {label}
                    {it.theme_name ? ` · ${it.theme_name}` : ""}
                    {itemOrient ? ` (${itemOrient})` : ""}
                  </strong>{" "}
                  — {optSummary || [it.size_label, it.frame_name].filter(Boolean).join(" · ") || "Estándar"}
                  {it.pet_name ? ` · Nombre: "${it.pet_name}"` : ""} ·{" "}
                  <strong style={{ color: EMAIL_TOKENS.primary }}>
                    S/ {lineSub.toFixed(2)}
                  </strong>
                </Text>
              );
            })}
            <Text
              style={{
                ...emailStyles.bodyLine,
                color: EMAIL_TOKENS.primary,
                fontWeight: "600",
                marginTop: "10px",
              }}
            >
              Nota logística: despachar a taller, confirmar recepción en oficina
              Apolena y consolidar en un solo envío.
            </Text>
          </>
        ) : (
          <>
            <Text style={emailStyles.bodyLine}>
              <strong>Producto:</strong>{" "}
              {resolveAdminProductLabel(resolvedProductType)}
              {customizations.theme_name
                ? ` · ${customizations.theme_name}`
                : ""}
              {orientationLabel ? ` (${orientationLabel})` : ""}
            </Text>
            {singleSelectedOpts ? (
              <Text style={emailStyles.bodyLine}>
                <strong>Opciones:</strong> {singleSelectedOpts}
              </Text>
            ) : (
              <>
                <Text style={emailStyles.bodyLine}>
                  <strong>Medida:</strong>{" "}
                  {customizations.size_label || "No especificada"}
                </Text>
                <Text style={emailStyles.bodyLine}>
                  <strong>Presentación:</strong>{" "}
                  {customizations.frame_name || "Lienzo Estilo 3D"}
                </Text>
              </>
            )}
            {petName && (
              <Text
                style={{
                  ...emailStyles.bodyLine,
                  color: EMAIL_TOKENS.primary,
                  fontWeight: "600",
                }}
              >
                <strong>Nombre incluido:</strong> &ldquo;{petName}&rdquo;
              </Text>
            )}
            {customizations.dedication_note && (
              <Text style={emailStyles.bodyLine}>
                <strong>Dedicatoria:</strong> &ldquo;
                {customizations.dedication_note}&rdquo;
              </Text>
            )}
          </>
        )}
      </Section>

      {/* Finanzas */}
      <Section
        style={{
          backgroundColor: EMAIL_TOKENS.primaryTint,
          border: `1px solid ${EMAIL_TOKENS.primaryBorder}`,
          borderRadius: "16px",
          padding: "16px 20px",
          margin: "18px 0",
        }}
      >
        <Heading as="h2" style={emailStyles.sectionTitle}>
          {remaining_amount > 0
            ? "Pago parcial registrado"
            : isOnlinePaymentMethod(payment_method) ||
                payment_method === "courtesy"
              ? "Pago 100% verificado automáticamente"
              : "Pago 100% registrado"}
        </Heading>
        <Hr style={{ borderColor: EMAIL_TOKENS.primaryBorder, margin: "10px 0" }} />
        <Text style={emailStyles.bodyLine}>
          <strong>Método:</strong> {getPaymentMethodDisplayLabel(payment_method)}{" "}
          · <strong>Op / Ref:</strong> {operation_number || "Por verificar"}
        </Text>
        <Text
          style={{
            color: EMAIL_TOKENS.primary,
            fontSize: "14px",
            fontWeight: "700",
            margin: "6px 0 0",
          }}
        >
          Monto recibido: S/ {advance_amount.toFixed(2)}
        </Text>
        {remaining_amount > 0 && (
          <Text style={emailStyles.bodyLine}>
            <strong>Saldo contraentrega:</strong> S/{" "}
            {remaining_amount.toFixed(2)}
          </Text>
        )}
      </Section>

      <Section style={{ textAlign: "center", marginTop: "22px" }}>
        <Button style={emailStyles.primaryButton} href={adminUrl}>
          Gestionar orden en el Dashboard
        </Button>
      </Section>
    </ApolenaEmailLayout>
  );
}

export { OrderCreatedAdminEmail };
