import * as React from "react";
import { Button, Section, Text } from "@react-email/components";
import {
  ApolenaEmailLayout,
  EMAIL_TOKENS,
  emailStyles,
} from "./EmailLayout";

export interface PasswordResetEmailProps {
  name: string;
  reset_url: string;
  app_url?: string;
}

export default function PasswordResetEmail({
  name = "Valeria",
  reset_url = "https://www.apolena.shop/auth/reset-password?token=sample",
  app_url = "https://www.apolena.shop",
}: PasswordResetEmailProps) {
  return (
    <ApolenaEmailLayout
      preview="Recuperación de contraseña en Apolena"
      eyebrow="Seguridad de cuenta"
      title="Restablece tu contraseña"
      subtitle={
        <>
          Hola {name || "estimado cliente"}, recibimos una solicitud para
          cambiar la contraseña de tu cuenta en Apolena.
        </>
      }
      appUrl={app_url}
      footerVariant="minimal"
    >
      <Section style={{ ...emailStyles.card, textAlign: "center" }}>
        <Text
          style={{
            ...emailStyles.bodyLine,
            margin: "0 0 18px",
          }}
        >
          Haz clic en el botón para elegir una nueva contraseña. Por tu
          seguridad, este enlace es de uso único y expira en{" "}
          <strong>60 minutos</strong>.
        </Text>
        <Button style={emailStyles.primaryButton} href={reset_url}>
          Restablecer mi contraseña
        </Button>
      </Section>

      <Section style={emailStyles.cardWhite}>
        <Text
          style={{
            color: EMAIL_TOKENS.textSubtle,
            fontSize: "11.5px",
            lineHeight: "1.55",
            margin: "0",
            textAlign: "center",
          }}
        >
          Si no solicitaste este cambio, ignora este correo de forma segura. Tu
          cuenta y contraseña actual permanecerán intactas.
        </Text>
      </Section>
    </ApolenaEmailLayout>
  );
}

export { PasswordResetEmail };
