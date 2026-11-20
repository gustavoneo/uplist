import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { countPendingSupplierSales } from "./pending-sales";

export const readPendingSupplierSales = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const role = await context.supabase.from("user_roles").select("role").eq("user_id", context.userId).maybeSingle();
  if (role.error || !role.data) return { count: 0 };
  const sales = await context.supabase.from("activation_sale_orders").select("status,supplier_order_id").eq("owner_id", context.userId).eq("status", "paid").is("hidden_at", null).limit(200);
  if (sales.error) return { count: 0 };
  const ids = sales.data.map((s) => s.supplier_order_id).filter((x): x is string => !!x);
  let suppliers: { id: string; payment_status: string; activation_status: string }[] = [];
  if (ids.length) {
    const r = await context.supabase.from("activation_supplier_orders").select("id,payment_status,activation_status").in("id", ids);
    if (!r.error) suppliers = r.data;
  }
  return { count: countPendingSupplierSales(sales.data, suppliers) };
});
