import * as React from "react";
import {
  Button,
  Column,
  Heading,
  Hr,
  Link,
  Row,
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

export interface OrderCreatedEmailItemSummary {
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

export interface OrderCreatedBuyerEmailProps {
  order_code: string;
  tracking_id: string;
  buyer_name: string;
  total_amount: number;
  advance_amount: number;
  remaining_amount: number;
  payment_method: string;
  shipping_address?: string;
  product_type?: string;
  items?: OrderCreatedEmailItemSummary[];
  customizations?: {
    product_type?: string;
    orientation?: string;
    theme_name?: string;
    size_label?: string;
    frame_name?: string;
    finish_label?: string;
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

const ORIENTATION_LABEL_MAP: Record<string, string> = {
  portrait: "Vertical",
  landscape: "Horizontal",
  square: "Cuadrada",
};

function resolveItemTitle(
  productType?: string,
  themeName?: string | null,
  orientationLabel?: string | null,
): string {
  const clean = String(productType || "")
    .trim()
    .toLowerCase()
    .replace(/-/g, "_");
  if (clean === "fotolienzo") {
    return `Fotolienzo${orientationLabel ? ` (${orientationLabel})` : ""}`;
  }
  if (
    !clean ||
    clean === "cuadros_personalizados" ||
    clean === "cuadros_duo" ||
    clean === "retrato_lapiz" ||
    clean === "retrato_a_lapiz"
  ) {
    return themeName ? `Retrato Artístico · ${themeName}` : "Retrato Artístico";
  }
  return themeName || clean.replace(/_/g, " ");
}

export default function OrderCreatedBuyerEmail({
  order_code = "ORD-2026-0001",
  buyer_name = "Valeria",
  total_amount = 195,
  advance_amount = 195,
  remaining_amount = 0,
  payment_method = "yape",
  shipping_address = "Av. Pardo 450, Dpto 802, Miraflores, Lima",
  product_type,
  items,
  customizations = {
    size_label: "40 × 60 cm",
    frame_name: "Lienzo Estilo 3D",
    pet_inscription: { pet_name: "Firulays" },
  },
  app_url = "https://www.apolena.shop",
}: OrderCreatedBuyerEmailProps) {
  const cleanAppUrl = app_url.replace(/\/$/, "");
  const trackingUrl = `${cleanAppUrl}/track/${order_code}`;
  const petName = customizations.pet_inscription?.pet_name;
  const resolvedProductType =
    product_type || customizations?.product_type || "cuadros_personalizados";
  const isFotolienzo = resolvedProductType === "fotolienzo";
  const hasMultipleItems = Array.isArray(items) && items.length > 1;
  const totalUnits = hasMultipleItems
    ? items.reduce((sum, it) => sum + Math.max(1, Number(it.quantity) || 1), 0)
    : 1;
  const orientationLabel = customizations?.orientation
    ? ORIENTATION_LABEL_MAP[customizations.orientation] ||
      customizations.orientation
    : null;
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
      preview={`Recibimos tu orden ${order_code}. Sigue tu pedido en vivo en Apolena.`}
      eyebrow="Pedido confirmado"
      title={`¡Gracias por tu compra, ${buyer_name}!`}
      subtitle={
        <>
          Hemos recibido tu orden <strong>{order_code}</strong>. Te avisaremos
          por correo en cada etapa: fabricación, despacho y entrega.
        </>
      }
      appUrl={cleanAppUrl}
      footerVariant="customer"
    >
      {/* Código de orden destacado */}
      <Section style={emailStyles.heroBand}>
        <Text
          style={{
            color: "#D5E6DF",
            fontSize: "10.5px",
            letterSpacing: "1.4px",
            fontWeight: "700",
            textTransform: "uppercase",
            margin: "0 0 6px",
          }}
        >
          Código de orden
        </Text>
        <Text
          style={{
            color: "#FFFFFF",
            fontFamily: EMAIL_TOKENS.fontMono,
            fontSize: "26px",
            fontWeight: "700",
            letterSpacing: "0.8px",
            margin: "0 0 8px",
          }}
        >
          {order_code}
        </Text>
        <Text
          style={{
            color: "#D5E6DF",
            fontSize: "12px",
            lineHeight: "1.5",
            margin: "0 0 18px",
          }}
        >
          Usa este código para seguir tu pedido en vivo. Al despacharlo te
          enviaremos los datos del courier y tracking definitivo.
        </Text>
        <Button style={emailStyles.lightButton} href={trackingUrl}>
          Rastrear pedido en vivo
        </Button>
      </Section>

      {/* Detalle del pedido */}
      <Section style={emailStyles.card}>
        <Heading as="h2" style={emailStyles.sectionTitle}>
          {hasMultipleItems
            ? `Resumen de tu pedido (${totalUnits} unidades)`
            : "Resumen de tu pedido"}
        </Heading>
        <Hr style={emailStyles.divider} />

        {hasMultipleItems ? (
          <>
            {items.map((it, idx) => {
              const itemOrient = it.orientation
                ? ORIENTATION_LABEL_MAP[it.orientation] || it.orientation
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
              const specLine =
                optSummary ||
                [
                  it.size_label,
                  it.frame_name,
                  it.pet_name ? `Nombre: "${it.pet_name}"` : null,
                ]
                  .filter(Boolean)
                  .join(" · ");

              return (
                <Row key={idx} style={emailStyles.rowItem}>
                  <Column style={emailStyles.rowKey}>
                    <strong style={{ color: EMAIL_TOKENS.textMain }}>
                      {qty}x{" "}
                      {resolveItemTitle(
                        it.product_type,
                        it.theme_name,
                        itemOrient,
                      )}
                    </strong>
                    {specLine && (
                      <>
                        <br />
                        <span
                          style={{
                            fontSize: "11px",
                            color: EMAIL_TOKENS.textMuted,
                          }}
                        >
                          {specLine}
                        </span>
                      </>
                    )}
                  </Column>
                  <Column style={emailStyles.rowVal}>
                    S/ {lineSub.toFixed(2)}
                  </Column>
                </Row>
              );
            })}
            <Text
              style={{
                fontSize: "11.5px",
                color: EMAIL_TOKENS.primary,
                margin: "10px 0 6px",
              }}
            >
              Consolidaremos todos tus productos en nuestra oficina para
              entregártelos juntos en un solo envío.
            </Text>
          </>
        ) : (
          <>
            <Row style={emailStyles.rowItem}>
              <Column style={emailStyles.rowKey}>Producto</Column>
              <Column style={emailStyles.rowVal}>
                {resolveItemTitle(
                  resolvedProductType,
                  customizations.theme_name,
                  orientationLabel,
                )}
              </Column>
            </Row>
            {singleSelectedOpts ? (
              <Row style={emailStyles.rowItem}>
                <Column style={emailStyles.rowKey}>Opciones</Column>
                <Column style={emailStyles.rowVal}>{singleSelectedOpts}</Column>
              </Row>
            ) : (
              <>
                {customizations.size_label && (
                  <Row style={emailStyles.rowItem}>
                    <Column style={emailStyles.rowKey}>Medida</Column>
                    <Column style={emailStyles.rowVal}>
                      {customizations.size_label}
                    </Column>
                  </Row>
                )}
                {customizations.frame_name && (
                  <Row style={emailStyles.rowItem}>
                    <Column style={emailStyles.rowKey}>Presentación</Column>
                    <Column style={emailStyles.rowVal}>
                      {customizations.frame_name}
                    </Column>
                  </Row>
                )}
              </>
            )}
            {petName && (
              <Row style={emailStyles.rowItem}>
                <Column style={emailStyles.rowKey}>
                  {isFotolienzo ? "Nombre en lienzo" : "Nombre incluido"}
                </Column>
                <Column
                  style={{
                    ...emailStyles.rowVal,
                    color: EMAIL_TOKENS.primary,
                  }}
                >
                  &ldquo;{petName}&rdquo;
                </Column>
              </Row>
            )}
            {customizations.dedication_note && (
              <Row style={emailStyles.rowItem}>
                <Column style={emailStyles.rowKey}>Dedicatoria</Column>
                <Column style={emailStyles.rowVal}>
                  &ldquo;{customizations.dedication_note}&rdquo;
                </Column>
              </Row>
            )}
          </>
        )}

        <Row style={emailStyles.rowItem}>
          <Column style={emailStyles.rowKey}>Dirección de entrega</Column>
          <Column style={emailStyles.rowVal}>{shipping_address}</Column>
        </Row>

        {customizations?.delivery_location && (
          <Row style={emailStyles.rowItem}>
            <Column style={emailStyles.rowKey}>Ubicación GPS</Column>
            <Column style={emailStyles.rowVal}>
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
                Ver en Google Maps
              </Link>
            </Column>
          </Row>
        )}

        <Hr style={emailStyles.divider} />

        {/* Desglose financiero */}
        <Row style={emailStyles.rowItem}>
          <Column style={emailStyles.rowKey}>Total de la orden</Column>
          <Column
            style={{
              ...emailStyles.rowVal,
              fontSize: "14px",
              fontWeight: "700",
            }}
          >
            S/ {total_amount.toFixed(2)}
          </Column>
        </Row>
        <Row style={emailStyles.rowItem}>
          <Column
            style={{
              ...emailStyles.rowKey,
              color: EMAIL_TOKENS.primary,
              fontWeight: "600",
            }}
          >
            {remaining_amount > 0
              ? `Adelanto abonado (${getPaymentMethodDisplayLabel(payment_method)})`
              : isOnlinePaymentMethod(payment_method) ||
                  payment_method === "courtesy"
                ? `Pago total verificado (${getPaymentMethodDisplayLabel(payment_method)})`
                : `Pago total registrado (${getPaymentMethodDisplayLabel(payment_method)})`}
          </Column>
          <Column
            style={{
              ...emailStyles.rowVal,
              color: EMAIL_TOKENS.primary,
              fontWeight: "700",
            }}
          >
            S/ {advance_amount.toFixed(2)} ✓
          </Column>
        </Row>
        {remaining_amount > 0 && (
          <Row style={emailStyles.rowItem}>
            <Column style={emailStyles.rowKey}>Saldo contraentrega</Column>
            <Column style={emailStyles.rowVal}>
              S/ {remaining_amount.toFixed(2)}
            </Column>
          </Row>
        )}
      </Section>

      {/* Nota informativa limpia */}
      <Section style={emailStyles.cardWhite}>
        <Text
          style={{
            color: EMAIL_TOKENS.textMuted,
            fontSize: "12px",
            lineHeight: "1.55",
            margin: "0",
            textAlign: "center",
          }}
        >
          Te avisaremos por correo apenas tu pedido entre a taller y nuevamente
          cuando salga rumbo a tu dirección con protección reforzada.
        </Text>
      </Section>
    </ApolenaEmailLayout>
  );
}
