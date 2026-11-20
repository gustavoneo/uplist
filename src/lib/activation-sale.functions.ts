import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertMaster } from "./admin";
import { ACTIVATION_STORE_KEY, activationCatalog, activationPreferences } from "./activation-store";
import { supplierActivationInput } from "./gerencia-clientes";
import { MP_NOTIFICATION_URL } from "./mercado-pago";
import { mpRequest } from "./mercado-pago.server";
import { recordSalePayment } from "./activation-sale.server";
import { refreshGerenciaActivation } from "./gerencia-clientes.functions";
import { submitGerenciaActivation } from "./activation-supplier.server";

export const readActivationSales = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const role = await context.supabase.from("user_roles").select("role").eq("user_id", context.userId).maybeSingle();
  assertMaster(role.data, role.error);
  const result = await context.supabase.from("activation_sale_orders").select("*").eq("owner_id", context.userId).is("hidden_at", null).order("created_at", { ascending: false }).limit(100);
  if (result.error) throw new Error("Não foi possível carregar as vendas.");
  return result.data;
});

export const createActivationSalePix = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((input) => supplierActivationInput.parse(input)).handler(async ({ context, data }) => {
  const role = await context.supabase.from("user_roles").select("role").eq("user_id", context.userId).maybeSingle();
  assertMaster(role.data, role.error);
  if (!process.env['MERCADO_PAGO_ACCESS_TOKEN']) throw new Error("Seu Mercado Pago ainda não está configurado.");
  if (data.appSlug.includes("vitalicio")) throw new Error("Cobranças disponíveis somente para licenças anuais.");
  const catalog = await context.supabase.from("user_store").select("value").eq("user_id", context.userId).eq("key", ACTIVATION_STORE_KEY).maybeSingle();
  if (catalog.error) throw new Error("Não foi possível conferir o preço de venda.");
  const app = activationCatalog(activationPreferences.parse(catalog.data?.value ?? [])).find((a) => a.slug === data.appSlug && a.enabled);
  if (!app || app.salePrice <= 0) throw new Error("Aplicativo sem preço de venda disponível.");
  const profile = await context.supabase.from("profiles").select("email").eq("id", context.userId).single();
  if (profile.error || !profile.data?.email) throw new Error("Não foi possível identificar a conta para cobrança.");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const inserted = await supabaseAdmin.from("activation_sale_orders").insert({ user_id: context.userId, owner_id: context.userId, request_id: data.requestId, app_slug: app.slug, app_name: app.name, mac: data.fields.mac, device_key: data.fields.deviceKey, customer_name: data.fields.name, customer_phone: data.fields.phone, amount_cents: Math.round(app.salePrice * 100) }).select("*").single();
  let order = inserted.data;
  if (inserted.error) {
    if (inserted.error.code !== "23505") throw new Error("Nenhuma cobrança foi enviada; não foi possível salvar a venda.");
    const sameRequest = await context.supabase.from("activation_sale_orders").select("*").eq("owner_id", context.userId).eq("request_id", data.requestId).maybeSingle();
    const existing = sameRequest.data ? sameRequest : await context.supabase.from("activation_sale_orders").select("*").eq("owner_id", context.userId).eq("app_slug", app.slug).eq("mac", data.fields.mac).or("status.neq.cancelled,supplier_order_id.not.is.null").maybeSingle();
    if (existing.error || !existing.data) throw new Error("Confira a venda existente antes de continuar.");
    order = existing.data;
  }
  if (!order) throw new Error("Venda não encontrada.");
  if (order.status === "cancelled") return order;
  if (!order.supplier_order_id) await submitGerenciaActivation(context, data, order.id);
  if (order.external_id || order.status !== "pending") return order;
  if (Date.parse(order.expires_at) <= Date.now()) throw new Error("O Pix desta venda expirou; confira a venda antes de gerar outra cobrança.");
  // The existing payment schema calls the recipient identity master_id; for app sales it is the sole Owner.
  const payment = await mpRequest("", { transaction_amount: order.amount_cents / 100, description: `${order.app_name} — licença anual UpLIST`, payment_method_id: "pix", payer: { email: profile.data.email }, external_reference: order.id, metadata: { master_id: order.owner_id, request_id: order.request_id }, date_of_expiration: new Date(order.expires_at).toISOString().replace("Z", "+00:00"), notification_url: MP_NOTIFICATION_URL }, order.id);
  await recordSalePayment(payment);
  const saved = await context.supabase.from("activation_sale_orders").select("*").eq("id", order.id).eq("owner_id", context.userId).single();
  if (saved.error || !saved.data) throw new Error("Pix enviado; consulte a venda antes de continuar.");
  return saved.data;
});

export const checkActivationSalePix = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((input) => z.object({ id: z.string().uuid() }).strict().parse(input)).handler(async ({ context, data }) => {
  const role = await context.supabase.from("user_roles").select("role").eq("user_id", context.userId).maybeSingle();
  assertMaster(role.data, role.error);
  const own = await context.supabase.from("activation_sale_orders").select("*").eq("id", data.id).eq("owner_id", context.userId).single();
  if (own.error || !own.data) throw new Error("Venda não encontrada.");
  if (own.data.status !== "paid" && own.data.external_id) await recordSalePayment(await mpRequest(`/${own.data.external_id}`));
  const saved = await context.supabase.from("activation_sale_orders").select("*").eq("id", data.id).eq("owner_id", context.userId).single();
  if (saved.error || !saved.data) throw new Error("Não foi possível atualizar a venda.");
  let activated = false;
  let supplierPaymentStatus: string | null = null;
  let activationCheckFailed = false;
  if (saved.data.status === "paid" && saved.data.supplier_order_id) {
    try {
    const supplier = await refreshGerenciaActivation({ data: { id: saved.data.supplier_order_id } });
    activated = supplier.payment_status === "PAID" && supplier.activation_status === "ACTIVATED";
    supplierPaymentStatus = supplier.payment_status;
    } catch { activationCheckFailed = true; }
  }
  return { ...saved.data, activated, supplierPaymentStatus, activationCheckFailed };
});