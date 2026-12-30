import type { SupabaseClient } from "@supabase/supabase-js";
import { RENEWALS_DISABLED } from "./license";

export const GLOBAL_RENEWALS_SETTING_KEY = "system:global_renewals";

type RenewalRpc = {
  rpc(name: "central_set_renewals", args: { _enabled: boolean; _observed_at: string }): PromiseLike<{ error: { message: string } | null }>;
  rpc(name: "central_assert_renewals"): PromiseLike<{ error: { message: string } | null }>;
};

/**
 * Reads the local app-wide renewal toggle.
 * Prefers admin_system_settings (Owner-controlled) and falls back to central_renewal_state
 * or `true` so a missing legacy row never blocks access.
 */
export async function readRenewalsEnabled(client?: SupabaseClient): Promise<boolean> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const db = client ?? supabaseAdmin;

  const setting = await supabaseAdmin
    .from("admin_system_settings")
    .select("enabled")
    .eq("area", GLOBAL_RENEWALS_SETTING_KEY)
    .maybeSingle();
  if (!setting.error && setting.data && typeof setting.data.enabled === "boolean") {
    return setting.data.enabled;
  }

  const legacy = await db.from("central_renewal_state").select("renewals_enabled").eq("id", true).maybeSingle();
  if (!legacy.error && legacy.data && typeof legacy.data.renewals_enabled === "boolean") {
    return legacy.data.renewals_enabled;
  }
  return true;
}

/** Updates the global renewal toggle locally and mirrors it to central_renewal_state for commercial RPCs. */
export async function setGlobalRenewalsEnabled(enabled: boolean, actorId: string | null = null): Promise<boolean> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const now = new Date().toISOString();

  const { error: settingError } = await supabaseAdmin
    .from("admin_system_settings")
    .upsert({ area: GLOBAL_RENEWALS_SETTING_KEY, enabled, updated_by: actorId, updated_at: now }, { onConflict: "area" });

  // Mirror to central_renewal_state so existing reseller/Master SQL guards stay in sync.
  const rpcResult = await (supabaseAdmin as unknown as RenewalRpc).rpc("central_set_renewals", {
    _enabled: enabled,
    _observed_at: now,
  });

  if (settingError && rpcResult.error) {
    throw new Error("Não foi possível salvar a disponibilidade das renovações.");
  }
  return enabled;
}

/** Backwards-compatible alias kept for any callers. */
export async function rememberRenewals(enabled: boolean, _observedAt: string) {
  await setGlobalRenewalsEnabled(enabled, null);
}

export async function assertRenewalsEnabled() {
  const enabled = await readRenewalsEnabled();
  if (!enabled) throw new Error(RENEWALS_DISABLED);
}