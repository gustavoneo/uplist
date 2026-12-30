import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertAnyFeature } from "./feature-access";
import { BACKUP_STATUS_KEY } from "./backup";
import { collectAccountBackup, restoreAccountBackup, restoreBackupInput } from "./backup-data";
import { readCloudBackup, saveCloudBackup } from "./backup.server";

export const syncBackupNow = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAnyFeature(context.supabase, ["backups"]);
    const { supabase, userId } = context;
    const at = new Date().toISOString();
    let status: { at: string; ok: boolean; error?: string } = { at, ok: true };
    try {
      const backup = await collectAccountBackup(supabase, userId);
      await saveCloudBackup(userId, backup);
    } catch (e) {
      status = { at, ok: false, error: (e as Error).message };
    }
    const { error } = await supabase
      .from("user_store")
      .upsert({ user_id: userId, key: BACKUP_STATUS_KEY, value: status, updated_at: at });
    if (error) {
      return {
        ...status,
        ok: false,
        error: status.ok
          ? "Backup salvo, mas não foi possível registrar o status."
          : `${status.error} Não foi possível salvar o status.`,
      };
    }
    return status;
  });

export const getAccountBackup = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAnyFeature(context.supabase, ["backups"]);
    return JSON.stringify(await collectAccountBackup(context.supabase, context.userId));
  });

export const restoreBackup = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => restoreBackupInput.parse(input))
  .handler(async ({ context, data }) => {
    await assertAnyFeature(context.supabase, ["backups"]);
    await restoreAccountBackup(context.supabase, context.userId, data);
    return { ok: true };
  });

export const fetchLatestBackup = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAnyFeature(context.supabase, ["backups"]);
    try {
      const latest = await readCloudBackup(context.userId);
      if (!latest) return { ok: false as const, error: "Nenhum backup na nuvem ainda" };
      return {
        ok: true as const,
        updated_at: latest.updated_at,
        data: JSON.stringify(latest.data ?? null),
      };
    } catch (e) {
      return { ok: false as const, error: (e as Error).message };
    }
  });
