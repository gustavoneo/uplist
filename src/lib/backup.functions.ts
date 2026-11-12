import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertAnyFeature } from "./feature-access";
import { CENTRAL } from "./license";
import { BACKUP_STATUS_KEY, buildBackup } from "./backup";
import { uploadToCentral } from "./backup.server";

const who = (claims: unknown, userId: string) => (claims as { email?: string }).email ?? userId;

export const syncBackupNow = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAnyFeature(context.supabase, ["backups"]);
    const { supabase, userId, claims } = context;
    const { data: rows, error } = await supabase.from("user_store").select("key, value").eq("user_id", userId);
    if (error) throw new Error(error.message);
    const at = new Date().toISOString();
    let status: { at: string; ok: boolean; error?: string } = { at, ok: true };
    try { await uploadToCentral(who(claims, userId), buildBackup(rows ?? [])); }
    catch (e) { status = { at, ok: false, error: (e as Error).message }; }
    await supabase.from("user_store").upsert({ user_id: userId, key: BACKUP_STATUS_KEY, value: status, updated_at: at });
    return status;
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
