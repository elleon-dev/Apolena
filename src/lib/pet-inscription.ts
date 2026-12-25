import type React from "react";

export type PetInscriptionColorId = "white" | "gold" | "green" | "dark";

export interface PetInscriptionColorPreset {
  id: PetInscriptionColorId;
  label: string;
  swatchHex: string;
  swatchBorderHex: string;
  fillHex: string;
  /** Trazo fino dibujado detrás del relleno para separar el texto sobre fondos del mismo tono */
  strokeRgba: string;
  strokeWidthRatio: number;
  /** Sombra cerrada (definición de borde) */
  closeShadowColor: string;
  /** Halo suave más amplio (contraste de galería sin parecer contorno grueso) */
  wideShadowColor: string;
  cssStyle: React.CSSProperties;
}

export const DEFAULT_PET_INSCRIPTION_COLOR: PetInscriptionColorId = "white";

export const PET_INSCRIPTION_COLORS: readonly PetInscriptionColorPreset[] = [
  {
    id: "white",
    label: "Blanco",
    swatchHex: "#FFFFFF",
    swatchBorderHex: "#D6CFC2",
    fillHex: "#FFFFFF",
    strokeRgba: "rgba(18, 28, 24, 0.50)",
    strokeWidthRatio: 0.045,
    closeShadowColor: "rgba(15, 23, 20, 0.82)",
    wideShadowColor: "rgba(0, 0, 0, 0.58)",
    cssStyle: {
      color: "#FFFFFF",
      WebkitTextStroke: "0.9px rgba(18, 28, 24, 0.48)",
      paintOrder: "stroke fill",
      textShadow:
        "0 1px 2px rgba(15, 23, 20, 0.85), 0 3px 12px rgba(0, 0, 0, 0.62)",
    },
  },
  {
    id: "gold",
    label: "Dorado",
    swatchHex: "#DFB864",
    swatchBorderHex: "#94713F",
    fillHex: "#E8C678",
    strokeRgba: "rgba(34, 24, 8, 0.58)",
    strokeWidthRatio: 0.045,
    closeShadowColor: "rgba(28, 19, 6, 0.85)",
    wideShadowColor: "rgba(0, 0, 0, 0.56)",
    cssStyle: {
      color: "#E8C678",
      WebkitTextStroke: "0.9px rgba(34, 24, 8, 0.55)",
      paintOrder: "stroke fill",
      textShadow:
        "0 1px 2px rgba(28, 19, 6, 0.88), 0 3px 12px rgba(0, 0, 0, 0.58)",
    },
  },
  {
    id: "green",
    label: "Verde Apolena",
    swatchHex: "#174B3D",
    swatchBorderHex: "#10352B",
    fillHex: "#174B3D",
    strokeRgba: "rgba(255, 251, 242, 0.78)",
    strokeWidthRatio: 0.05,
    closeShadowColor: "rgba(255, 251, 242, 0.86)",
    wideShadowColor: "rgba(255, 251, 242, 0.60)",
    cssStyle: {
      color: "#174B3D",
      WebkitTextStroke: "1px rgba(255, 251, 242, 0.78)",
      paintOrder: "stroke fill",
      textShadow:
        "0 1px 3px rgba(255, 251, 242, 0.90), 0 0 12px rgba(255, 251, 242, 0.65)",
    },
  },
  {
    id: "dark",
    label: "Negro",
    swatchHex: "#1C1917",
    swatchBorderHex: "#44403C",
    fillHex: "#1C1917",
    strokeRgba: "rgba(255, 252, 245, 0.72)",
    strokeWidthRatio: 0.05,
    closeShadowColor: "rgba(255, 252, 245, 0.82)",
    wideShadowColor: "rgba(255, 252, 245, 0.55)",
    cssStyle: {
      color: "#1C1917",
      WebkitTextStroke: "1px rgba(255, 252, 245, 0.72)",
      paintOrder: "stroke fill",
      textShadow:
        "0 1px 3px rgba(255, 252, 245, 0.88), 0 0 12px rgba(255, 252, 245, 0.62)",
    },
  },
] as const;

export function resolvePetInscriptionColor(
  color?: string | null,
): PetInscriptionColorPreset {
  const clean = typeof color === "string" ? color.trim().toLowerCase() : "";
  return (
    PET_INSCRIPTION_COLORS.find((c) => c.id === clean) ||
    PET_INSCRIPTION_COLORS[0]
  );
}

export function getPetInscriptionCssStyle(
  color?: string | null,
  extra?: React.CSSProperties,
): React.CSSProperties {
  const preset = resolvePetInscriptionColor(color);
  return {
    ...preset.cssStyle,
    ...extra,
  };
}

/**
 * Resuelve el nombre de familia CSS real generado por next/font/google para Kaushan Script
 * y fuerza su descarga en document.fonts antes de dibujar sobre un <canvas>.
 */
export function resolveKaushanFontStack(): {
  primaryFamily: string;
  fontStack: string;
} {
  const resolvedKaushan =
    typeof window !== "undefined" && typeof document !== "undefined"
      ? getComputedStyle(document.documentElement)
          .getPropertyValue("--font-kaushan")
          .trim()
      : "";
  const primaryFamily = resolvedKaushan
    ? resolvedKaushan.split(",")[0].trim()
    : "'Kaushan Script'";
  const fontStack = resolvedKaushan
    ? `${resolvedKaushan}, 'Kaushan Script', 'Brush Script MT', cursive`
    : `'Kaushan Script', 'Caveat', 'Brush Script MT', cursive`;
  return { primaryFamily, fontStack };
}

export async function ensurePetInscriptionFontLoaded(): Promise<void> {
  if (typeof document === "undefined" || !document.fonts) return;
  try {
    const { primaryFamily } = resolveKaushanFontStack();
    const cleanPrimary = primaryFamily.replace(/^['"]|['"]$/g, "");
    const loadTasks: Promise<unknown>[] = [
      document.fonts.load(`400 72px "${cleanPrimary}"`, "ApolenaRositaPocho"),
      document.fonts.load(`400 72px 'Kaushan Script'`, "ApolenaRositaPocho"),
    ];

    // Recorrer document.fonts explícitamente para disparar .load() sobre la FontFace real
    // generada por next/font/google (incluso con preload: false)
    document.fonts.forEach((face) => {
      const fam = face.family.toLowerCase();
      if (
        fam.includes("kaushan") ||
        fam.includes(cleanPrimary.toLowerCase())
      ) {
        loadTasks.push(face.load().catch(() => undefined));
      }
    });

    await Promise.allSettled(loadTasks);
    await document.fonts.ready;
  } catch {
    // ignore font loading errors
  }
}

/**
 * Dibuja la inscripción del nombre en Canvas 2D con técnica de doble contraste
 * (halo suave + contorno fino detrás del relleno + relleno principal) para garantizar
 * legibilidad sobre pelaje blanco, dorado u oscuro tanto en vista previa como a 300 DPI.
 */
export function drawPetInscriptionOnCanvas(
  ctx: CanvasRenderingContext2D,
  options: {
    text: string;
    canvasWidth: number;
    canvasHeight: number;
    color?: string | null;
    angleDeg?: number;
    marginRightRatio?: number;
    marginBottomRatio?: number;
    maxWidthRatio?: number;
    referenceHeight?: number;
  },
): void {
  const inscription = options.text?.trim();
  if (!inscription) return;

  const preset = resolvePetInscriptionColor(options.color);
  const {
    canvasWidth,
    canvasHeight,
    angleDeg = -6,
    marginRightRatio = 0.095,
    marginBottomRatio = 0.085,
    maxWidthRatio = 0.7,
    referenceHeight = 560,
  } = options;

  ctx.save();
  const length = inscription.length;
  const referenceFontSize =
    length > 16 ? 24 : length > 11 ? 30 : length > 6 ? 36 : 48;
  let fontSize = Math.max(
    20,
    Math.round(referenceFontSize * (canvasHeight / referenceHeight)),
  );

  const { fontStack } = resolveKaushanFontStack();
  ctx.font = `400 ${fontSize}px ${fontStack}`;

  const maxTextWidth = canvasWidth * maxWidthRatio;
  const measuredWidth = ctx.measureText(inscription).width;
  if (measuredWidth > maxTextWidth) {
    fontSize = Math.max(
      18,
      Math.floor(fontSize * (maxTextWidth / measuredWidth)),
    );
    ctx.font = `400 ${fontSize}px ${fontStack}`;
  }

  const x = canvasWidth - Math.round(canvasWidth * marginRightRatio);
  const y = canvasHeight - Math.round(canvasHeight * marginBottomRatio);

  ctx.translate(x, y);
  ctx.rotate((angleDeg * Math.PI) / 180);
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  // Capa 1: Halo amplio difuminado detrás del texto para separar de fondos del mismo color
  ctx.save();
  ctx.shadowColor = preset.wideShadowColor;
  ctx.shadowBlur = Math.max(10, Math.round(fontSize * 0.24));
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = Math.max(2, Math.round(fontSize * 0.04));
  ctx.fillStyle = preset.fillHex;
  ctx.fillText(inscription, 0, 0);
  ctx.restore();

  // Capa 2: Trazo exterior fino y semitransparente (dibujado ANTES del relleno para no adelgazar la letra)
  ctx.save();
  ctx.strokeStyle = preset.strokeRgba;
  ctx.lineWidth = Math.max(1.5, fontSize * preset.strokeWidthRatio);
  ctx.shadowColor = preset.closeShadowColor;
  ctx.shadowBlur = Math.max(4, Math.round(fontSize * 0.09));
  ctx.shadowOffsetX = Math.max(1, Math.round(fontSize * 0.02));
  ctx.shadowOffsetY = Math.max(2, Math.round(fontSize * 0.04));
  ctx.strokeText(inscription, 0, 0);
  ctx.restore();

  // Capa 3: Relleno principal nítido encima
  ctx.fillStyle = preset.fillHex;
  ctx.fillText(inscription, 0, 0);

  ctx.restore();
}

/**
 * Dibuja el nombre caligráfico + dedicatoria opcional centrados en la franja inferior
 * de Retrato a Lápiz (tinta grafito/negra nítida a 300 DPI sobre papel blanco).
 */
export function drawPencilDedicationOnCanvas(
  ctx: CanvasRenderingContext2D,
  options: {
    petName?: string | null;
    dedicationQuote?: string | null;
    canvasWidth: number;
    canvasHeight: number;
    color?: string | null;
    referenceHeight?: number;
  },
): void {
  const cleanName = options.petName?.trim() || "";
  const cleanQuote = options.dedicationQuote?.trim() || "";
  if (!cleanName && !cleanQuote) return;

  const {
    canvasWidth,
    canvasHeight,
    color = "dark",
    referenceHeight = 560,
  } = options;
  const preset = resolvePetInscriptionColor(color);
  const inkColor = color === "dark" ? "#1C1917" : preset.fillHex;
  const { fontStack } = resolveKaushanFontStack();

  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = inkColor;

  const centerX = Math.round(canvasWidth / 2);
  const maxTextWidth = Math.round(canvasWidth * 0.84);

  // Preparar líneas envueltas de la dedicatoria (máx 2 líneas elegantes)
  let quoteLines: string[] = [];
  let quoteFontSize = Math.max(
    14,
    Math.round(16 * (canvasHeight / referenceHeight)),
  );
  if (cleanQuote) {
    ctx.font = `italic 500 ${quoteFontSize}px "Playfair Display", Georgia, serif`;
    const words = cleanQuote.split(/\s+/);
    let currentLine = "";
    for (const word of words) {
      const candidate = currentLine ? `${currentLine} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxTextWidth || !currentLine) {
        currentLine = candidate;
      } else {
        quoteLines.push(currentLine);
        currentLine = word;
      }
    }
    if (currentLine) quoteLines.push(currentLine);

    if (quoteLines.length > 2) {
      quoteFontSize = Math.max(12, Math.round(quoteFontSize * 0.86));
      ctx.font = `italic 500 ${quoteFontSize}px "Playfair Display", Georgia, serif`;
      quoteLines = [];
      let line = "";
      for (const word of words) {
        const candidate = line ? `${line} ${word}` : word;
        if (ctx.measureText(candidate).width <= maxTextWidth || !line) {
          line = candidate;
        } else {
          quoteLines.push(line);
          line = word;
        }
      }
      if (line) quoteLines.push(line);
      quoteLines = quoteLines.slice(0, 3);
    }
  }

  const quoteLineHeight = Math.round(quoteFontSize * 1.32);
  const bottomMargin = Math.round(canvasHeight * 0.055);
  const quoteBlockHeight = quoteLines.length * quoteLineHeight;

  if (cleanName) {
    const len = cleanName.length;
    const baseRef = len > 16 ? 26 : len > 11 ? 34 : len > 6 ? 40 : 48;
    let nameFontSize = Math.max(
      22,
      Math.round(baseRef * (canvasHeight / referenceHeight)),
    );
    ctx.font = `400 ${nameFontSize}px ${fontStack}`;
    const measured = ctx.measureText(cleanName).width;
    if (measured > maxTextWidth) {
      nameFontSize = Math.max(
        18,
        Math.floor(nameFontSize * (maxTextWidth / measured)),
      );
      ctx.font = `400 ${nameFontSize}px ${fontStack}`;
    }

    const nameY = cleanQuote
      ? canvasHeight -
        bottomMargin -
        quoteBlockHeight -
        Math.round(nameFontSize * 0.58)
      : canvasHeight - Math.round(canvasHeight * 0.085);

    ctx.fillStyle = inkColor;
    ctx.fillText(cleanName, centerX, nameY);
  }

  if (quoteLines.length > 0) {
    ctx.font = `italic 500 ${quoteFontSize}px "Playfair Display", Georgia, serif`;
    ctx.fillStyle = inkColor;
    const firstLineY =
      canvasHeight -
      bottomMargin -
      quoteBlockHeight +
      Math.round(quoteLineHeight / 2);
    quoteLines.forEach((line, idx) => {
      ctx.fillText(line, centerX, firstLineY + idx * quoteLineHeight);
    });
  }

  ctx.restore();
}
