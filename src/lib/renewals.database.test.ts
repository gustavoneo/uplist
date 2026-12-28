import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, expect, it } from "vitest";

let db: PGlite;
const mid = "00000000-0000-4000-8000-000000000001";
const aid = "00000000-0000-4000-8000-000000000002";
const cid = "00000000-0000-4000-8000-000000000003";
const oid = "00000000-0000-4000-8000-000000000004";
const request = "00000000-0000-4000-8000-000000000005";
const source = readFileSync("drizzle/migrations/0050_master_client_pix.sql", "utf8");
function originalFunction(name: string) {
  const start = source.indexOf(`CREATE OR REPLACE FUNCTION public.${name}(`);
  const end = source.indexOf("END $$;", start);
  if (start < 0 || end < 0) throw new Error(`Missing ${name}`);
  return source.slice(start, end + "END $$;".length);
}
beforeAll(async () => {
  db = new PGlite();
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
    CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT '${cid}'::uuid $$;
    CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql AS $$ SELECT current_setting('test.role',true) $$;
    SELECT set_config('test.role','service_role',false);
    CREATE TABLE reseller_masters(id uuid PRIMARY KEY,status text);
    CREATE TABLE reseller_credit_wallets(id uuid PRIMARY KEY,master_id uuid,balance integer,updated_at timestamptz);
    CREATE TABLE reseller_accounts(id uuid PRIMARY KEY,master_id uuid,reseller_id uuid,status text,plan text,valid_until timestamptz);
    CREATE TABLE reseller_credit_transactions(master_id uuid,amount integer,balance_after integer,operation text,description text,reference_id text,request_id uuid,requested_plan text,resulting_valid_until timestamptz);
    CREATE TABLE reseller_master_pix_settings(master_id uuid,enabled boolean,token_ciphertext text,price_start_cents integer,price_pro_cents integer,price_master_cents integer);
    CREATE TABLE reseller_client_pix_orders(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),master_id uuid,account_id uuid,client_id uuid,plan text,amount_cents integer,request_id uuid,status text DEFAULT 'pending',external_id text,pix_code text,pix_expires_at timestamptz,paid_at timestamptz,result jsonb);
    CREATE FUNCTION reseller_plan_cost(text) RETURNS integer LANGUAGE sql AS $$ SELECT CASE $1 WHEN 'start' THEN 1 WHEN 'pro' THEN 2 WHEN 'master' THEN 3 END $$;
    CREATE FUNCTION reseller_plan_charge(reseller_accounts,text) RETURNS integer LANGUAGE sql AS $$ SELECT reseller_plan_cost($2) $$;
    INSERT INTO reseller_masters VALUES('${mid}','active');
    INSERT INTO reseller_credit_wallets VALUES('${mid}','${mid}',10,now());
    INSERT INTO reseller_accounts VALUES('${aid}','${mid}','${cid}','active','start','2027-01-28T12:00:00Z');
    INSERT INTO reseller_master_pix_settings VALUES('${mid}',true,'fixture',1000,2000,3000);
    INSERT INTO reseller_client_pix_orders(id,master_id,account_id,client_id,plan,amount_cents,request_id,pix_expires_at) VALUES('${oid}','${mid}','${aid}','${cid}','start',1000,'${request}',now()+interval '30 minutes');`);
  for (const name of ["reseller_activate_for_master", "reseller_client_request_pix", "reseller_client_record_payment"]) await db.exec(originalFunction(name));
  await db.exec(readFileSync("supabase/migrations/20261228150320_3ce23530-7af4-4775-9155-b76a719a7bc3.sql", "utf8"));
  await db.exec(readFileSync("supabase/migrations/20261228150409_0d069df1-c0ab-4e33-888b-ca1e4c5dcef7.sql", "utf8"));
  await db.exec(readFileSync("supabase/migrations/20261228150813_e56dfba7-61c5-4384-bc3a-a963a0899b10.sql", "utf8"));
  await db.exec(readFileSync("supabase/migrations/20261228150901_a159e542-8bf0-4462-9e4d-20586834969b.sql", "utf8"));
}, 30000);
afterAll(async () => { await db?.close(); });
const scalar = async (sql: string) => (await db.query<Record<string, unknown>>(sql)).rows[0]?.["value"];
it("starts enabled for old Central responses, with authenticated read-only access", async () => {
  expect(await scalar("select renewals_enabled as value from central_renewal_state")).toBe(true);
  expect(await scalar("select has_table_privilege('authenticated','central_renewal_state','SELECT') as value")).toBe(true);
  expect(await scalar("select has_table_privilege('authenticated','central_renewal_state','UPDATE') as value")).toBe(false);
});
it("blocks new renewal Pix through the direct database function", async () => {
  await db.exec("select central_set_renewals(false,'2090-01-01')");
  await expect(db.query(`select reseller_client_request_pix('start','${request}')`)).rejects.toThrow("Renovações desativadas pelo administrador.");
});
it("blocks manual extensions but preserves access and the current expiry", async () => {
  await expect(db.exec(`update reseller_accounts set valid_until=valid_until+interval '30 days' where id='${aid}'`)).rejects.toThrow("Renovações desativadas pelo administrador.");
  expect(await scalar(`select status as value from reseller_accounts where id='${aid}'`)).toBe("active");
  expect(String(await scalar(`select valid_until::text as value from reseller_accounts where id='${aid}'`))).toContain("2027-01-28");
});
it("blocks credit renewal transactionally, without losing credits or changing history", async () => {
  await expect(db.query(`select reseller_activate_for_master('${mid}','${aid}','start','${request}')`)).rejects.toThrow("Renovações desativadas pelo administrador.");
  expect(await scalar("select balance as value from reseller_credit_wallets")).toBe(10);
  expect(await scalar("select count(*)::int as value from reseller_credit_transactions")).toBe(0);
});
it("records an old approved payment during the block without extending or debiting credits", async () => {
  expect(await scalar(`select reseller_client_record_payment('${oid}','123',1000,true,false,'pix',now()) as value`)).toBe("paid_unfulfilled");
  expect(await scalar(`select status as value from reseller_client_pix_orders where id='${oid}'`)).toBe("paid_unfulfilled");
  expect(await scalar(`select result->>'error' as value from reseller_client_pix_orders where id='${oid}'`)).toBe("Renovações desativadas pelo administrador.");
  expect(await scalar("select balance as value from reseller_credit_wallets")).toBe(10);
  expect(String(await scalar("select valid_until::text as value from reseller_accounts"))).toContain("2027-01-28");
});
it("does not allow an older response to undo the administrator block", async () => {
  await db.exec("select central_set_renewals(true,'2089-12-31')");
  expect(await scalar("select renewals_enabled as value from central_renewal_state")).toBe(false);
});
it("restores new renewals automatically, keeping the old paid order idempotent", async () => {
  await db.exec("select central_set_renewals(true,'2090-01-02')");
  await db.query(`select reseller_activate_for_master('${mid}','${aid}','start','00000000-0000-4000-8000-000000000006')`);
  expect(await scalar("select balance as value from reseller_credit_wallets")).toBe(9);
  expect(await scalar(`select reseller_client_record_payment('${oid}','123',1000,true,false,'pix',now()) as value`)).toBe("paid_unfulfilled");
  expect(await scalar("select balance as value from reseller_credit_wallets")).toBe(9);
});