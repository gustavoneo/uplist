import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { z } from "zod";
import { BACKUP_STATUS_KEY, buildBackup, mergeValue, type BackupData } from "./backup";
import { CLIENTS_KEY, personKey, type Client } from "./clients";
import { OWN_DNS_KEY, type OwnDns } from "./own-dns";
import { ACTIVATION_STORE_KEY, activationPreferences } from "./activation-store";
import { ACTIVATION_HISTORY_KEY } from "./activation-history";

type AccountClient = SupabaseClient<Database>;
export const BACKUP_PAGE_SIZE = 500;

/** Stable ordering and explicit pagination avoid silent Data API truncation. */
export async function readBackupPages<T>(read: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += BACKUP_PAGE_SIZE) {
    const { data, error } = await read(from, from + BACKUP_PAGE_SIZE - 1);
    if (error) throw new Error(error.message);
    if (!data) throw new Error("Leitura do backup não retornou dados.");
    rows.push(...data);
    if (data.length < BACKUP_PAGE_SIZE) return rows;
  }
}

export async function collectAccountBackup(client: AccountClient, uid: string): Promise<BackupData> {
  const { data: profile, error } = await client.from("profiles").select("migrated_to_relational").eq("id", uid).maybeSingle();
  if (error) throw new Error(error.message);
  if (!profile) throw new Error("Conta não encontrada para backup.");
  const rows = await readBackupPages((from, to) => client.from("user_store").select("key,value").eq("user_id", uid).order("key").range(from, to));
  const backup = buildBackup(rows);
  if (!profile.migrated_to_relational) return backup;
  // Read children separately: embedded relations also have row limits.
  const customers = await readBackupPages((from, to) => client.from("customers").select("id,name,whatsapp").eq("reseller_id", uid).order("id").range(from, to));
  const devices = await readBackupPages((from, to) => client.from("devices").select("id,legacy_id,customer_id,app_id,mac,device_key,notes,last_access").eq("reseller_id", uid).order("created_at").order("id").range(from, to));
  const playlists = await readBackupPages((from, to) => client.from("playlists").select("id,legacy_id,device_id,name,url,pin,locked,status").eq("reseller_id", uid).order("created_at").order("id").range(from, to));
  const dns = await readBackupPages((from, to) => client.from("own_dns").select("id,legacy_id,name,url").eq("reseller_id", uid).order("created_at").order("id").range(from, to));
  const people = new Map(customers.map((row) => [row.id, row]));
  const byDevice = new Map<string, Client["playlists"]>();
  for (const row of playlists) {
    if (!["active", "protected", "expired"].includes(row.status)) throw new Error("Status de playlist inválido no backup.");
    const list = byDevice.get(row.device_id) ?? [];
    list.push({ id: row.legacy_id ?? row.id, name: row.name, url: row.url, pin: row.pin ?? undefined, locked: row.locked, status: row.status as Client["playlists"][number]["status"] });
    byDevice.set(row.device_id, list);
  }
  backup.clientes = devices.map((row) => {
    const customer = people.get(row.customer_id);
    if (!customer) throw new Error("Cliente do aparelho não encontrado no backup.");
    return { id: row.legacy_id ?? row.id, name: customer.name, whatsapp: customer.whatsapp ?? undefined, notes: row.notes ?? undefined, appId: row.app_id, mac: row.mac, key: row.device_key ?? "", lastAccess: row.last_access ? new Date(row.last_access).getTime() : 0, playlists: byDevice.get(row.id) ?? [] };
  });
  const deviceIds = new Set(devices.map((row) => row.id));
  if (playlists.some((row) => !deviceIds.has(row.device_id))) throw new Error("Aparelho da playlist não encontrado no backup.");
  backup.dns = dns.map((row) => ({ id: row.legacy_id ?? row.id, name: row.name, url: row.url }));
  backup.store[CLIENTS_KEY] = backup.clientes;
  backup.store[OWN_DNS_KEY] = backup.dns;
  return backup;
}

const playlistSchema = z.object({ id: z.string().min(1), name: z.string(), url: z.string(), pin: z.string().optional(), locked: z.boolean().optional(), status: z.enum(["active", "protected", "expired"]) });
const clientsSchema = z.array(z.object({ id: z.string().min(1), name: z.string(), whatsapp: z.string().optional(), notes: z.string().optional(), appId: z.string(), mac: z.string(), key: z.string(), lastAccess: z.number().finite(), playlists: z.array(playlistSchema) }));
const dnsSchema = z.array(z.object({ id: z.string().min(1), name: z.string(), url: z.string() }));
export const restoreBackupInput = z.object({ store: z.record(z.string(), z.unknown()) });

/** Add/update only: never prune devices, customers, playlists or DNS on restore. */
export async function restoreAccountBackup(client: AccountClient, uid: string, incoming: { store: Record<string, unknown> }): Promise<void> {
  const current = await collectAccountBackup(client, uid);
  // Activation receipts are read-only: importing a file must never invent or alter a settled activation.
  const entries = Object.entries(incoming.store).filter(([key]) => key !== BACKUP_STATUS_KEY && key !== ACTIVATION_HISTORY_KEY);
  const merged = new Map(entries.map(([key, value]) => {
    if (key === ACTIVATION_STORE_KEY) {
      const existing = activationPreferences.parse(current.store[key] ?? []);
      const incoming = activationPreferences.parse(value);
      return [key, [...new Map([...existing, ...incoming].map((row) => [row.slug, row])).values()]] as const;
    }
    return [key, mergeValue(current.store[key], value)] as const;
  }));
  const clients = merged.has(CLIENTS_KEY) ? clientsSchema.parse(merged.get(CLIENTS_KEY)) : null;
  const dns = merged.has(OWN_DNS_KEY) ? dnsSchema.parse(merged.get(OWN_DNS_KEY)) : null;
  if (clients) {
    for (const row of clients) {
      const saved = current.clientes.find((c) => c.id === row.id);
      if (saved) row.playlists = mergeValue(saved.playlists, row.playlists) as Client["playlists"];
    }
    merged.set(CLIENTS_KEY, clients);
  }
  // Preflight all key permissions before any relational write; never use admin here.
  for (const [key] of entries) {
    const { data, error } = await client.rpc("uplist_store_write_allowed", { _key: key });
    if (error || !data) throw new Error("Sua conta não tem permissão para restaurar estes dados.");
  }
  if (clients) {
    const { data, error } = await client.rpc("uplist_feature_enabled", { _area: "clientes" });
    if (error || !data) throw new Error("Sua conta não tem permissão para restaurar clientes.");
    await restoreClients(client, uid, clients);
  }
  const { data: profile, error: profileError } = await client.from("profiles").select("migrated_to_relational").eq("id", uid).maybeSingle();
  if (profileError || !profile) throw new Error("Não foi possível confirmar a conta para restauração.");
  if (dns && profile.migrated_to_relational) {
    for (let i = 0; i < dns.length; i += BACKUP_PAGE_SIZE) {
      const { error } = await client.from("own_dns").upsert(dns.slice(i, i + BACKUP_PAGE_SIZE).map((row: OwnDns) => ({ reseller_id: uid, legacy_id: row.id, name: row.name, url: row.url })), { onConflict: "reseller_id,legacy_id" });
      if (error) throw new Error(error.message);
    }
  }
  const rows = [...merged].map(([key, value]) => ({ user_id: uid, key, value: value as NonNullable<Database["public"]["Tables"]["user_store"]["Insert"]["value"]>, updated_at: new Date().toISOString() }));
  for (let i = 0; i < rows.length; i += BACKUP_PAGE_SIZE) {
    const { error } = await client.from("user_store").upsert(rows.slice(i, i + BACKUP_PAGE_SIZE));
    if (error) throw new Error(error.message);
  }
}

async function restoreClients(client: AccountClient, uid: string, clients: Client[]) {
  const people = new Map<string, string>();
  const deviceIds = new Map<string, string>();
  const unique = [...new Map(clients.map((row) => [personKey(row), row])).values()];
  for (let i = 0; i < unique.length; i += BACKUP_PAGE_SIZE) {
    const { data, error } = await client.from("customers").upsert(unique.slice(i, i + BACKUP_PAGE_SIZE).map((row) => ({ reseller_id: uid, person_key: personKey(row), name: row.name.trim() || "Sem nome", whatsapp: row.whatsapp ?? null, notes: row.notes ?? null })), { onConflict: "reseller_id,person_key" }).select("id,person_key");
    if (error) throw new Error(error.message);
    for (const row of data ?? []) if (row.person_key) people.set(row.person_key, row.id);
  }
  for (let i = 0; i < clients.length; i += BACKUP_PAGE_SIZE) {
    const rows = clients.slice(i, i + BACKUP_PAGE_SIZE).map((row) => {
      const customerId = people.get(personKey(row));
      if (!customerId) throw new Error("Não foi possível restaurar o cliente.");
      return { reseller_id: uid, legacy_id: row.id, customer_id: customerId, app_id: row.appId, mac: row.mac, device_key: row.key, notes: row.notes ?? null, last_access: row.lastAccess ? new Date(row.lastAccess).toISOString() : null };
    });
    const { data, error } = await client.from("devices").upsert(rows, { onConflict: "reseller_id,legacy_id" }).select("id,legacy_id");
    if (error) throw new Error(error.message);
    for (const row of data ?? []) if (row.legacy_id) deviceIds.set(row.legacy_id, row.id);
  }
  const playlists = clients.flatMap((row) => {
    const deviceId = deviceIds.get(row.id);
    if (!deviceId) throw new Error("Não foi possível restaurar o aparelho.");
    return row.playlists.map((p) => ({ reseller_id: uid, device_id: deviceId, legacy_id: p.id, name: p.name, url: p.url, pin: p.pin ?? null, locked: p.locked ?? false, status: p.status }));
  });
  const existing = await readBackupPages((from, to) => client.from("playlists").select("id,device_id,legacy_id").eq("reseller_id", uid).order("id").range(from, to));
  for (const row of playlists) {
    const matches = existing.filter((p) => p.device_id === row.device_id && (p.legacy_id ?? p.id) === row.legacy_id);
    const { error } = matches.length
      ? await client.from("playlists").update(row).eq("reseller_id", uid).in("id", matches.map((p) => p.id))
      : await client.from("playlists").insert(row);
    if (error) throw new Error(error.message);
  }
}