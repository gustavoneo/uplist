import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { capTrial, offlineFallback, parseCentralLicense, type LicenseResult, type LicenseState } from "./license";
import { centralRequest, centralMessage } from "./central.server";
import { commercialLicense } from "./commercial-license";

async function central(path: string, body: unknown): Promise<Record<string, unknown>> {
  const result = await centralRequest(`licenses/${path}`, body);
  if (!result.ok) throw new Error("Central indisponível");
  return result.data;
}

export const checkLicense = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<LicenseState> => {
    const { notifyNewClientOnce } = await import("./ntfy.server");
    await notifyNewClientOnce(context.userId);
    const commercial = await context.supabase.rpc("uplist_commercial_license");
    if (commercial.error) throw new Error("Não foi possível verificar seu modelo de acesso.");
    const resolved = commercialLicense(commercial.data);
    const { readRenewalsEnabled, rememberRenewals } = await import("./renewals.server");
    if (resolved) return { ...resolved, renewals_enabled: await readRenewalsEnabled(context.supabase) };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { userId, claims } = context;
    const { data: p, error: profileError } = await supabaseAdmin.from("profiles")
      .select("email, trial_ends_at, license_token, license_cache, license_checked_at, phone, phone_verified_at, phone_verification_id").eq("id", userId).maybeSingle();
    if (profileError) throw new Error("Não foi possível carregar sua conta. Tente novamente.");
    if (!p) {
      const { error } = await supabaseAdmin.from("profiles").upsert({ id: userId, email: (claims as { email?: string }).email ?? null }, { onConflict: "id" });
      if (error) throw new Error("Não foi possível carregar sua conta. Tente novamente.");
    }
    const cache = (p?.license_cache ?? null) as LicenseResult | null;
    let token = p?.license_token ?? null;
    let trialEnds = p?.trial_ends_at ?? null;

    if (!token) {
      const pending: LicenseState = { valid: false, status: "phone_required", expires_at: null, message: "", token: null, offline: false, trial: false, needsPhone: true, phoneVerified: !!p?.phone_verified_at };
      if (!p?.phone_verified_at || !p.phone || !p.phone_verification_id) {
        return pending;
      }
      try {
        const { data: me } = await supabaseAdmin.auth.admin.getUserById(userId);
        const meta = (me.user?.user_metadata ?? {}) as Record<string, string>;
        const email = p?.email ?? (claims as { email?: string }).email ?? "";
        const provision = await centralRequest("licenses/provision", {
          name: meta["full_name"] || meta["name"] || email.split("@")[0], email,
          phone: p.phone, verification_id: p.phone_verification_id, plan_name: "UpLIST Mensal", amount: 9.9, trial_days: 3,
        });
        const res = provision.data;
        if (!provision.ok || res["success"] !== true || typeof res["token"] !== "string") {
          return { ...pending, message: provision.status === 409 ? "Este número já usou o período de teste" : centralMessage(res, "Não foi possível ativar seu teste. Tente novamente.") };
        }
        if (res["success"] && typeof res["token"] === "string") {
          token = res["token"];
          if (typeof res["trial_ends_at"] === "string") trialEnds = res["trial_ends_at"];
          const { error } = await supabaseAdmin.from("profiles").update(trialEnds ? { license_token: token, trial_ends_at: trialEnds } : { license_token: token }).eq("id", userId);
          if (error) return { ...pending, message: "Não foi possível salvar seu teste. Tente novamente." };
        }
      } catch { return { ...pending, message: "Não foi possível ativar seu teste. Tente novamente." }; }
    }

    let result: LicenseResult; let offline = false;
    if (!token) { result = offlineFallback(cache, p?.license_checked_at ?? null); offline = true; }
    else {
      try {
        const observedAt = new Date().toISOString();
        const v = await central("verify", { token });
        result = parseCentralLicense(v);
        await rememberRenewals(result.renewals_enabled !== false, observedAt);
        await supabaseAdmin.from("profiles").update({ license_cache: result as never, license_checked_at: new Date().toISOString() }).eq("id", userId);
      } catch (e) {
        console.error("verify failed", e);
        result = offlineFallback(cache, p?.license_checked_at ?? null); offline = true;
      }
    }
    const trial = !!(trialEnds && result.expires_at && Math.abs(+new Date(result.expires_at) - +new Date(trialEnds)) < 864e5);
    if (trial) {
      const { data: au } = await supabaseAdmin.auth.admin.getUserById(userId);
      if (au.user?.created_at) result = capTrial(result, au.user.created_at);
    }
    return { ...result, renewals_enabled: await readRenewalsEnabled(context.supabase), token, offline, trial, model: "direct", scope: "app" };
  });
