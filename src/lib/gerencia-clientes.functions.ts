import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertMaster } from "./admin";
import { gerenciaRequest } from "./gerencia-clientes.server";
import { readGerenciaToken, requireGerenciaToken } from "./gerencia-token.server";
import { submitGerenciaActivation } from "./activation-supplier.server";
import { supplierActivationInput, supplierActivationConfirmed, supplierAppsSchema, supplierStatusSchema } from "./gerencia-clientes";
import { activationDeviceAppId } from "./activation-customer-devices";
import { notifyOwnerAppActivated } from "./owner-notify.server";

export const readGerenciaConnection = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const role = await context.supabase.from("user_roles").select("role").eq("user_id", context.userId).maybeSingle();
  assertMaster(role.data, role.error);
  const { token } = await readGerenciaToken();
  if (!token) return { connected: false, apps: [] as { slug: string; price: number }[], paused: false, error: null as string | null };
  try {
    const apps = supplierAppsSchema.parse(await gerenciaRequest(token, "apps"));
    return { connected: true, apps: apps.data, paused: apps.paused === true, error: null as string | null };
  } catch (e) {
    return { connected: false, apps: [] as { slug: string; price: number }[], paused: false, error: e instanceof Error ? e.message : "Fornecedor não respondeu." };
  }
});

export const readGerenciaOrders = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const role = await context.supabase.from("user_roles").select("role").eq("user_id", context.userId).maybeSingle();
  assertMaster(role.data, role.error);
  const result = await context.supabase.from("activation_supplier_orders").select("*").eq("user_id", context.userId).is("hidden_at", null).order("created_at", { ascending: false }).limit(100);
  if (result.error) throw new Error("Não foi possível carregar os pedidos.");
  return result.data;
});

export const createGerenciaActivation = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((input) => supplierActivationInput.parse(input)).handler(({ context, data }) => submitGerenciaActivation(context, data));

export const refreshGerenciaActivation = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((input) => z.object({ id: z.string().uuid() }).strict().parse(input)).handler(async ({ context, data }) => {
  const role = await context.supabase.from("user_roles").select("role").eq("user_id", context.userId).maybeSingle();
  assertMaster(role.data, role.error);
  const own = await context.supabase.from("activation_supplier_orders").select("*").eq("user_id", context.userId).eq("id", data.id).single();
  if (own.error || !own.data?.supplier_id) throw new Error("Pedido sem identificação confirmada; confira no portal do fornecedor.");
  const token = await requireGerenciaToken();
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
  const wasConfirmed = own.data.payment_status === "PAID" && own.data.activation_status === "ACTIVATED";
  if (supplierActivationConfirmed(status)) {
    const registered = await context.supabase.rpc("register_confirmed_activation_customer", { _order_id: own.data.id, _app_id: activationDeviceAppId(own.data.app_slug) });
    if (registered.error) throw new Error("Ativação confirmada, mas o cadastro no UpLIST não foi salvo. Consulte novamente para tentar salvar o cadastro, sem reenviar a ativação.");
    if (!wasConfirmed) {
      await notifyOwnerAppActivated(saved.data).catch(() => undefined);
    }
  }
  return saved.data;
});