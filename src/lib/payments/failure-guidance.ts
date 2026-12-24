export interface PaymentFailureGuidance {
  title: string;
  tips: string[];
}

/**
 * Devuelve recomendaciones breves y contextuales para `/checkout/failed`
 * según el código de rechazo real reportado por el banco o pasarela.
 */
export function getPaymentFailureGuidance(
  code?: string | null,
): PaymentFailureGuidance {
  const c = (code || "").toLowerCase();

  if (c.includes("insufficient_funds")) {
    return {
      title: "Cómo solucionarlo rápido",
      tips: [
        "Verifica el saldo disponible en tu cuenta o prueba con otra tarjeta.",
        "También puedes pagar al instante con Yape dentro de la misma pasarela.",
      ],
    };
  }

  if (c.includes("cvv")) {
    return {
      title: "Cómo solucionarlo rápido",
      tips: [
        "Revisa el código de seguridad (3 dígitos al reverso o 4 en Amex) y vuelve a intentarlo.",
      ],
    };
  }

  if (c.includes("expir")) {
    return {
      title: "Cómo solucionarlo rápido",
      tips: [
        "Confirma el mes y año de vencimiento impresos en tu tarjeta o utiliza otra tarjeta vigente.",
      ],
    };
  }

  if (
    c.includes("ecommerce") ||
    c.includes("operation_not_permitted") ||
    c.includes("restricted")
  ) {
    return {
      title: "Cómo solucionarlo rápido",
      tips: [
        "Activa la opción \"Compras por internet\" desde la app de tu banco.",
        "Si prefieres no modificar tu tarjeta, puedes pagar al instante con Yape.",
      ],
    };
  }

  if (c.includes("limit") || c.includes("exceeded")) {
    return {
      title: "Cómo solucionarlo rápido",
      tips: [
        "Aumenta temporalmente tu límite diario de compras desde la app de tu banco.",
        "También puedes usar otra tarjeta o pagar con Yape.",
      ],
    };
  }

  if (c.includes("3ds")) {
    return {
      title: "Cómo solucionarlo rápido",
      tips: [
        "Al reintentar, completa la clave SMS o validación de la app de tu banco sin cerrar la ventana.",
      ],
    };
  }

  if (
    c.includes("issuer_not_available") ||
    c.includes("processing_error") ||
    c.includes("timeout") ||
    c.includes("gateway_error")
  ) {
    return {
      title: "Cómo solucionarlo rápido",
      tips: [
        "Fue un corte momentáneo con el banco. Espera unos segundos y pulsa Reintentar.",
      ],
    };
  }

  return {
    title: "Qué puedes probar ahora",
    tips: [
      "Verifica en la app de tu banco que las compras por internet estén activas y dentro de tu límite diario.",
      "También puedes intentar con otra tarjeta o elegir Yape dentro de la misma pasarela.",
    ],
  };
}
