import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, expect, it } from "vitest";

const owner = "00000000-0000-4000-8000-000000000001";
const master = "00000000-0000-4000-8000-000000000002";
const other = "00000000-0000-4000-8000-000000000003";
const client = "00000000-0000-4000-8000-000000000004";
let db: PGlite;
let masterId: string;
let accountId: string;
async function as(uid: string, sql: string, params: unknown[] = []) {
  await db.exec(`RESET ROLE; SELECT set_config('app.uid','${uid}',false); SET ROLE authenticated;`);
  try { return (await db.query<{ id?: unknown }>(sql, params)).rows; } finally { await db.exec("RESET ROLE"); }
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
  await db.exec("ALTER TABLE reseller_masters ADD COLUMN display_name text, ADD COLUMN contact_phone text; ALTER TABLE reseller_accounts ADD COLUMN display_name text, ADD COLUMN contact_phone text;");
  const [m] = await as(owner, "INSERT INTO reseller_masters(user_id) VALUES($1) RETURNING id", [master]);
  if (!m || typeof m.id !== "string") throw new Error("Missing Master fixture");
  masterId = m.id;
  await as(owner, "INSERT INTO reseller_masters(user_id) VALUES($1)", [other]);
  const [a] = await as(owner, "INSERT INTO reseller_accounts(reseller_id,master_id,plan,status,valid_until) VALUES($1,$2,'pro','active','2027-01-01') RETURNING id", [client, masterId]);
  if (!a || typeof a.id !== "string") throw new Error("Missing client fixture");
  accountId = a.id;
}, 30000);
afterAll(async () => { await db.close(); });
it("Owner can edit Master name and phone with saved readback", async () => {
  await as(owner, "UPDATE reseller_masters SET display_name='Master Editado',contact_phone='8592173306' WHERE id=$1", [masterId]);
  expect(await as(owner, "SELECT display_name,contact_phone FROM reseller_masters WHERE id=$1", [masterId])).toEqual([{ display_name: "Master Editado", contact_phone: "8592173306" }]);
});
it("Master cannot edit Master contacts", async () => {
  expect(await as(master, "UPDATE reseller_masters SET display_name='Intruso' WHERE id=$1 RETURNING id", [masterId])).toEqual([]);
});
it("active Master edits only its linked client and preserves license and zero balance", async () => {
  await as(master, "UPDATE reseller_accounts SET display_name='Cliente Editado',contact_phone='11987654321' WHERE id=$1", [accountId]);
  expect(await as(master, "SELECT display_name,contact_phone,plan,status,valid_until::date::text AS expiry,master_id,reseller_id FROM reseller_accounts WHERE id=$1", [accountId])).toEqual([{ display_name: "Cliente Editado", contact_phone: "11987654321", plan: "pro", status: "active", expiry: "2027-01-01", master_id: masterId, reseller_id: client }]);
  expect(await as(master, "SELECT balance FROM reseller_credit_wallets WHERE master_id=$1", [masterId])).toEqual([{ balance: 0 }]);
});
it("another Master cannot edit this client", async () => {
  expect(await as(other, "UPDATE reseller_accounts SET display_name='Intruso' WHERE id=$1 RETURNING id", [accountId])).toEqual([]);
});
it("ordinary client cannot edit commercial contact details", async () => {
  expect(await as(client, "UPDATE reseller_accounts SET display_name='Intruso' WHERE id=$1 RETURNING id", [accountId])).toEqual([]);
});
it("suspended Master cannot edit its clients", async () => {
  await as(owner, "UPDATE reseller_masters SET status='suspended' WHERE id=$1", [masterId]);
  expect(await as(master, "UPDATE reseller_accounts SET display_name='Intruso' WHERE id=$1 RETURNING id", [accountId])).toEqual([]);
});