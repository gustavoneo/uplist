import { createServerFn } from "@tanstack/react-start";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { pixOrderInput, mpPaymentSchema, paymentMatches, type PixCheckout } from "./mercado-pago";
import { clientPixInput, masterPixSettingsInput, masterWhatsappInput, type ClientPixOptions } from "./master-pix";
import { readPlanBenefits } from "./plan-benefits";

type Ctx = { supabase: SupabaseClient; userId: string };
const BINDING = "mercado-pago-token";

async function ownMasterId(ctx: Ctx) {
  const r = await ctx.supabase.from("reseller_masters").select("id").eq("user_id", ctx.userId).maybeSingle();
  if (r.error || !r.data) throw new Error("Acesso exclusivo de Masters.");
  return r.data.id as string;
}

export const getMasterPixSettings = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const id = await ownMasterId(context);
  const r = await context.supabase.from("reseller_master_pix_settings").select("enabled,price_start_cents,price_pro_cents,price_master_cents,token_hint,plan_benefits").eq("master_id", id).maybeSingle();
  if (r.error) throw new Error("Não foi possível carregar a cobrança.");
  return r.data ?? { enabled: false, price_start_cents: null, price_pro_cents: null, price_master_cents: null, token_hint: null, plan_benefits: {} };
});

export const getMasterWhatsapp = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const id = await ownMasterId(context);
  const result = await context.supabase.from("reseller_masters").select("contact_phone").eq("id", id).single();
  if (result.error) throw new Error("Não foi possível carregar seu WhatsApp.");
  return { phone: result.data.contact_phone as string | null };
});

export const saveMasterWhatsapp = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((input) => masterWhatsappInput.parse(input)).handler(async ({ data, context }) => {
  const id = await ownMasterId(context);
  const master = await context.supabase.from("reseller_masters").select("status").eq("id", id).single();
  if (master.error || master.data?.status !== "active") throw new Error("Somente Masters ativos podem alterar o WhatsApp.");
  // Self-service contact only; caller RLS resolves identity before this narrow privileged write.
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const saved = await supabaseAdmin.from("reseller_masters").update({ contact_phone: data.phone }).eq("id", id).eq("user_id", context.userId).eq("status", "active").select("contact_phone").single();
  if (saved.error || !saved.data) throw new Error("Não foi possível salvar seu WhatsApp.");
  return { phone: saved.data.contact_phone as string };
});

export const saveMasterPixSettings = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((i) => masterPixSettingsInput.parse(i)).handler(async ({ data, context }) => {
  const id = await ownMasterId(context);
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const row: Record<string, unknown> = { master_id: id, enabled: data.enabled, price_start_cents: data.priceStart, price_pro_cents: data.pricePro, price_master_cents: data.priceMaster, updated_at: new Date().toISOString() };
  if (data.benefits) row["plan_benefits"] = data.benefits;
  if (data.token) {
    // Fixed Mercado Pago host: confirms the token is valid before storing it encrypted.
    const res = await fetch("https://api.mercadopago.com/users/me", { redirect: "manual", signal: AbortSignal.timeout(15000), headers: { Authorization: `Bearer ${data.token}` } });
    await res.body?.cancel();
    if (!res.ok) throw new Error("O Mercado Pago recusou este Access Token. Confira e tente novamente.");
    const { sealSession } = await import("./panel-session.server");
    row["token_ciphertext"] = sealSession(data.token, id, BINDING);
    row["token_hint"] = `…${data.token.slice(-4)}`;
  } else if (data.enabled) {
    const cur = await supabaseAdmin.from("reseller_master_pix_settings").select("token_ciphertext").eq("master_id", id).maybeSingle();
    if (!cur.data?.token_ciphertext) throw new Error("Cadastre o Access Token do Mercado Pago para ativar o Pix.");
  }
  const saved = await supabaseAdmin.from("reseller_master_pix_settings").upsert(row as never, { onConflict: "master_id" });
  if (saved.error) throw new Error("Não foi possível salvar. Confira os valores.");
  return { ok: true };
});

export const getClientPixOptions = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const { readRenewalsEnabled } = await import("./renewals.server");
  const renewalsEnabled = await readRenewalsEnabled(context.supabase);
  const r = await context.supabase.rpc("reseller_client_pix_options");
  if (r.error) throw new Error("Não foi possível carregar as opções de pagamento.");
  const options = r.data as ClientPixOptions;
  if (!options) return null;
  const benefits = await context.supabase.rpc("reseller_client_plan_benefits");
  if (benefits.error) throw new Error("Não foi possível carregar os benefícios dos planos.");
  return { ...options, renewals_enabled: renewalsEnabled, benefits: readPlanBenefits(benefits.data) };
});

async function masterToken(masterId: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const r = await supabaseAdmin.from("reseller_master_pix_settings").select("token_ciphertext").eq("master_id", masterId).maybeSingle();
  if (!r.data?.token_ciphertext) throw new Error("Pix indisponível. Fale com seu Master.");
  const { openSession } = await import("./panel-session.server");
  return openSession(r.data.token_ciphertext, masterId, BINDING);
}

type ClientOrder = {
  id: string;
  master_id: string;
  request_id: string | null;
  amount_cents: number;
  external_id: string | null;
  pix_expires_at: string;
};

async function record(order: ClientOrder, raw: unknown) {
  const p = mpPaymentSchema.parse(raw);
  if (!paymentMatches(p, order)) throw new Error("Pagamento não corresponde ao pedido.");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const r = await supabaseAdmin.rpc("reseller_client_record_payment", {
    _order_id: order.id, _payment_id: p.id, _amount_cents: Math.round(p.transaction_amount * 100),
    _approved: p.status === "approved", _cancelled: ["cancelled", "rejected"].includes(p.status),
    _pix_code: p.point_of_interaction?.transaction_data?.qr_code ?? "", _expires_at: p.date_of_expiration ?? order.pix_expires_at,
  });
  if (r.error) throw new Error("Não foi possível confirmar o pagamento. Consulte novamente.");
  if (order.status === "pending" && (r.data === "paid" || r.data === "paid_unfulfilled")) {
    const n = await import("./owner-notify.server");
    const c = await supabaseAdmin.from("profiles").select("email").eq("id", order.client_id).maybeSingle();
    await n.notifyOwnerCredits(r.data === "paid" ? "Cliente pagou plano (Pix)" : "Cliente pagou, plano não liberado", [`Cliente: ${c.data?.email ?? "-"}`, `Plano: ${order.plan}`, `Valor: ${n.creditBrl(order.amount_cents)}`, await n.masterLabel(order.master_id)], r.data === "paid" ? "moneybag" : "warning");
  }
}

async function clientCheckout(ctx: Ctx, id: string, create: boolean): Promise<PixCheckout> {
  const load = async () => {
    const r = await ctx.supabase.from("reseller_client_pix_orders").select("*").eq("id", id).eq("client_id", ctx.userId).single();
    if (r.error || !r.data) throw new Error("Pedido Pix não encontrado.");
    return r.data;
  };
  let order = await load();
  const { mpRequest } = await import("./mercado-pago.server");
  if (order.status === "pending" && order.external_id) {
    await record(order, await mpRequest(`/${order.external_id}`, undefined, undefined, await masterToken(order.master_id)));
    order = await load();
  } else if (create && order.status === "pending" && !order.external_id) {
    const { assertRenewalsEnabled } = await import("./renewals.server");
    await assertRenewalsEnabled();
    if (Date.parse(order.pix_expires_at) <= Date.now()) throw new Error("Este pedido expirou. Gere um novo Pix.");
    const prof = await ctx.supabase.from("profiles").select("email").eq("id", ctx.userId).single();
    if (!prof.data?.email) throw new Error("Não foi possível identificar o comprador.");
    const payment = await mpRequest("", {
      transaction_amount: order.amount_cents / 100, description: `Plano UpLIST ${order.plan} · 30 dias`,
      payment_method_id: "pix", payer: { email: prof.data.email }, external_reference: order.id,
      metadata: { master_id: order.master_id, request_id: order.request_id },
      date_of_expiration: new Date(order.pix_expires_at).toISOString().replace("Z", "+00:00"),
    }, order.id, await masterToken(order.master_id));
    await record(order, payment);
    order = await load();
  }
  const status = order.status === "paid_unfulfilled" ? "paid" : order.status;
  const { readRenewalsEnabled } = await import("./renewals.server");
  const enabled = await readRenewalsEnabled(ctx.supabase);
  return { orderId: order.id, credits: 0, amountCents: order.amount_cents, status, code: enabled ? order.pix_code : null, expiresAt: order.pix_expires_at,
    fulfilled: order.status === "paid", fulfillmentMessage: order.status === "paid_unfulfilled" ? "Pagamento registrado. Seu plano não foi renovado; fale com seu Master." : "Plano liberado após confirmação do pagamento." };
}

export const createClientPix = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((i) => clientPixInput.parse(i)).handler(async ({ data, context }) => {
  const { assertRenewalsEnabled } = await import("./renewals.server");
  await assertRenewalsEnabled();
  const r = await context.supabase.rpc("reseller_client_request_pix", { _plan: data.plan, _request_id: data.requestId });
  if (r.error || !r.data) throw new Error(r.error?.message ?? "Não foi possível gerar o Pix.");
  return clientCheckout(context, r.data, true);
});
export const checkClientPix = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((i) => pixOrderInput.parse(i)).handler(({ data, context }) => clientCheckout(context, data.orderId, false));
