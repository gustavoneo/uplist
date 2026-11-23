import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { metadataName } from "./profile-name";

export type SignupNotice = { id: string; name: string; email: string | null; phone: string | null; created_at: string };

const SINCE_DAYS = 30;
const LIMIT = 30;

/** Recent signups: Owner sees every new account; a commercial Master sees only clients referred to it. */
export const getSignupNotifications = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(async ({ context }): Promise<SignupNotice[]> => {
  const since = new Date(Date.now() - SINCE_DAYS * 86400000).toISOString();
  const role = await context.supabase.from("user_roles").select("role").eq("user_id", context.userId).maybeSingle();
  const owner = role.data?.role === "OWNER";
  let rows: { id: string; created_at: string; name?: string | null; phone?: string | null }[] = [];
  if (owner) {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const r = await supabaseAdmin.from("profiles").select("id,created_at,phone").neq("id", context.userId).gte("created_at", since).order("created_at", { ascending: false }).limit(LIMIT);
    if (r.error) throw new Error("Não foi possível carregar os cadastros.");
    rows = r.data ?? [];
  } else {
    const mid = await context.supabase.rpc("reseller_own_master_id");
    if (mid.error || !mid.data) return [];
    const r = await context.supabase.from("reseller_referrals").select("client_id,created_at").eq("master_id", mid.data as string).gte("created_at", since).order("created_at", { ascending: false }).limit(LIMIT);
    if (r.error) throw new Error("Não foi possível carregar os cadastros.");
    const ids = (r.data ?? []).map((x) => x.client_id);
    if (!ids.length) return [];
    const acc = await context.supabase.from("reseller_accounts").select("reseller_id,display_name,contact_phone").in("reseller_id", ids);
    const byId = new Map((acc.data ?? []).map((a) => [a.reseller_id, a]));
    rows = (r.data ?? []).map((x) => ({ id: x.client_id, created_at: x.created_at, name: byId.get(x.client_id)?.display_name ?? null, phone: byId.get(x.client_id)?.contact_phone ?? null }));
  }
  if (!rows.length) return [];
  // Only IDs the caller can already see are resolved to name/email.
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const users = await Promise.all(rows.map((r) => supabaseAdmin.auth.admin.getUserById(r.id).then((u) => u.data.user).catch(() => null)));
  return rows.map((r, i) => {
    const u = users[i];
    return { id: r.id, created_at: r.created_at, email: u?.email ?? null, phone: r.phone ?? null, name: r.name || metadataName(u?.user_metadata as Record<string, unknown> | undefined) || u?.email || "Novo cliente" };
  });
});
