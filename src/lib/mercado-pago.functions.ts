import { createServerFn } from "@tanstack/react-start";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requestCreditsInput } from "./reseller";
import { MP_NOTIFICATION_URL, pixOrderInput, type PixCheckout } from "./mercado-pago";
import { mpRequest, recordMpPayment } from "./mercado-pago.server";

type Context = { supabase: SupabaseClient; userId: string };
async function ownOrder(ctx: Context, id: string) {
  const master = await ctx.supabase.from("reseller_masters").select("id,status").eq("user_id", ctx.userId).single();
  if (master.error || !master.data) throw new Error("Acesso exclusivo de Masters.");
  const result = await ctx.supabase.from("reseller_credit_orders").select("*").eq("id", id).eq("master_id", master.data.id).single();
  if (result.error || !result.data || result.data.payment_provider !== "mercado_pago") throw new Error("Pedido Pix não encontrado.");
  return { order: result.data, active: master.data.status === "active" };
}
async function checkout(ctx: Context, id: string, create: boolean): Promise<PixCheckout> {
  const { order: initialOrder, active } = await ownOrder(ctx, id);
  let order = initialOrder;
  if (order.status !== "paid" && order.external_id) {
    await recordMpPayment(await mpRequest(`/${order.external_id}`));
    order = (await ownOrder(ctx, id)).order;
  } else if (create && !order.external_id && order.status === "pending") {
    if (!active) throw new Error("Master suspenso não pode gerar cobranças.");
    if (!order.pix_expires_at || Date.parse(order.pix_expires_at) <= Date.now()) throw new Error("Este pedido expirou. Escolha os créditos novamente.");
    const profile = await ctx.supabase.from("profiles").select("email").eq("id", ctx.userId).single();
    if (profile.error || !profile.data?.email) throw new Error("Não foi possível identificar o comprador.");
    const payment = await mpRequest("", {
      transaction_amount: order.amount_cents / 100, description: `${order.credits_count} créditos UpLIST`,
      payment_method_id: "pix", payer: { email: profile.data.email }, external_reference: order.id,
      metadata: { master_id: order.master_id, request_id: order.request_id },
      date_of_expiration: new Date(order.pix_expires_at).toISOString().replace("Z", "+00:00"), notification_url: MP_NOTIFICATION_URL,
    }, order.id);
    await recordMpPayment(payment);
    order = (await ownOrder(ctx, id)).order;
  }
  return { orderId: order.id, credits: order.credits_count, amountCents: order.amount_cents, status: order.status, code: order.pix_code, expiresAt: order.pix_expires_at };
}
export const createCreditPix = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((input) => requestCreditsInput.parse(input)).handler(async ({ data, context }) => {
  if (!process.env['MERCADO_PAGO_ACCESS_TOKEN']) throw new Error("Pix ainda não configurado.");
  const result = await context.supabase.rpc("reseller_request_pix", { _credits: data.credits, _request_id: data.requestId });
  if (result.error || !result.data) throw new Error(result.error?.message ?? "Não foi possível criar o pedido.");
  return checkout(context, result.data, true);
});
export const resumeCreditPix = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((input) => pixOrderInput.parse(input)).handler(({ data, context }) => checkout(context, data.orderId, true));
export const checkCreditPix = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((input) => pixOrderInput.parse(input)).handler(({ data, context }) => checkout(context, data.orderId, false));