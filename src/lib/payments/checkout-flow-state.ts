export type CheckoutPaymentPhase =
  | "idle"
  | "validating_quote"
  | "culqi_modal_open"
  | "charging_card"
  | "culqi_3ds_open"
  | "confirming_3ds"
  | "creating_courtesy";

/**
 * Define en qué fases del checkout se muestra el overlay bloqueante a pantalla
 * completa y la advertencia `beforeunload`.
 *
 * REGLA CRÍTICA: Nunca debe bloquear mientras la ventana de Culqi Checkout v4
 * o el desafío 3D Secure del banco están abiertos para el usuario.
 */
export function isCheckoutPhaseBlocking(phase: CheckoutPaymentPhase): boolean {
  return (
    phase === "validating_quote" ||
    phase === "charging_card" ||
    phase === "confirming_3ds" ||
    phase === "creating_courtesy"
  );
}

export function getCheckoutPhaseLabel(
  phase: CheckoutPaymentPhase,
): string | null {
  switch (phase) {
    case "validating_quote":
      return "Validando total oficial...";
    case "culqi_modal_open":
      return "Abriendo pasarela segura Culqi...";
    case "charging_card":
      return "Procesando cobro seguro...";
    case "culqi_3ds_open":
      return "Esperando verificación de seguridad 3D Secure...";
    case "confirming_3ds":
      return "Confirmando autorización 3DS...";
    case "creating_courtesy":
      return "Confirmando orden de cortesía...";
    default:
      return null;
  }
}
