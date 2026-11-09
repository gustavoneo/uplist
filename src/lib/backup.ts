import { CLIENTS_KEY, type Client } from "./clients";
import { OWN_DNS_KEY, type OwnDns } from "./own-dns";

export const BACKUP_STATUS_KEY = "uplist.backup.last";
export interface BackupStatus { at: string; ok: boolean; error?: string | undefined }
export interface BackupData { store: Record<string, unknown>; clientes: Client[]; dns: OwnDns[] }

/** Build the backup payload from one account's saved rows (status row excluded). */
export function buildBackup(rows: { key: string; value: unknown }[]): BackupData {
  const store: Record<string, unknown> = {};
  for (const r of rows) if (r.key !== BACKUP_STATUS_KEY) store[r.key] = r.value;
  return {
    store,
    clientes: Array.isArray(store[CLIENTS_KEY]) ? (store[CLIENTS_KEY] as Client[]) : [],
    dns: Array.isArray(store[OWN_DNS_KEY]) ? (store[OWN_DNS_KEY] as OwnDns[]) : [],
  };
}

export function parseBackup(raw: unknown): BackupData | null {
  const d = (raw && typeof raw === "object" && "data" in raw ? (raw as { data: unknown }).data : raw) as Partial<BackupData> | null;
  if (!d || typeof d !== "object" || !d.store || typeof d.store !== "object") return null;
  return buildBackup(Object.entries(d.store).map(([key, value]) => ({ key, value })));
}

export function summarize(d: BackupData) {
  return [
    { label: "Clientes (aparelhos)", count: d.clientes.length },
    { label: "DNS próprias", count: d.dns.length },
  ];
}

/** Restore never deletes: lists merge by id (file wins), other values are replaced. */
export function mergeValue(current: unknown, incoming: unknown): unknown {
  if (Array.isArray(current) && Array.isArray(incoming)) {
    const byId = new Map<string, unknown>();
    const noId: unknown[] = [];
    for (const x of [...current, ...incoming]) {
      const id = x && typeof x === "object" ? (x as { id?: unknown }).id : undefined;
      if (typeof id === "string") byId.set(id, x); else noId.push(x);
    }
    return [...byId.values(), ...noId];
  }
  return incoming;
}
