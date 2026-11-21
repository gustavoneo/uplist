import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { beforeAll, afterAll, expect, it } from "vitest";

const owner = "00000000-0000-4000-8000-000000000001";
const willian = "00000000-0000-4000-8000-000000000002";
const julio = "00000000-0000-4000-8000-000000000003";
const outsider = "00000000-0000-4000-8000-000000000004";
const client = "00000000-0000-4000-8000-000000000005";
let db: PGlite;
let parentId: string;
let subId: string;
async function as<T>(uid: string, sql: string, params: unknown[] = []) {
  await db.query("select set_config('app.uid',$1,false)", [uid]);
  await db.exec("SET ROLE authenticated");
  try { return (await db.query<T>(sql, params)).rows; }
  finally { await db.exec("RESET ROLE"); }
}
beforeAll(async () => {
  db = new PGlite();
  await db.exec(`CREATE ROLE authenticated; CREATE ROLE anon; CREATE ROLE service_role;
    CREATE SCHEMA auth; GRANT USAGE ON SCHEMA auth,public TO authenticated,anon;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('app.uid',true),'')::uuid $$;
    CREATE TABLE profiles(id uuid primary key,email text);
    CREATE FUNCTION is_uplist_owner() RETURNS boolean LANGUAGE sql AS $$ SELECT auth.uid()='${owner}'::uuid $$;`);
  await db.exec(readFileSync("drizzle/migrations/0029_reseller_module_structure.sql", "utf8"));
  await db.exec(`ALTER TABLE reseller_masters ADD parent_master_id uuid, ADD display_name text;
    ALTER TABLE reseller_accounts ADD display_name text, ADD contact_phone text, ADD trial_until timestamptz, ADD archived_at timestamptz;`);
  const old = readFileSync("drizzle/migrations/0031_commercial_license_separation.sql", "utf8");
  const adjustment = old.match(/CREATE OR REPLACE FUNCTION public.reseller_adjust_credits[\s\S]*?END \$\$;/)?.[0];
  if (!adjustment) throw new Error("Missing authoritative adjustment function");
  await db.exec(adjustment);
  await db.exec(readFileSync("drizzle/migrations/0066_parent_master_client_directory.sql", "utf8"));
  const [parent] = await as<{ id: string }>(owner, "INSERT INTO reseller_masters(user_id,display_name) VALUES ($1,'Willian') RETURNING id", [willian]);
  if (!parent) throw new Error("Parent fixture missing");
  parentId = parent.id;
  const [sub] = await as<{ id: string }>(owner, "INSERT INTO reseller_masters(user_id,display_name,parent_master_id) VALUES ($1,'Júlio',$2) RETURNING id", [julio,parentId]);
  if (!sub) throw new Error("Sub fixture missing");
  subId = sub.id;
  await db.query("INSERT INTO profiles VALUES ($1,'cliente@example.test')", [client]);
  await as(owner, "INSERT INTO reseller_accounts(reseller_id,master_id,display_name,contact_phone) VALUES ($1,$2,'Cliente do Júlio','11999999999')", [client,subId]);
}, 30000);
afterAll(async () => { await db.close(); });

it("Willian sees Júlio's client and responsible sub-revenda, without gaining write access", async () => {
  const [row] = await as<{ clients: Array<{ name: string; responsibleName: string; email: string }> }>(willian, "SELECT reseller_sub_client_directory() AS clients");
  expect(row?.clients).toHaveLength(1);
  expect(row?.clients[0]).toMatchObject({ name: "Cliente do Júlio", responsibleName: "Júlio", email: "cliente@example.test" });
  const changed = await as(willian, "UPDATE reseller_accounts SET display_name='changed' WHERE reseller_id=$1 RETURNING id", [client]);
  expect(changed).toHaveLength(0);
});
it("other Masters, the client and anonymous users cannot read Júlio's client directory", async () => {
  for (const uid of [outsider, client, julio]) {
    expect(await as(uid, "SELECT reseller_sub_client_directory() AS clients")).toEqual([{ clients: [] }]);
  }
  await db.exec("SET ROLE anon");
  try { await expect(db.query("SELECT reseller_sub_client_directory()")).rejects.toThrow("permission denied"); }
  finally { await db.exec("RESET ROLE"); }
});
it("a suspended parent cannot consult the sub-revenda's clients", async () => {
  await as(owner, "UPDATE reseller_masters SET status='suspended' WHERE id=$1", [parentId]);
  expect(await as(willian, "SELECT reseller_sub_client_directory() AS clients")).toEqual([{ clients: [] }]);
  await as(owner, "UPDATE reseller_masters SET status='active' WHERE id=$1", [parentId]);
});
it("Owner can recharge Júlio once without debiting Willian", async () => {
  const request = crypto.randomUUID();
  for (let i = 0; i < 2; i++) {
    expect(await as(owner, "SELECT reseller_adjust_credits($1,5,'',$2) AS balance", [subId,request])).toEqual([{ balance: 5 }]);
  }
  expect((await db.query("SELECT balance FROM reseller_credit_wallets WHERE master_id=$1", [parentId])).rows).toEqual([{ balance: 0 }]);
  expect((await db.query("SELECT count(*)::int AS n FROM reseller_credit_transactions WHERE master_id=$1", [subId])).rows).toEqual([{ n: 1 }]);
});
it("Willian and Júlio cannot use Owner recharge", async () => {
  for (const uid of [willian, julio]) {
    await expect(as(uid, "SELECT reseller_adjust_credits($1,5,'',$2)", [subId,crypto.randomUUID()])).rejects.toThrow("Owner");
  }
});