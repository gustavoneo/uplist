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