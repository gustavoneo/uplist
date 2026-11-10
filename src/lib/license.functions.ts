import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { CENTRAL, capTrial, offlineFallback, parseCentralLicense, type LicenseResult, type LicenseState } from "./license";

async function central(path: string, body: unknown): Promise<Record<string, unknown>> {
  const key = process.env["CENTRAL_API_KEY"];
  if (!key) throw new Error("CENTRAL_API_KEY ausente");
  const r = await fetch(`${CENTRAL}/api/public/v1/licenses/${path}`, {
    method: "POST",
    headers: { "x-api-key": key, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10000),
  });
  const text = await r.text();
  try { return JSON.parse(text) as Record<string, unknown>; }
  catch { throw new Error(`Central ${r.status}: resposta não-JSON em /${path}`); }
}

export const checkLicense = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<LicenseState> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { userId, claims } = context;
    const { data: p } = await supabaseAdmin.from("profiles")
      .select("email, trial_ends_at, license_token, license_cache, license_checked_at").eq("id", userId).maybeSingle();
    if (!p) await supabaseAdmin.from("profiles").upsert({ id: userId, email: (claims as { email?: string }).email ?? null }, { onConflict: "id" });
    const cache = (p?.license_cache ?? null) as LicenseResult | null;
    let token = p?.license_token ?? null;
    let trialEnds = p?.trial_ends_at ?? null;

    if (!token) {
      const { data: me } = await supabaseAdmin.auth.admin.getUserById(userId);
      const meta = (me.user?.user_metadata ?? {}) as Record<string, string>;
      if (String(meta["phone"] ?? "").replace(/\D/g, "").length < 10) {
        return { ...offlineFallback(null, null), token: null, offline: false, trial: false, needsPhone: true };
      }
      try {
        const email = p?.email ?? (claims as { email?: string }).email ?? "";
        const res = await central("provision", {
          name: meta["full_name"] || meta["name"] || email.split("@")[0], email,
          phone: meta["phone"] ?? "", plan_name: "UpLIST Mensal", amount: 9.9, trial_days: 3,
        });
        if (res["success"] && typeof res["token"] === "string") {
          token = res["token"];
          if (typeof res["trial_ends_at"] === "string") trialEnds = res["trial_ends_at"];
          await supabaseAdmin.from("profiles").update(trialEnds ? { license_token: token, trial_ends_at: trialEnds } : { license_token: token }).eq("id", userId);
        }
      } catch (e) { console.error("provision failed", e); }
    }

    let result: LicenseResult; let offline = false;
    if (!token) { result = offlineFallback(cache, p?.license_checked_at ?? null); offline = true; }
    else {
      try {
        const v = await central("verify", { token });
        result = parseCentralLicense(v);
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
    return { ...result, token, offline, trial };
  });

export const savePhone = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { phone: string }) => {
    const phone = String(d?.phone ?? "").replace(/\D/g, "");
    if (phone.length < 10 || phone.length > 11) throw new Error("Telefone inválido");
    return { phone };
  })
  .handler(async ({ context, data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: me } = await supabaseAdmin.auth.admin.getUserById(context.userId);
    const { error } = await supabaseAdmin.auth.admin.updateUserById(context.userId, { user_metadata: { ...(me.user?.user_metadata ?? {}), phone: data.phone } });
    if (error) throw new Error("Não foi possível salvar o telefone");
    return { ok: true };
  });
