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
  pixCode: z.string().max(10000).optional(), pixQrCode: z.string().max(500000).optional(),
  expiresAt: z.string().datetime({ offset: true }).optional(),
});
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
  amount: number | null; pix_code: string | null; pix_qr_code: string | null;
  payment_expires_at: string | null; payment_status: string; activation_status: string;
};