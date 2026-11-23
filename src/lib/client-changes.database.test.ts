import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { beforeAll, afterAll, expect, it } from "vitest";
let db: PGlite;
const uid = "11111111-1111-1111-1111-111111111111";
const change = (id: string, changes: Record<string, unknown>, before: Record<string, unknown> = {}, extra = {}) => ({ id, changes, before, playlists: [], ...extra });
const apply = (changes: unknown[]) => db.query("SELECT public.apply_client_changes($1::jsonb)", [JSON.stringify(changes)]);
beforeAll(async () => {
 db = new PGlite();
 await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE SCHEMA auth;
 CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('app.uid',true),'')::uuid $$;
 CREATE FUNCTION public.uplist_store_write_allowed(text) RETURNS boolean LANGUAGE sql AS $$ SELECT true $$;
 CREATE FUNCTION public.uplist_feature_enabled(text) RETURNS boolean LANGUAGE sql AS $$ SELECT true $$;
 CREATE TABLE customers(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),reseller_id uuid,name text,whatsapp text,notes text,person_key text,created_at timestamptz DEFAULT now(),UNIQUE(reseller_id,person_key));
 CREATE TABLE devices(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),reseller_id uuid,legacy_id text,customer_id uuid REFERENCES customers(id),app_id text,mac text,device_key text,notes text,last_access timestamptz,created_at timestamptz DEFAULT now());
 CREATE TABLE playlists(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),reseller_id uuid,legacy_id text,device_id uuid REFERENCES devices(id) ON DELETE CASCADE,name text,url text,pin text,locked boolean,status text,created_at timestamptz DEFAULT now());
 CREATE TABLE user_store(user_id uuid,key text,value jsonb,updated_at timestamptz,PRIMARY KEY(user_id,key));
 SELECT set_config('app.uid','${uid}',false);`);
 await db.exec(readFileSync("drizzle/migrations/0017_atomic_client_changes.sql", "utf8"));
 await db.exec(readFileSync("drizzle/migrations/0018_atomic_shared_customer_edits.sql", "utf8"));
 await apply([change("one", { name: "Ana", whatsapp: "21999999999", appId: "ibo-player", mac: "AA", key: "", lastAccess: 0 }, {}, { create: true }), change("two", { name: "Bia", appId: "ibo-player", mac: "BB", key: "", lastAccess: 0 }, {}, { create: true })]);
}, 30000);
afterAll(async () => { await db.close(); });
it("preserves independent edits made from stale tabs", async () => {
 await apply([change("one", { notes: "Sala" }, { notes: null })]);
 await apply([change("one", { key: "abc" }, { key: "" })]);
 const result = await db.query("SELECT notes,device_key FROM devices WHERE legacy_id='one'");
 expect(result.rows).toEqual([{ notes: "Sala", device_key: "abc" }]);
});
it("rolls the whole transaction back on a conflicting same-field edit", async () => {
 await expect(apply([change("two", { notes: "Never saved" }, { notes: null }), change("one", { notes: "Wrong" }, { notes: null })])).rejects.toThrow("outra aba");
 expect((await db.query("SELECT notes FROM devices WHERE legacy_id='two'")).rows).toEqual([{ notes: null }]);
});
it("does not delete unrelated devices absent from a change batch", async () => {
 await apply([change("one", { notes: "Quarto" }, { notes: "Sala" })]);
 expect((await db.query("SELECT count(*)::int AS count FROM devices")).rows).toEqual([{ count: 2 }]);
});
it("merges concurrent playlist additions instead of replacing the list", async () => {
 const p = (id: string) => ({ id, create: true, before: {}, changes: { name: id, url: id, status: "active" } });
 await apply([change("one", {}, {}, { playlists: [p("p1")] })]);
 await apply([change("one", {}, {}, { playlists: [p("p2")] })]);
 expect((await db.query("SELECT legacy_id FROM playlists ORDER BY legacy_id")).rows).toEqual([{ legacy_id: "p1" }, { legacy_id: "p2" }]);
});
it("deletes only an explicit playlist ID and mirrors committed authoritative data", async () => {
 await apply([change("one", {}, {}, { playlists: [{ id: "p1", remove: true, before: { url: "p1" }, changes: {} }] })]);
 expect((await db.query("SELECT legacy_id FROM playlists")).rows).toEqual([{ legacy_id: "p2" }]);
 const result = await db.query<{ value: { id: string; playlists: { id: string }[] }[] }>("SELECT value FROM user_store WHERE user_id=$1", [uid]);
 expect(result.rows[0]?.value).toHaveLength(2);
 expect(result.rows[0]?.value.find((c) => c.id === "one")?.playlists.map((p) => p.id)).toEqual(["p2"]);
});
it("rejects changes to another account even with a guessed device ID", async () => {
 await db.exec("SELECT set_config('app.uid','22222222-2222-2222-2222-222222222222',false)");
 await expect(apply([change("one", { notes: "Stolen" })])).rejects.toThrow("excluído");
 await db.exec(`SELECT set_config('app.uid','${uid}',false)`);
 expect((await db.query("SELECT notes FROM devices WHERE legacy_id='one'")).rows).toEqual([{ notes: "Quarto" }]);
});
it("deletes only the explicit device and its own children", async () => {
 await apply([change("one", {}, { notes: "Quarto" }, { remove: true })]);
 expect((await db.query("SELECT legacy_id FROM devices")).rows).toEqual([{ legacy_id: "two" }]);
 expect((await db.query("SELECT count(*)::int AS count FROM playlists")).rows).toEqual([{ count: 0 }]);
});
it("renames a person across multiple apps in a single transaction", async () => {
 await apply([change("three", { name: "Bia", appId: "bob-player", mac: "CC", key: "", lastAccess: 0 }, {}, { create: true })]);
 await apply([change("two", { whatsapp: "21988887777" }, { whatsapp: null }), change("three", { whatsapp: "21988887777" }, { whatsapp: null })]);
 await apply([change("two", { name: "Bia Silva" }, { name: "Bia" }), change("three", { name: "Bia Silva" }, { name: "Bia" })]);
 expect((await db.query("SELECT c.name FROM devices d JOIN customers c ON c.id=d.customer_id ORDER BY d.legacy_id")).rows).toEqual([{ name: "Bia Silva" }, { name: "Bia Silva" }]);
});
it("stores original trial names and mirrors them without rewriting symbols or punctuation", async () => {
 const names = ["⚡ TITAN PLAY ⚡", "🪒 Razor's 🪒", "🐎 Brasil + TV 🐎"];
 await apply([change("two", {}, {}, { playlists: names.map((name, i) => ({ id: `trial-name-${i}`, create: true, before: {}, changes: { name, url: `https://example.test/trial-${i}`, status: "active" } })) })]);
 const rows = await db.query<{ name: string }>("SELECT name FROM playlists WHERE legacy_id LIKE 'trial-name-%' ORDER BY legacy_id");
 expect(rows.rows.map((p) => p.name)).toEqual(names);
 const mirror = await db.query<{ value: { id: string; playlists: { id: string; name: string }[] }[] }>("SELECT value FROM user_store WHERE user_id=$1", [uid]);
 const mirrored = mirror.rows[0]?.value.find((c) => c.id === "two")?.playlists ?? [];
 expect(names.map((_, i) => mirrored.find((p) => p.id === `trial-name-${i}`)?.name)).toEqual(names);
});