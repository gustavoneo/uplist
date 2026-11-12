import { z } from "zod";

export const PHONE_POLL_MS = 4_000;
export const PHONE_INCOMPLETE_MESSAGE = "Número incompleto, confira os dígitos";
export const phoneInput = z.object({ phone: z.string().transform((v) => v.replace(/\D/g, "")).pipe(z.string().regex(/^\d{2}(?:9\d{8}|[2-5]\d{7})$/, PHONE_INCOMPLETE_MESSAGE)) });

export function maskVerificationPhone(value: string): string {
  const digits = value.replace(/\D/g, "").slice(0, 11);
  if (!digits) return "";
  if (digits.length <= 2) return `(${digits}`;
  const local = digits.slice(2);
  const split = local.startsWith("9") || local.length > 8 ? 5 : 4;
  return `(${digits.slice(0, 2)}) ${local.slice(0, split)}${local.length > split ? `-${local.slice(split)}` : ""}`;
}
export type PhoneRequestResponse = { success: boolean; message?: string; code?: string; waLink?: string; expiresIn?: number };
export type PhoneStatusResponse = { verified: boolean; expired: boolean; message?: string };
