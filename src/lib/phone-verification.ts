import { z } from "zod";

export const PHONE_RESEND_MS = 60_000;
export const phoneInput = z.object({ phone: z.string().transform((v) => v.replace(/\D/g, "")).pipe(z.string().regex(/^\d{10,11}$/, "Informe o WhatsApp com DDD.")) });
export const codeInput = z.object({ code: z.string().regex(/^\d{6}$/, "Informe o código de 6 dígitos.") });
export type PhoneResponse = { success: boolean; message?: string; retryAt?: string; phone?: string };
export function resendSeconds(retryAt: string | null, now = Date.now()) {
  return retryAt ? Math.max(0, Math.ceil((Date.parse(retryAt) - now) / 1000)) : 0;
}