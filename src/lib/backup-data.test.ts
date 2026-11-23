import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { collectAccountBackup, readBackupPages, restoreAccountBackup } from "./backup-data";
import { CLIENTS_KEY } from "./clients";
import { OWN_DNS_KEY } from "./own-dns";
import { BACKUP_STATUS_KEY } from "./backup";
import { ACTIVATION_STORE_KEY, activationCatalog, activationPreferences } from "./activation-store";
import { ACTIVATION_HISTORY_KEY } from "./activation-history";

type Row = Record<string, unknown>;
function accountDb(migrated = true) {
  const tables: Record<string, Row[]> = {
    profiles: [{ id: "a", migrated_to_relational: migrated }],
    user_store: [{ user_id: "a", key: CLIENTS_KEY, value: [] }, { user_id: "a", key: OWN_DNS_KEY, value: [] }, { user_id: "a", key: "other", value: { saved: true } }],
    customers: [{ id: "c", reseller_id: "a", person_key: "name:alice", name: "Alice", whatsapp: null }],
    devices: [{ id: "d", reseller_id: "a", legacy_id: "tv", customer_id: "c", app_id: "ibo", mac: "AA", device_key: "key", notes: "note", last_access: null }],
    playlists: [{ id: "p", reseller_id: "a", device_id: "d", legacy_id: "list", name: "Live", url: "https://example.test/list", status: "active", pin: null, locked: false }],
    own_dns: [{ id: "dns-db", legacy_id: "dns", reseller_id: "a", name: "DNS", url: "https://example.test" }],
  };
  const reads: { table: string; filters: [string, unknown][] }[] = [];
  const writes: { table: string; operation: string; rows: Row[] }[] = [];
  const failures = new Set<string>();
  let allowed = true;
  const rpc = vi.fn(async () => ({ data: allowed, error: null }));
  const from = (table: string) => {
    const filters: [string, unknown][] = [];
    let range: [number, number] | null = null;
    let operation = "select";
    let values: Row[] = [];
    let conflict = "";
    const result = () => {
      if (failures.has(table)) return { data: null, error: { message: `${table} failed` } };
      let rows = (tables[table] ?? []).filter((row) => filters.every(([key, value]) => Array.isArray(value) ? value.includes(row[key]) : row[key] === value));
      if (operation !== "select") {
        writes.push({ table, operation, rows: values });
        rows = values.map((row, i) => {
          const keys = conflict.split(",");
          const old = operation === "update" ? rows[i] : (tables[table] ?? []).find((r) => keys.every((key) => r[key] === row[key]));
          const out = { ...old, ...row, id: old?.['id'] ?? row['id'] ?? `${table}-${writes.length}-${i}` };
          if (old) Object.assign(old, out); else tables[table]?.push(out);
          return out;
        });
      } else reads.push({ table, filters: [...filters] });
      if (range) rows = rows.slice(range[0], range[1] + 1);
      return { data: rows, error: null };
    };
    const query = {
      select: () => query,
      eq: (key: string, value: unknown) => { filters.push([key, value]); return query; },
      in: (key: string, value: unknown[]) => { filters.push([key, value]); return query; },
      order: () => query,
      range: (a: number, b: number) => { range = [a, b]; return query; },
      maybeSingle: async () => { const r = result(); return { ...r, data: r.data?.[0] ?? null }; },
      upsert: (rows: Row[], options?: { onConflict?: string }) => { operation = "upsert"; values = rows; conflict = options?.onConflict ?? "user_id,key"; return query; },
      insert: (row: Row) => { operation = "insert"; values = [row]; conflict = "id"; return query; },
      update: (row: Row) => { operation = "update"; values = [row]; return query; },
      delete: () => { throw new Error("Restore must never delete"); },
      then: (resolve: (value: ReturnType<typeof result>) => unknown) => Promise.resolve(result()).then(resolve),
    };
    return query;
  };
  return { client: { from, rpc } as unknown as SupabaseClient<Database>, tables, reads, writes, failures, deny: () => { allowed = false; } };
}

describe("complete account backup", () => {
  it("keeps original trial names in authoritative data and trial history", async () => {
    const db = accountDb();
    const names = ["⚡ TITAN PLAY ⚡", "🪒 Razor's 🪒", "🐎 Brasil + TV 🐎"];
    db.tables['playlists'] = names.map((name, i) => ({ id: `p${i}`, reseller_id: "a", device_id: "d", legacy_id: `trial${i}`, name, url: `https://example.test/trial${i}`, status: "active", pin: null, locked: false }));
    const history = names.map((server, i) => ({ id: `h${i}`, server }));
    db.tables['user_store']?.push({ user_id: "a", key: "trial-history", value: history });
    const out = await collectAccountBackup(db.client, "a");
    expect(out.clientes[0]?.playlists.map((p) => p.name)).toEqual(names);
    expect(out.store['trial-history']).toEqual(history);
    expect(db.writes).toEqual([]);
  });
  it("uses authoritative clients and DNS while retaining other saved rows", async () => {
    const db = accountDb();
    db.tables['user_store']?.push({ user_id: "a", key: BACKUP_STATUS_KEY, value: { ok: true } });
    const out = await collectAccountBackup(db.client, "a");
    expect(out.clientes).toMatchObject([{ id: "tv", name: "Alice", playlists: [{ id: "list" }] }]);
    expect(out.dns).toEqual([{ id: "dns", name: "DNS", url: "https://example.test" }]);
    expect(out.store['other']).toEqual({ saved: true });
    expect(out.store[CLIENTS_KEY]).toEqual(out.clientes);
    expect(out.store[OWN_DNS_KEY]).toEqual(out.dns);
    expect(out.store).not.toHaveProperty(BACKUP_STATUS_KEY);
  });
  it("keeps legacy accounts on their saved data", async () => {
    const db = accountDb(false);
    const out = await collectAccountBackup(db.client, "a");
    expect(out.clientes).toEqual([]);
    expect(db.reads.some((r) => r.table === "devices")).toBe(false);
  });
  it("paginates more than 1000 playlists and saved rows", async () => {
    const db = accountDb();
    db.tables['playlists'] = Array.from({ length: 1201 }, (_, i) => ({ ...db.tables['playlists']?.[0], id: `p${i}`, legacy_id: `list${i}` }));
    db.tables['user_store']?.push(...Array.from({ length: 1100 }, (_, i) => ({ user_id: "a", key: `key${i}`, value: i })));
    const out = await collectAccountBackup(db.client, "a");
    expect(out.clientes[0]?.playlists).toHaveLength(1201);
    expect(out.store['key1099']).toBe(1099);
  });
  it.each(["profiles", "user_store", "customers", "devices", "playlists", "own_dns"])("rejects %s read errors instead of producing empty data", async (table) => {
    const db = accountDb(); db.failures.add(table);
    await expect(collectAccountBackup(db.client, "a")).rejects.toThrow(`${table} failed`);
  });
  it("scopes every read to the requesting account", async () => {
    const db = accountDb();
    db.tables['devices']?.push({ ...db.tables['devices'][0], id: "foreign", reseller_id: "b" });
    db.tables['user_store']?.push({ user_id: "b", key: "private", value: "foreign" });
    const out = await collectAccountBackup(db.client, "a");
    expect(out.clientes).toHaveLength(1);
    expect(out.store).not.toHaveProperty("private");
    expect(db.reads.every((r) => r.filters.some(([key, value]) => ["id", "user_id", "reseller_id"].includes(key) && value === "a"))).toBe(true);
  });
  it("rejects a missing page rather than treating it as empty", async () => {
    await expect(readBackupPages(async () => ({ data: null, error: null }))).rejects.toThrow();
  });
});

describe("merge-only restore", () => {
  it("exports only own activation history and never changes settled activations on restore", async () => {
    const db = accountDb();
    const settled = [{ id: "paid-a", appName: "BOB PLAYER", mac: "AA:BB:CC:DD:EE:FF", activatedAt: "2026-11-20T00:00:00Z", salePrice: 11 }];
    db.tables['user_store']?.push({ user_id: "a", key: ACTIVATION_HISTORY_KEY, value: settled }, { user_id: "b", key: ACTIVATION_HISTORY_KEY, value: [{ id: "paid-b" }] });
    expect((await collectAccountBackup(db.client, "a")).store[ACTIVATION_HISTORY_KEY]).toEqual(settled);
    await restoreAccountBackup(db.client, "a", { store: { [ACTIVATION_HISTORY_KEY]: [{ ...settled[0], salePrice: 999 }, { id: "invented" }], other: { updated: true } } });
    expect((await collectAccountBackup(db.client, "a")).store[ACTIVATION_HISTORY_KEY]).toEqual(settled);
    expect(db.writes.some((write) => write.rows.some((row) => row['key'] === ACTIVATION_HISTORY_KEY))).toBe(false);
    expect((await collectAccountBackup(db.client, "a")).store['other']).toEqual({ updated: true });
  });
  it("restores activation settings by slug repeatedly without duplicating the 200 apps or dropping retired settings", async () => {
    const db = accountDb();
    const current = [...activationCatalog().map(({ slug, enabled, salePrice }) => ({ slug, enabled, salePrice })), { slug: "clouddy", enabled: true, salePrice: 50 }];
    db.tables['user_store']?.push({ user_id: "a", key: ACTIVATION_STORE_KEY, value: current });
    const incoming = { store: { [ACTIVATION_STORE_KEY]: [{ slug: "assist-pro", enabled: true, salePrice: 40 }] } };
    await restoreAccountBackup(db.client, "a", incoming);
    await restoreAccountBackup(db.client, "a", incoming);
    const rows = activationPreferences.parse((await collectAccountBackup(db.client, "a")).store[ACTIVATION_STORE_KEY]);
    expect(rows).toHaveLength(201);
    expect(rows.find((row) => row.slug === "assist-pro")).toEqual({ slug: "assist-pro", enabled: true, salePrice: 40 });
    expect(rows.find((row) => row.slug === "clouddy")).toEqual({ slug: "clouddy", enabled: true, salePrice: 50 });
    expect(activationCatalog(rows)).toHaveLength(200);
    expect(activationCatalog(rows).find((app) => app.slug === "assist-pro")).toMatchObject({ enabled: true, salePrice: 40 });
    expect(activationCatalog(rows).find((app) => app.slug === "nuvtv")).toMatchObject({ enabled: false, costPrice: 11, salePrice: 16 });
  });
  it("rejects malformed activation backup settings before any write", async () => {
    const db = accountDb();
    await expect(restoreAccountBackup(db.client, "a", { store: { [ACTIVATION_STORE_KEY]: [{ slug: "assist-pro", enabled: true, salePrice: -1 }] } })).rejects.toThrow();
    expect(db.writes).toEqual([]);
  });
  it("updates authoritative records and the mirror without deleting existing playlists", async () => {
    const db = accountDb();
    const current = await collectAccountBackup(db.client, "a");
    const tv = current.clientes[0];
    if (!tv) throw new Error("Missing fixture");
    await restoreAccountBackup(db.client, "a", { store: { [CLIENTS_KEY]: [{ ...tv, name: "Updated", playlists: [{ id: "new", name: "New", url: "https://example.test/new", status: "active" }] }], [OWN_DNS_KEY]: [{ id: "dns", name: "Updated DNS", url: "https://new.test" }], [BACKUP_STATUS_KEY]: { ok: true } } });
    const after = await collectAccountBackup(db.client, "a");
    expect(after.clientes[0]?.name).toBe("Updated");
    expect(after.clientes[0]?.playlists.map((p) => p.id)).toEqual(["list", "new"]);
    expect(after.dns[0]?.name).toBe("Updated DNS");
    expect(db.writes.find((w) => w.table === "user_store")?.rows.find((r) => r['key'] === CLIENTS_KEY)?.['value']).toMatchObject([{ name: "Updated" }]);
    expect(db.writes.every((w) => w.rows.every((r) => r['reseller_id'] === "a" || r['user_id'] === "a"))).toBe(true);
    expect(db.writes.some((w) => w.rows.some((r) => r['key'] === BACKUP_STATUS_KEY))).toBe(false);
  });
  it("denies restoration before writes when a saved key is forbidden", async () => {
    const db = accountDb(); db.deny();
    await expect(restoreAccountBackup(db.client, "a", { store: { other: "replacement" } })).rejects.toThrow("permissão");
    expect(db.writes).toEqual([]);
  });
  it("repeating the same restoration does not duplicate devices or playlists", async () => {
    const db = accountDb();
    const current = await collectAccountBackup(db.client, "a");
    await restoreAccountBackup(db.client, "a", current);
    await restoreAccountBackup(db.client, "a", current);
    expect(db.tables['devices']).toHaveLength(1);
    expect(db.tables['playlists']).toHaveLength(1);
    expect((await collectAccountBackup(db.client, "a")).clientes).toEqual(current.clientes);
  });
  it("retains legacy DNS storage without creating relational DNS before cutover", async () => {
    const db = accountDb(false);
    await restoreAccountBackup(db.client, "a", { store: { [OWN_DNS_KEY]: [{ id: "new", name: "Legacy", url: "https://legacy.test" }] } });
    expect(db.writes.some((w) => w.table === "own_dns")).toBe(false);
    expect((await collectAccountBackup(db.client, "a")).dns).toEqual([{ id: "new", name: "Legacy", url: "https://legacy.test" }]);
  });
  it("rejects malformed device data before writing", async () => {
    const db = accountDb();
    await expect(restoreAccountBackup(db.client, "a", { store: { [CLIENTS_KEY]: [{ id: "broken" }] } })).rejects.toThrow();
    expect(db.writes).toEqual([]);
  });
  it("does not mirror data if the authoritative save fails", async () => {
    const db = accountDb();
    const current = await collectAccountBackup(db.client, "a");
    // Fail a write after reads by wrapping the customers upsert.
    const from = db.client.from.bind(db.client);
    vi.spyOn(db.client, "from").mockImplementation((table) => {
      const query = from(table);
      if (table === "customers") vi.spyOn(query, "upsert").mockImplementation(() => { throw new Error("Write failed"); });
      return query;
    });
    await expect(restoreAccountBackup(db.client, "a", { store: { [CLIENTS_KEY]: current.clientes } })).rejects.toThrow("Write failed");
    expect(db.writes.some((w) => w.table === "user_store")).toBe(false);
  });
});