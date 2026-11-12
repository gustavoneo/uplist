import { supabase } from "@/integrations/supabase/client";
import { type Client } from "@/lib/clients";
import { readBackupPages } from "@/lib/backup-data";

/** Rebuild the saved client list from the relational tables; null when the account isn't switched over. */
export async function loadClientsRelational(uid: string): Promise<Client[] | null> {
  const { data: prof, error: profileError } = await supabase.from("profiles").select("migrated_to_relational").eq("id", uid).maybeSingle();
  if (profileError || !prof) throw new Error("Não foi possível carregar a conta.");
  if (!prof?.migrated_to_relational) return null;
  const customers = await readBackupPages((from, to) => supabase.from("customers").select("id,name,whatsapp").eq("reseller_id", uid).order("id").range(from, to));
  const devices = await readBackupPages((from, to) => supabase.from("devices").select("id,legacy_id,customer_id,app_id,mac,device_key,notes,last_access").eq("reseller_id", uid).order("created_at").order("id").range(from, to));
  const playlists = await readBackupPages((from, to) => supabase.from("playlists").select("id,device_id,legacy_id,name,url,pin,locked,status").eq("reseller_id", uid).order("created_at").order("id").range(from, to));
  const people = new Map(customers.map((c) => [c.id, c]));
  const byDevice = new Map<string, typeof playlists>();
  for (const p of playlists) { const list = byDevice.get(p.device_id) ?? []; list.push(p); byDevice.set(p.device_id, list); }
  return devices.map((d) => {
    const cu = people.get(d.customer_id);
    if (!cu) throw new Error("Cliente do aparelho não encontrado.");
    const pls = byDevice.get(d.id) ?? [];
    return {
      id: d.legacy_id ?? d.id, name: cu.name, whatsapp: cu.whatsapp ?? undefined, notes: d.notes ?? undefined,
      appId: d.app_id, mac: d.mac, key: d.device_key ?? "", lastAccess: d.last_access ? new Date(d.last_access).getTime() : 0,
      playlists: pls.map((p) => ({ id: p.legacy_id ?? p.id, name: p.name, url: p.url, pin: p.pin ?? undefined, locked: p.locked, status: p.status as Client["playlists"][number]["status"] })),
    };
  });
}
