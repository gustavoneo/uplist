import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { assertMaster } from "./admin";
import { ACTIVATION_STORE_KEY, activationCatalog, activationPreferences } from "./activation-store";
import { supplierActivationInput, supplierActivationPayload, supplierAppsSchema, supplierPaymentUrl, supplierPixSchema, supplierStatusSchema } from "./gerencia-clientes";

import { gerenciaRequest } from "./gerencia-clientes.server";
import { requireGerenciaToken } from "./gerencia-token.server";
import { notifyOwnerSupplierPending } from "./owner-notify.server";

export async function submitGerenciaActivation(context: { userId: string; supabase: SupabaseClient<Database> }, data: z.infer<typeof supplierActivationInput>, saleId?: string) {
  const role = await context.supabase.from("user_roles").select("role").eq("user_id", context.userId).maybeSingle();
  assertMaster(role.data, role.error);
  const token = await requireGerenciaToken();
  let lookup = context.supabase.from("activation_sale_orders").select("*").eq("owner_id", context.userId).eq("app_slug", data.appSlug).eq("mac", data.fields.mac);
  lookup = saleId ? lookup.eq("id", saleId) : lookup.neq("status", "cancelled");
  const sale = await lookup.maybeSingle();
  if (sale.error || !sale.data || sale.data.status === "cancelled") throw new Error("Venda indisponível para solicitar ativação.");
  let replacingCancelled = false;
  if (sale.data.supplier_order_id) {
    const linked = await context.supabase.from("activation_supplier_orders").select("*").eq("user_id", context.userId).eq("id", sale.data.supplier_order_id).single();
    if (linked.error || !linked.data?.supplier_id) throw new Error("Confira o pedido existente antes de reenviar.");
    const status = supplierStatusSchema.parse((await gerenciaRequest(token, `status/${encodeURIComponent(linked.data.supplier_id)}`)).data);
    if (status.paymentStatus !== "CANCELLED" || status.activationStatus === "ACTIVATED") return linked.data;
    replacingCancelled = true;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const cancelled = await supabaseAdmin.from("activation_supplier_orders").update({ payment_status: "CANCELLED", activation_status: status.activationStatus }).eq("id", linked.data.id).eq("user_id", context.userId);
    if (cancelled.error) throw new Error("Não foi possível confirmar o cancelamento do pedido anterior.");
  }
  if (data.appSlug.includes("vitalicio")) throw new Error("Integração liberada somente para licenças anuais por MAC.");
  const catalog = await context.supabase.from("user_store").select("value").eq("user_id", context.userId).eq("key", ACTIVATION_STORE_KEY).maybeSingle();
  if (catalog.error) throw new Error("Não foi possível conferir o catálogo.");
  const app = activationCatalog(activationPreferences.parse(catalog.data?.value ?? [])).find((row) => row.slug === data.appSlug && row.enabled);
  if (!app) throw new Error("Aplicativo não selecionado na loja.");
  const apps = supplierAppsSchema.parse(await gerenciaRequest(token, "apps"));
  if (apps.paused || !apps.data.some((row) => row.slug === app.slug)) throw new Error("Aplicativo indisponível no fornecedor.");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const reservation = await supabaseAdmin.from("activation_supplier_orders").insert({ user_id: context.userId, request_id: replacingCancelled ? data.requestId : sale.data.request_id, app_slug: app.slug, app_name: app.name, mac: data.fields.mac, customer_name: sale.data.customer_name, customer_phone: sale.data.customer_phone, sale_price: sale.data.amount_cents / 100 }).select("*").single();
  if (reservation.error) {
    if (reservation.error.code !== "23505") throw new Error("Não foi possível reservar o pedido; nenhuma ativação foi enviada.");
    const existing = await context.supabase.from("activation_supplier_orders").select("*").eq("user_id", context.userId).eq("app_slug", app.slug).eq("mac", data.fields.mac).or("payment_status.neq.CANCELLED,activation_status.eq.ACTIVATED").maybeSingle();
    if (existing.error || !existing.data) throw new Error("Pedido já utilizado. Confira seus pedidos antes de continuar.");
    if (!existing.data.supplier_id) throw new Error("Pedido sem resposta confirmada. Confira este MAC no Gerencia Clientes; não reenvie.");
    const status = supplierStatusSchema.parse((await gerenciaRequest(token, `status/${encodeURIComponent(existing.data.supplier_id)}`)).data);
    if (status.paymentStatus === "CANCELLED" && status.activationStatus !== "ACTIVATED") throw new Error("Pedido anterior cancelado; consulte o histórico antes de gerar um novo pedido.");
    const linked = await supabaseAdmin.from("activation_sale_orders").update({ supplier_order_id: existing.data.id }).eq("id", sale.data.id).eq("owner_id", context.userId);
    if (linked.error) throw new Error("Não foi possível vincular o pedido existente.");
    return existing.data;
  }
  try {
    const body = await gerenciaRequest(token, "activate", supplierActivationPayload(app.slug, { ...data.fields, name: sale.data.customer_name, phone: sale.data.customer_phone }));
    const pix = supplierPixSchema.parse(body.data);
    const paymentUrl = supplierPaymentUrl(body.data);
    // Field names only (never values) so a changed supplier answer can be diagnosed without logging payment data.
    if (!pix.pixCode && !paymentUrl) console.warn("gerencia activate: sem Pix nem link", body.data && typeof body.data === "object" ? Object.keys(body.data) : typeof body.data);
    const saved = await supabaseAdmin.from("activation_supplier_orders").update({ supplier_id: pix.activationId, amount: pix.amount, pix_code: pix.pixCode || null, pix_qr_code: pix.pixQrCode || null, payment_url: paymentUrl, payment_expires_at: pix.expiresAt ?? null, activation_status: "PENDING", updated_at: new Date().toISOString() }).eq("id", reservation.data.id).eq("user_id", context.userId).select("*").single();
    if (saved.error) throw new Error("Falha ao guardar a resposta do pedido.");
    const linked = await supabaseAdmin.from("activation_sale_orders").update({ supplier_order_id: saved.data.id }).eq("id", sale.data.id).eq("owner_id", context.userId);
    if (linked.error) throw new Error("Falha ao vincular o pedido.");
    if (saved.data.payment_status !== "PAID") {
      await notifyOwnerSupplierPending(saved.data, sale.data).catch(() => undefined);
    }
    return saved.data;
  } catch {
    await supabaseAdmin.from("activation_supplier_orders").update({ activation_status: "UNCERTAIN", updated_at: new Date().toISOString() }).eq("id", reservation.data.id).eq("user_id", context.userId);
    throw new Error("Não foi possível confirmar a resposta. Não reenvie: confira este MAC no Gerencia Clientes para evitar cobrança duplicada.");
  }
}
