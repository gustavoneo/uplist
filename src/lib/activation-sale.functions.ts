import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertMaster } from "./admin";
import { ACTIVATION_STORE_KEY, activationCatalog, activationPreferences } from "./activation-store";
import {
  ACTIVATION_PAYMENT_PROVIDER_KEY,
  getActivationSaleProviderOrder,
  isFastDePixSaleOrder,
  parseFastDePixSaleTxId,
  parseStorePaymentProviderPreference,
  type ActivationSaleProvider,
} from "./activation-sale";
import { supplierActivationInput } from "./gerencia-clientes";
import { MP_NOTIFICATION_URL } from "./mercado-pago";
import { mpRequest } from "./mercado-pago.server";
import { notifyPendingSale, recordSalePayment } from "./activation-sale.server";
import { refreshGerenciaActivation } from "./gerencia-clientes.functions";
import { submitGerenciaActivation } from "./activation-supplier.server";
import { assertAnyFeature } from "./feature-access";

/** Owner acts on their own data; released customers buy through the sole Owner's catalog, supplier and Pix. */
async function saleContext(context: { userId: string; supabase: SupabaseClient }) {
  const role = await context.supabase.from("user_roles").select("role").eq("user_id", context.userId).maybeSingle();
  if (role.data?.role === "owner") return { owner: true, ctx: context };
  await assertAnyFeature(context.supabase, ["loja-apps"]);
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const found = await supabaseAdmin.from("user_roles").select("user_id").eq("role", "owner").maybeSingle();
  if (found.error || !found.data) throw new Error("Loja indisponível no momento.");
  return { owner: false, ctx: { userId: found.data.user_id, supabase: supabaseAdmin } };
}

async function readPreferredStoreProvider(ctx: { userId: string; supabase: SupabaseClient }) {
  try {
    const row = await ctx.supabase
      .from("user_store")
      .select("value")
      .eq("user_id", ctx.userId)
      .eq("key", ACTIVATION_PAYMENT_PROVIDER_KEY)
      .maybeSingle();
    return parseStorePaymentProviderPreference(row.data?.value);
  } catch {
    return "auto" as const;
  }
}

async function refreshPendingSalePayment(order: {
  id: string;
  user_id: string;
  request_id: string;
  owner_id: string;
  amount_cents: number;
  status: string;
  external_id: string | null;
}) {
  if (isFastDePixSaleOrder(order)) {
    const txId = parseFastDePixSaleTxId(order.external_id);
    if (!txId) return;
    const [{ getFastDePixTransaction, isFastDePixPaidStatus }, { recordFastDePixSalePayment }] = await Promise.all([
      import("./fastdepix.server"),
      import("./activation-sale.server"),
    ]);
    const live = await getFastDePixTransaction(txId);
    if (String(live.id) !== String(txId)) {
      const { notifyPaymentErrorNtfy } = await import("./ntfy.server");
      await notifyPaymentErrorNtfy({
        reason: "Transação FastDePix divergente na loja de apps",
        orderId: order.id,
        providerTxId: txId,
        userId: order.user_id,
        details: `Esperado ${txId}, recebido ${live.id}`,
      });
      throw new Error("Transação divergente na confirmação do pagamento.");
    }
    if (isFastDePixPaidStatus(live.status) && live.amountCents !== order.amount_cents) {
      const { notifyPaymentErrorNtfy } = await import("./ntfy.server");
      await notifyPaymentErrorNtfy({
        reason: "Valor FastDePix divergente na loja de apps",
        orderId: order.id,
        providerTxId: txId,
        userId: order.user_id,
        details: `Esperado ${order.amount_cents} centavos, recebido ${live.amountCents} centavos`,
      });
      throw new Error("Valor divergente na confirmação do pagamento.");
    }
    await recordFastDePixSalePayment(order, live);
    return;
  }
  await recordSalePayment(await mpRequest(`/${order.external_id}`));
}

export const readActivationSales = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const role = await context.supabase.from("user_roles").select("role").eq("user_id", context.userId).maybeSingle();
  assertMaster(role.data, role.error);
  const result = await context.supabase.from("activation_sale_orders").select("*").eq("owner_id", context.userId).is("hidden_at", null).order("created_at", { ascending: false }).limit(100);
  if (result.error) throw new Error("Não foi possível carregar as vendas.");
  // Safety net: opening the history delivers any paid-sale alert that could not be sent earlier.
  // Bounded so a slow alert service never delays the list; anything cut short stays owed for the next read.
  const owed = result.data.filter((row) => row.status === "paid" && !row.owner_notified_at).slice(0, 5);
  if (owed.length) await Promise.race([Promise.allSettled(owed.map((sale) => notifyPendingSale(sale.id))), new Promise((resolve) => setTimeout(resolve, 3000))]);
  return result.data;
});

export const createActivationSalePix = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((input) => supplierActivationInput.parse(input)).handler(async ({ context, data }) => {
  const { owner, ctx } = await saleContext(context);
  const buyer = context.userId;
  const preferred = await readPreferredStoreProvider(ctx);
  const providers = getActivationSaleProviderOrder({
    mercadopago: process.env["MERCADO_PAGO_ACCESS_TOKEN"],
    fastdepix: process.env["FASTDEPIX_API_KEY"],
    preferred,
  });
  if (!providers.length) {
    throw new Error("Nenhum gateway Pix (FastDePix ou Mercado Pago) está configurado.");
  }
  if (data.appSlug.includes("vitalicio")) throw new Error("Cobranças disponíveis somente para licenças anuais.");
  const catalog = await ctx.supabase.from("user_store").select("value").eq("user_id", ctx.userId).eq("key", ACTIVATION_STORE_KEY).maybeSingle();
  if (catalog.error) throw new Error("Não foi possível conferir o preço de venda.");
  const app = activationCatalog(activationPreferences.parse(catalog.data?.value ?? [])).find((a) => a.slug === data.appSlug && a.enabled);
  if (!app || app.salePrice <= 0) throw new Error("Aplicativo sem preço de venda disponível.");
  const profile = await context.supabase.from("profiles").select("email").eq("id", context.userId).single();
  if (profile.error || !profile.data?.email) throw new Error("Não foi possível identificar a conta para cobrança.");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const inserted = await supabaseAdmin.from("activation_sale_orders").insert({ user_id: buyer, owner_id: ctx.userId, request_id: data.requestId, app_slug: app.slug, app_name: app.name, mac: data.fields.mac, device_key: data.fields.deviceKey, customer_name: data.fields.name, customer_phone: data.fields.phone, amount_cents: Math.round(app.salePrice * 100) }).select("*").single();
  let order = inserted.data;
  if (inserted.error) {
    if (inserted.error.code !== "23505") throw new Error("Nenhuma cobrança foi enviada; não foi possível salvar a venda.");
    const sameRequest = await ctx.supabase.from("activation_sale_orders").select("*").eq("owner_id", ctx.userId).eq("user_id", buyer).eq("request_id", data.requestId).maybeSingle();
    const existing = sameRequest.data ? sameRequest : await ctx.supabase.from("activation_sale_orders").select("*").eq("owner_id", ctx.userId).eq("app_slug", app.slug).eq("mac", data.fields.mac).or("status.neq.cancelled,supplier_order_id.not.is.null").maybeSingle();
    if (existing.error || !existing.data) throw new Error("Confira a venda existente antes de continuar.");
    if (!owner && existing.data.user_id !== buyer) throw new Error("Este MAC já possui uma ativação em andamento. Fale com o suporte.");
    order = existing.data;
  }
  if (!order) throw new Error("Venda não encontrada.");
  if (order.status === "cancelled") return order;
  if (!order.supplier_order_id) await submitGerenciaActivation(ctx, data, order.id);
  if (order.external_id || order.status !== "pending") return order;
  if (Date.parse(order.expires_at) <= Date.now()) throw new Error("O Pix desta venda expirou; confira a venda antes de gerar outra cobrança.");

  let chargeCreated: { provider: ActivationSaleProvider; error?: unknown } | null = null;
  let lastCreateError: unknown = null;

  for (let i = 0; i < providers.length; i += 1) {
    const provider = providers[i]!;
    if (provider === "fastdepix") {
      let tx;
      try {
        const { createFastDePixCharge, resolveWebhookNotificationUrl } = await import("./fastdepix.server");
        tx = await createFastDePixCharge({
          amountCents: order.amount_cents,
          payerName: data.fields.name || profile.data.email.split("@")[0] || null,
          payerPhone: data.fields.phone || null,
          notificationUrl: resolveWebhookNotificationUrl(order.id),
        });
      } catch (err) {
        lastCreateError = err;
        console.warn("Activation store primary/fallback Pix creation failed", {
          provider,
          hasFallback: i < providers.length - 1,
          orderId: order.id,
          reason: err instanceof Error ? err.message : "unknown",
        });
        continue;
      }
      // Once the provider accepted the charge, never fall back to another gateway (avoids duplicate charges).
      const { recordFastDePixSalePayment } = await import("./activation-sale.server");
      await recordFastDePixSalePayment(order, tx);
      chargeCreated = { provider };
      break;
    } else {
      let payment;
      try {
        // The existing payment schema calls the recipient identity master_id; for app sales it is the sole Owner.
        payment = await mpRequest(
          "",
          {
            transaction_amount: order.amount_cents / 100,
            description: `${order.app_name} — licença anual UpLIST`,
            payment_method_id: "pix",
            payer: { email: profile.data.email },
            external_reference: order.id,
            metadata: { master_id: order.owner_id, request_id: order.request_id },
            date_of_expiration: new Date(order.expires_at).toISOString().replace("Z", "+00:00"),
            notification_url: MP_NOTIFICATION_URL,
          },
          order.id,
        );
      } catch (err) {
        lastCreateError = err;
        console.warn("Activation store primary/fallback Pix creation failed", {
          provider,
          hasFallback: i < providers.length - 1,
          orderId: order.id,
          reason: err instanceof Error ? err.message : "unknown",
        });
        continue;
      }
      // Once Mercado Pago accepted the charge, never fall back to another gateway (avoids duplicate charges).
      await recordSalePayment(payment);
      chargeCreated = { provider };
      break;
    }
  }

  if (!chargeCreated) {
    if (lastCreateError instanceof Error) throw lastCreateError;
    throw new Error("Não foi possível gerar o Pix da venda em nenhum gateway disponível.");
  }

  const saved = await ctx.supabase.from("activation_sale_orders").select("*").eq("id", order.id).eq("user_id", owner ? ctx.userId : buyer).single();
  if (saved.error || !saved.data) throw new Error("Pix enviado; consulte a venda antes de continuar.");
  return saved.data;
});

export const checkActivationSalePix = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((input) => z.object({ id: z.string().uuid() }).strict().parse(input)).handler(async ({ context, data }) => {
  const { owner, ctx } = await saleContext(context);
  if (!owner) {
    const mine = await ctx.supabase.from("activation_sale_orders").select("*").eq("id", data.id).eq("user_id", context.userId).single();
    if (mine.error || !mine.data) throw new Error("Venda não encontrada.");
    const settling = mine.data.status !== "paid" && !!mine.data.external_id;
    if (settling) await refreshPendingSalePayment(mine.data);
    const fresh = await ctx.supabase.from("activation_sale_orders").select("*").eq("id", data.id).eq("user_id", context.userId).single();
    if (fresh.error || !fresh.data) throw new Error("Não foi possível atualizar a venda.");
    if (!settling && fresh.data.status === "paid" && !fresh.data.owner_notified_at) await notifyPendingSale(fresh.data.id);
    let activated = false;
    if (fresh.data.status === "paid" && fresh.data.supplier_order_id) {
      const sup = await ctx.supabase.from("activation_supplier_orders").select("payment_status,activation_status").eq("id", fresh.data.supplier_order_id).maybeSingle();
      activated = sup.data?.payment_status === "PAID" && sup.data?.activation_status === "ACTIVATED";
    }
    return { ...fresh.data, activated, supplierPaymentStatus: null, activationCheckFailed: false };
  }
  const own = await context.supabase.from("activation_sale_orders").select("*").eq("id", data.id).eq("owner_id", context.userId).single();
  if (own.error || !own.data) throw new Error("Venda não encontrada.");
  const settling = own.data.status !== "paid" && !!own.data.external_id;
  if (settling) await refreshPendingSalePayment(own.data);
  const saved = await context.supabase.from("activation_sale_orders").select("*").eq("id", data.id).eq("owner_id", context.userId).single();
  if (saved.error || !saved.data) throw new Error("Não foi possível atualizar a venda.");
  if (!settling && saved.data.status === "paid" && !saved.data.owner_notified_at) await notifyPendingSale(saved.data.id);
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