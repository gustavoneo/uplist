import type { MpPayment } from "./mercado-pago";

export type ActivationSale = {
  id: string; app_name: string; app_slug: string; mac: string; customer_name: string; customer_phone: string;
  amount_cents: number; status: string; pix_code: string | null; expires_at: string; supplier_order_id: string | null;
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