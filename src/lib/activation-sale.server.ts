import { notifyOwnerSalePaid } from "./owner-notify.server";
import type { MpPayment } from "./mercado-pago";
import {
  formatFastDePixSaleExternalId,
  saleFastDePixMatches,
  salePaymentMatches,
} from "./activation-sale";
import {
  isFastDePixPaidStatus,
  isFastDePixTerminalFailureStatus,
  type FastDePixTransaction,
} from "./fastdepix.server";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function recordSalePayment(payment: MpPayment) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const found = await supabaseAdmin.from("activation_sale_orders").select("*").eq("id", payment.external_reference).maybeSingle();
  if (found.error) throw new Error("Não foi possível conferir a venda.");
  if (!found.data) return false;
  if (!salePaymentMatches(payment, found.data)) throw new Error("Pagamento não corresponde à venda.");
  const result = await supabaseAdmin.rpc("activation_record_sale_payment", {
    _order_id: found.data.id, _payment_id: payment.id, _request_id: found.data.request_id, _owner_id: found.data.owner_id,
    _amount_cents: Math.round(payment.transaction_amount * 100), _approved: payment.status === "approved",
    _cancelled: ["cancelled", "rejected"].includes(payment.status), _pix_code: payment.point_of_interaction?.transaction_data?.qr_code ?? "",
  });
  if (result.error) throw new Error("Não foi possível confirmar o Pix da venda.");
  if (payment.status === "approved" || found.data.status === "paid") await notifyPendingSale(found.data.id);
  return true;
}

export async function recordFastDePixSalePayment(
  order: {
    id: string;
    request_id: string;
    owner_id: string;
    amount_cents: number;
    external_id: string | null;
    status: string;
  },
  tx: FastDePixTransaction,
) {
  if (!saleFastDePixMatches(tx, order)) {
    throw new Error("Pagamento FastDePix não corresponde à venda.");
  }
  const externalId = formatFastDePixSaleExternalId(tx.id);
  const approved = isFastDePixPaidStatus(tx.status);
  const cancelled = isFastDePixTerminalFailureStatus(tx.status);
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const result = await supabaseAdmin.rpc("activation_record_sale_payment", {
    _order_id: order.id,
    _payment_id: externalId,
    _request_id: order.request_id,
    _owner_id: order.owner_id,
    _amount_cents: tx.amountCents,
    _approved: approved,
    _cancelled: cancelled,
    _pix_code: tx.qrCodeText ?? "",
  });
  if (result.error) throw new Error("Não foi possível confirmar o Pix FastDePix da venda.");
  if (approved || order.status === "paid") await notifyPendingSale(order.id);
  return { approved, cancelled, externalId };
}

export async function findActivationSaleByFastDePix(
  rawTxId: string | null | undefined,
  orderParam?: string | null,
) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const cleanTx = (rawTxId ?? "").trim();
  if (cleanTx) {
    const extId = formatFastDePixSaleExternalId(cleanTx);
    const byTx = await supabaseAdmin
      .from("activation_sale_orders")
      .select("*")
      .eq("external_id", extId)
      .maybeSingle();
    if (!byTx.error && byTx.data) return byTx.data;
  }
  const cleanOrder = (orderParam ?? "").trim();
  if (cleanOrder && UUID_REGEX.test(cleanOrder)) {
    const byId = await supabaseAdmin
      .from("activation_sale_orders")
      .select("*")
      .eq("id", cleanOrder)
      .maybeSingle();
    if (!byId.error && byId.data) return byId.data;
  }
  return null;
}

/**
 * Sends the Owner alert for a paid sale exactly when it is still owed. The database reserves the send, so
 * simultaneous confirmations (webhook + screen polling) cannot cancel each other, and a failed send is
 * released for the next confirmation or history read. Never throws: alerts must not affect settlement.
 */
export async function notifyPendingSale(saleId: string) {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const claim = await supabaseAdmin.rpc("activation_claim_sale_notice", { _order_id: saleId });
    if (claim.error) { console.error("sale alert reservation failed", claim.error.code); return; }
    if (claim.data !== true) return;
    let sent = false;
    try {
      const sale = await supabaseAdmin.from("activation_sale_orders").select("app_name,mac,customer_name,customer_phone,amount_cents,supplier_order_id").eq("id", saleId).maybeSingle();
      if (sale.data) {
        const sup = sale.data.supplier_order_id ? await supabaseAdmin.from("activation_supplier_orders").select("amount,pix_code,payment_url").eq("id", sale.data.supplier_order_id).maybeSingle() : null;
        sent = await notifyOwnerSalePaid(sale.data, sup?.data ?? null);
      }
    } finally {
      const done = await supabaseAdmin.rpc("activation_finish_sale_notice", { _order_id: saleId, _sent: sent });
      if (done.error) console.error("sale alert completion failed", done.error.code);
    }
  } catch (e) { console.error("sale alert failed", e instanceof Error ? e.name : "unknown"); }
}
