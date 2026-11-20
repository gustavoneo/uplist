import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertMaster } from "./admin";
import { ACTIVATION_STORE_KEY, activationCatalog, activationPreferences } from "./activation-store";
import { gerenciaRequest } from "./gerencia-clientes.server";
import { supplierActivationInput, supplierActivationPayload, supplierActivationConfirmed, supplierAppsSchema, supplierPixSchema, supplierStatusSchema } from "./gerencia-clientes";
import { requirePaidSale } from "./activation-sale";
import { activationDeviceAppId } from "./activation-customer-devices";

export const readGerenciaConnection = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const role = await context.supabase.from("user_roles").select("role").eq("user_id", context.userId).maybeSingle();
  assertMaster(role.data, role.error);
  const token = process.env['GERENCIA_CLIENTES_TOKEN'];
  if (!token) return { connected: false, apps: [] as { slug: string; price: number }[], paused: false };
  const apps = supplierAppsSchema.parse(await gerenciaRequest(token, "apps"));
  return { connected: true, apps: apps.data, paused: apps.paused === true };
});

export const readGerenciaOrders = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const role = await context.supabase.from("user_roles").select("role").eq("user_id", context.userId).maybeSingle();
  assertMaster(role.data, role.error);
  const result = await context.supabase.from("activation_supplier_orders").select("*").eq("user_id", context.userId).is("hidden_at", null).order("created_at", { ascending: false }).limit(100);
  if (result.error) throw new Error("Não foi possível carregar os pedidos.");
  return result.data;
});

export const createGerenciaActivation = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((input) => supplierActivationInput.parse(input)).handler(async ({ context, data }) => {
  const role = await context.supabase.from("user_roles").select("role").eq("user_id", context.userId).maybeSingle();
  assertMaster(role.data, role.error);
  const token = process.env['GERENCIA_CLIENTES_TOKEN'];
  if (!token) throw new Error("Token do Gerencia Clientes não configurado.");
  const sale = await context.supabase.from("activation_sale_orders").select("*").eq("owner_id", context.userId).eq("app_slug", data.appSlug).eq("mac", data.fields.mac).maybeSingle();
  if (sale.error || !sale.data) throw new Error("Gere e confirme primeiro o Pix da venda.");
  requirePaidSale(sale.data);
  if (data.appSlug.includes("vitalicio")) throw new Error("Integração liberada somente para licenças anuais por MAC.");
  const catalog = await context.supabase.from("user_store").select("value").eq("user_id", context.userId).eq("key", ACTIVATION_STORE_KEY).maybeSingle();
  if (catalog.error) throw new Error("Não foi possível conferir o catálogo.");
  const app = activationCatalog(activationPreferences.parse(catalog.data?.value ?? [])).find((row) => row.slug === data.appSlug && row.enabled);
  if (!app) throw new Error("Aplicativo não selecionado na loja.");
  const apps = supplierAppsSchema.parse(await gerenciaRequest(token, "apps"));
  if (apps.paused || !apps.data.some((row) => row.slug === app.slug)) throw new Error("Aplicativo indisponível no fornecedor.");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const reservation = await supabaseAdmin.from("activation_supplier_orders").insert({ user_id: context.userId, request_id: data.requestId, app_slug: app.slug, app_name: app.name, mac: data.fields.mac, customer_name: sale.data.customer_name, customer_phone: sale.data.customer_phone, sale_price: sale.data.amount_cents / 100 }).select("*").single();
  if (reservation.error) {
    if (reservation.error.code !== "23505") throw new Error("Não foi possível reservar o pedido; nenhuma ativação foi enviada.");
    const existing = await context.supabase.from("activation_supplier_orders").select("*").eq("user_id", context.userId).eq("app_slug", app.slug).eq("mac", data.fields.mac).maybeSingle();
    if (existing.error || !existing.data) throw new Error("Pedido já utilizado. Confira seus pedidos antes de continuar.");
    await supabaseAdmin.from("activation_sale_orders").update({ supplier_order_id: existing.data.id }).eq("id", sale.data.id).eq("owner_id", context.userId);
    return existing.data;
  }
  try {
    const body = await gerenciaRequest(token, "activate", supplierActivationPayload(app.slug, { ...data.fields, name: sale.data.customer_name, phone: sale.data.customer_phone }));
    const pix = supplierPixSchema.parse(body.data);
    const saved = await supabaseAdmin.from("activation_supplier_orders").update({ supplier_id: pix.activationId, amount: pix.amount, pix_code: pix.pixCode ?? null, pix_qr_code: pix.pixQrCode ?? null, payment_expires_at: pix.expiresAt ?? null, activation_status: "PENDING", updated_at: new Date().toISOString() }).eq("id", reservation.data.id).eq("user_id", context.userId).select("*").single();
    if (saved.error) throw new Error("Falha ao guardar a resposta do pedido.");
    await supabaseAdmin.from("activation_sale_orders").update({ supplier_order_id: saved.data.id }).eq("id", sale.data.id).eq("owner_id", context.userId);
    return saved.data;
  } catch {
    await supabaseAdmin.from("activation_supplier_orders").update({ activation_status: "UNCERTAIN", updated_at: new Date().toISOString() }).eq("id", reservation.data.id).eq("user_id", context.userId);
    throw new Error("Não foi possível confirmar a resposta. Não reenvie: confira este MAC no Gerencia Clientes para evitar cobrança duplicada.");
  }
});

export const refreshGerenciaActivation = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((input) => z.object({ id: z.string().uuid() }).strict().parse(input)).handler(async ({ context, data }) => {
  const role = await context.supabase.from("user_roles").select("role").eq("user_id", context.userId).maybeSingle();
  assertMaster(role.data, role.error);
  const own = await context.supabase.from("activation_supplier_orders").select("*").eq("user_id", context.userId).eq("id", data.id).single();
  if (own.error || !own.data?.supplier_id) throw new Error("Pedido sem identificação confirmada; confira no portal do fornecedor.");
  const token = process.env['GERENCIA_CLIENTES_TOKEN'];
  if (!token) throw new Error("Token do Gerencia Clientes não configurado.");
  const body = await gerenciaRequest(token, `status/${encodeURIComponent(own.data.supplier_id)}`);
  const status = supplierStatusSchema.parse(body.data);
  // The status endpoint omits activatedAt; resolve the exact confirmed record,
  // never substitute the local request time or another activation of this MAC.
  let activatedAt = status.activatedAt ?? own.data.activated_at;
  if (supplierActivationConfirmed(status) && !activatedAt) {
    const history = await gerenciaRequest(token, `activations?limit=100&search=${encodeURIComponent(own.data.mac)}`);
    const rows = z.array(z.object({ id: z.string(), appSlug: z.string(), mac: z.string(), paymentStatus: z.string(), activationStatus: z.string(), activatedAt: z.string().datetime({ offset: true }).nullish() })).parse(history.data);
    const exact = rows.find((row) => row.id === own.data.supplier_id && row.appSlug === own.data.app_slug && row.mac.toUpperCase() === own.data.mac && supplierActivationConfirmed(row));
    activatedAt = exact?.activatedAt ?? null;
  }
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const saved = await supabaseAdmin.from("activation_supplier_orders").update({ payment_status: status.paymentStatus, activation_status: status.activationStatus, activated_at: activatedAt, activation_expires_at: status.activationExpires ?? own.data.activation_expires_at, updated_at: new Date().toISOString() }).eq("id", own.data.id).eq("user_id", context.userId).select("*").single();
  if (saved.error) throw new Error("Não foi possível atualizar o pedido.");
  if (supplierActivationConfirmed(status)) {
    const registered = await context.supabase.rpc("register_confirmed_activation_customer", { _order_id: own.data.id, _app_id: activationDeviceAppId(own.data.app_slug) });
    if (registered.error) throw new Error("Ativação confirmada, mas o cadastro no UpLIST não foi salvo. Consulte novamente para tentar salvar o cadastro, sem reenviar a ativação.");
  }
  return saved.data;
});