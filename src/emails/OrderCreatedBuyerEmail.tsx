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
  Img,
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

export interface OrderCreatedEmailItemSummary {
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

export default function OrderCreatedBuyerEmail({
  order_code = "AP-94812",
  tracking_id = "TRK-2026-94812",
  buyer_name = "Valeria",
  total_amount = 195,
  advance_amount = 195,
  remaining_amount = 0,
  payment_method = "yape",
  shipping_address = "Av. Pardo 450, Dpto 802, Miraflores, Lima",
  product_type,
  items,
  customizations = {
    size_label: "Grande (L) · 40 × 50 cm",
    frame_name: "Lienzo en Bastidor de Madera",
    finish_label: "Lienzo Completo (Full Screen)",
    pet_inscription: { pet_name: "Firulays" },
  },
  app_url = "https://www.apolena.shop",
}: OrderCreatedBuyerEmailProps) {
  const trackingUrl = `${app_url}/track/${order_code}`;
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

  return (
    <Html lang="es">
      <Head />
      <Preview>¡Recibimos tu orden {order_code}! Sigue tu pedido en vivo en Apolena.</Preview>
      <Body style={main}>
        <Container style={container}>
          {/* Header Brand */}
          <Section style={headerSection}>
            <Row>
              <Column align="center">
                <Text style={brandTag}>APOLENA</Text>
                <Heading style={mainHeading}>¡Gracias por tu compra, {buyer_name}!</Heading>
                <Text style={subheading}>
                  Hemos recibido tu orden <strong>{order_code}</strong>. Nuestro equipo revisará tu pedido y te avisaremos por correo cuando pase a fabricación y despacho.
                </Text>
              </Column>
            </Row>
          </Section>

          {/* Order ID Hero Card */}
          <Section style={trackingCard}>
            <Text style={trackingLabel}>TU CÓDIGO DE ORDEN (ORDER ID)</Text>
            <Text style={trackingCode}>{order_code}</Text>
            <Text style={trackingHelp}>
              Usa este código para rastrear tu pedido. Al despacharlo con el courier recibirás tu Tracking ID definitivo por correo.
            </Text>
            <Button style={goldButton} href={trackingUrl}>
              Rastrear mi Pedido en Vivo
            </Button>
          </Section>

          {/* Order Details Card */}
          <Section style={cardSection}>
            <Heading as="h2" style={sectionTitle}>
              {hasMultipleItems
                ? `Productos de tu Pedido (${totalUnits} unidades)`
                : isFotolienzo
                  ? "Detalles de tu Fotolienzo Personalizado"
                  : "Detalles de tu Cuadro Personalizado"}
            </Heading>
            <Hr style={divider} />

            {hasMultipleItems ? (
              <>
                {items.map((it, idx) => {
                  const itemIsFoto = it.product_type === "fotolienzo";
                  const itemOrient = it.orientation
                    ? ORIENTATION_LABEL_MAP[it.orientation] || it.orientation
                    : null;
                  const qty = Math.max(1, Number(it.quantity) || 1);
                  const lineSub = Number(
                    it.subtotal ?? (Number(it.unit_price || 0) * qty),
                  );
                  return (
                    <Row key={idx} style={itemRow}>
                      <Column style={itemKey}>
                        <strong>
                          {qty}x{" "}
                          {itemIsFoto
                            ? `Fotolienzo${itemOrient ? ` (${itemOrient})` : ""}`
                            : `Estilo Personalizado${it.theme_name ? ` · ${it.theme_name}` : ""}`}
                        </strong>
                        <br />
                        <span style={{ fontSize: "11px", color: "#6B665C" }}>
                          {it.size_label || "Medida personalizada"}
                          {it.frame_name ? ` · ${it.frame_name}` : ""}
                          {it.pet_name ? ` · Nombre: "${it.pet_name}"` : ""}
                        </span>
                      </Column>
                      <Column style={itemValueBold}>
                        S/ {lineSub.toFixed(2)}
                      </Column>
                    </Row>
                  );
                })}
                <Text style={{ fontSize: "11px", color: "#174B3D", margin: "8px 0 10px" }}>
                  Cada producto se fabrica en su taller y consolidamos todos en
                  nuestra oficina para enviártelos juntos en una sola entrega.
                </Text>
              </>
            ) : (
              <>
                <Row style={itemRow}>
                  <Column style={itemKey}>Producto:</Column>
                  <Column style={itemValue}>
                    {isFotolienzo
                      ? `Fotolienzo Personalizado${orientationLabel ? ` (${orientationLabel})` : ""}`
                      : `Estilos Personalizados${customizations.theme_name ? ` · ${customizations.theme_name}` : ""}`}
                  </Column>
                </Row>
                <Row style={itemRow}>
                  <Column style={itemKey}>Tamaño del Lienzo:</Column>
                  <Column style={itemValue}>{customizations.size_label || "Grande (L)"}</Column>
                </Row>
                <Row style={itemRow}>
                  <Column style={itemKey}>Acabado y Presentación:</Column>
                  <Column style={itemValue}>{customizations.frame_name || "Lienzo en Bastidor de Madera"}</Column>
                </Row>
                {petName && (
                  <Row style={itemRow}>
                    <Column style={itemKey}>
                      {isFotolienzo ? "Nombre en el Lienzo:" : "Nombre de tu Mascota:"}
                    </Column>
                    <Column style={itemValueGold}>&ldquo;{petName}&rdquo;</Column>
                  </Row>
                )}
                {customizations.dedication_note && (
                  <Row style={itemRow}>
                    <Column style={itemKey}>Dedicatoria (Regalo):</Column>
                    <Column style={itemValue}>&ldquo;{customizations.dedication_note}&rdquo;</Column>
                  </Row>
                )}
              </>
            )}
            <Row style={itemRow}>
              <Column style={itemKey}>Dirección de Entrega:</Column>
              <Column style={itemValue}>{shipping_address}</Column>
            </Row>
            {customizations?.delivery_location && (
              <Row style={itemRow}>
                <Column style={itemKey}>Pin Exacto (GPS):</Column>
                <Column style={itemValueGold}>
                  <Link
                    href={
                      customizations.delivery_location.google_maps_url ||
                      `https://www.google.com/maps?q=${customizations.delivery_location.lat},${customizations.delivery_location.lng}`
                    }
                    style={{ color: "#174B3D", textDecoration: "underline", fontWeight: "bold" }}
                  >
                    📍 Ver ubicación exacta en Google Maps
                  </Link>
                </Column>
              </Row>
            )}

            <Hr style={divider} />

            {/* Financial Breakdown */}
            <Row style={itemRow}>
              <Column style={itemKey}>Total de la Orden:</Column>
              <Column style={itemValueBold}>S/ {total_amount.toFixed(2)}</Column>
            </Row>
            <Row style={itemRow}>
              <Column style={itemKeyGreen}>
                {remaining_amount > 0
                  ? `1er Pago Adelanto (50% abonado vía ${getPaymentMethodDisplayLabel(payment_method)}):`
                  : isOnlinePaymentMethod(payment_method) ||
                      payment_method === "courtesy"
                    ? `Pago Total Verificado (100% vía ${getPaymentMethodDisplayLabel(payment_method)}):`
                    : `Pago Total Registrado (100% vía ${getPaymentMethodDisplayLabel(payment_method)}):`}
              </Column>
              <Column style={itemValueGreen}>S/ {advance_amount.toFixed(2)} ✓</Column>
            </Row>
            {remaining_amount > 0 && (
              <Row style={itemRow}>
                <Column style={itemKey}>2do Pago Contraentrega (al recibir tu cuadro):</Column>
                <Column style={itemValueBold}>S/ {remaining_amount.toFixed(2)}</Column>
              </Row>
            )}
          </Section>

          {/* Reassurance Banner */}
          <Section style={reassuranceSection}>
            <Text style={reassuranceText}>
              Te notificaremos por correo y WhatsApp en cuanto tu lienzo esté tensado y embalado con esquineros de seguridad para salir a despacho.
            </Text>
          </Section>

          {/* Footer */}
          <Section style={footerSection}>
            <Text style={footerBrand}>Apolena · Cuadros Artísticos Personalizados</Text>
            <Text style={footerLinks}>
              <Link href={`${app_url}/terminos`} style={footerLink}>Términos y Condiciones</Link>
              {" · "}
              <Link href={`${app_url}/privacidad`} style={footerLink}>Privacidad</Link>
            </Text>
            <Text style={footerCopyright}>
              © {new Date().getFullYear()} Apolena Studio S.A.C. Todos los derechos reservados.
            </Text>
          </Section>
        </Container>
      </Body>
    </Html>
  );
}

// Estilos Email-Safe
const main = {
  backgroundColor: "#FFFBF2",
  fontFamily: '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif',
  margin: "0 auto",
  padding: "40px 10px",
};

const container = {
  backgroundColor: "#FFFFFF",
  borderRadius: "24px",
  border: "1px solid rgba(198, 162, 108, 0.4)",
  maxWidth: "580px",
  margin: "0 auto",
  padding: "36px 28px",
  boxShadow: "0 4px 16px rgba(0,0,0,0.04)",
};

const headerSection = {
  textAlign: "center" as const,
  marginBottom: "28px",
};

const brandTag = {
  fontSize: "11px",
  letterSpacing: "3px",
  fontWeight: "bold",
  color: "#c6a26c",
  textTransform: "uppercase" as const,
  margin: "0 0 10px",
};

const mainHeading = {
  color: "#174B3D",
  fontFamily: 'Georgia, serif',
  fontSize: "24px",
  fontWeight: "bold",
  margin: "0 0 12px",
  lineHeight: "1.3",
};

const subheading = {
  fontSize: "14px",
  color: "#4A463F",
  lineHeight: "1.6",
  margin: "0",
};

const trackingCard = {
  backgroundColor: "#174B3D",
  borderRadius: "18px",
  padding: "24px 20px",
  textAlign: "center" as const,
  margin: "24px 0",
};

const trackingLabel = {
  color: "#c6a26c",
  fontSize: "11px",
  letterSpacing: "1.5px",
  fontWeight: "bold",
  margin: "0 0 6px",
};

const trackingCode = {
  color: "#FFFFFF",
  fontFamily: 'Courier, monospace',
  fontSize: "26px",
  fontWeight: "bold",
  letterSpacing: "1px",
  margin: "0 0 8px",
};

const trackingHelp = {
  color: "#E8DEC8",
  fontSize: "12px",
  margin: "0 0 16px",
};

const goldButton = {
  backgroundColor: "#c6a26c",
  borderRadius: "999px",
  color: "#174B3D",
  fontSize: "13px",
  fontWeight: "bold",
  padding: "12px 28px",
  textDecoration: "none",
  textAlign: "center" as const,
  display: "inline-block",
  boxShadow: "0 2px 8px rgba(0,0,0,0.12)",
};

const cardSection = {
  backgroundColor: "#FFFBF2",
  borderRadius: "18px",
  border: "1px solid #E8DEC8",
  padding: "20px 22px",
  margin: "20px 0",
};

const sectionTitle = {
  color: "#174B3D",
  fontFamily: 'Georgia, serif',
  fontSize: "16px",
  fontWeight: "bold",
  margin: "0 0 8px",
};

const divider = {
  borderColor: "#E8DEC8",
  margin: "12px 0",
};

const itemRow = {
  marginBottom: "8px",
};

const itemKey = {
  fontSize: "12px",
  color: "#6B665C",
  width: "55%",
};

const itemValue = {
  fontSize: "12px",
  color: "#141414",
  fontWeight: "500",
  textAlign: "right" as const,
};

const itemValueBold = {
  fontSize: "13px",
  color: "#141414",
  fontWeight: "bold",
  textAlign: "right" as const,
};

const itemValueGold = {
  fontSize: "13px",
  color: "#b08544",
  fontWeight: "bold",
  textAlign: "right" as const,
};

const itemKeyGreen = {
  fontSize: "12px",
  color: "#174B3D",
  fontWeight: "bold",
  width: "60%",
};

const itemValueGreen = {
  fontSize: "13px",
  color: "#174B3D",
  fontWeight: "bold",
  textAlign: "right" as const,
};

const reassuranceSection = {
  backgroundColor: "#FAFAF8",
  borderRadius: "14px",
  padding: "14px 18px",
  margin: "16px 0",
  border: "1px solid #EFEAE0",
};

const reassuranceText = {
  fontSize: "12px",
  color: "#5C5850",
  lineHeight: "1.5",
  margin: "0",
  textAlign: "center" as const,
};

const footerSection = {
  textAlign: "center" as const,
  marginTop: "28px",
  paddingTop: "20px",
  borderTop: "1px solid #E8DEC8",
};

const footerBrand = {
  fontSize: "11px",
  fontWeight: "bold",
  color: "#174B3D",
  margin: "0 0 6px",
};

const footerLinks = {
  fontSize: "11px",
  color: "#8A857A",
  margin: "0 0 8px",
};

const footerLink = {
  color: "#174B3D",
  textDecoration: "underline",
};

const footerCopyright = {
  fontSize: "10px",
  color: "#A09B90",
  margin: "0",
};

export { OrderCreatedBuyerEmail };

