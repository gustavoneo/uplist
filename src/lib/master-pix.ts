import { z } from "zod";
import { planBenefitsSchema, type PlanBenefits } from "./plan-benefits";
import { formatPhone } from "./iptv";

export const masterWhatsappInput = z.object({
  phone: z.string().trim().max(40).regex(/^\+?[\d\s()-]+$/, "Informe um WhatsApp válido.")
    .transform(formatPhone).refine((value) => /^\+?\d[\d\s()-]*$/.test(value) || value.startsWith("("), "Informe um WhatsApp válido.")
    .refine((value) => /^\d{10,15}$/.test(value.replace(/\D/g, "")), "Informe o DDD e o número completo.")
}).strict();

const cents = z.number().int().min(100).max(10000000).nullable();
export const masterPixSettingsInput = z.object({
  enabled: z.boolean(), priceStart: cents, pricePro: cents, priceMaster: cents,
  token: z.string().trim().regex(/^APP_USR-[A-Za-z0-9-]{20,200}$/, "Use o Access Token de produção (começa com APP_USR-).").optional(),
  benefits: planBenefitsSchema.optional(),
}).strict();
export const clientPixInput = z.object({ plan: z.enum(["start", "pro", "master"]), requestId: z.string().uuid() }).strict();
export type ClientPixOptions = { master_name: string | null; master_phone: string | null; current_plan: string; plans: { plan: string; price_cents: number | null; available: boolean }[]; benefits?: PlanBenefits; pending: { id: string; plan: string } | null } | null;
/** Parses "25,00" / "25" into cents; empty means not offered. */
export function parsePriceCents(value: string): number | null {
  const v = value.trim().replace(/\./g, "").replace(",", ".");
  if (!v) return null;
  const n = Math.round(Number(v) * 100);
  return Number.isFinite(n) ? n : NaN;
}
export const whatsappLink = (phone: string | null, text: string) => {
  const parsed = masterWhatsappInput.safeParse({ phone: phone ?? "" });
  if (!parsed.success) return null;
  const d = parsed.data.phone.replace(/\D/g, "");
  return `https://wa.me/${parsed.data.phone.startsWith("+") ? d : `55${d}`}?text=${encodeURIComponent(text)}`;
};
