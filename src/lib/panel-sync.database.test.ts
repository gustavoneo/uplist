import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { beforeAll, afterAll, expect, it } from "vitest";
let db: PGlite;
const owner = "00000000-0000-4000-8000-000000000001";
const connection = "00000000-0000-4000-8000-000000000002";
beforeAll(async () => {
  db = new PGlite();
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role; CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('app.uid',true),'')::uuid $$;
    CREATE TABLE public.panel_servers(id uuid PRIMARY KEY,user_id uuid);
    INSERT INTO public.panel_servers VALUES ('${connection}','${owner}');`);
  await db.exec(readFileSync("drizzle/migrations/0046_panel_sync_cooldown.sql", "utf8"));
}, 30000);
afterAll(async () => { await db.close(); });
it("durably blocks repeated reservations and unlocks only after 30 minutes", async () => {
  const first = await db.query<{ result: { allowed: boolean; nextSyncAt: string } }>("SELECT reserve_panel_sync($1,$2) AS result", [owner, connection]);
  expect(first.rows[0]?.result.allowed).toBe(true);
  const interval = await db.query<{ seconds: number }>("SELECT round(extract(epoch FROM next_sync_at-clock_timestamp()))::int AS seconds FROM panel_sync_state");
  expect(interval.rows[0]?.seconds).toBe(1800);
  const blocked = await db.query<{ result: { allowed: boolean; nextSyncAt: string } }>("SELECT reserve_panel_sync($1,$2) AS result", [owner, connection]);
  expect(blocked.rows[0]?.result.allowed).toBe(false);
  expect(blocked.rows[0]?.result.nextSyncAt).toBe(first.rows[0]?.result.nextSyncAt);
  await db.exec("UPDATE panel_sync_state SET next_sync_at=clock_timestamp()-interval '1 millisecond'");
  const next = await db.query<{ result: { allowed: boolean } }>("SELECT reserve_panel_sync($1,$2) AS result", [owner, connection]);
  expect(next.rows[0]?.result.allowed).toBe(true);
});
it("rejects another owner and prevents browser reset of the lock", async () => {
  await expect(db.query("SELECT reserve_panel_sync($1,$2)", [crypto.randomUUID(), connection])).rejects.toThrow("Connection not found");
  await db.exec("SET ROLE authenticated");
  await expect(db.query("SELECT reserve_panel_sync($1,$2)", [owner, connection])).rejects.toThrow("permission denied");
  await expect(db.exec("UPDATE panel_sync_state SET next_sync_at=null")).rejects.toThrow("permission denied");
  await db.exec("RESET ROLE");
});
it("permits only one authentication recovery per 30 minutes independently of synchronization", async () => {
  const first = await db.query<{ result: { allowed: boolean } }>("SELECT reserve_panel_sync($1,$2,true) AS result", [owner, connection]);
  const second = await db.query<{ result: { allowed: boolean } }>("SELECT reserve_panel_sync($1,$2,true) AS result", [owner, connection]);
  expect(first.rows[0]?.result.allowed).toBe(true);
  expect(second.rows[0]?.result.allowed).toBe(false);
});