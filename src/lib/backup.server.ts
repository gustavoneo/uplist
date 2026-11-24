import { CENTRAL } from "./license";
import { BACKUP_STATUS_KEY } from "./backup";
import { collectAccountBackup, readBackupPages } from "./backup-data";

const UPLOAD_TIMEOUT_MS = 45_000;
const UPLOAD_ATTEMPTS = 3;
const transient = (status: number) => status === 408 || status === 429 || status >= 500;

/** Uploads replace the client's latest Central backup, so retrying a timed-out upload is safe. */
export async function uploadToCentral(client: string, data: unknown) {
  const key = process.env["CENTRAL_API_KEY"];
  if (!key) throw new Error("CENTRAL_API_KEY ausente");
  const body = JSON.stringify({ client, data });
  let last = "";
  for (let attempt = 1; attempt <= UPLOAD_ATTEMPTS; attempt++) {
    try {
      const r = await fetch(`${CENTRAL}/api/public/v1/backups/upload`, {
        method: "POST", headers: { "Content-Type": "application/json", "x-api-key": key },
        body, signal: AbortSignal.timeout(UPLOAD_TIMEOUT_MS),
      });
      if (r.ok) return;
      last = `Central respondeu ${r.status}`;
      if (!transient(r.status)) break;
    } catch (e) {
      const name = (e as Error).name;
      last = name === "TimeoutError" || name === "AbortError" ? "A Central demorou demais para responder" : `Falha de conexão com a Central`;
    }
    if (attempt < UPLOAD_ATTEMPTS) await new Promise((r) => setTimeout(r, 1500 * attempt));
  }
  throw new Error(`${last}. Tente novamente em alguns minutos.`);
}

/** Reads are safe to retry; returns the last response, or throws a friendly message on timeouts/connection loss. */
export async function fetchLatestFromCentral(client: string): Promise<Response> {
  const key = process.env["CENTRAL_API_KEY"];
  if (!key) throw new Error("Chave da Central ausente");
  let last = "";
  for (let attempt = 1; attempt <= UPLOAD_ATTEMPTS; attempt++) {
    try {
      const r = await fetch(`${CENTRAL}/api/public/v1/backups/latest?client=${encodeURIComponent(client)}`,
        { headers: { "x-api-key": key }, signal: AbortSignal.timeout(UPLOAD_TIMEOUT_MS) });
      if (r.ok || !transient(r.status) || attempt === UPLOAD_ATTEMPTS) return r;
      last = `Central respondeu ${r.status}`;
    } catch (e) {
      const name = (e as Error).name;
      last = name === "TimeoutError" || name === "AbortError" ? "A Central demorou demais para responder" : "Falha de conexão com a Central";
    }
    if (attempt < UPLOAD_ATTEMPTS) await new Promise((r) => setTimeout(r, 1500 * attempt));
  }
  throw new Error(`${last}. Tente novamente em alguns minutos.`);
}

/** Back up every account to the Central, one upload per subscriber. */
export async function backupAllAccounts() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const profiles = await readBackupPages((from, to) => supabaseAdmin.from("profiles").select("id,email").order("id").range(from, to));
  let sent = 0, failed = 0, statusFailed = 0;
  for (const p of profiles) {
    let status: { at: string; ok: boolean; error?: string } = { at: new Date().toISOString(), ok: true };
    try { const backup = await collectAccountBackup(supabaseAdmin, p.id); await uploadToCentral(p.email ?? p.id, backup); sent++; }
    catch (e) { failed++; status = { ...status, ok: false, error: (e as Error).message }; }
    const { error } = await supabaseAdmin.from("user_store").upsert({ user_id: p.id, key: BACKUP_STATUS_KEY, value: status, updated_at: status.at });
    if (error) { statusFailed++; console.error("Backup status persistence failed", error.message); }
  }
  return { sent, failed, statusFailed };
}
