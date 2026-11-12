import { supabase } from "@/integrations/supabase/client";
import { personKey, type Client } from "@/lib/clients";

/** Mirror the saved client list into the relational tables (customers/devices/playlists). */
export async function syncClientsRelational(uid: string, list: Client[]): Promise<void> {
  const people = new Map<string, Client>();
  for (const c of list) if (!people.has(personKey(c))) people.set(personKey(c), c);
  const custRows = [...people.entries()].map(([pk, c]) => ({
    reseller_id: uid, person_key: pk, name: c.name.trim() || "Sem nome", whatsapp: c.whatsapp || null, notes: c.notes || null,
  }));
  const custIds = new Map<string, string>();
  if (custRows.length) {
    const { data, error } = await supabase.from("customers").upsert(custRows, { onConflict: "reseller_id,person_key" }).select("id,person_key");
    if (error) throw error;
    for (const r of data ?? []) if (r.person_key) custIds.set(r.person_key, r.id);
  }
  const devRows = list.map((c) => ({
    reseller_id: uid, legacy_id: c.id, customer_id: custIds.get(personKey(c))!, app_id: c.appId, mac: c.mac.toUpperCase(),
    device_key: c.key || null, notes: c.notes || null, last_access: c.lastAccess ? new Date(c.lastAccess).toISOString() : null,
  })).filter((d) => d.customer_id);
  const devIds = new Map<string, string>();
  if (devRows.length) {
    const { data, error } = await supabase.from("devices").upsert(devRows, { onConflict: "reseller_id,legacy_id" }).select("id,legacy_id");
    if (error) throw error;
    for (const r of data ?? []) if (r.legacy_id) devIds.set(r.legacy_id, r.id);
  }
  // Remove devices deleted from the list (their playlists cascade).
  const { data: existing } = await supabase.from("devices").select("id,legacy_id").eq("reseller_id", uid);
  const keep = new Set(list.map((c) => c.id));
  const gone = (existing ?? []).filter((d) => !d.legacy_id || !keep.has(d.legacy_id)).map((d) => d.id);
  if (gone.length) await supabase.from("devices").delete().in("id", gone);
  // Replace playlists of current devices.
  const ids = [...devIds.values()];
  if (ids.length) {
    await supabase.from("playlists").delete().in("device_id", ids);
    const pl = list.flatMap((c) => (c.playlists ?? []).map((p) => ({
      reseller_id: uid, device_id: devIds.get(c.id)!, legacy_id: p.id, name: p.name ?? "", url: p.url ?? "",
      pin: p.pin || null, locked: !!p.locked, status: p.status ?? "active",
    }))).filter((p) => p.device_id);
    if (pl.length) { const { error } = await supabase.from("playlists").insert(pl); if (error) throw error; }
  }
  // Drop customers left with no devices.
  const { data: cs } = await supabase.from("customers").select("id,devices(id)").eq("reseller_id", uid);
  const empty = (cs ?? []).filter((c) => !(c.devices as unknown[] | null)?.length).map((c) => c.id);
  if (empty.length) await supabase.from("customers").delete().in("id", empty);
}

/** Rebuild the saved client list from the relational tables; null when the account isn't switched over. */
export async function loadClientsRelational(uid: string): Promise<Client[] | null> {
  const { data: prof } = await supabase.from("profiles").select("migrated_to_relational").eq("id", uid).maybeSingle();
  if (!prof?.migrated_to_relational) return null;
  const { data, error } = await supabase.from("devices")
    .select("legacy_id,app_id,mac,device_key,notes,last_access,created_at,customers(name,whatsapp),playlists(legacy_id,name,url,pin,locked,status,created_at)")
    .eq("reseller_id", uid).order("created_at");
  if (error) return null;
  return (data ?? []).map((d) => {
    const cu = d.customers as { name: string; whatsapp: string | null } | null;
    const pls = ((d.playlists ?? []) as { legacy_id: string | null; name: string; url: string; pin: string | null; locked: boolean; status: string; created_at: string }[])
      .sort((a, b) => a.created_at.localeCompare(b.created_at));
    return {
      id: d.legacy_id ?? crypto.randomUUID(), name: cu?.name ?? "", whatsapp: cu?.whatsapp ?? undefined, notes: d.notes ?? undefined,
      appId: d.app_id, mac: d.mac, key: d.device_key ?? "", lastAccess: d.last_access ? new Date(d.last_access).getTime() : 0,
      playlists: pls.map((p) => ({ id: p.legacy_id ?? crypto.randomUUID(), name: p.name, url: p.url, pin: p.pin ?? undefined, locked: p.locked, status: p.status as Client["playlists"][number]["status"] })),
    };
  });
}
