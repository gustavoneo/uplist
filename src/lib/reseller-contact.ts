import { z } from "zod";
import { formatPhone } from "./iptv";
import { phoneInput } from "./phone-verification";

export const resellerContactInput = z.object({
  id: z.string().uuid(),
  name: z.string().trim().min(2, "Informe o nome completo.").max(120, "Use até 120 caracteres."),
  phone: z.string().transform((value) => formatPhone(value)).pipe(phoneInput.shape.phone),
});
export type ResellerContact = { id: string; name: string | null; phone: string | null; email: string | null };