import { z } from "zod";

export const PHONE_INCOMPLETE_MESSAGE = "Número incompleto, confira os dígitos";
export const PHONE_CODE_INVALID_MESSAGE = "Digite o código de 6 dígitos enviado no WhatsApp";

export const phoneInput = z.object({
  phone: z
    .string()
    .transform((v) => v.replace(/\D/g, ""))
    .pipe(z.string().regex(/^\d{10,11}$/, PHONE_INCOMPLETE_MESSAGE)),
});

export const phoneVerifyInput = z.object({
  code: z
    .string()
    .transform((v) => v.replace(/\D/g, ""))
    .pipe(z.string().regex(/^\d{6}$/, PHONE_CODE_INVALID_MESSAGE)),
});

export function maskVerificationPhone(value: string): string {
  const digits = value.replace(/\D/g, "").slice(0, 11);
  if (!digits) return "";
  if (digits.length <= 2) return `(${digits}`;
  const local = digits.slice(2);
  const split = local.length > 8 ? 5 : 4;
  return `(${digits.slice(0, 2)}) ${local.slice(0, split)}${local.length > split ? `-${local.slice(split)}` : ""}`;
}

export type PhoneRequestResponse = {
  success: boolean;
  mode?: "evolution" | "local";
  verified?: boolean;
  message?: string;
  expiresIn?: number;
};

export type PhoneStatusResponse = {
  verified: boolean;
  expired: boolean;
  message?: string;
};
