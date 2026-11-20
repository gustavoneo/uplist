import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertAnyFeature } from "./feature-access";
import { ACTIVATION_HISTORY_KEY, activationHistorySchema, type ActivationHistoryEntry } from "./activation-history";

export const readOwnActivationHistory = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAnyFeature(context.supabase, ["loja-apps"]);
    const legacy = await context.supabase.from("user_store").select("value")
      .eq("user_id", context.userId).eq("key", ACTIVATION_HISTORY_KEY).maybeSingle();
    if (legacy.error) throw new Error("Não foi possível carregar seu histórico de ativações.");
    const orders = await context.supabase.from("activation_supplier_orders")
      .select("id, app_name, mac, customer_name, customer_phone, sale_price, activated_at, activation_expires_at")
      .eq("user_id", context.userId).eq("payment_status", "PAID").eq("activation_status", "ACTIVATED")
      .not("activated_at", "is", null).order("activated_at", { ascending: false });
    if (orders.error) throw new Error("Não foi possível carregar as ativações confirmadas.");
    const sales = await context.supabase.from("activation_sale_orders")
      .select("id, supplier_order_id, status, app_name, mac, amount_cents, customer_name, customer_phone, created_at")
      .eq("user_id", context.userId).in("status", ["paid", "pending"]).order("created_at", { ascending: false });
    if (sales.error) throw new Error("Não foi possível carregar suas compras.");
    const linkedIds = [...new Set((sales.data ?? []).filter((s) => s.status === "paid").flatMap((s) => s.supplier_order_id ? [s.supplier_order_id] : []))];
    const confirmed = new Map<string, { activated_at: string; activation_expires_at: string | null }>();
    if (linkedIds.length) {
      // Buyer ownership was checked through RLS above. Project only confirmation timestamps,
      // never supplier prices, Pix codes or customer details from other accounts.
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const linked = await supabaseAdmin.from("activation_supplier_orders")
        .select("id, activated_at, activation_expires_at").in("id", linkedIds)
        .eq("payment_status", "PAID").eq("activation_status", "ACTIVATED").not("activated_at", "is", null);
      if (linked.error) throw new Error("Não foi possível confirmar o status das ativações.");
      for (const order of linked.data ?? []) if (order.activated_at) confirmed.set(order.id, { activated_at: order.activated_at, activation_expires_at: order.activation_expires_at });
    }
    const saleSupplierIds = new Set((sales.data ?? []).flatMap((s) => s.supplier_order_id ? [s.supplier_order_id] : []));
    const entries: ActivationHistoryEntry[] = (sales.data ?? []).map((sale) => {
      const activation = sale.supplier_order_id ? confirmed.get(sale.supplier_order_id) : undefined;
      return { id: `sale-${sale.id}`, appName: sale.app_name, mac: sale.mac, customerName: sale.customer_name,
        customerPhone: sale.customer_phone, salePrice: sale.amount_cents / 100,
        activatedAt: activation?.activated_at ?? new Date(sale.created_at).toISOString(),
        status: activation ? "activated" : sale.status === "paid" ? "awaiting_activation" : "awaiting_payment",
        ...(activation?.activation_expires_at ? { expiresAt: activation.activation_expires_at } : {}) };
    });
    for (const order of orders.data ?? []) if (order.activated_at && !saleSupplierIds.has(order.id)) entries.push({
      id: order.id, appName: order.app_name, mac: order.mac, customerName: order.customer_name,
      customerPhone: order.customer_phone, salePrice: Number(order.sale_price), activatedAt: order.activated_at,
      ...(order.activation_expires_at ? { expiresAt: order.activation_expires_at } : {}) });
    const hidden = await context.supabase.from("activation_history_dismissals").select("entry_id").eq("user_id", context.userId);
    if (hidden.error) throw new Error("Não foi possível carregar seu histórico de ativações.");
    const hiddenIds = new Set((hidden.data ?? []).map((row) => row.entry_id));
    const unique = new Map([...entries, ...activationHistorySchema.parse(legacy.data?.value ?? [])].map((entry) => [entry.id, entry]));
    return activationHistorySchema.parse([...unique.values()].filter((entry) => !hiddenIds.has(entry.id)));
  });

export const removeOwnActivationHistory = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ ids: z.array(z.string().min(1).max(200)).min(1).max(10000) }))
  .handler(async ({ context, data }) => {
    await assertAnyFeature(context.supabase, ["loja-apps"]);
    // Independent per-account tombstones preserve orders and pending Owner obligations.
    const result = await context.supabase.from("activation_history_dismissals")
      .upsert([...new Set(data.ids)].map((entry_id) => ({ user_id: context.userId, entry_id })),
        { onConflict: "user_id,entry_id", ignoreDuplicates: true });
    if (result.error) throw new Error("Não foi possível apagar o histórico. Tente novamente.");
    return { removed: data.ids.length };
  });
