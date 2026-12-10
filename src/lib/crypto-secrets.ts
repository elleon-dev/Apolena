/**
 * Cifrado simétrico autenticado (AES-256-GCM) para API Keys y secretos en PostgreSQL.
 *
 * - Usa IV aleatorio de 12 bytes y AuthTag de 16 bytes por cada secreto cifrado.
 * - Formato versionado `v1:<ivHex>:<authTagHex>:<cipherHex>` para facilitar futuras rotaciones.
 * - Clave maestra: prioriza `INTEGRATIONS_ENCRYPTION_KEY`; si no existe, deriva una clave
 *   determinística de 32 bytes desde `JWT_SECRET` / `AUTH_SECRET` / `DATABASE_URL`.
 * - Jamás expone secretos en claro en logs ni respuestas HTTP.
 */

import crypto from "crypto";

const ALGORITHM = "aes-256-gcm";
const IV_BYTES = 12;
const VERSION_PREFIX = "v1";

function getMasterKey(): Buffer {
  const seed =
    process.env.INTEGRATIONS_ENCRYPTION_KEY?.trim() ||
    process.env.AUTH_SECRET?.trim() ||
    process.env.JWT_SECRET?.trim() ||
    process.env.NEXTAUTH_SECRET?.trim() ||
    process.env.DATABASE_URL?.trim() ||
    "apolena-local-dev-fallback-key";

  return crypto
    .createHash("sha256")
    .update(`apolena:integrations:v1:${seed}`)
    .digest();
}

export function encryptSecret(plaintext: string): string {
  const clean = plaintext.trim();
  if (!clean) {
    throw new Error("No se puede cifrar una clave vacía.");
  }

  const key = getMasterKey();
  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);

  const encrypted = Buffer.concat([
    cipher.update(clean, "utf8"),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();

  return [
    VERSION_PREFIX,
    iv.toString("hex"),
    authTag.toString("hex"),
    encrypted.toString("hex"),
  ].join(":");
}

export function decryptSecret(payload: string | null | undefined): string | null {
  if (!payload || typeof payload !== "string") return null;

  try {
    const parts = payload.split(":");
    if (parts.length !== 4 || parts[0] !== VERSION_PREFIX) return null;

    const [, ivHex, tagHex, dataHex] = parts;
    const key = getMasterKey();
    const iv = Buffer.from(ivHex, "hex");
    const authTag = Buffer.from(tagHex, "hex");
    const ciphertext = Buffer.from(dataHex, "hex");

    const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
    decipher.setAuthTag(authTag);

    const decrypted = Buffer.concat([
      decipher.update(ciphertext),
      decipher.final(),
    ]);
    return decrypted.toString("utf8").trim() || null;
  } catch {
    return null;
  }
}

/**
 * Genera una máscara legible para mostrar en UI sin exponer el secreto real.
 * Ej: "sk-proj-abcd...9x2a" -> "sk-pro••••9x2a"
 */
export function maskSecretHint(plaintext: string | null | undefined): string | null {
  const clean = (plaintext || "").trim();
  if (!clean) return null;
  if (clean.length <= 8) {
    return `••••${clean.slice(-2)}`;
  }
  if (clean.length <= 14) {
    return `${clean.slice(0, 3)}••••${clean.slice(-3)}`;
  }
  return `${clean.slice(0, 6)}••••${clean.slice(-4)}`;
}
