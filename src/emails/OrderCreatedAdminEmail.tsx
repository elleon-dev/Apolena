import * as React from "react";
import {
  Body,
  Button,
  Container,
  Column,
  Head,
  Heading,
  Hr,
  Html,
  Link,
  Preview,
  Row,
  Section,
  Text,
} from "@react-email/components";
import {
  getPaymentMethodDisplayLabel,
  isOnlinePaymentMethod,
} from "@/lib/payments/display";

export interface OrderCreatedAdminEmailItemSummary {
  product_type?: string;
  theme_name?: string | null;
  orientation?: string | null;
  size_label?: string | null;
  frame_name?: string | null;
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

export default function OrderCreatedAdminEmail({
  order_code = "AP-94812",
  tracking_id = "TRK-2026-94812",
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
    size_label: "Grande (L) · 40 × 50 cm",
    frame_name: "Lienzo en Bastidor de Madera",
    pet_inscription: { pet_name: "Firulays" },
  },
  app_url = "https://www.apolena.shop",
}: OrderCreatedAdminEmailProps) {
  const adminUrl = `${app_url}/dashboard`;
  const petName = customizations.pet_inscription?.pet_name;
  const resolvedProductType =
    product_type || customizations?.product_type || "cuadros_personalizados";
  const isFotolienzo = resolvedProductType === "fotolienzo";
  const hasMultipleItems = Array.isArray(items) && items.length > 1;
  const totalUnits = hasMultipleItems
    ? items.reduce((sum, it) => sum + Math.max(1, Number(it.quantity) || 1), 0)
    : 1;
  const orientationLabel = customizations?.orientation
    ? ADMIN_ORIENTATION_LABEL_MAP[customizations.orientation] ||
      customizations.orientation
    : null;
  const productBadgeLabel = hasMultipleItems
    ? `CARRITO MULTI-PRODUCTO (${totalUnits} UNIDADES)`
    : isFotolienzo
      ? "FOTOLIENZO PERSONALIZADO"
      : "ESTILOS PERSONALIZADOS";

  return (
    <Html lang="es">
      <Head />
      <Preview>
        [NUEVA ORDEN · {productBadgeLabel}] #{order_code} · Pago 100% registrado
      </Preview>
      <Body style={main}>
        <Container style={container}>
          <Section style={headerSection}>
            <Text style={badge}>TALLER APOLENA · {productBadgeLabel}</Text>
            <Heading style={mainHeading}>Orden #{order_code}</Heading>
            <Text style={trackingText}>Tracking ID: <strong>{tracking_id}</strong></Text>
          </Section>

          {/* Datos del Cliente y Envío */}
          <Section style={infoCard}>
            <Heading as="h2" style={cardTitle}>Datos del Comprador</Heading>
            <Hr style={divider} />
            <Text style={line}><strong>Cliente:</strong> {buyer_name} ({buyer_email})</Text>
            <Text style={line}><strong>Teléfono / WhatsApp:</strong> {buyer_phone}</Text>
            <Text style={line}><strong>Dirección Delivery:</strong> {shipping_address}</Text>
            {customizations?.delivery_location && (
              <Text style={lineGold}>
                <strong>📍 Pin Exacto en Mapa:</strong>{" "}
                <Link
                  href={
                    customizations.delivery_location.google_maps_url ||
                    `https://www.google.com/maps?q=${customizations.delivery_location.lat},${customizations.delivery_location.lng}`
                  }
                  style={{ color: "#F2D59B", textDecoration: "underline" }}
                >
                  Abrir Ubicación Exacta en Google Maps ({customizations.delivery_location.lat.toFixed(6)}, {customizations.delivery_location.lng.toFixed(6)})
                </Link>
              </Text>
            )}
          </Section>

          {/* Especificaciones de Taller */}
          <Section style={infoCard}>
            <Heading as="h2" style={cardTitle}>
              {hasMultipleItems
                ? `Productos del Carrito (${totalUnits} unidades · Envío consolidado)`
                : isFotolienzo
                  ? "Especificaciones del Fotolienzo"
                  : "Especificaciones del Cuadro Personalizado"}
            </Heading>
            <Hr style={divider} />
            {hasMultipleItems ? (
              <>
                {items.map((it, idx) => {
                  const itemIsFoto = it.product_type === "fotolienzo";
                  const itemOrient = it.orientation
                    ? ADMIN_ORIENTATION_LABEL_MAP[it.orientation] ||
                      it.orientation
                    : null;
                  const qty = Math.max(1, Number(it.quantity) || 1);
                  const lineSub = Number(
                    it.subtotal ?? (Number(it.unit_price || 0) * qty),
                  );
                  return (
                    <Text key={idx} style={line}>
                      <strong>
                        {idx + 1}. ({qty}x){" "}
                        {itemIsFoto
                          ? `Fotolienzo${itemOrient ? ` (${itemOrient})` : ""}`
                          : `Estilo Personalizado${it.theme_name ? ` · ${it.theme_name}` : ""}`}
                      </strong>{" "}
                      — {it.size_label || "Medida"} ·{" "}
                      {it.frame_name || "Bastidor 3D"}
                      {it.pet_name ? ` · Nombre: "${it.pet_name}"` : ""} ·{" "}
                      <strong>S/ {lineSub.toFixed(2)}</strong>
                    </Text>
                  );
                })}
                <Text style={lineGold}>
                  <strong>Nota logística:</strong> Despachar cada producto a su
                  taller correspondiente, recepcionar en oficina Apolena y
                  consolidar en un solo envío al cliente.
                </Text>
              </>
            ) : (
              <>
                <Text style={line}>
                  <strong>Producto:</strong>{" "}
                  {isFotolienzo
                    ? `Fotolienzo Personalizado${orientationLabel ? ` · Orientación ${orientationLabel}` : ""}`
                    : `Estilos Personalizados${customizations.theme_name ? ` · ${customizations.theme_name}` : ""}`}
                </Text>
                <Text style={line}><strong>Medida Lienzo:</strong> {customizations.size_label || "No especificado"}</Text>
                <Text style={line}><strong>Presentación:</strong> {customizations.frame_name || "Lienzo en bastidor"}</Text>
                {petName && (
                  <Text style={lineGold}>
                    <strong>
                      {isFotolienzo ? "Nombre grabado en lienzo:" : "Nombre de Mascota grabado:"}
                    </strong>{" "}
                    &ldquo;{petName}&rdquo;
                  </Text>
                )}
                {customizations.dedication_note && (
                  <Text style={line}><strong>Dedicatoria (Regalo):</strong> &ldquo;{customizations.dedication_note}&rdquo;</Text>
                )}
              </>
            )}
          </Section>

          {/* Financiero */}
          <Section style={infoCard}>
            <Heading as="h2" style={cardTitle}>
              {remaining_amount > 0
                ? "Validación de Pago 50%"
                : isOnlinePaymentMethod(payment_method) ||
                    payment_method === "courtesy"
                  ? "Pago 100% Verificado Automáticamente"
                  : "Validación de Pago 100%"}
            </Heading>
            <Hr style={divider} />
            <Text style={line}>
              <strong>Método:</strong> {getPaymentMethodDisplayLabel(payment_method)} ·{" "}
              <strong>Op / Ref:</strong> {operation_number || "Por verificar"}
            </Text>
            <Text style={lineGreen}>
              <strong>{remaining_amount > 0 ? "Adelanto 50% Recibido:" : "Pago Total 100% Recibido:"}</strong> S/ {advance_amount.toFixed(2)}
            </Text>
            {remaining_amount > 0 && (
              <Text style={line}><strong>Saldo 50% por cobrar Contraentrega:</strong> S/ {remaining_amount.toFixed(2)}</Text>
            )}
          </Section>

          <Section style={actionSection}>
            <Button style={button} href={adminUrl}>
              Gestionar Orden en Panel de Administración
            </Button>
          </Section>
        </Container>
      </Body>
    </Html>
  );
}

const main = {
  backgroundColor: "#0D2C24",
  fontFamily: '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif',
  margin: "0 auto",
  padding: "40px 10px",
};

const container = {
  backgroundColor: "#174B3D",
  borderRadius: "24px",
  border: "1px solid rgba(198, 162, 108, 0.4)",
  maxWidth: "560px",
  margin: "0 auto",
  padding: "32px 24px",
  color: "#FFFFFF",
};

const headerSection = {
  textAlign: "center" as const,
  marginBottom: "24px",
};

const badge = {
  backgroundColor: "rgba(198,162,108,0.2)",
  border: "1px solid #c6a26c",
  color: "#c6a26c",
  fontSize: "11px",
  fontWeight: "bold",
  letterSpacing: "2px",
  padding: "6px 14px",
  borderRadius: "999px",
  display: "inline-block",
  margin: "0 0 10px",
};

const mainHeading = {
  color: "#FFFFFF",
  fontSize: "26px",
  fontWeight: "bold",
  margin: "0 0 4px",
};

const trackingText = {
  color: "#E8DEC8",
  fontSize: "13px",
  margin: "0",
};

const infoCard = {
  backgroundColor: "#123B30",
  borderRadius: "16px",
  border: "1px solid rgba(198,162,108,0.25)",
  padding: "18px 20px",
  marginBottom: "16px",
};

const cardTitle = {
  color: "#c6a26c",
  fontSize: "14px",
  fontWeight: "bold",
  margin: "0 0 6px",
};

const divider = {
  borderColor: "rgba(198,162,108,0.2)",
  margin: "8px 0 12px",
};

const line = {
  fontSize: "12px",
  color: "#F3EDE2",
  margin: "4px 0",
  lineHeight: "1.5",
};

const lineGold = {
  fontSize: "13px",
  color: "#F2D59B",
  fontWeight: "bold",
  margin: "6px 0",
};

const lineGreen = {
  fontSize: "13px",
  color: "#6DE3A6",
  fontWeight: "bold",
  margin: "6px 0",
};

const actionSection = {
  textAlign: "center" as const,
  marginTop: "24px",
};

const button = {
  backgroundColor: "#c6a26c",
  borderRadius: "999px",
  color: "#174B3D",
  fontSize: "13px",
  fontWeight: "bold",
  padding: "12px 28px",
  textDecoration: "none",
  display: "inline-block",
};

export { OrderCreatedAdminEmail };

