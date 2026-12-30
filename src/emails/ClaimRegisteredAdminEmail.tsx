import * as React from "react";
import { Heading, Hr, Section, Text } from "@react-email/components";
import {
  ApolenaEmailLayout,
  EMAIL_TOKENS,
  emailStyles,
} from "./EmailLayout";

export interface ClaimRegisteredAdminEmailProps {
  claim_code: string;
  consumer?: {
    name?: string;
    email?: string;
    phone?: string;
    document_type?: string;
    document_number?: string;
    address?: string;
    district?: string;
    department?: string;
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
}

export default function ClaimRegisteredAdminEmail({
  claim_code = "REC-20261110-A1B2",
  consumer = {
    name: "Valeria Mendoza",
    email: "valeria@gmail.com",
    phone: "999 888 777",
    document_type: "DNI",
    document_number: "72849102",
    address: "Av. Pardo 450",
    district: "Miraflores",
    department: "Lima",
  },
  contracted_good = {
    type: "producto",
    amount_pen: 180,
    order_code: "ORD-2026-0001",
  },
  claim_detail = {
    type: "reclamo",
    description: "Detalle...",
    consumer_request: "Pedido...",
  },
}: ClaimRegisteredAdminEmailProps) {
  const claimType = String(claim_detail.type || "reclamo").toUpperCase();

  return (
    <ApolenaEmailLayout
      preview={`[ALERTA INDECOPI] Hoja de ${claimType} ${claim_code}`}
      eyebrow="INDECOPI · Atención legal obligatoria"
      eyebrowTone="danger"
      title={`Hoja de ${claimType}`}
      subtitle={
        <>
          Código:{" "}
          <strong style={{ fontFamily: EMAIL_TOKENS.fontMono }}>
            {claim_code}
          </strong>{" "}
          · Plazo legal: <strong>15 días hábiles</strong>
        </>
      }
      footerVariant="admin"
    >
      <Section style={emailStyles.card}>
        <Heading as="h2" style={emailStyles.sectionTitle}>
          Datos del reclamante
        </Heading>
        <Hr style={emailStyles.divider} />
        <Text style={emailStyles.bodyLine}>
          <strong>Consumidor:</strong> {consumer.name} ({consumer.email} /{" "}
          {consumer.phone})
        </Text>
        <Text style={emailStyles.bodyLine}>
          <strong>Documento:</strong> {consumer.document_type}{" "}
          {consumer.document_number}
        </Text>
        <Text style={emailStyles.bodyLine}>
          <strong>Dirección:</strong> {consumer.address}, {consumer.district},{" "}
          {consumer.department}
        </Text>
        <Text style={emailStyles.bodyLine}>
          <strong>Orden asociada:</strong>{" "}
          {contracted_good.order_code || "No indicada"}
        </Text>
      </Section>

      <Section
        style={{
          backgroundColor: EMAIL_TOKENS.dangerBg,
          border: `1px solid ${EMAIL_TOKENS.dangerBorder}`,
          borderRadius: "16px",
          padding: "18px 20px",
          margin: "18px 0",
        }}
      >
        <Heading
          as="h2"
          style={{
            ...emailStyles.sectionTitle,
            color: EMAIL_TOKENS.dangerText,
          }}
        >
          Detalle de la disconformidad
        </Heading>
        <Hr style={{ borderColor: EMAIL_TOKENS.dangerBorder, margin: "10px 0" }} />
        <Text style={emailStyles.bodyLine}>
          <strong>Hechos:</strong> {claim_detail.description}
        </Text>
        <Text
          style={{
            ...emailStyles.bodyLine,
            color: EMAIL_TOKENS.textMain,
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

export { ClaimRegisteredAdminEmail };
