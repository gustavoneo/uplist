import { supabase } from "@/integrations/supabase/client";
import type { OwnDns } from "./own-dns";

/** Null means this account still uses the legacy store. Errors must not look like an empty list. */
export async function loadOwnDnsRelational(uid: string): Promise<OwnDns[] | null> {
  const { data: profile, error: profileError } = await supabase.from("profiles")
    .select("migrated_to_relational").eq("id", uid).maybeSingle();
  if (profileError) throw profileError;
  if (!profile?.migrated_to_relational) return null;
  const { data, error } = await supabase.from("own_dns")
    .select("id,legacy_id,name,url").eq("reseller_id", uid).order("created_at").order("id");
  if (error) throw error;
  return (data ?? []).map((row) => ({ id: row.legacy_id ?? row.id, name: row.name, url: row.url }));
}

/** Upsert before removing stale rows; stable legacy IDs preserve backups and selections. */
export async function syncOwnDnsRelational(uid: string, items: OwnDns[]): Promise<void> {
  const { data: existing, error: readError } = await supabase.from("own_dns")
    .select("id,legacy_id").eq("reseller_id", uid);
  if (readError) throw readError;
  if (items.length) {
    const { error } = await supabase.from("own_dns").upsert(items.map((item) => ({
      reseller_id: uid, legacy_id: item.id, name: item.name, url: item.url,
    })), { onConflict: "reseller_id,legacy_id" });
    if (error) throw error;
  }
  const keep = new Set(items.map((item) => item.id));
  const removed = (existing ?? []).filter((row) => !keep.has(row.legacy_id ?? row.id)).map((row) => row.id);
  if (removed.length) {
    const { error } = await supabase.from("own_dns").delete().eq("reseller_id", uid).in("id", removed);
    if (error) throw error;
  }
}