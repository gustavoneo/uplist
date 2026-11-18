import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertMaster } from "./admin";
import { usageFilterInput, type UsageRow } from "./usage-insights";

export const getUsageInsights = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => usageFilterInput.parse(input))
  .handler(async ({ context, data }) => {
    const role = await context.supabase.from("user_roles").select("role").eq("user_id", context.userId).maybeSingle();
    assertMaster(role.data, role.error);
    const today = new Date().toISOString().slice(0, 10);
    const start = new Date(`${today}T00:00:00Z`);
    start.setUTCDate(start.getUTCDate() - data.days + 1);
    const rows: UsageRow[] = [];
    for (let offset = 0; ; offset += 1000) {
      let query = context.supabase.from("feature_usage_daily").select("user_id,area,day,visits")
        .gte("day", start.toISOString().slice(0, 10)).lte("day", today)
        .order("day").order("user_id").order("area");
      if (data.userId) query = query.eq("user_id", data.userId);
      const result = await query.range(offset, offset + 999);
      if (result.error) throw new Error("Não foi possível carregar o uso das funções.");
      rows.push(...(result.data ?? []));
      if ((result.data?.length ?? 0) < 1000) break;
    }
    return rows;
  });