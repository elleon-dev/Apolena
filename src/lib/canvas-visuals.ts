import type React from "react";
import type { FrameOption, PrintPreset } from "@/lib/print-export";

export type CanvasOrientation = "portrait" | "landscape" | "square";

export interface VisualFramePresentation {
  isFramed: boolean;
  outerStyle: React.CSSProperties;
  innerStyle: React.CSSProperties;
  roomOuterStyle: React.CSSProperties;
  cornerColor: string;
}

export interface PrintQualityAssessment {
  tier: "excellent" | "good" | "fair";
  label: string;
  effectiveDpi: number;
}

/**
 * Coordenadas porcentuales base sobre el mockup de sala (public/images/room-sizes-reference-2.png)
 * Dimensiones base: 1296 x 1616 px (aspect ratio 0.802).
 */
export const ROOM_SCALE_COORDINATES: Record<
  string,
  { width: number; height: number; left: number; bottom: number }
> = {
  "size-20x30": { width: 10.62, height: 12.4, left: 44.69, bottom: 41.41 },
  "size-30x20": { width: 10.62, height: 12.4, left: 44.69, bottom: 41.41 },
  "size-30x40": { width: 14.5, height: 16.5, left: 42.75, bottom: 41.41 },
  "size-40x60": { width: 21.25, height: 24.71, left: 39.38, bottom: 41.41 },
  "size-60x40": { width: 21.25, height: 24.71, left: 39.38, bottom: 41.41 },
  "size-50x70": { width: 25.5, height: 29.5, left: 37.25, bottom: 41.41 },
  "size-60x90": { width: 31.87, height: 37.01, left: 34.07, bottom: 41.41 },
  "size-90x60": { width: 31.87, height: 37.01, left: 34.07, bottom: 41.41 },
  "size-45x30": { width: 15.99, height: 18.55, left: 42.0, bottom: 41.41 },
  "size-75x50": { width: 26.62, height: 30.96, left: 36.69, bottom: 41.41 },
  "size-105x70": { width: 37.24, height: 43.36, left: 31.38, bottom: 41.41 },
  "size-120x80": { width: 42.49, height: 49.51, left: 28.75, bottom: 41.41 },
};

/**
 * Calcula el estilo visual dinámico de la moldura/marco en la vista previa
 * según el marco elegido por el usuario.
 */
export function getVisualFramePresentation(
  frame?: FrameOption | null,
): VisualFramePresentation {
  const id = (frame?.id || "").toLowerCase();
  const name = (frame?.name || "").toLowerCase();
  const hex = frame?.colorHex || "#1C1917";

  // 1. Canvas - Estilo 3D (Sin marco externo, solo bastidor)
  if (
    !frame ||
    id === "canvas-bastidor" ||
    (frame.priceModifierPen === 0 &&
      (id.includes("canvas") ||
        name.includes("lienzo") ||
        name.includes("bastidor")))
  ) {
    return {
      isFramed: false,
      outerStyle: {
        padding: 0,
        borderRadius: "0.5rem",
        boxShadow:
          "0 25px 50px -12px rgba(28, 25, 23, 0.45), 4px 8px 24px -2px rgba(0, 0, 0, 0.28)",
      },
      innerStyle: {
        borderRadius: "0.5rem",
      },
      roomOuterStyle: {
        padding: 0,
      },
      cornerColor: "transparent",
    };
  }

  // 2. Marco Minimalista Negro
  if (id.includes("black") || name.includes("negro")) {
    return {
      isFramed: true,
      outerStyle: {
        padding: "16px",
        borderRadius: "6px",
        background:
          "linear-gradient(135deg, #2d2a28 0%, #181615 48%, #0d0c0b 100%)",
        border: "1px solid #3d3936",
        boxShadow:
          "0 28px 55px -12px rgba(15, 14, 13, 0.55), 6px 12px 28px -4px rgba(0, 0, 0, 0.38), inset 1px 1px 2px rgba(255, 255, 255, 0.14), inset -2px -2px 4px rgba(0, 0, 0, 0.75)",
      },
      innerStyle: {
        borderRadius: "2px",
        boxShadow: "0 0 0 3px #090808, 0 4px 12px rgba(0, 0, 0, 0.7)",
      },
      roomOuterStyle: {
        padding: "4px",
        background: "linear-gradient(135deg, #2d2a28 0%, #121110 100%)",
        boxShadow: "inset 0 0 0 1px #090808",
      },
      cornerColor: "rgba(255,255,255,0.12)",
    };
  }

  // 3. Marco Minimalista Natural (Madera)
  if (id.includes("natural") || name.includes("natural")) {
    return {
      isFramed: true,
      outerStyle: {
        padding: "16px",
        borderRadius: "6px",
        background:
          "linear-gradient(135deg, #dbb88e 0%, #c39764 45%, #a57946 100%)",
        border: "1px solid #8f6536",
        boxShadow:
          "0 28px 55px -12px rgba(45, 30, 15, 0.48), 6px 12px 28px -4px rgba(0, 0, 0, 0.3), inset 1.5px 1.5px 3px rgba(255, 245, 225, 0.55), inset -2px -2px 5px rgba(85, 50, 18, 0.5)",
      },
      innerStyle: {
        borderRadius: "2px",
        boxShadow: "0 0 0 3px #5e3f1f, 0 4px 12px rgba(0, 0, 0, 0.55)",
      },
      roomOuterStyle: {
        padding: "4px",
        background: "linear-gradient(135deg, #dbb88e 0%, #a57946 100%)",
        boxShadow: "inset 0 0 0 1px #5e3f1f",
      },
      cornerColor: "rgba(94, 63, 31, 0.35)",
    };
  }

  // 4. Marco Minimalista Blanco
  if (id.includes("white") || name.includes("blanco")) {
    return {
      isFramed: true,
      outerStyle: {
        padding: "16px",
        borderRadius: "6px",
        background:
          "linear-gradient(135deg, #ffffff 0%, #f5f2ec 52%, #e5e0d5 100%)",
        border: "1px solid #d5cfc3",
        boxShadow:
          "0 28px 55px -12px rgba(28, 25, 23, 0.42), 6px 12px 28px -4px rgba(0, 0, 0, 0.25), inset 1.5px 1.5px 3px rgba(255, 255, 255, 0.95), inset -2px -2px 5px rgba(155, 145, 130, 0.38)",
      },
      innerStyle: {
        borderRadius: "2px",
        boxShadow: "0 0 0 3px #bdb5a6, 0 4px 12px rgba(0, 0, 0, 0.35)",
      },
      roomOuterStyle: {
        padding: "4px",
        background: "linear-gradient(135deg, #ffffff 0%, #e5e0d5 100%)",
        boxShadow: "inset 0 0 0 1px #bdb5a6",
      },
      cornerColor: "rgba(160, 150, 135, 0.38)",
    };
  }

  // 5. Marco Madera Gold (Dorado Imperial)
  if (
    id.includes("gold") ||
    name.includes("gold") ||
    name.includes("dorado")
  ) {
    return {
      isFramed: true,
      outerStyle: {
        padding: "17px",
        borderRadius: "6px",
        background:
          "linear-gradient(135deg, #f0d584 0%, #cda235 32%, #9e7314 68%, #e2c265 100%)",
        border: "1px solid #87600d",
        boxShadow:
          "0 28px 55px -12px rgba(40, 28, 8, 0.52), 6px 12px 28px -4px rgba(0, 0, 0, 0.34), inset 2px 2px 4px rgba(255, 246, 200, 0.75), inset -2px -2px 5px rgba(90, 60, 8, 0.65)",
      },
      innerStyle: {
        borderRadius: "2px",
        boxShadow: "0 0 0 3px #5c4007, 0 4px 14px rgba(0, 0, 0, 0.6)",
      },
      roomOuterStyle: {
        padding: "4px",
        background: "linear-gradient(135deg, #f0d584 0%, #9e7314 100%)",
        boxShadow: "inset 0 0 0 1px #5c4007",
      },
      cornerColor: "rgba(92, 64, 7, 0.45)",
    };
  }

  // 6. Cualquier otro marco dinámico configurado en el Dashboard
  return {
    isFramed: true,
    outerStyle: {
      padding: "16px",
      borderRadius: "6px",
      backgroundColor: hex,
      border: "1px solid rgba(0,0,0,0.25)",
      boxShadow:
        "0 28px 55px -12px rgba(28, 25, 23, 0.48), 6px 12px 28px -4px rgba(0, 0, 0, 0.32), inset 1.5px 1.5px 3px rgba(255, 255, 255, 0.3), inset -2px -2px 5px rgba(0, 0, 0, 0.4)",
    },
    innerStyle: {
      borderRadius: "2px",
      boxShadow: "0 0 0 3px rgba(0,0,0,0.45), 0 4px 12px rgba(0,0,0,0.5)",
    },
    roomOuterStyle: {
      padding: "4px",
      backgroundColor: hex,
      boxShadow: "inset 0 0 0 1px rgba(0,0,0,0.35)",
    },
    cornerColor: "rgba(255,255,255,0.25)",
  };
}

export function parseCmTuple(cmDimensions?: string | null): [number, number] {
  const nums = (cmDimensions || "").match(/\d+(?:\.\d+)?/g)?.map(Number) || [];
  return [nums[0] || 40, nums[1] || 60];
}

/**
 * Formatea las dimensiones visibles en cm y pulgadas respetando la orientación
 * detectada de la fotografía (cuando es horizontal invierte menor × mayor a mayor × menor).
 */
export function formatOrientedDimensions(
  preset: PrintPreset,
  orientation: CanvasOrientation = "portrait",
): {
  cmDimensions: string;
  inchDimensions: string;
  widthCm: number;
  heightCm: number;
} {
  const [a, b] = parseCmTuple(preset.cmDimensions);
  const inNums =
    (preset.inchDimensions || "").match(/\d+(?:\.\d+)?/g)?.map(Number) || [];
  const inA = inNums[0] ?? Number((a / 2.54).toFixed(0));
  const inB = inNums[1] ?? Number((b / 2.54).toFixed(0));

  if (orientation === "landscape" && b > a) {
    return {
      cmDimensions: `${b} × ${a} cm`,
      inchDimensions: `${inB} × ${inA}"`,
      widthCm: b,
      heightCm: a,
    };
  }

  return {
    cmDimensions: `${a} × ${b} cm`,
    inchDimensions: preset.inchDimensions || `${inA} × ${inB}"`,
    widthCm: a,
    heightCm: b,
  };
}

/**
 * Evalúa la nitidez efectiva en imprenta (DPI reales) según las dimensiones
 * de la fotografía subida y el tamaño de lienzo elegido.
 */
export function evaluatePrintResolutionQuality(
  photoWidth: number,
  photoHeight: number,
  preset: PrintPreset,
  orientation: CanvasOrientation = "portrait",
): PrintQualityAssessment {
  const { widthCm, heightCm } = formatOrientedDimensions(preset, orientation);
  const shortCm = Math.min(widthCm, heightCm);
  const longCm = Math.max(widthCm, heightCm);
  const shortPx = Math.min(photoWidth, photoHeight);
  const longPx = Math.max(photoWidth, photoHeight);

  const dpiShort = shortPx / Math.max(1, shortCm / 2.54);
  const dpiLong = longPx / Math.max(1, longCm / 2.54);
  const effectiveDpi = Math.round(Math.min(dpiShort, dpiLong));

  if (effectiveDpi >= 180) {
    return {
      tier: "excellent",
      label: "Calidad óptima",
      effectiveDpi,
    };
  }
  if (effectiveDpi >= 115) {
    return {
      tier: "good",
      label: "Muy buena nitidez",
      effectiveDpi,
    };
  }
  return {
    tier: "fair",
    label: "Resolución justa",
    effectiveDpi,
  };
}

/**
 * Calcula las coordenadas porcentuales de escala sobre el mockup de sala
 * (`/images/room-sizes-reference-2.png`, ratio base 0.802) adaptadas a la orientación.
 */
export function getRoomFrameCoordsForSize(
  preset: PrintPreset,
  orientation: CanvasOrientation = "portrait",
): { width: number; height: number; left: number; bottom: number } {
  const base =
    ROOM_SCALE_COORDINATES[preset?.id] ||
    ROOM_SCALE_COORDINATES[
      Object.keys(ROOM_SCALE_COORDINATES).find((key) => {
        const dimensions = key.replace("size-", "").replace("x", " × ");
        return preset?.cmDimensions?.includes(dimensions);
      }) || "size-40x60"
    ] ||
    ROOM_SCALE_COORDINATES["size-40x60"];

  if (orientation === "portrait") {
    return base;
  }

  const IMG_ASPECT = 1296 / 1616; // 0.802
  const { widthCm, heightCm } = formatOrientedDimensions(preset, orientation);
  const targetRatio =
    orientation === "square" ? 1 : widthCm / Math.max(1, heightCm);

  const area = base.width * base.height;
  let nextH = Math.sqrt((area * IMG_ASPECT) / targetRatio);
  let nextW = area / Math.max(1, nextH);

  // Evitar que el cuadro horizontal exceda los bordes de la pared
  if (nextW > 46) {
    const scale = 46 / nextW;
    nextW = 46;
    nextH = nextH * scale;
  }

  return {
    width: Number(nextW.toFixed(2)),
    height: Number(nextH.toFixed(2)),
    left: Number(((100 - nextW) / 2).toFixed(2)),
    bottom: base.bottom,
  };
}
