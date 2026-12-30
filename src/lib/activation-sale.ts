import { z } from "zod";
import type { MpPayment } from "./mercado-pago";

export const FASTDEPIX_SALE_ID_PREFIX = "fastdepix:";
export const ACTIVATION_PAYMENT_PROVIDER_KEY = "activation-store-payment-provider-v1";

export type ActivationSaleProvider = "mercadopago" | "fastdepix";
export type StorePaymentProviderPreference = "auto" | ActivationSaleProvider;

export const storePaymentProviderPreferenceSchema = z.enum(["auto", "fastdepix", "mercadopago"]);

export function parseStorePaymentProviderPreference(raw: unknown): StorePaymentProviderPreference {
  const candidate =
    typeof raw === "string"
      ? raw
      : raw && typeof raw === "object" && "provider" in raw
        ? (raw as { provider?: unknown }).provider
        : null;
  const parsed = storePaymentProviderPreferenceSchema.safeParse(candidate);
  return parsed.success ? parsed.data : "auto";
}

export function formatFastDePixSaleExternalId(txId: string): string {
  const clean = txId.trim();
  return clean.startsWith(FASTDEPIX_SALE_ID_PREFIX) ? clean : `${FASTDEPIX_SALE_ID_PREFIX}${clean}`;
}

export function parseFastDePixSaleTxId(externalId: string | null | undefined): string | null {
  if (!externalId || !externalId.startsWith(FASTDEPIX_SALE_ID_PREFIX)) return null;
  const txId = externalId.slice(FASTDEPIX_SALE_ID_PREFIX.length).trim();
  return txId.length > 0 ? txId : null;
}

export function isFastDePixSaleOrder(order: { external_id?: string | null }): boolean {
  return parseFastDePixSaleTxId(order.external_id) !== null;
}

export function getActivationSaleProviderOrder(opts: {
  mercadopago?: string | undefined;
  fastdepix?: string | undefined;
  preferred?: StorePaymentProviderPreference;
}): ActivationSaleProvider[] {
  const hasMp = Boolean(opts.mercadopago?.trim());
  const hasFdp = Boolean(opts.fastdepix?.trim());
  const pref = opts.preferred ?? "auto";

  const order: ActivationSaleProvider[] =
    pref === "mercadopago"
      ? ["mercadopago", "fastdepix"]
      : ["fastdepix", "mercadopago"];

  return order.filter((p) => (p === "fastdepix" ? hasFdp : hasMp));
}

export function resolveActivationSaleProvider(opts: {
  mercadopago?: string | undefined;
  fastdepix?: string | undefined;
  preferred?: StorePaymentProviderPreference;
}): ActivationSaleProvider | null {
  return getActivationSaleProviderOrder(opts)[0] ?? null;
}

export function saleFastDePixMatches(
  tx: { id: string; amountCents: number },
  order: { amount_cents: number; external_id: string | null },
): boolean {
  const cleanId = tx.id.trim();
  if (!cleanId || tx.amountCents !== order.amount_cents) return false;
  const expectedExternalId = formatFastDePixSaleExternalId(cleanId);
  return !order.external_id || order.external_id === expectedExternalId;
}

export type ActivationSale = {
  id: string; app_name: string; app_slug: string; mac: string; customer_name: string; customer_phone: string;
  amount_cents: number; status: string; external_id?: string | null; pix_code: string | null; expires_at: string; supplier_order_id: string | null;
  activated?: boolean;
  supplierPaymentStatus?: string | null;
  activationCheckFailed?: boolean;
};
export function salePaymentMatches(payment: MpPayment, order: { id: string; owner_id: string; request_id: string; amount_cents: number; external_id: string | null }) {
  return payment.currency_id === "BRL" && payment.payment_method_id === "pix" && payment.external_reference === order.id
    && payment.metadata.master_id === order.owner_id && payment.metadata.request_id === order.request_id
    && Math.round(payment.transaction_amount * 100) === order.amount_cents && (!order.external_id || order.external_id === payment.id);
}
export function requirePaidSale(order: { status: string }) {
  if (order.status !== "paid") throw new Error("O Pix da venda precisa estar confirmado antes de solicitar a ativação ao fornecedor.");
}