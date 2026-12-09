import * as React from "react";
import {
  Body,
  Button,
  Column,
  Container,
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

export interface AbandonedPortraitRecoveryEmailProps {
  recipient_name: string;
  pet_name: string;
  theme_name: string;
  preview_image_url?: string | null;
  resume_url: string;
  promo_badge?: string | null;
  starting_price_pen?: number | null;
  original_price_pen?: number | null;
  promo_ends_label?: string | null;
  whatsapp_url?: string | null;
  app_url?: string;
}

export default function AbandonedPortraitRecoveryEmail({
  recipient_name = "Amante de los engreidos",
  pet_name = "Mi Mascota",
  theme_name = "El Rey",
  preview_image_url = null,
  resume_url = "https://www.apolena.shop/products/cuadros-personalizados?step=3",
  promo_badge = null,
  starting_price_pen = null,
  original_price_pen = null,
  promo_ends_label = null,
  whatsapp_url = null,
  app_url = "https://www.apolena.shop",
}: AbandonedPortraitRecoveryEmailProps) {
  const cleanName = recipient_name?.trim() || "Hola";
  const cleanPetName = pet_name?.trim() || "";
  const hasRealPetName =
    Boolean(cleanPetName) && cleanPetName.toLowerCase() !== "mi mascota";
  const cleanTheme = theme_name?.trim() || "Personalizado";
  const safePreviewUrl =
    typeof preview_image_url === "string" &&
    preview_image_url.startsWith("http") &&
    !preview_image_url.includes("/masters/")
      ? preview_image_url
      : null;

  const hasPromo =
    Boolean(promo_badge) &&
    typeof starting_price_pen === "number" &&
    starting_price_pen > 0;
  const hasComparePrice =
    hasPromo &&
    typeof original_price_pen === "number" &&
    typeof starting_price_pen === "number" &&
    original_price_pen > starting_price_pen;

  const headingTitle = hasRealPetName
    ? `El retrato de ${cleanPetName} sigue esperándote`
    : `Tu retrato estilo ${cleanTheme} sigue esperándote`;

  const previewText = hasRealPetName
    ? `Guardamos el retrato de ${cleanPetName} (${cleanTheme}) en Apolena. Retómalo con un clic.`
    : `Guardamos tu retrato estilo ${cleanTheme} en Apolena. Retómalo con un clic.`;

  return (
    <Html lang="es">
      <Head />
      <Preview>{previewText}</Preview>
      <Body style={main}>
        <Container style={container}>
          {/* Header */}
          <Section style={headerSection}>
            <Row>
              <Column align="center">
                <Text style={brandTag}>APOLENA · TU RETRATO ESTÁ GUARDADO</Text>
                <Heading style={mainHeading}>{headingTitle}</Heading>
                <Text style={subheading}>
                  Hola {cleanName}, guardamos el diseño personalizado de{" "}
                  {hasRealPetName ? (
                    <strong>{cleanPetName}</strong>
                  ) : (
                    "tu mascota"
                  )}{" "}
                  en estilo <strong>{cleanTheme}</strong> para que no tengas que
                  volver a empezar.
                </Text>
              </Column>
            </Row>
          </Section>

          {/* Vista Previa Protegida */}
          {safePreviewUrl && (
            <Section style={previewCard}>
              <Img
                src={safePreviewUrl}
                alt={`Vista previa del retrato estilo ${cleanTheme}`}
                width="360"
                style={previewImage}
              />
              <Text style={previewCaption}>
                Vista previa protegida · Tu cuadro físico se imprime a 300 DPI
                en lienzo canvas sin marcas de agua.
              </Text>
            </Section>
          )}

          {/* Promo Activa (si existe campaña vigente en catálogo) */}
          {hasPromo && (
            <Section style={promoCard}>
              <Text style={promoBadgeStyle}>{promo_badge}</Text>
              <Text style={promoPriceLine}>
                Tu cuadro en lienzo desde{" "}
                <strong style={promoCurrentPrice}>
                  S/ {Number(starting_price_pen).toFixed(0)}
                </strong>
                {hasComparePrice && (
                  <span style={promoOldPrice}>
                    {" "}
                    S/ {Number(original_price_pen).toFixed(0)}
                  </span>
                )}
              </Text>
              {promo_ends_label && (
                <Text style={promoEndsStyle}>{promo_ends_label}</Text>
              )}
            </Section>
          )}

          {/* CTA Principal */}
          <Section style={ctaCard}>
            <Text style={ctaLabel}>LISTO PARA ELEGIR MEDIDA Y MARCO</Text>
            <Text style={ctaTitle}>
              Llévalo directo a tu pared en pocos días
            </Text>
            <Text style={ctaSubtitle}>
              Sin volver a subir fotos · Personaliza el tamaño ideal, marco y
              dedicatoria en segundos.
            </Text>
            <Button style={goldButton} href={resume_url}>
              Retomar y pedir mi cuadro ahora
            </Button>
          </Section>

          {/* Garantías de confianza */}
          <Section style={trustCard}>
            <Heading as="h2" style={trustHeading}>
              Por qué elegir tu cuadro Apolena
            </Heading>
            <Hr style={divider} />
            <Text style={trustItem}>
              <strong>1. Calidad Fine Art 300 DPI:</strong> Impresión de alta
              definición en lienzo canvas tensado en bastidor sólido, listo para
              colgar.
            </Text>
            <Text style={trustItem}>
              <strong>2. Delivery incluido en Lima Metropolitana:</strong>{" "}
              Enviamos también a todo el Perú con embalaje protector.
            </Text>
            <Text style={trustItemLast}>
              <strong>3. Revisión antes de imprimir:</strong> Ya conoces tu
              diseño terminado antes de confirmar el pedido.
            </Text>
          </Section>

          {/* Ayuda por WhatsApp */}
          {whatsapp_url && (
            <Section style={whatsappSection}>
              <Text style={whatsappText}>
                ¿Tienes dudas sobre qué medida o acabado elegir?{" "}
                <Link href={whatsapp_url} style={whatsappLink}>
                  Escríbenos por WhatsApp y te asesoramos
                </Link>
              </Text>
            </Section>
          )}

          {/* Footer */}
          <Section style={footerSection}>
            <Text style={footerBrand}>
              Apolena · Retratos personalizados para mascotas
            </Text>
            <Text style={footerLinks}>
              <Link
                href={`${app_url}/products/cuadros-personalizados`}
                style={footerLink}
              >
                Estudio de Retratos
              </Link>{" "}
              ·{" "}
              <Link href={`${app_url}/products/fotolienzo`} style={footerLink}>
                Fotolienzo
              </Link>{" "}
              ·{" "}
              <Link href={`${app_url}/orders`} style={footerLink}>
                Mis Órdenes
              </Link>
            </Text>
            <Text style={footerNote}>
              Recibes este recordatorio porque generaste una vista previa con tu
              cuenta en apolena.shop.
            </Text>
          </Section>
        </Container>
      </Body>
    </Html>
  );
}

const main = {
  backgroundColor: "#FAF8F5",
  fontFamily:
    '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
  padding: "28px 12px",
};

const container = {
  backgroundColor: "#FFFFFF",
  border: "1px solid #E8DEC8",
  borderRadius: "24px",
  maxWidth: "580px",
  margin: "0 auto",
  padding: "32px 26px",
};

const headerSection = {
  textAlign: "center" as const,
  marginBottom: "22px",
};

const brandTag = {
  color: "#94713F",
  fontSize: "11px",
  fontWeight: "bold",
  letterSpacing: "1.8px",
  textTransform: "uppercase" as const,
  margin: "0 0 10px",
};

const mainHeading = {
  color: "#174B3D",
  fontFamily: "Georgia, serif",
  fontSize: "26px",
  fontWeight: "bold",
  lineHeight: "1.25",
  margin: "0 0 12px",
};

const subheading = {
  color: "#4A463F",
  fontSize: "14px",
  lineHeight: "1.6",
  margin: "0",
};

const previewCard = {
  backgroundColor: "#FFFBF2",
  border: "1px solid #E8DEC8",
  borderRadius: "20px",
  padding: "18px 16px",
  textAlign: "center" as const,
  margin: "18px 0",
};

const previewImage = {
  borderRadius: "14px",
  border: "1px solid #E8DEC8",
  display: "block",
  margin: "0 auto",
  maxWidth: "100%",
  height: "auto",
};

const previewCaption = {
  color: "#6B665C",
  fontSize: "11px",
  lineHeight: "1.5",
  margin: "12px 0 0",
};

const promoCard = {
  backgroundColor: "#FEF2F2",
  border: "1px solid #FECACA",
  borderRadius: "16px",
  padding: "14px 18px",
  textAlign: "center" as const,
  margin: "16px 0",
};

const promoBadgeStyle = {
  color: "#B91C1C",
  fontSize: "11px",
  fontWeight: "bold",
  letterSpacing: "1px",
  textTransform: "uppercase" as const,
  margin: "0 0 4px",
};

const promoPriceLine = {
  color: "#141414",
  fontSize: "16px",
  margin: "0 0 4px",
};

const promoCurrentPrice = {
  color: "#174B3D",
  fontSize: "20px",
};

const promoOldPrice = {
  color: "#78716C",
  fontSize: "13px",
  textDecoration: "line-through",
};

const promoEndsStyle = {
  color: "#7F1D1D",
  fontSize: "12px",
  fontWeight: "600",
  margin: "0",
};

const ctaCard = {
  backgroundColor: "#174B3D",
  borderRadius: "20px",
  padding: "24px 20px",
  textAlign: "center" as const,
  margin: "20px 0",
};

const ctaLabel = {
  color: "#c6a26c",
  fontSize: "11px",
  fontWeight: "bold",
  letterSpacing: "1.4px",
  margin: "0 0 8px",
};

const ctaTitle = {
  color: "#FFFFFF",
  fontFamily: "Georgia, serif",
  fontSize: "20px",
  fontWeight: "bold",
  lineHeight: "1.3",
  margin: "0 0 8px",
};

const ctaSubtitle = {
  color: "#E8DEC8",
  fontSize: "13px",
  lineHeight: "1.5",
  margin: "0 0 18px",
};

const goldButton = {
  backgroundColor: "#c6a26c",
  borderRadius: "999px",
  color: "#174B3D",
  display: "inline-block",
  fontSize: "14px",
  fontWeight: "bold",
  padding: "13px 28px",
  textAlign: "center" as const,
  textDecoration: "none",
};

const trustCard = {
  backgroundColor: "#FFFBF2",
  border: "1px solid #E8DEC8",
  borderRadius: "18px",
  padding: "18px 20px",
  margin: "18px 0",
};

const trustHeading = {
  color: "#174B3D",
  fontFamily: "Georgia, serif",
  fontSize: "15px",
  fontWeight: "bold",
  margin: "0 0 8px",
};

const divider = {
  borderColor: "#E8DEC8",
  margin: "10px 0 12px",
};

const trustItem = {
  color: "#3E3C37",
  fontSize: "12px",
  lineHeight: "1.55",
  margin: "0 0 8px",
};

const trustItemLast = {
  color: "#3E3C37",
  fontSize: "12px",
  lineHeight: "1.55",
  margin: "0",
};

const whatsappSection = {
  backgroundColor: "#FAFAF8",
  border: "1px solid #EFEAE0",
  borderRadius: "14px",
  padding: "12px 16px",
  textAlign: "center" as const,
  margin: "16px 0",
};

const whatsappText = {
  color: "#5C5850",
  fontSize: "12px",
  lineHeight: "1.5",
  margin: "0",
};

const whatsappLink = {
  color: "#174B3D",
  fontWeight: "bold",
  textDecoration: "underline",
};

const footerSection = {
  borderTop: "1px solid #E8DEC8",
  marginTop: "24px",
  paddingTop: "18px",
  textAlign: "center" as const,
};

const footerBrand = {
  color: "#174B3D",
  fontSize: "11px",
  fontWeight: "bold",
  margin: "0 0 6px",
};

const footerLinks = {
  color: "#8A857A",
  fontSize: "11px",
  margin: "0 0 8px",
};

const footerLink = {
  color: "#174B3D",
  textDecoration: "underline",
};

const footerNote = {
  color: "#A09B90",
  fontSize: "10px",
  lineHeight: "1.45",
  margin: "0",
};

export { AbandonedPortraitRecoveryEmail };
