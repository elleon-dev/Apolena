import * as React from "react";
import { Button, Link, Section, Text } from "@react-email/components";
import {
  ApolenaEmailLayout,
  EMAIL_TOKENS,
  emailStyles,
} from "./EmailLayout";

export interface OrderStatusUpdatedEmailProps {
  order_code: string;
  tracking_id: string;
  status: string;
  status_label: string;
  courier?: string | null;
  tracking_number?: string | null;
  courier_tracking_url?: string | null;
  carrier_phone?: string | null;
  product_type?: string;
  app_url?: string;
}

export default function OrderStatusUpdatedEmail({
  order_code = "ORD-2026-0001",
  tracking_id = "APO-2026-94812",
  status = "in_transit",
  status_label = "En Camino a tu Domicilio",
  courier = null,
  tracking_number = null,
  courier_tracking_url = null,
  carrier_phone = null,
  product_type = "cuadros_personalizados",
  app_url = "https://www.apolena.shop",
}: OrderStatusUpdatedEmailProps) {
  const cleanAppUrl = app_url.replace(/\/$/, "");
  const isManufacturing = status === "manufacturing";
  const isCompleted = status === "completed" || status === "delivered";
  const isInTransit = status === "in_transit";
  const isFotolienzo = product_type === "fotolienzo";
  const isWallArt =
    !product_type ||
    product_type === "cuadros_personalizados" ||
    product_type === "cuadros_duo" ||
    product_type === "retrato_lapiz" ||
    product_type === "fotolienzo";

  const trackingUrl = `${cleanAppUrl}/track/${
    isInTransit && tracking_id ? tracking_id : order_code
  }`;

  const manufacturingText = isWallArt
    ? `Tu ${isFotolienzo ? "fotolienzo" : "retrato personalizado"} ya está en nuestro taller para impresión Fine Art a 300 DPI y acabado artesanal.`
    : "Tu pedido personalizado ya ingresó a producción y control de calidad en nuestro taller.";

  return (
    <ApolenaEmailLayout
      preview={`Actualización de tu orden ${order_code}: ${status_label}`}
      eyebrow="Seguimiento en vivo"
      title="¡Tu pedido tiene novedades!"
      subtitle={
        <>
          Orden <strong>{order_code}</strong>
          {isInTransit && tracking_id ? (
            <>
              {" · "}Tracking:{" "}
              <strong style={{ fontFamily: EMAIL_TOKENS.fontMono }}>
                {tracking_id}
              </strong>
            </>
          ) : null}
        </>
      }
      appUrl={cleanAppUrl}
      footerVariant="customer"
    >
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
          Estado actual
        </Text>
        <Text
          style={{
            color: "#FFFFFF",
            fontFamily: EMAIL_TOKENS.fontSerif,
            fontSize: "22px",
            fontWeight: "600",
            margin: "0 0 10px",
          }}
        >
          {status_label}
        </Text>

        {isManufacturing && (
          <Text
            style={{
              color: "#E6EFEA",
              fontSize: "13px",
              lineHeight: "1.55",
              margin: "0 0 18px",
            }}
          >
            {manufacturingText}
          </Text>
        )}

        {isInTransit && (
          <>
            <Text
              style={{
                color: "#E6EFEA",
                fontSize: "13px",
                lineHeight: "1.55",
                margin: "0 0 16px",
              }}
            >
              Tu pedido ya salió rumbo a tu dirección de entrega. Puedes
              seguirlo en tiempo real con tu Tracking ID o código de orden.
            </Text>
            <Section
              style={{
                backgroundColor: "rgba(255, 255, 255, 0.1)",
                borderRadius: "12px",
                padding: "12px 16px",
                margin: "0 0 18px",
                textAlign: "left",
              }}
            >
              <Text
                style={{
                  color: "#FFFFFF",
                  fontSize: "12.5px",
                  lineHeight: "1.6",
                  margin: "2px 0",
                }}
              >
                <strong>Tracking ID:</strong> {tracking_id}
              </Text>
              {courier && (
                <Text
                  style={{
                    color: "#FFFFFF",
                    fontSize: "12.5px",
                    lineHeight: "1.6",
                    margin: "2px 0",
                  }}
                >
                  <strong>Courier:</strong> {courier}
                </Text>
              )}
              {tracking_number && tracking_number !== tracking_id && (
                <Text
                  style={{
                    color: "#FFFFFF",
                    fontSize: "12.5px",
                    lineHeight: "1.6",
                    margin: "2px 0",
                  }}
                >
                  <strong>Nro. de guía:</strong> {tracking_number}
                </Text>
              )}
              {carrier_phone && (
                <Text
                  style={{
                    color: "#FFFFFF",
                    fontSize: "12.5px",
                    lineHeight: "1.6",
                    margin: "2px 0",
                  }}
                >
                  <strong>Teléfono de reparto:</strong> {carrier_phone}
                </Text>
              )}
              {courier_tracking_url &&
                /^https?:\/\//i.test(courier_tracking_url) && (
                  <Text
                    style={{
                      color: "#FFFFFF",
                      fontSize: "12.5px",
                      lineHeight: "1.6",
                      margin: "6px 0 2px",
                    }}
                  >
                    <Link
                      href={courier_tracking_url}
                      style={{
                        color: "#FDE68A",
                        textDecoration: "underline",
                        fontWeight: "600",
                      }}
                    >
                      Rastrear en la web del courier →
                    </Link>
                  </Text>
                )}
            </Section>
          </>
        )}

        {isCompleted && (
          <Text
            style={{
              color: "#E6EFEA",
              fontSize: "13px",
              lineHeight: "1.55",
              margin: "0 0 18px",
            }}
          >
            ¡Esperamos que disfrutes tu pedido de Apolena tanto como nosotros
            disfrutamos prepararlo!
          </Text>
        )}

        <Button style={emailStyles.lightButton} href={trackingUrl}>
          {isInTransit ? "Rastrear envío en vivo" : "Ver estado de mi orden"}
        </Button>
      </Section>
    </ApolenaEmailLayout>
  );
}

export { OrderStatusUpdatedEmail };
