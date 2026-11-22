import { NTFY_HOST, NTFY_NOTIFIED_KEY, isNewAccount, isNtfyTopic, newClientMessage } from "./ntfy";
import { formatPhone } from "./iptv";

/** Sends one ntfy message to the fixed host; never retried. */
export async function sendNtfy(title: string, message: string, tags = "bust_in_silhouette") {
  const topic = process.env["NTFY_TOPIC"];
  if (!isNtfyTopic(topic)) return false;
  const res = await fetch(`${NTFY_HOST}/${topic}`, {
    method: "POST", redirect: "manual", body: message,
    headers: { Title: title, Tags: tags, Priority: "default" },
    signal: AbortSignal.timeout(4000),
  });
  return res.ok;
}

/** At most once per account: an atomic user_store claim prevents duplicate notifications across tabs/requests. */
export async function notifyNewClientOnce(userId: string) {
  if (!isNtfyTopic(process.env["NTFY_TOPIC"])) return;
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: au } = await supabaseAdmin.auth.admin.getUserById(userId);
    if (!au.user || !isNewAccount(au.user.created_at)) return;
    const meta = (au.user.user_metadata ?? {}) as Record<string, string>;
    const [pre, preAcc] = await Promise.all([
      supabaseAdmin.from("profiles").select("phone").eq("id", userId).maybeSingle(),
      supabaseAdmin.from("reseller_accounts").select("contact_phone").eq("reseller_id", userId).maybeSingle(),
    ]);
    // Wait for the phone (Google signups save it on the mandatory screen) so the alert is complete.
    if (!pre.data?.phone && !preAcc.data?.contact_phone && !meta["phone"]) return;
    const claim = await supabaseAdmin.from("user_store").upsert({ user_id: userId, key: NTFY_NOTIFIED_KEY, value: { at: new Date().toISOString() } }, { onConflict: "user_id,key", ignoreDuplicates: true }).select("user_id");
    if (claim.error || !claim.data?.length) return;
    const [profile, roles, master, account] = await Promise.all([
      supabaseAdmin.from("profiles").select("email,phone").eq("id", userId).maybeSingle(),
      supabaseAdmin.from("user_roles").select("role").eq("user_id", userId).maybeSingle(),
      supabaseAdmin.from("reseller_masters").select("id").eq("user_id", userId).maybeSingle(),
      supabaseAdmin.from("reseller_accounts").select("master_id,contact_phone").eq("reseller_id", userId).maybeSingle(),
    ]);
    if (roles.data || master.data) return; // Owner/Masters are not clients
    let origin = "Cadastro direto";
    if (account.data?.master_id) {
      const m = await supabaseAdmin.from("reseller_masters").select("display_name").eq("id", account.data.master_id).maybeSingle();
      origin = `Indicação de ${m.data?.display_name || "Master"}`;
    }
    const phone = profile.data?.phone || account.data?.contact_phone || meta["phone"] || null;
    await sendNtfy("Novo cliente no UpLIST", newClientMessage({ name: meta["full_name"] || meta["name"], email: profile.data?.email ?? au.user.email, phone: phone ? formatPhone(phone) : null, origin }));
  } catch (e) { console.error("ntfy notify failed", e); }
}
