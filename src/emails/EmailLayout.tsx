import * as React from "react";
import {
  Body,
  Container,
  Head,
  Heading,
  Html,
  Img,
  Link,
  Preview,
  Section,
  Text,
} from "@react-email/components";

/**
 * Paleta oficial Apolena v2 para correos electrónicos (email-safe).
 * Sincronizada con tailwind.config.js y globals.css (#174634 / #F6F8F7 / #111816).
 */
export const EMAIL_TOKENS = {
  bg: "#F6F8F7",
  surface: "#FFFFFF",
  surfaceMuted: "#F6F8F7",
  border: "#E6ECE9",
  primary: "#174634",
  primaryDark: "#122E23",
  primaryTint: "#EEF5F2",
  primaryBorder: "#D5E6DF",
  gold: "#D99B26",
  goldText: "#925E0E",
  textMain: "#111816",
  textBody: "#36423E",
  textMuted: "#52605B",
  textSubtle: "#7E8B86",
  dangerBg: "#FEF2F2",
  dangerBorder: "#FECACA",
  dangerText: "#B91C1C",
  fontSans:
    '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
  fontSerif: 'Georgia, "Times New Roman", serif',
  fontMono: '"SFMono-Regular", Consolas, "Liberation Mono", Menlo, monospace',
} as const;

export const emailStyles = {
  card: {
    backgroundColor: EMAIL_TOKENS.surfaceMuted,
    border: `1px solid ${EMAIL_TOKENS.border}`,
    borderRadius: "16px",
    padding: "18px 20px",
    margin: "18px 0",
  },
  cardWhite: {
    backgroundColor: EMAIL_TOKENS.surface,
    border: `1px solid ${EMAIL_TOKENS.border}`,
    borderRadius: "16px",
    padding: "18px 20px",
    margin: "18px 0",
  },
  heroBand: {
    backgroundColor: EMAIL_TOKENS.primary,
    borderRadius: "18px",
    padding: "24px 20px",
    textAlign: "center" as const,
    margin: "20px 0",
  },
  sectionTitle: {
    color: EMAIL_TOKENS.textMain,
    fontFamily: EMAIL_TOKENS.fontSerif,
    fontSize: "16px",
    fontWeight: "600",
    margin: "0 0 8px",
    lineHeight: "1.3",
  },
  divider: {
    borderColor: EMAIL_TOKENS.border,
    margin: "12px 0",
  },
  primaryButton: {
    backgroundColor: EMAIL_TOKENS.primary,
    borderRadius: "999px",
    color: "#FFFFFF",
    display: "inline-block",
    fontSize: "13px",
    fontWeight: "700",
    padding: "12px 26px",
    textAlign: "center" as const,
    textDecoration: "none",
  },
  lightButton: {
    backgroundColor: "#FFFFFF",
    borderRadius: "999px",
    color: EMAIL_TOKENS.primary,
    display: "inline-block",
    fontSize: "13px",
    fontWeight: "700",
    padding: "12px 26px",
    textAlign: "center" as const,
    textDecoration: "none",
  },
  darkButton: {
    backgroundColor: EMAIL_TOKENS.textMain,
    borderRadius: "999px",
    color: "#FFFFFF",
    display: "inline-block",
    fontSize: "13px",
    fontWeight: "700",
    padding: "12px 26px",
    textAlign: "center" as const,
    textDecoration: "none",
  },
  bodyLine: {
    color: EMAIL_TOKENS.textBody,
    fontSize: "13px",
    lineHeight: "1.6",
    margin: "4px 0",
  },
  rowItem: {
    marginBottom: "8px",
  },
  rowKey: {
    color: EMAIL_TOKENS.textMuted,
    fontSize: "12px",
    width: "52%",
    verticalAlign: "top" as const,
  },
  rowVal: {
    color: EMAIL_TOKENS.textMain,
    fontSize: "12.5px",
    fontWeight: "600",
    textAlign: "right" as const,
    verticalAlign: "top" as const,
  },
} as const;

interface ApolenaEmailLayoutProps {
  preview: string;
  eyebrow?: string;
  eyebrowTone?: "default" | "primary" | "danger";
  title: string;
  subtitle?: React.ReactNode;
  appUrl?: string;
  showLogo?: boolean;
  footerNote?: string;
  footerVariant?: "customer" | "admin" | "minimal";
  children: React.ReactNode;
}

const PUBLIC_EMAIL_ASSET_ORIGIN = "https://www.apolena.shop";

/**
 * Resuelve un origen HTTPS públicamente accesible para imágenes estáticas en correos
 * (Gmail/Outlook/Apple Mail bloquean imágenes en `localhost` o `http://`).
 */
export function resolvePublicEmailAssetOrigin(appUrl?: string | null): string {
  const clean = (appUrl || "").trim().replace(/\/$/, "");
  if (
    clean.startsWith("https://") &&
    !/(localhost|127\.0\.0\.1|0\.0\.0\.0|\.local)/i.test(clean)
  ) {
    return clean;
  }
  return PUBLIC_EMAIL_ASSET_ORIGIN;
}

export function ApolenaEmailLayout({
  preview,
  eyebrow,
  eyebrowTone = "primary",
  title,
  subtitle,
  appUrl = "https://www.apolena.shop",
  showLogo = true,
  footerNote,
  footerVariant = "customer",
  children,
}: ApolenaEmailLayoutProps) {
  const cleanAppUrl = appUrl.replace(/\/$/, "");
  const assetOrigin = resolvePublicEmailAssetOrigin(cleanAppUrl);
  const logoSrc = `${assetOrigin}/logos/square-primary.png`;

  const eyebrowStyle =
    eyebrowTone === "danger"
      ? {
          backgroundColor: EMAIL_TOKENS.dangerBg,
          border: `1px solid ${EMAIL_TOKENS.dangerBorder}`,
          color: EMAIL_TOKENS.dangerText,
        }
      : eyebrowTone === "default"
        ? {
            backgroundColor: EMAIL_TOKENS.surfaceMuted,
            border: `1px solid ${EMAIL_TOKENS.border}`,
            color: EMAIL_TOKENS.textMuted,
          }
        : {
            backgroundColor: EMAIL_TOKENS.primaryTint,
            border: `1px solid ${EMAIL_TOKENS.primaryBorder}`,
            color: EMAIL_TOKENS.primary,
          };

  return (
    <Html lang="es">
      <Head />
      <Preview>{preview}</Preview>
      <Body
        style={{
          backgroundColor: EMAIL_TOKENS.bg,
          fontFamily: EMAIL_TOKENS.fontSans,
          margin: "0 auto",
          padding: "28px 12px",
        }}
      >
        <Container
          style={{
            backgroundColor: EMAIL_TOKENS.surface,
            border: `1px solid ${EMAIL_TOKENS.border}`,
            borderRadius: "20px",
            maxWidth: "580px",
            margin: "0 auto",
            padding: "32px 26px",
          }}
        >
          {/* Cabecera limpia de marca */}
          <Section style={{ textAlign: "center", marginBottom: "22px" }}>
            {showLogo && (
              <Link
                href={cleanAppUrl}
                style={{ display: "inline-block", marginBottom: "14px" }}
              >
                <Img
                  src={logoSrc}
                  alt="Apolena"
                  width="64"
                  height="64"
                  style={{
                    display: "block",
                    margin: "0 auto",
                    objectFit: "contain",
                  }}
                />
              </Link>
            )}

            {eyebrow && (
              <div style={{ marginBottom: "10px" }}>
                <Text
                  style={{
                    ...eyebrowStyle,
                    display: "inline-block",
                    borderRadius: "999px",
                    fontSize: "10.5px",
                    fontWeight: "700",
                    letterSpacing: "1px",
                    textTransform: "uppercase",
                    padding: "4px 12px",
                    margin: "0",
                  }}
                >
                  {eyebrow}
                </Text>
              </div>
            )}

            <Heading
              style={{
                color: EMAIL_TOKENS.textMain,
                fontFamily: EMAIL_TOKENS.fontSerif,
                fontSize: "24px",
                fontWeight: "600",
                lineHeight: "1.25",
                margin: "0 0 10px",
              }}
            >
              {title}
            </Heading>

            {subtitle && (
              <Text
                style={{
                  color: EMAIL_TOKENS.textMuted,
                  fontSize: "13.5px",
                  lineHeight: "1.6",
                  margin: "0",
                }}
              >
                {subtitle}
              </Text>
            )}
          </Section>

          {/* Contenido específico de la plantilla */}
          {children}

          {/* Pie unificado Apolena v2 */}
          <Section
            style={{
              borderTop: `1px solid ${EMAIL_TOKENS.border}`,
              marginTop: "26px",
              paddingTop: "18px",
              textAlign: "center",
            }}
          >
            <Text
              style={{
                color: EMAIL_TOKENS.primary,
                fontSize: "11.5px",
                fontWeight: "700",
                margin: "0 0 6px",
              }}
            >
              Apolena · Arte personalizado para mascotas
            </Text>

            {footerVariant === "customer" && (
              <Text
                style={{
                  color: EMAIL_TOKENS.textSubtle,
                  fontSize: "11px",
                  margin: "0 0 8px",
                }}
              >
                <Link
                  href={`${cleanAppUrl}/productos`}
                  style={{
                    color: EMAIL_TOKENS.primary,
                    textDecoration: "none",
                    fontWeight: "600",
                  }}
                >
                  Retratos Artísticos
                </Link>
                {" · "}
                <Link
                  href={`${cleanAppUrl}/productos/fotolienzo`}
                  style={{
                    color: EMAIL_TOKENS.primary,
                    textDecoration: "none",
                    fontWeight: "600",
                  }}
                >
                  Fotolienzo
                </Link>
                {" · "}
                <Link
                  href={`${cleanAppUrl}/orders`}
                  style={{
                    color: EMAIL_TOKENS.primary,
                    textDecoration: "none",
                    fontWeight: "600",
                  }}
                >
                  Mis Órdenes
                </Link>
                {" · "}
                <Link
                  href={`${cleanAppUrl}/terminos`}
                  style={{
                    color: EMAIL_TOKENS.textMuted,
                    textDecoration: "underline",
                  }}
                >
                  Términos
                </Link>
              </Text>
            )}

            {footerVariant === "admin" && (
              <Text
                style={{
                  color: EMAIL_TOKENS.textSubtle,
                  fontSize: "11px",
                  margin: "0 0 6px",
                }}
              >
                Notificación interna de operación ·{" "}
                <Link
                  href={`${cleanAppUrl}/dashboard`}
                  style={{
                    color: EMAIL_TOKENS.primary,
                    textDecoration: "underline",
                    fontWeight: "600",
                  }}
                >
                  Abrir Dashboard
                </Link>
              </Text>
            )}

            {footerNote && (
              <Text
                style={{
                  color: EMAIL_TOKENS.textSubtle,
                  fontSize: "10.5px",
                  lineHeight: "1.5",
                  margin: "0 0 6px",
                }}
              >
                {footerNote}
              </Text>
            )}

            <Text
              style={{
                color: "#9AA5A0",
                fontSize: "10px",
                margin: "0",
              }}
            >
              © {new Date().getFullYear()} Apolena Studio S.A.C. · Lima, Perú
            </Text>
          </Section>
        </Container>
      </Body>
    </Html>
  );
}
