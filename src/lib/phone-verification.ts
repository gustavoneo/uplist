import { z } from "zod";

export const PHONE_POLL_MS = 4_000;
export const phoneInput = z.object({ phone: z.string().transform((v) => v.replace(/\D/g, "")).pipe(z.string().regex(/^\d{10,11}$/, "Informe o WhatsApp com DDD.")) });
export type PhoneRequestResponse = { success: boolean; message?: string; code?: string; waLink?: string; expiresIn?: number };
export type PhoneStatusResponse = { verified: boolean; expired: boolean; message?: string };
