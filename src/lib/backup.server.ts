import { CENTRAL } from "./license";
import { BACKUP_STATUS_KEY, buildBackup } from "./backup";

export async function uploadToCentral(client: string, data: unknown) {
  const key = process.env["CENTRAL_API_KEY"];
  if (!key) throw new Error("CENTRAL_API_KEY ausente");
  const r = await fetch(`${CENTRAL}/api/public/v1/backups/upload`, {
    method: "POST", headers: { "Content-Type": "application/json", "x-api-key": key },
    body: JSON.stringify({ client, data }), signal: AbortSignal.timeout(20000),
  });
  if (!r.ok) throw new Error(`Central respondeu ${r.status}`);
}

/** Back up every account to the Central, one upload per subscriber. */
export async function backupAllAccounts() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: profiles, error } = await supabaseAdmin.from("profiles").select("id, email");
  if (error) throw new Error(error.message);
  let sent = 0, failed = 0;
  for (const p of profiles ?? []) {
    const { data: rows } = await supabaseAdmin.from("user_store").select("key, value").eq("user_id", p.id);
    const backup = buildBackup(rows ?? []);
    let status: { at: string; ok: boolean; error?: string } = { at: new Date().toISOString(), ok: true };
    try { await uploadToCentral(p.email ?? p.id, backup); sent++; }
    catch (e) { failed++; status = { ...status, ok: false, error: (e as Error).message }; }
    await supabaseAdmin.from("user_store").upsert({ user_id: p.id, key: BACKUP_STATUS_KEY, value: status, updated_at: status.at });
  }
  return { sent, failed };
}
