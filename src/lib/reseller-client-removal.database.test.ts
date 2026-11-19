import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, expect, it } from "vitest";
const owner = "00000000-0000-4000-8000-000000000001";
const master = "00000000-0000-4000-8000-000000000002";
const other = "00000000-0000-4000-8000-000000000003";
const client = "00000000-0000-4000-8000-000000000004";
let db: PGlite;
let mid: string;
let aid: string;
async function as(uid: string, sql: string, args: unknown[] = []) {
  await db.exec(`RESET ROLE; SELECT set_config('app.uid','${uid}',false); SET ROLE authenticated;`);
  try { return (await db.query(sql, args)).rows; } finally { await db.exec("RESET ROLE"); }
}
beforeAll(async () => {
  db = new PGlite();
  await db.exec(`CREATE ROLE authenticated; CREATE ROLE anon; CREATE ROLE service_role; CREATE SCHEMA auth;
    GRANT USAGE ON SCHEMA public,auth TO authenticated;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('app.uid',true),'')::uuid $$;
    CREATE FUNCTION public.is_uplist_owner() RETURNS boolean LANGUAGE sql AS $$ SELECT auth.uid()='${owner}'::uuid $$;`);
  await db.exec(readFileSync("drizzle/migrations/0029_reseller_module_structure.sql", "utf8"));
  const guard = readFileSync("drizzle/migrations/0030_reseller_invites.sql", "utf8");
  await db.exec(guard.slice(guard.indexOf("CREATE OR REPLACE FUNCTION public.reseller_account_guard()"), guard.indexOf("CREATE OR REPLACE FUNCTION public.reseller_send_invite")));
  await db.exec(readFileSync("drizzle/migrations/0044_commercial_plan_upgrades.sql", "utf8"));
  await db.exec(readFileSync("drizzle/migrations/0047_master_archive_client.sql", "utf8"));
  const m = await as(owner, "INSERT INTO reseller_masters(user_id) VALUES($1) RETURNING id", [master]) as { id: string }[];
  const row = m[0]; if (!row) throw new Error("Missing master"); mid = row.id;
  await as(owner, "INSERT INTO reseller_masters(user_id) VALUES($1)", [other]);
  const a = await as(owner, "INSERT INTO reseller_accounts(reseller_id,master_id,plan,status,valid_until) VALUES($1,$2,'pro','active','2027-01-01') RETURNING id", [client, mid]) as { id: string }[];
  const account = a[0]; if (!account) throw new Error("Missing account"); aid = account.id;
  await db.exec(`CREATE TABLE preservation_fixture(user_id uuid, payload jsonb); INSERT INTO preservation_fixture VALUES('${client}','{"login":true,"clients":2,"devices":3,"playlists":4}');`);
}, 30000);
afterAll(async () => { await db.close(); });
it("other Masters cannot remove someone else's client", async () => {
  await expect(as(other, "SELECT reseller_remove_client($1)", [aid])).rejects.toThrow("permissão");
});
it("ordinary clients cannot remove commercial accounts", async () => {
  await expect(as(client, "SELECT reseller_remove_client($1)", [aid])).rejects.toThrow("Master ativo");
});
it("active Master removal retains suspended commercial identity, data and balance", async () => {
  await as(master, "SELECT reseller_remove_client($1)", [aid]);
  expect(await as(master, "SELECT reseller_id,master_id,status,plan,valid_until::date::text AS expiry,archived_at IS NOT NULL AS archived FROM reseller_accounts WHERE id=$1", [aid])).toEqual([{ reseller_id: client, master_id: mid, status: "suspended", plan: "pro", expiry: "2027-01-01", archived: true }]);
  expect(await as(master, "SELECT balance FROM reseller_credit_wallets WHERE master_id=$1", [mid])).toEqual([{ balance: 0 }]);
  expect((await db.query("SELECT payload FROM preservation_fixture WHERE user_id=$1", [client])).rows).toEqual([{ payload: { login: true, clients: 2, devices: 3, playlists: 4 } }]);
});
it("removal can be repeated without changing its timestamp or refunding credits", async () => {
  const before = (await db.query("SELECT archived_at FROM reseller_accounts WHERE id=$1", [aid])).rows;
  await as(master, "SELECT reseller_remove_client($1)", [aid]);
  expect((await db.query("SELECT archived_at FROM reseller_accounts WHERE id=$1", [aid])).rows).toEqual(before);
});
it("archived clients cannot be reactivated or directly unarchived", async () => {
  await expect(as(master, "SELECT reseller_activate($1,'pro',$2)", [aid, crypto.randomUUID()])).rejects.toThrow("suspenso");
  await expect(as(owner, "UPDATE reseller_accounts SET archived_at=NULL,status='active' WHERE id=$1", [aid])).rejects.toThrow("excluído");
});
it("suspended Masters cannot remove clients", async () => {
  await as(owner, "UPDATE reseller_masters SET status='suspended' WHERE id=$1", [mid]);
  await expect(as(master, "SELECT reseller_remove_client($1)", [aid])).rejects.toThrow("Master ativo");
});
it("reproduces the previous deletion block when the only client is archived", async () => {
  await db.exec(readFileSync("drizzle/migrations/0034_owner_delete_master_commercial_history.sql", "utf8"));
  await expect(as(owner, "SELECT reseller_delete_master($1)", [mid])).rejects.toThrow("vinculados");
});
it("Owner can delete a zero-balance Master with only archived clients while retaining commercial suspension", async () => {
  await db.exec("ALTER TABLE reseller_masters ADD COLUMN app_device_limit integer DEFAULT 300; CREATE TABLE profiles(id uuid,email text); CREATE TABLE reseller_invites(id uuid,master_id uuid);");
  await db.exec(readFileSync("drizzle/migrations/0048_delete_master_with_archived_clients.sql", "utf8"));
  await expect(as(master, "SELECT reseller_delete_master($1)", [mid])).rejects.toThrow("Owner");
  await as(owner, "SELECT reseller_delete_master($1)", [mid]);
  expect((await db.query("SELECT id FROM reseller_masters WHERE id=$1", [mid])).rows).toEqual([]);
  expect((await db.query("SELECT reseller_id,former_master_id,status,plan,record->>'reseller_id' AS original_user FROM reseller_removed_accounts WHERE id=$1", [aid])).rows).toEqual([{ reseller_id: client, former_master_id: mid, status: "suspended", plan: "pro", original_user: client }]);
  const license = await as(client, "SELECT uplist_commercial_license() AS license,uplist_commercial_app_allowed() AS allowed") as { license: { model: string; status: string; valid: boolean }; allowed: boolean }[];
  expect(license[0]?.license).toMatchObject({ model: "commercial_reseller", status: "suspended", valid: false });
  expect(license[0]?.allowed).toBe(false);
  expect((await db.query("SELECT payload FROM preservation_fixture WHERE user_id=$1", [client])).rows).toEqual([{ payload: { login: true, clients: 2, devices: 3, playlists: 4 } }]);
  expect(await as(other, "SELECT id FROM reseller_removed_accounts")).toEqual([]);
});
it("non-archived clients still block Master deletion and preserve both records", async () => {
  const masters = await db.query<{ id: string }>("SELECT id FROM reseller_masters WHERE user_id=$1", [other]);
  const target = masters.rows[0]; if (!target) throw new Error("Missing other master");
  await as(owner, "INSERT INTO reseller_accounts(reseller_id,master_id,status) VALUES($1,$2,'pending')", ["00000000-0000-4000-8000-000000000005", target.id]);
  await expect(as(owner, "SELECT reseller_delete_master($1)", [target.id])).rejects.toThrow("vinculados");
  expect((await db.query("SELECT id FROM reseller_masters WHERE id=$1", [target.id])).rows).toHaveLength(1);
});
it("nonzero credits still block removal even when every client is archived", async () => {
  const rows = await as(owner, "INSERT INTO reseller_masters(user_id) VALUES($1) RETURNING id", ["00000000-0000-4000-8000-000000000006"]) as { id: string }[];
  const target = rows[0]; if (!target) throw new Error("Missing funded master");
  await db.query("UPDATE reseller_credit_wallets SET balance=1 WHERE master_id=$1", [target.id]);
  await expect(as(owner, "SELECT reseller_delete_master($1)", [target.id])).rejects.toThrow("créditos");
});