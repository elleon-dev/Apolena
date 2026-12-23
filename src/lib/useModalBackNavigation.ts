"use client";

import { useEffect, useRef } from "react";

let overlayCounter = 0;

/**
 * Permite cerrar un modal o lightbox con el gesto/botón "Atrás" (Go Back) en móvil
 * sin abandonar la página de personalización.
 *
 * - Al abrir (`isOpen: true`): inserta un estado ligero en `window.history` sin cambiar la URL.
 * - Si el usuario presiona Atrás (`popstate`): cierra solo el modal llamando a `onClose()`.
 * - Si el usuario cierra desde la X / fondo / Escape: retira ese estado temporal con
 *   `history.back()` únicamente si sigue siendo el tope actual del historial.
 */
export function useModalBackNavigation(isOpen: boolean, onClose: () => void) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const pushedIdRef = useRef<string | null>(null);
  const closedByPopStateRef = useRef(false);

  useEffect(() => {
    if (!isOpen || typeof window === "undefined") return;

    const overlayId = `apolena-overlay-${++overlayCounter}`;
    closedByPopStateRef.current = false;

    try {
      const currentState =
        window.history.state && typeof window.history.state === "object"
          ? window.history.state
          : {};
      window.history.pushState(
        { ...currentState, __apolenaOverlayId: overlayId },
        "",
      );
      pushedIdRef.current = overlayId;
    } catch {
      pushedIdRef.current = null;
      return;
    }

    const handlePopState = () => {
      if (pushedIdRef.current !== overlayId) return;
      closedByPopStateRef.current = true;
      pushedIdRef.current = null;
      onCloseRef.current();
    };

    window.addEventListener("popstate", handlePopState);

    return () => {
      window.removeEventListener("popstate", handlePopState);
      const stillTopOverlay =
        pushedIdRef.current === overlayId &&
        !closedByPopStateRef.current &&
        window.history.state?.__apolenaOverlayId === overlayId;

      pushedIdRef.current = null;
      closedByPopStateRef.current = false;

      if (stillTopOverlay) {
        try {
          window.history.back();
        } catch {}
      }
    };
  }, [isOpen]);
}
