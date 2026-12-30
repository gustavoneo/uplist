import type { SupabaseClient } from "@supabase/supabase-js";
import { RENEWALS_DISABLED } from "./license";
type RenewalRpc = {
  rpc(name: "central_set_renewals", args: { _enabled: boolean; _observed_at: string }): PromiseLike<{ error: { message: string } | null }>;
  rpc(name: "central_assert_renewals"): PromiseLike<{ error: { message: string } | null }>;
};

/** Only the existing successful Central verification updates this shared cache. */
export async function readRenewalsEnabled(client: SupabaseClient): Promise<boolean> {
  const result = await client.from("central_renewal_state").select("renewals_enabled").eq("id", true).single();
  if (result.error || !result.data) throw new Error("Não foi possível verificar a disponibilidade das renovações.");
  return result.data.renewals_enabled !== false;
}

export async function rememberRenewals(enabled: boolean, observedAt: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const result = await (supabaseAdmin as unknown as RenewalRpc).rpc("central_set_renewals", { _enabled: enabled, _observed_at: observedAt });
  if (result.error) throw new Error("Não foi possível salvar a disponibilidade das renovações.");
}

export async function assertRenewalsEnabled() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const result = await (supabaseAdmin as unknown as RenewalRpc).rpc("central_assert_renewals");
  if (result.error) throw new Error(result.error.message.includes(RENEWALS_DISABLED) ? RENEWALS_DISABLED : "Não foi possível verificar a disponibilidade das renovações.");
}