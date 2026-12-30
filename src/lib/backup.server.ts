import { BACKUP_STATUS_KEY } from "./backup";
import { collectAccountBackup, readBackupPages } from "./backup-data";

const CLOUD_BACKUP_FALLBACK_KEY = "uplist-cloud-backup-v1";

function isMissingTableError(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  if (error.code === "42P01" || error.code === "PGRST205") return true;
  const msg = (error.message ?? "").toLowerCase();
  return msg.includes("could not find the table") || msg.includes("does not exist") || msg.includes("schema cache");
}

/** Saves an account backup snapshot locally inside Supabase (app_cloud_backups with user_store fallback). */
export async function saveCloudBackup(userId: string, data: unknown): Promise<{ updatedAt: string }> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const updatedAt = new Date().toISOString();
  const dbAny = supabaseAdmin as unknown as { from(table: string): ReturnType<typeof supabaseAdmin.from> };

  const res = await dbAny
    .from("app_cloud_backups")
    .upsert({ user_id: userId, data, updated_at: updatedAt } as never, { onConflict: "user_id" });

  if (!res.error) return { updatedAt };
  if (!isMissingTableError(res.error)) {
    throw new Error("Não foi possível salvar o backup na nuvem.");
  }

  const fallback = await supabaseAdmin.from("user_store").upsert(
    { user_id: userId, key: CLOUD_BACKUP_FALLBACK_KEY, value: { updated_at: updatedAt, data } as never, updated_at: updatedAt },
    { onConflict: "user_id,key" },
  );
  if (fallback.error) throw new Error("Não foi possível salvar o backup na nuvem.");
  return { updatedAt };
}

/** Reads the latest cloud backup snapshot for an account from Supabase. */
export async function readCloudBackup(userId: string): Promise<{ updated_at: string | null; data: unknown } | null> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const dbAny = supabaseAdmin as unknown as { from(table: string): ReturnType<typeof supabaseAdmin.from> };

  const res = await dbAny
    .from("app_cloud_backups")
    .select("data, updated_at")
    .eq("user_id", userId)
    .maybeSingle();

  if (!res.error) {
    if (!res.data) return null;
    const row = res.data as { data: unknown; updated_at: string | null };
    return { updated_at: row.updated_at ?? null, data: row.data };
  }
  if (!isMissingTableError(res.error)) {
    throw new Error("Não foi possível consultar o backup na nuvem.");
  }

  const fallback = await supabaseAdmin
    .from("user_store")
    .select("value, updated_at")
    .eq("user_id", userId)
    .eq("key", CLOUD_BACKUP_FALLBACK_KEY)
    .maybeSingle();

  if (fallback.error || !fallback.data) return null;
  const val = fallback.data.value as { updated_at?: string; data?: unknown } | null;
  if (!val || val.data === undefined) return null;
  return { updated_at: val.updated_at ?? fallback.data.updated_at ?? null, data: val.data };
}

/** Back up every account locally inside Supabase, one snapshot per subscriber. */
export async function backupAllAccounts() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const profiles = await readBackupPages((from, to) =>
    supabaseAdmin.from("profiles").select("id,email").order("id").range(from, to),
  );
  let sent = 0, failed = 0, statusFailed = 0;
  for (const p of profiles) {
    let status: { at: string; ok: boolean; error?: string } = { at: new Date().toISOString(), ok: true };
    try {
      const backup = await collectAccountBackup(supabaseAdmin, p.id);
      await saveCloudBackup(p.id, backup);
      sent++;
    } catch (e) {
      failed++;
      status = { ...status, ok: false, error: (e as Error).message };
    }
    const { error } = await supabaseAdmin
      .from("user_store")
      .upsert({ user_id: p.id, key: BACKUP_STATUS_KEY, value: status, updated_at: status.at });
    if (error) {
      statusFailed++;
      console.error("Backup status persistence failed", error.message);
    }
  }
  return { sent, failed, statusFailed };
}
