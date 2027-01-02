import crypto from "crypto";
import { NextResponse } from "next/server";
import sharp from "sharp";
import { uploadBufferToStorage } from "@/lib/image-storage";
import { moderateUploadedContent } from "@/lib/ai-engine/content-moderation";

export const dynamic = "force-dynamic";

const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
]);

const MAX_FILE_BYTES = 50 * 1024 * 1024; // 50 MB
const HD_MAX_DIMENSION_PX = 4800;
const MIN_SHORT_SIDE_PX = 600;
const MIN_LONG_SIDE_PX = 800;

export type FotolienzoOrientation = "portrait" | "landscape" | "square";

function detectOrientation(width: number, height: number): FotolienzoOrientation {
  const ratio = width / Math.max(1, height);
  if (ratio > 1.08) return "landscape";
  if (ratio < 0.92) return "portrait";
  return "square";
}

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const file = formData.get("file");

    if (!file || !(file instanceof File)) {
      return NextResponse.json(
        { error: "No se recibió ninguna fotografía para subir." },
        { status: 400 },
      );
    }

    const mime = (file.type || "").toLowerCase();
    if (mime && !ALLOWED_MIME_TYPES.has(mime)) {
      return NextResponse.json(
        {
          error:
            "Formato no compatible. Sube tu fotografía en formato JPG, PNG o WEBP.",
        },
        { status: 400 },
      );
    }

    if (file.size > MAX_FILE_BYTES) {
      return NextResponse.json(
        {
          error:
            "La fotografía supera el peso máximo permitido (50 MB). Intenta con una versión ligeramente optimizada.",
        },
        { status: 400 },
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const rawBuffer = Buffer.from(arrayBuffer);

    // Aplicar rotación EXIF automática y aplanar posible transparencia sobre blanco antes de JPEG
    const basePipeline = sharp(rawBuffer)
      .rotate()
      .flatten({ background: "#FFFFFF" });
    const rotatedBuffer = await basePipeline.toBuffer();
    const meta = await sharp(rotatedBuffer).metadata();

    const origW = meta.width || 0;
    const origH = meta.height || 0;
    if (!origW || !origH) {
      return NextResponse.json(
        {
          error:
            "No pudimos leer las dimensiones de la imagen. Verifica que el archivo no esté dañado.",
        },
        { status: 400 },
      );
    }

    const shortSide = Math.min(origW, origH);
    const longSide = Math.max(origW, origH);

    if (shortSide < MIN_SHORT_SIDE_PX || longSide < MIN_LONG_SIDE_PX) {
      return NextResponse.json(
        {
          error: `La fotografía tiene muy baja resolución (${origW} × ${origH} px). Para una impresión nítida en lienzo canvas te recomendamos mínimo ${MIN_SHORT_SIDE_PX} × ${MIN_LONG_SIDE_PX} px (ideal 1500 px o más).`,
        },
        { status: 400 },
      );
    }

    // Escudo de Moderación Pre-Upload: bloquea contenido explícito/prohibido antes de subir a Storage
    const moderation = await moderateUploadedContent({
      images: [rotatedBuffer],
    });
    if (!moderation.allowed) {
      return NextResponse.json(
        {
          code: "UNSAFE_CONTENT",
          category: moderation.category,
          error: moderation.reasonEs,
        },
        { status: 400 },
      );
    }

    // 1. Archivo Maestro HD para imprenta (preserva hasta 4800 px con calidad 94%)
    const hdResult = await sharp(rotatedBuffer)
      .resize({
        width: HD_MAX_DIMENSION_PX,
        height: HD_MAX_DIMENSION_PX,
        fit: "inside",
        withoutEnlargement: true,
      })
      .jpeg({ quality: 94, chromaSubsampling: "4:4:4" })
      .toBuffer({ resolveWithObject: true });

    // 2. Vista previa web rápida (hasta 1200 px)
    const previewBuffer = await sharp(rotatedBuffer)
      .resize({
        width: 1200,
        height: 1200,
        fit: "inside",
        withoutEnlargement: true,
      })
      .jpeg({ quality: 84, mozjpeg: true })
      .toBuffer();

    const assetId = crypto.randomUUID();
    const [hdUrl, previewUrl] = await Promise.all([
      uploadBufferToStorage(
        hdResult.data,
        "fotolienzo",
        `${assetId}-hd.jpg`,
        "image/jpeg",
      ),
      uploadBufferToStorage(
        previewBuffer,
        "fotolienzo",
        `${assetId}-preview.jpg`,
        "image/jpeg",
      ),
    ]);

    const finalW = hdResult.info.width || origW;
    const finalH = hdResult.info.height || origH;
    const orientation = detectOrientation(finalW, finalH);

    return NextResponse.json({
      hdUrl,
      previewUrl,
      width: finalW,
      height: finalH,
      orientation,
    });
  } catch (error: unknown) {
    console.error("[fotolienzo/upload error]:", error);
    return NextResponse.json(
      {
        error:
          "No pudimos procesar la fotografía seleccionada. Intenta con otro archivo JPG, PNG o WEBP.",
      },
      { status: 500 },
    );
  }
}
