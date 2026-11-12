import { z } from "zod";
import type { Client } from "./clients";

const fields = ["name", "whatsapp", "notes", "appId", "mac", "key", "lastAccess"] as const;
const playlistFields = ["name", "url", "pin", "locked", "status"] as const;
const scalar = z.union([z.string(), z.number(), z.boolean(), z.null()]);
const patch = z.object({ id: z.string().min(1), create: z.boolean().optional(), remove: z.boolean().optional(), before: z.record(z.string(), scalar), changes: z.record(z.string(), scalar) });
export const clientChangesInput = z.object({ changes: z.array(patch.extend({ playlists: z.array(patch) })).max(2000) });
export type ClientChanges = z.infer<typeof clientChangesInput>["changes"];
type PlaylistPatch = z.infer<typeof patch>;
const normalized = (value: unknown): string | number | boolean | null => value === undefined ? null : value as string | number | boolean | null;

function diff<T extends { id: string }>(old: T | undefined, next: T, keys: readonly (keyof T)[]) {
  const before: Record<string, string | number | boolean | null> = {};
  const changes: Record<string, string | number | boolean | null> = {};
  for (const key of keys) {
    if (!old || normalized(old[key]) !== normalized(next[key])) {
      changes[String(key)] = normalized(next[key]);
      if (old) before[String(key)] = normalized(old[key]);
    }
  }
  return { id: next.id, create: !old, before, changes };
}

/** Only changed fields and explicit IDs travel to the server; absence is never a delete. */
export function diffClients(before: Client[], after: Client[]): ClientChanges {
  const old = new Map(before.map((c) => [c.id, c]));
  const keep = new Set(after.map((c) => c.id));
  const changes: ClientChanges = [];
  for (const client of after) {
    const saved = old.get(client.id);
    const patch = diff(saved, client, fields);
    const oldPlaylists = new Map(saved?.playlists.map((p) => [p.id, p]) ?? []);
    const keepPlaylists = new Set(client.playlists.map((p) => p.id));
    const playlists: PlaylistPatch[] = client.playlists.map((p) => diff(oldPlaylists.get(p.id), p, playlistFields)).filter((p) => p.create || Object.keys(p.changes).length);
    for (const p of saved?.playlists ?? []) if (!keepPlaylists.has(p.id)) playlists.push({ id: p.id, remove: true, before: Object.fromEntries(playlistFields.map((k) => [k, normalized(p[k])])), changes: {} });
    if (patch.create || Object.keys(patch.changes).length || playlists.length) changes.push({ ...patch, playlists });
  }
  for (const client of before) if (!keep.has(client.id)) changes.push({ id: client.id, remove: true, before: Object.fromEntries(fields.map((k) => [k, normalized(client[k])])), changes: {}, playlists: [] });
  return changes;
}