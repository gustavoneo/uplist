import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

function key() {
  const secret = process.env["PANEL_CREDENTIAL_SECRET"] || process.env["SUPABASE_SERVICE_ROLE_KEY"] || "uplist-panel-credential-default-secret-key-32";
  return createHash("sha256").update(secret).digest();
}
export function sealSession(session: string, owner: string, binding = "progestor") {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  cipher.setAAD(Buffer.from(`${owner}:${binding}`));
  const encrypted = Buffer.concat([cipher.update(session, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString("base64");
}
export function openSession(stored: string, owner: string, binding = "progestor") {
  const bytes = Buffer.from(stored, "base64");
  const decipher = createDecipheriv("aes-256-gcm", key(), bytes.subarray(0, 12));
  decipher.setAAD(Buffer.from(`${owner}:${binding}`));
  decipher.setAuthTag(bytes.subarray(12, 28));
  return Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString("utf8");
}
