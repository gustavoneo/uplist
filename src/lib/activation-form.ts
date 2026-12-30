import { z } from "zod";
import { formatPhone } from "./iptv";

/** Preparation only: never creates a purchase or customer record. */
export const activationFormSchema = z.object({
  mac: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{2}(?::[A-Z0-9]{2}){5}$/, "Informe os 6 pares do MAC, separados por dois-pontos."),
  // eslint-disable-next-line no-control-regex
  deviceKey: z.string().trim().max(100, "Device Key deve ter até 100 caracteres.").refine((value) => !/[\x00-\x1f\x7f]/.test(value), "Device Key inválida."),
  name: z.string().trim().max(100, "Nome deve ter até 100 caracteres."),
  phone: z.string().trim().max(40).transform(formatPhone).refine((value) => !value || /^\+?[\d\s()-]+$/.test(value) && /^\d{10,15}$/.test(value.replace(/\D/g, "")), "Informe um telefone completo, com DDD ou DDI."),
}).strict();