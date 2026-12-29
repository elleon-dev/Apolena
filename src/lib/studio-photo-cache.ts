/**
 * Caché liviana de sesión para la foto subida por el usuario (flujo "Upload-first").
 * Permite:
 * 1) Subir una foto desde el Hero de la Home ("Sube tu foto ahora") y abrir el Estudio
 *    con la imagen ya cargada y lista para generar en 1 clic.
 * 2) Cambiar entre distintos diseños/estilos en el Estudio Unificado sin tener que
 *    volver a subir la foto de la mascota cada vez.
 */

const SESSION_PHOTO_KEY = "apolena_session_pet_photo_v1";
const SESSION_SECOND_PHOTO_KEY = "apolena_session_second_pet_photo_v1";
export const SESSION_PHOTO_CHANGE_EVENT = "apolena:session-photo-change";

function notifySessionPhotoChange(): void {
  if (typeof window === "undefined") return;
  try {
    window.dispatchEvent(new Event(SESSION_PHOTO_CHANGE_EVENT));
  } catch {
    // ignore
  }
}

export interface CachedStudioPhoto {
  dataUrl: string;
  species?: "dog" | "cat" | "other";
  validated?: boolean;
  fileName?: string;
  updatedAt: number;
}

const TTL_MS = 2 * 60 * 60 * 1000; // 2 horas de sesión activa

export function saveSessionStudioPhoto(
  photo: Omit<CachedStudioPhoto, "updatedAt">,
  slot: "primary" | "secondary" = "primary",
): void {
  if (typeof window === "undefined") return;
  const key =
    slot === "secondary" ? SESSION_SECOND_PHOTO_KEY : SESSION_PHOTO_KEY;
  try {
    const payload: CachedStudioPhoto = {
      ...photo,
      updatedAt: Date.now(),
    };
    window.sessionStorage.setItem(key, JSON.stringify(payload));
    notifySessionPhotoChange();
  } catch {
    // Ignorar silenciosamente si sessionStorage está lleno o restringido
  }
}

export function loadSessionStudioPhoto(
  slot: "primary" | "secondary" = "primary",
): CachedStudioPhoto | null {
  if (typeof window === "undefined") return null;
  const key =
    slot === "secondary" ? SESSION_SECOND_PHOTO_KEY : SESSION_PHOTO_KEY;
  try {
    const raw = window.sessionStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedStudioPhoto;
    if (!parsed || typeof parsed.dataUrl !== "string" || !parsed.dataUrl) {
      return null;
    }
    if (
      typeof parsed.updatedAt === "number" &&
      Date.now() - parsed.updatedAt > TTL_MS
    ) {
      window.sessionStorage.removeItem(key);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearSessionStudioPhotos(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(SESSION_PHOTO_KEY);
    window.sessionStorage.removeItem(SESSION_SECOND_PHOTO_KEY);
    notifySessionPhotoChange();
  } catch {
    // ignore
  }
}

/**
 * Optimiza en el navegador cualquier foto subida (incluyendo fotos de 8-12 MB de iPhone)
 * a un máximo de 1080 px JPEG q=0.88 para lograr subidas instantáneas en 4G/mobile
 * y una generación IA ultrarrápida sin perder detalle facial.
 */
export async function compressUploadedPhotoForStudio(
  file: File,
  maxDimension = 1080,
  quality = 0.88,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("No se pudo leer la imagen."));
    reader.onload = (ev) => {
      const src = ev.target?.result;
      if (typeof src !== "string") {
        reject(new Error("Formato de archivo no válido."));
        return;
      }
      const img = new window.Image();
      img.onerror = () => reject(new Error("No se pudo decodificar la imagen."));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDimension || height > maxDimension) {
          if (width >= height) {
            height = Math.max(1, Math.round((height * maxDimension) / width));
            width = maxDimension;
          } else {
            width = Math.max(1, Math.round((width * maxDimension) / height));
            height = maxDimension;
          }
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(src);
          return;
        }
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}
