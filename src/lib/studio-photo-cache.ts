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
const SESSION_PHOTO_LIST_KEY = "apolena_session_pet_photos_v2";
export const MAX_STUDIO_UPLOAD_PHOTOS = 4;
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
    window.sessionStorage.removeItem(SESSION_PHOTO_LIST_KEY);
    notifySessionPhotoChange();
  } catch {
    // ignore
  }
}

export function saveSessionPhotoList(
  photos: Array<Omit<CachedStudioPhoto, "updatedAt">>,
): void {
  if (typeof window === "undefined") return;
  const now = Date.now();
  const normalized: CachedStudioPhoto[] = photos
    .filter((p) => Boolean(p && typeof p.dataUrl === "string" && p.dataUrl))
    .slice(0, MAX_STUDIO_UPLOAD_PHOTOS)
    .map((p) => ({
      ...p,
      updatedAt: now,
    }));

  try {
    if (normalized.length === 0) {
      window.sessionStorage.removeItem(SESSION_PHOTO_LIST_KEY);
      window.sessionStorage.removeItem(SESSION_PHOTO_KEY);
      window.sessionStorage.removeItem(SESSION_SECOND_PHOTO_KEY);
    } else {
      window.sessionStorage.setItem(
        SESSION_PHOTO_LIST_KEY,
        JSON.stringify(normalized),
      );
      window.sessionStorage.setItem(
        SESSION_PHOTO_KEY,
        JSON.stringify(normalized[0]),
      );
      if (normalized[1]) {
        window.sessionStorage.setItem(
          SESSION_SECOND_PHOTO_KEY,
          JSON.stringify(normalized[1]),
        );
      } else {
        window.sessionStorage.removeItem(SESSION_SECOND_PHOTO_KEY);
      }
    }
    notifySessionPhotoChange();
  } catch {
    // Si sessionStorage se llena con 4 fotos grandes, intentar guardar al menos la primera
    try {
      if (normalized[0]) {
        window.sessionStorage.setItem(
          SESSION_PHOTO_LIST_KEY,
          JSON.stringify([normalized[0]]),
        );
        window.sessionStorage.setItem(
          SESSION_PHOTO_KEY,
          JSON.stringify(normalized[0]),
        );
      }
    } catch {
      // ignore
    }
  }
}

export function loadSessionPhotoList(): CachedStudioPhoto[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.sessionStorage.getItem(SESSION_PHOTO_LIST_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const now = Date.now();
        const valid = parsed.filter(
          (p): p is CachedStudioPhoto =>
            Boolean(p && typeof p.dataUrl === "string" && p.dataUrl) &&
            (typeof p.updatedAt !== "number" || now - p.updatedAt <= TTL_MS),
        );
        if (valid.length > 0) return valid.slice(0, MAX_STUDIO_UPLOAD_PHOTOS);
      }
    }
  } catch {
    // fallback below
  }

  const fallback: CachedStudioPhoto[] = [];
  const primary = loadSessionStudioPhoto("primary");
  if (primary) fallback.push(primary);
  const secondary = loadSessionStudioPhoto("secondary");
  if (secondary) fallback.push(secondary);
  return fallback;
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
