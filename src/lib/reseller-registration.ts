import { z } from "zod";
import { masterInviteToken } from "./master-registration";
import { phoneInput } from "./phone-verification";

export const resellerLinkInput = z.object({ token: masterInviteToken });
export const resellerLinkDetails = z.object({ expiresAt: z.string(), kind: z.enum(["client", "sub_master"]).default("client") }).nullable();
export const resellerRegistrationInput = z.object({
  name: z.string().trim().min(1, "Informe seu nome.").max(100),
  email: z.string().trim().email("Confira seu e-mail.").max(254).transform((v) => v.toLowerCase()),
  phone: phoneInput.shape.phone,
  password: z.string().min(6, "Use uma senha com pelo menos 6 caracteres."),
});