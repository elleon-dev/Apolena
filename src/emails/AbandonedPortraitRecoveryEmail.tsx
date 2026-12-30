import * as React from "react";
import {
  Button,
  Heading,
  Hr,
  Img,
  Link,
  Section,
  Text,
} from "@react-email/components";
import {
  ApolenaEmailLayout,
  EMAIL_TOKENS,
  emailStyles,
} from "./EmailLayout";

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
  recipient_name = "Hola",
  pet_name = "Mi Mascota",
  theme_name = "El Rey",
  preview_image_url = null,
  resume_url = "https://www.apolena.shop/productos",
  promo_badge = null,
  starting_price_pen = null,
  original_price_pen = null,
  promo_ends_label = null,
  whatsapp_url = null,
  app_url = "https://www.apolena.shop",
}: AbandonedPortraitRecoveryEmailProps) {
  const cleanAppUrl = app_url.replace(/\/$/, "");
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
    : `Tu diseño ${cleanTheme} sigue guardado`;

  const previewText = hasRealPetName
    ? `Guardamos el diseño de ${cleanPetName} (${cleanTheme}) en Apolena. Retómalo en un clic.`
    : `Guardamos tu diseño ${cleanTheme} en Apolena. Retómalo en un clic.`;

  return (
    <ApolenaEmailLayout
      preview={previewText}
      eyebrow="Tu diseño está guardado"
      title={headingTitle}
      subtitle={
        <>
          Hola {cleanName}, guardamos tu avance de{" "}
          {hasRealPetName ? <strong>{cleanPetName}</strong> : "tu mascota"} en{" "}
          <strong>{cleanTheme}</strong> para que puedas continuar sin volver a
          empezar.
        </>
      }
      appUrl={cleanAppUrl}
      footerVariant="customer"
      footerNote="Recibes este recordatorio porque iniciaste un diseño o carrito en apolena.shop."
    >
      {/* Vista previa protegida */}
      {safePreviewUrl && (
        <Section
          style={{
            ...emailStyles.card,
            textAlign: "center",
          }}
        >
          <Img
            src={safePreviewUrl}
            alt={`Vista previa de ${cleanTheme}`}
            width="360"
            style={{
              borderRadius: "14px",
              border: `1px solid ${EMAIL_TOKENS.border}`,
              display: "block",
              margin: "0 auto",
              maxWidth: "100%",
              height: "auto",
            }}
          />
          <Text
            style={{
              color: EMAIL_TOKENS.textMuted,
              fontSize: "11px",
              lineHeight: "1.5",
              margin: "12px 0 0",
            }}
          >
            Vista previa protegida · Tu cuadro físico se imprime a 300 DPI en
            lienzo Fine Art sin marcas de agua.
          </Text>
        </Section>
      )}

      {/* Promo vigente */}
      {hasPromo && (
        <Section
          style={{
            backgroundColor: EMAIL_TOKENS.primaryTint,
            border: `1px solid ${EMAIL_TOKENS.primaryBorder}`,
            borderRadius: "16px",
            padding: "14px 18px",
            textAlign: "center",
            margin: "16px 0",
          }}
        >
          <Text
            style={{
              color: EMAIL_TOKENS.primary,
              fontSize: "10.5px",
              fontWeight: "700",
              letterSpacing: "1px",
              textTransform: "uppercase",
              margin: "0 0 4px",
            }}
          >
            {promo_badge}
          </Text>
          <Text
            style={{
              color: EMAIL_TOKENS.textMain,
              fontSize: "15px",
              margin: "0 0 4px",
            }}
          >
            Disponible desde{" "}
            <strong style={{ color: EMAIL_TOKENS.primary, fontSize: "19px" }}>
              S/ {Number(starting_price_pen).toFixed(0)}
            </strong>
            {hasComparePrice && (
              <span
                style={{
                  color: EMAIL_TOKENS.textSubtle,
                  fontSize: "13px",
                  textDecoration: "line-through",
                }}
              >
                {" "}
                S/ {Number(original_price_pen).toFixed(0)}
              </span>
            )}
          </Text>
          {promo_ends_label && (
            <Text
              style={{
                color: EMAIL_TOKENS.textMuted,
                fontSize: "11.5px",
                fontWeight: "600",
                margin: "0",
              }}
            >
              {promo_ends_label}
            </Text>
          )}
        </Section>
      )}

      {/* CTA principal */}
      <Section style={emailStyles.heroBand}>
        <Text
          style={{
            color: "#D5E6DF",
            fontSize: "10.5px",
            fontWeight: "700",
            letterSpacing: "1.3px",
            textTransform: "uppercase",
            margin: "0 0 6px",
          }}
        >
          Listo para personalizar
        </Text>
        <Text
          style={{
            color: "#FFFFFF",
            fontFamily: EMAIL_TOKENS.fontSerif,
            fontSize: "20px",
            fontWeight: "600",
            lineHeight: "1.3",
            margin: "0 0 8px",
          }}
        >
          Llévalo a tu hogar en pocos días
        </Text>
        <Text
          style={{
            color: "#D5E6DF",
            fontSize: "12.5px",
            lineHeight: "1.5",
            margin: "0 0 18px",
          }}
        >
          Sin volver a subir fotos · Elige tu medida, marco y completa tu pedido
          en menos de 1 minuto.
        </Text>
        <Button style={emailStyles.lightButton} href={resume_url}>
          Retomar mi pedido ahora
        </Button>
      </Section>

      {/* Beneficios */}
      <Section style={emailStyles.card}>
        <Heading as="h2" style={emailStyles.sectionTitle}>
          Por qué elegir Apolena
        </Heading>
        <Hr style={emailStyles.divider} />
        <Text style={emailStyles.bodyLine}>
          <strong>1. Calidad Fine Art 300 DPI:</strong> Impresión de galería en
          lienzo canvas tensado en bastidor sólido, listo para colgar.
        </Text>
        <Text style={emailStyles.bodyLine}>
          <strong>2. Delivery incluido en Lima:</strong> También realizamos
          envíos protegidos a todo el Perú.
        </Text>
        <Text style={{ ...emailStyles.bodyLine, marginBottom: "0" }}>
          <strong>3. Descarga digital HD incluida:</strong> Recibe además el
          archivo en alta resolución junto con tu pedido.
        </Text>
      </Section>

      {whatsapp_url && (
        <Section style={emailStyles.cardWhite}>
          <Text
            style={{
              color: EMAIL_TOKENS.textMuted,
              fontSize: "12px",
              lineHeight: "1.5",
              margin: "0",
              textAlign: "center",
            }}
          >
            ¿Dudas sobre la medida o el marco ideal?{" "}
            <Link
              href={whatsapp_url}
              style={{
                color: EMAIL_TOKENS.primary,
                fontWeight: "700",
                textDecoration: "underline",
              }}
            >
              Escríbenos por WhatsApp
            </Link>
          </Text>
        </Section>
      )}
    </ApolenaEmailLayout>
  );
}

export { AbandonedPortraitRecoveryEmail };
