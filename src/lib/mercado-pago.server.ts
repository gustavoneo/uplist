import { mpPaymentSchema, paymentMatches, type MpPayment } from "./mercado-pago";

export async function mpRequest(path: string, body?: object, idempotency?: string, ownToken?: string): Promise<MpPayment> {
  const token = ownToken ?? process.env['MERCADO_PAGO_ACCESS_TOKEN'];
  if (!token) throw new Error("O Pix do Mercado Pago ainda não está configurado.");
  const response = await fetch(`https://api.mercadopago.com/v1/payments${path}`, {
    method: body ? "POST" : "GET", redirect: "manual", signal: AbortSignal.timeout(20000),
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...(idempotency ? { "X-Idempotency-Key": idempotency } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  if (!response.ok) { await response.body?.cancel(); throw new Error("Mercado Pago não concluiu a cobrança. Reabra este pedido para consultar ou tentar novamente com segurança."); }
  const parsed = mpPaymentSchema.safeParse(await response.json());
  if (!parsed.success) {
    console.error("Mercado Pago response schema", parsed.error.issues.map((issue) => ({ field: issue.path.join("."), code: issue.code })));
    throw new Error("Não foi possível validar a resposta do Mercado Pago.");
  }
  return parsed.data;
}

// Only a provider response obtained with this project's token reaches settlement.
export async function recordMpPayment(payment: MpPayment) {
  const { recordSalePayment } = await import("./activation-sale.server");
  if (await recordSalePayment(payment)) return;
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const result = await supabaseAdmin.from("reseller_credit_orders").select("id,master_id,request_id,amount_cents,external_id,payment_provider,pix_expires_at,status,credits_count").eq("id", payment.external_reference).single();
  if (result.error || !result.data || result.data.payment_provider !== "mercado_pago" || !paymentMatches(payment, result.data)) throw new Error("Pagamento não corresponde ao pedido.");
  const saved = await supabaseAdmin.rpc("reseller_record_mp_payment", {
    _order_id: result.data.id, _payment_id: payment.id, _request_id: payment.metadata.request_id,
    _amount_cents: Math.round(payment.transaction_amount * 100), _approved: payment.status === "approved",
    _cancelled: ["cancelled", "rejected"].includes(payment.status),
    _pix_code: payment.point_of_interaction?.transaction_data?.qr_code ?? "",
    _expires_at: payment.date_of_expiration ?? result.data.pix_expires_at ?? new Date().toISOString(),
  });
  if (saved.error) throw new Error("Não foi possível confirmar o pedido. Consulte novamente.");
  if (result.data.status === "pending" && saved.data === "paid") {
    const n = await import("./owner-notify.server");
    await n.notifyOwnerCredits("Compra de creditos (Pix)", [await n.masterLabel(result.data.master_id), `${result.data.credits_count} creditos`, `Valor: ${n.creditBrl(result.data.amount_cents)}`], "moneybag");
  }
}