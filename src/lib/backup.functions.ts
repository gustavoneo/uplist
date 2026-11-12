import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertAnyFeature } from "./feature-access";
import { CENTRAL } from "./license";
import { BACKUP_STATUS_KEY } from "./backup";
import { collectAccountBackup, restoreAccountBackup, restoreBackupInput } from "./backup-data";
import { uploadToCentral } from "./backup.server";

const who = (claims: unknown, userId: string) => (claims as { email?: string }).email ?? userId;

export const syncBackupNow = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAnyFeature(context.supabase, ["backups"]);
    const { supabase, userId, claims } = context;
    const at = new Date().toISOString();
    let status: { at: string; ok: boolean; error?: string } = { at, ok: true };
    try { const backup = await collectAccountBackup(supabase, userId); await uploadToCentral(who(claims, userId), backup); }
    catch (e) { status = { at, ok: false, error: (e as Error).message }; }
    const { error } = await supabase.from("user_store").upsert({ user_id: userId, key: BACKUP_STATUS_KEY, value: status, updated_at: at });
    if (error) return { ...status, ok: false, error: status.ok ? "Backup enviado, mas não foi possível salvar o status." : `${status.error} Não foi possível salvar o status.` };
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
    const key = process.env["CENTRAL_API_KEY"];
    if (!key) return { ok: false as const, error: "Chave da Central ausente" };
    const r = await fetch(`${CENTRAL}/api/public/v1/backups/latest?client=${encodeURIComponent(who(context.claims, context.userId))}`,
      { headers: { "x-api-key": key }, signal: AbortSignal.timeout(20000) });
    if (!r.ok) return { ok: false as const, error: r.status === 404 ? "Nenhum backup na nuvem ainda" : `Central respondeu ${r.status}` };
    const j = (await r.json()) as { ok?: boolean; updated_at?: string; data?: unknown };
    if (!j.ok) return { ok: false as const, error: "Nenhum backup na nuvem ainda" };
    return { ok: true as const, updated_at: j.updated_at ?? null, data: JSON.stringify(j.data ?? null) };
  });
