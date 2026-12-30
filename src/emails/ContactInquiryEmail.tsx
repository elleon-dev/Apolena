import * as React from "react";
import { Heading, Hr, Section, Text } from "@react-email/components";
import {
  ApolenaEmailLayout,
  EMAIL_TOKENS,
  emailStyles,
} from "./EmailLayout";

export interface ContactInquiryEmailProps {
  name: string;
  email: string;
  phone?: string;
  subject?: string;
  message: string;
}

export default function ContactInquiryEmail({
  name = "Carlos Díaz",
  email = "carlos@gmail.com",
  phone = "987 654 321",
  subject = "Consulta general",
  message = "Hola, quisiera consultar sobre los cuadros personalizados de Apolena.",
}: ContactInquiryEmailProps) {
  return (
    <ApolenaEmailLayout
      preview={`[CONTACTO APOLENA] Mensaje de ${name}: ${subject}`}
      eyebrow="Contacto web"
      title="Nueva consulta de cliente"
      subtitle="Recibida desde el formulario de contacto de apolena.shop"
      footerVariant="admin"
    >
      <Section style={emailStyles.card}>
        <Heading as="h2" style={emailStyles.sectionTitle}>
          Datos del remitente
        </Heading>
        <Hr style={emailStyles.divider} />
        <Text style={emailStyles.bodyLine}>
          <strong>Nombre:</strong> {name}
        </Text>
        <Text style={emailStyles.bodyLine}>
          <strong>Correo:</strong> {email}
        </Text>
        <Text style={emailStyles.bodyLine}>
          <strong>WhatsApp / Teléfono:</strong> {phone || "No especificado"}
        </Text>
        <Text style={emailStyles.bodyLine}>
          <strong>Asunto:</strong> {subject || "Consulta general"}
        </Text>
      </Section>

      <Section style={emailStyles.cardWhite}>
        <Heading as="h2" style={emailStyles.sectionTitle}>
          Mensaje
        </Heading>
        <Hr style={emailStyles.divider} />
        <Text
          style={{
            color: EMAIL_TOKENS.textMain,
            fontSize: "13.5px",
            lineHeight: "1.65",
            margin: "4px 0 0",
          }}
        >
          {message}
        </Text>
      </Section>
    </ApolenaEmailLayout>
  );
}

export { ContactInquiryEmail };
