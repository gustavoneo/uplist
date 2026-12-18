import { z } from "zod";
import { activationFormSchema } from "./activation-form";

export const supplierActivationInput = z.object({
  requestId: z.string().uuid(), appSlug: z.string().min(1).max(150),
  fields: activationFormSchema,
}).strict();
export function supplierActivationPayload(appSlug: string, fields: z.infer<typeof activationFormSchema>) {
  return { appSlug, mac: fields.mac, clientName: fields.name, clientPhone: fields.phone.replace(/\D/g, "") };
}
export const supplierPixSchema = z.object({
  activationId: z.string().min(1).max(200), amount: z.number().finite().nonnegative(),
  pixCode: z.string().max(10000).nullish(), pixQrCode: z.string().max(500000).nullish(),
  expiresAt: z.string().datetime({ offset: true }).nullish(),
});
/** Supplier checkout links are accepted only on the fixed InfinitePay host, so a response can never plant another destination. */
export function safeSupplierPaymentUrl(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 2000) return null;
  try {
    const url = new URL(value.trim());
    const host = url.hostname.toLowerCase();
    if (url.protocol !== "https:" || url.username || url.password || url.port) return null;
    return host === "infinitepay.io" || host.endsWith(".infinitepay.io") ? url.toString() : null;
  } catch { return null; }
}
/** The supplier does not document the link field, so read the first trusted link anywhere in the answer (bounded depth). */
export function supplierPaymentUrl(data: unknown, depth = 0): string | null {
  const direct = safeSupplierPaymentUrl(data);
  if (direct || !data || typeof data !== "object" || depth > 3) return direct;
  for (const value of Object.values(data).slice(0, 60)) {
    const found = supplierPaymentUrl(value, depth + 1);
    if (found) return found;
  }
  return null;
}
export const supplierStatusSchema = z.object({
  paymentStatus: z.string().max(80), activationStatus: z.string().max(80),
  activatedAt: z.string().datetime({ offset: true }).nullish(),
  activationExpires: z.string().datetime({ offset: true }).nullish(),
});
export function supplierActivationConfirmed(status: z.infer<typeof supplierStatusSchema>) {
  return status.paymentStatus === "PAID" && status.activationStatus === "ACTIVATED";
}
export const supplierAppsSchema = z.object({
  success: z.literal(true), paused: z.boolean().optional(),
  data: z.array(z.object({ slug: z.string(), price: z.number().finite().nonnegative() })),
});
export type SupplierOrder = {
  id: string; app_name: string; mac: string; supplier_id: string | null; customer_name?: string; customer_phone?: string;
  amount: number | null; pix_code: string | null; pix_qr_code: string | null; payment_url?: string | null;
  payment_expires_at: string | null; payment_status: string; activation_status: string;
};