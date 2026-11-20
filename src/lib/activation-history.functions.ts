import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertAnyFeature } from "./feature-access";
import { ACTIVATION_HISTORY_KEY, activationHistorySchema } from "./activation-history";

/** Read-only preparation: only supplier-verified activations may be recorded in future. */
export const readOwnActivationHistory = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAnyFeature(context.supabase, ["loja-apps"]);
    const result = await context.supabase.from("user_store").select("value")
      .eq("user_id", context.userId).eq("key", ACTIVATION_HISTORY_KEY).maybeSingle();
    if (result.error) throw new Error("Não foi possível carregar seu histórico de ativações.");
    const orders = await context.supabase.from("activation_supplier_orders").select("*").eq("user_id", context.userId).eq("payment_status", "PAID").eq("activation_status", "ACTIVATED").not("activated_at", "is", null).order("activated_at", { ascending: false });
    if (orders.error) throw new Error("Não foi possível carregar as ativações confirmadas.");
    const verified = (orders.data ?? []).flatMap((order) => order.activated_at ? [{ id: order.id, appName: order.app_name, mac: order.mac, customerName: order.customer_name, customerPhone: order.customer_phone, salePrice: Number(order.sale_price), activatedAt: order.activated_at, ...(order.activation_expires_at ? { expiresAt: order.activation_expires_at } : {}) }] : []);
    return activationHistorySchema.parse([...verified, ...activationHistorySchema.parse(result.data?.value ?? [])]);
  });