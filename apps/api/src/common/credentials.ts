import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { ServiceUnavailableException } from "@nestjs/common";

const prefix = "rf:v1:";
const unavailable = () => new ServiceUnavailableException("เปิดใช้คีย์บริการไม่ได้ กรุณาตรวจการตั้งค่ากุญแจเข้ารหัสและการย้ายข้อมูล");

const keyBytes = (key: string | undefined) => {
  if (!key || !/^[0-9a-f]{64}$/i.test(key)) throw unavailable();
  return Buffer.from(key, "hex");
};

export const seal = (value: string, purpose: string, key = process.env.RENTFLOW_ENCRYPTION_KEY): string => {
  if (value === "") return "";
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keyBytes(key), nonce);
  cipher.setAAD(Buffer.from(purpose));
  const ciphertext = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return prefix + Buffer.concat([nonce, cipher.getAuthTag(), ciphertext]).toString("base64url");
};

export const unseal = (stored: string, purpose: string, key = process.env.RENTFLOW_ENCRYPTION_KEY): string => {
  if (stored === "") return "";
  if (!stored.startsWith(prefix)) throw unavailable();
  const encoded = stored.slice(prefix.length);
  const bytes = Buffer.from(encoded, "base64url");
  if (bytes.length <= 28 || bytes.toString("base64url") !== encoded) throw unavailable();
  try {
    const decipher = createDecipheriv("aes-256-gcm", keyBytes(key), bytes.subarray(0, 12));
    decipher.setAAD(Buffer.from(purpose));
    decipher.setAuthTag(bytes.subarray(12, 28));
    return Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString("utf8");
  } catch {
    throw unavailable();
  }
};

// Bind stored credentials to the intended destination and field.
export const mailPurpose = "resend:apiKey";
export const aiCredentials = (
  connection: { baseUrl: string; apiKey: string; headers: { name: string; value: string }[] },
  transform: (value: string, purpose: string) => string,
) => {
  const scope = "ai:" + new URL(connection.baseUrl).origin;
  return {
    apiKey: transform(connection.apiKey, scope + ":apiKey"),
    headers: connection.headers.map(({ name, value }) => ({
      name, value: transform(value, scope + ":header:" + name.toLowerCase()),
    })),
  };
};
