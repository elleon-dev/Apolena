import * as React from "react";
import { Heading, Hr, Section, Text } from "@react-email/components";
import {
  ApolenaEmailLayout,
  EMAIL_TOKENS,
  emailStyles,
} from "./EmailLayout";

export interface ClaimRegisteredConsumerEmailProps {
  claim_code: string;
  consumer?: {
    name?: string;
    document_type?: string;
    document_number?: string;
  };
  contracted_good?: {
    type?: string;
    amount_pen?: number;
    order_code?: string;
  };
  claim_detail?: {
    type?: string;
    description?: string;
    consumer_request?: string;
  };
  app_url?: string;
}

export default function ClaimRegisteredConsumerEmail({
  claim_code = "REC-20261110-A1B2",
  consumer = {
    name: "Valeria Mendoza",
    document_type: "DNI",
    document_number: "72849102",
  },
  contracted_good = {
    type: "producto",
    amount_pen: 180,
    order_code: "ORD-2026-0001",
  },
  claim_detail = {
    type: "reclamo",
    description: "Detalle de los hechos...",
    consumer_request: "Pedido del consumidor...",
  },
  app_url = "https://www.apolena.shop",
}: ClaimRegisteredConsumerEmailProps) {
  return (
    <ApolenaEmailLayout
      preview={`Constancia de Hoja de Reclamación: ${claim_code} · Apolena`}
      eyebrow="Libro de Reclamaciones Virtual"
      title="Constancia de Reclamación"
      subtitle="Conforme a la Ley N° 29571 (Código de Protección y Defensa del Consumidor del Perú) y el D.S. N° 011-2011-PCM."
      appUrl={app_url}
      footerVariant="minimal"
      footerNote="APOLENA STUDIO S.A.C. · RUC 20612345678"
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
          Código único de reclamación
        </Text>
        <Text
          style={{
            color: "#FFFFFF",
            fontFamily: EMAIL_TOKENS.fontMono,
            fontSize: "24px",
            fontWeight: "700",
            margin: "0 0 6px",
          }}
        >
          {claim_code}
        </Text>
        <Text
          style={{
            color: "#D5E6DF",
            fontSize: "12px",
            margin: "0",
          }}
        >
          Plazo máximo de respuesta legal: <strong>15 días hábiles</strong>
        </Text>
      </Section>

      <Section style={emailStyles.card}>
        <Heading as="h2" style={emailStyles.sectionTitle}>
          Datos del consumidor
        </Heading>
        <Hr style={emailStyles.divider} />
        <Text style={emailStyles.bodyLine}>
          <strong>Nombre:</strong> {consumer.name}
        </Text>
        <Text style={emailStyles.bodyLine}>
          <strong>Documento:</strong> {consumer.document_type}{" "}
          {consumer.document_number}
        </Text>
        <Text style={emailStyles.bodyLine}>
          <strong>Tipo:</strong> {String(claim_detail.type || "").toUpperCase()}
        </Text>
        {contracted_good.order_code && (
          <Text style={emailStyles.bodyLine}>
            <strong>Código de orden:</strong> {contracted_good.order_code}
          </Text>
        )}
      </Section>

      <Section style={emailStyles.cardWhite}>
        <Heading as="h2" style={emailStyles.sectionTitle}>
          Detalle y pedido concreto
        </Heading>
        <Hr style={emailStyles.divider} />
        <Text style={emailStyles.bodyLine}>
          <strong>Hechos:</strong> {claim_detail.description}
        </Text>
        <Text
          style={{
            ...emailStyles.bodyLine,
            color: EMAIL_TOKENS.primary,
            fontWeight: "600",
            marginTop: "8px",
          }}
        >
          <strong>Pedido concreto:</strong> {claim_detail.consumer_request}
        </Text>
      </Section>
    </ApolenaEmailLayout>
  );
}

export { ClaimRegisteredConsumerEmail };
