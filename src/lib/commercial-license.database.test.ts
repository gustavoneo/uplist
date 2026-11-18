import postgres from "postgres";
import { readFileSync } from "node:fs";
import { beforeAll, afterAll, expect, it } from "vitest";

// Opt-in real PostgreSQL suite: a unique isolated schema, no production account/wallet mutations.
const enabled = process.env['RUN_COMMERCIAL_DATABASE_TESTS'] === "1" && !!process.env['SUPABASE_DB_URL'];
const test = enabled ? it : it.skip;
const schema = `commercial_test_${crypto.randomUUID().replaceAll("-", "")}`;
const O = "00000000-0000-4000-8000-000000000001", M = "00000000-0000-4000-8000-000000000002", R = "00000000-0000-4000-8000-000000000003", D = "00000000-0000-4000-8000-000000000004", M2 = "00000000-0000-4000-8000-000000000005", R2 = "00000000-0000-4000-8000-000000000006";
let sql: ReturnType<typeof postgres>;
let master: string, account: string;
let initialized = false;
const rewrite = (text: string) => text.replaceAll("public.", `${schema}.`).replaceAll("search_path=public", `search_path=${schema}`).replaceAll("search_path TO 'public'", `search_path TO '${schema}'`).replaceAll("auth.uid()", `${schema}.test_uid()`);
async function as(uid: string, query: string, params: (string | number | null)[] = []) {
  return sql.begin(async (tx) => {
    await tx.unsafe(`select set_config('commercial.uid',$1,true)`, [uid]);
    await tx.unsafe("SET LOCAL ROLE authenticated");
    return tx.unsafe(rewrite(query), params);
  });
}
async function fixture(query: string, params: (string | number | null)[] = []) {
  return sql.begin(async (tx) => {
    await tx.unsafe("select set_config('commercial.uid',$1,true)", [O]);
    return tx.unsafe(query, params);
  });
}
const balance = async () => Number((await sql.unsafe(`SELECT balance FROM ${schema}.reseller_credit_wallets WHERE master_id=$1`, [master]))[0]?.['balance']);
const reset = async (credits: number) => {
  await sql.unsafe(`UPDATE ${schema}.reseller_credit_wallets SET balance=$1 WHERE master_id=$2`, [credits, master]);
  await fixture(`UPDATE ${schema}.reseller_accounts SET status='pending',valid_until=null WHERE id=$1`, [account]);
};

beforeAll(async () => {
  if (!enabled) return;
  sql = postgres(process.env['SUPABASE_DB_URL'] ?? "", { max: 5, onnotice: () => {}, connect_timeout: 15 });
  await sql.unsafe(`CREATE SCHEMA ${schema}; GRANT USAGE ON SCHEMA ${schema} TO authenticated,service_role;
    CREATE FUNCTION ${schema}.test_uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('commercial.uid',true),'')::uuid $$;
    CREATE TABLE ${schema}.profiles(id uuid PRIMARY KEY,email text);
    CREATE TABLE ${schema}.user_roles(user_id uuid,role text);
    INSERT INTO ${schema}.profiles VALUES ('${O}','owner@test'),('${M}','master@test'),('${R}','reseller@test'),('${D}','direct@test'),('${M2}','othermaster@test'),('${R2}','otherreseller@test');
    INSERT INTO ${schema}.user_roles VALUES ('${O}','owner');
    CREATE FUNCTION ${schema}.is_uplist_owner() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=${schema} AS $$ SELECT EXISTS(SELECT 1 FROM ${schema}.user_roles WHERE user_id=${schema}.test_uid() AND role='owner') $$;
    CREATE TABLE ${schema}.admin_user_features(user_id uuid,area text,enabled boolean);
    CREATE TABLE ${schema}.admin_area_settings(area text,enabled boolean);
    CREATE TABLE ${schema}.customers(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),reseller_id uuid);
    CREATE TABLE ${schema}.devices(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),legacy_id text,reseller_id uuid,UNIQUE(reseller_id,legacy_id));
    CREATE TABLE ${schema}.playlists(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),reseller_id uuid);
    CREATE TABLE ${schema}.own_dns(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),reseller_id uuid);
    CREATE TABLE ${schema}.panel_servers(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid);
    CREATE TABLE ${schema}.panel_connections(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid);
    CREATE TABLE ${schema}.panel_credentials(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid);
    CREATE TABLE ${schema}.user_store(user_id uuid,key text,value jsonb,PRIMARY KEY(user_id,key));`);
  initialized = true;
  for (const table of ["customers", "devices", "playlists", "own_dns", "panel_servers", "panel_connections", "panel_credentials", "user_store"]) {
    const owner = ["customers", "devices", "playlists", "own_dns"].includes(table) ? "reseller_id" : "user_id";
    await sql.unsafe(`GRANT SELECT,INSERT,UPDATE,DELETE ON ${schema}.${table} TO authenticated; ALTER TABLE ${schema}.${table} ENABLE ROW LEVEL SECURITY; CREATE POLICY own ON ${schema}.${table} FOR ALL TO authenticated USING(${owner}=${schema}.test_uid()) WITH CHECK(${owner}=${schema}.test_uid());`);
  }
  for (const file of ["0029_reseller_module_structure.sql", "0030_reseller_invites.sql", "0031_commercial_license_separation.sql", "0032_commercial_suspension_cancel_guard.sql"]) await sql.unsafe(rewrite(readFileSync(`drizzle/migrations/${file}`, "utf8")));
  master = String((await as(O, "INSERT INTO public.reseller_masters(user_id) VALUES($1) RETURNING id", [M]))[0]?.['id']);
  await as(O, "INSERT INTO public.reseller_masters(user_id) VALUES($1)", [M2]);
  const invite = (await as(M, "SELECT public.reseller_send_invite('reseller@test') AS id"))[0]?.['id'];
  await as(R, "SELECT public.reseller_respond_invite($1,true)", [String(invite)]);
  account = String((await as(R, "SELECT id FROM public.reseller_accounts"))[0]?.['id']);
}, 60000);
afterAll(async () => {
  if (!enabled || !sql) return;
  if (initialized) await sql.unsafe(`DROP SCHEMA ${schema} CASCADE`);
  await sql.end();
});

test("OWNER gets app access without a direct license", async () => { expect((await as(O, "SELECT public.uplist_commercial_license() AS l"))[0]?.['l']).toMatchObject({ model: "owner", valid: true }); });
test("active zero-balance Master has management but not free app access", async () => {
  await reset(0);
  expect((await as(M, "SELECT public.uplist_commercial_license() AS l"))[0]?.['l']).toMatchObject({ model: "commercial_master", scope: "management", valid: true });
  expect((await as(M, "SELECT public.uplist_commercial_app_allowed() AS ok"))[0]?.['ok']).toBe(false);
});
test("direct accounts still select the unchanged direct-license flow", async () => { expect((await as(D, "SELECT public.uplist_commercial_license() AS l"))[0]?.['l']).toBeNull(); });
test("acceptance creates pending license without validity or debit", async () => { expect((await as(R, "SELECT status,valid_until FROM public.reseller_accounts"))[0]).toMatchObject({ status: "pending", valid_until: null }); expect(await balance()).toBe(0); });
test.each([["start", 1, 50], ["pro", 2, 300], ["master", 3, null]])("%s consumes exactly %i credits and sets cap %s for 30 days", async (plan, cost, cap) => {
  await reset(10);
  await as(M, "SELECT public.reseller_activate($1,$2,$3)", [account, String(plan), crypto.randomUUID()]);
  expect(await balance()).toBe(10-Number(cost));
  expect((await as(R, "SELECT public.uplist_commercial_license() AS l"))[0]?.['l']).toMatchObject({ valid: true, device_limit: cap });
  expect(Number((await as(R, "SELECT round(extract(epoch FROM valid_until-now())/86400)::int AS days FROM public.reseller_accounts"))[0]?.['days'])).toBe(30);
});
test("renewal extends future expiry by 30 days", async () => {
  await reset(5);
  await as(M, "SELECT public.reseller_activate($1,'start',$2)", [account, crypto.randomUUID()]);
  await as(M, "SELECT public.reseller_activate($1,'start',$2)", [account, crypto.randomUUID()]);
  expect(Number((await as(R, "SELECT round(extract(epoch FROM valid_until-now())/86400)::int AS days FROM public.reseller_accounts"))[0]?.['days'])).toBe(60);
});
test("expired renewal starts 30 days from now", async () => {
  await fixture(`UPDATE ${schema}.reseller_accounts SET valid_until=now()-interval '10 days',status='expired' WHERE id=$1`, [account]);
  await as(M, "SELECT public.reseller_activate($1,'start',$2)", [account, crypto.randomUUID()]);
  expect(Number((await as(R, "SELECT round(extract(epoch FROM valid_until-now())/86400)::int AS days FROM public.reseller_accounts"))[0]?.['days'])).toBe(30);
});
test("expired/pending/suspended reseller cannot write protected data", async () => {
  for (const status of ["expired", "pending", "suspended"]) {
    await fixture(`UPDATE ${schema}.reseller_accounts SET status=$1,valid_until=now()-interval '1 day' WHERE id=$2`, [status, account]);
    expect((await as(R, "SELECT public.uplist_commercial_app_allowed() AS ok"))[0]?.['ok']).toBe(false);
    await expect(as(R, "INSERT INTO public.customers(reseller_id) VALUES($1)", [R])).rejects.toThrow();
  }
});
test("suspended Master cannot invite, activate, cancel or request credits", async () => {
  const iid = String((await as(M, "SELECT public.reseller_send_invite('direct@test') AS id"))[0]?.['id']);
  await as(O, "UPDATE public.reseller_masters SET status='suspended' WHERE id=$1", [master]);
  for (const [query, params] of [["SELECT public.reseller_send_invite('otherreseller@test')", []], ["SELECT public.reseller_activate($1,'start',$2)", [account, crypto.randomUUID()]], ["SELECT public.reseller_cancel_invite($1)", [iid]], ["SELECT public.reseller_request_credits(5,$1)", [crypto.randomUUID()]]] as [string,string[]][]) await expect(as(M,query,params)).rejects.toThrow();
  expect(await as(M,"SELECT balance FROM public.reseller_credit_wallets")).toHaveLength(1);
  await as(O, "UPDATE public.reseller_masters SET status='active' WHERE id=$1", [master]);
});
test("Master request prices are fixed and Owner confirmation credits once", async () => {
  await reset(0);
  const id = crypto.randomUUID();
  const oid = String((await as(M,"SELECT public.reseller_request_credits(5,$1) AS id",[id]))[0]?.['id']);
  expect((await as(M,"SELECT credits_count,amount_cents FROM public.reseller_credit_orders WHERE id=$1",[oid]))[0]).toMatchObject({credits_count:5,amount_cents:7500});
  await expect(as(M,"SELECT public.reseller_confirm_order($1)",[oid])).rejects.toThrow();
  await as(O,"SELECT public.reseller_confirm_order($1)",[oid]); await as(O,"SELECT public.reseller_confirm_order($1)",[oid]);
  expect(await balance()).toBe(5);
});
test("cross-Master wallets and other reseller rows remain invisible", async () => {
  expect(await as(M2,"SELECT id FROM public.reseller_accounts")).toHaveLength(0);
  expect(await as(R2,"SELECT id FROM public.reseller_accounts")).toHaveLength(0);
  await expect(as(M2,"SELECT public.reseller_activate($1,'start',$2)",[account,crypto.randomUUID()])).rejects.toThrow();
});
test("mismatched duplicate activation or adjustment is rejected", async () => {
  await reset(5); const id=crypto.randomUUID();
  await as(M,"SELECT public.reseller_activate($1,'start',$2)",[account,id]);
  await expect(as(M,"SELECT public.reseller_activate($1,'pro',$2)",[account,id])).rejects.toThrow();
  await expect(as(O,"SELECT public.reseller_adjust_credits($1,1,'wrong operation',$2)",[master,id])).rejects.toThrow();
  expect(await balance()).toBe(4);
});
test("real concurrent duplicate activations debit only once", async () => {
  await reset(1); const id=crypto.randomUUID();
  await Promise.all([as(M,"SELECT public.reseller_activate($1,'start',$2)",[account,id]),as(M,"SELECT public.reseller_activate($1,'start',$2)",[account,id])]);
  expect(await balance()).toBe(0);
  expect(Number((await sql.unsafe(`SELECT count(*) AS n FROM ${schema}.reseller_credit_transactions WHERE request_id=$1`,[id]))[0]?.['n'])).toBe(1);
});
test("real concurrent distinct spends cannot make the wallet negative", async () => {
  await reset(1);
  const results=await Promise.allSettled([as(M,"SELECT public.reseller_activate($1,'start',$2)",[account,crypto.randomUUID()]),as(M,"SELECT public.reseller_activate($1,'start',$2)",[account,crypto.randomUUID()])]);
  expect(results.filter((r)=>r.status==='fulfilled')).toHaveLength(1); expect(await balance()).toBe(0);
});
test.each([["start",50],["pro",300]])("%s caps concurrent device creation at %i", async(plan,cap)=>{
  await reset(10); await as(M,"SELECT public.reseller_activate($1,$2,$3)",[account,plan,crypto.randomUUID()]);
  await sql.unsafe(`DELETE FROM ${schema}.devices WHERE reseller_id=$1`,[R]);
  await sql.unsafe(`INSERT INTO ${schema}.devices(reseller_id,legacy_id) SELECT $1,'seed-'||n FROM generate_series(1,$2) n`,[R,cap-1]);
  const results=await Promise.allSettled([as(R,"INSERT INTO public.devices(reseller_id,legacy_id) VALUES($1,'new-a')",[R]),as(R,"INSERT INTO public.devices(reseller_id,legacy_id) VALUES($1,'new-b')",[R])]);
  expect(results.filter((r)=>r.status==='fulfilled')).toHaveLength(1);
  expect(Number((await as(R,"SELECT count(*) AS n FROM public.devices"))[0]?.['n'])).toBe(cap);
});
test("existing over-cap devices can be corrected but not increased",async()=>{
  await fixture(`UPDATE ${schema}.reseller_accounts SET plan='pro' WHERE id=$1`,[account]);
  await fixture(`UPDATE ${schema}.reseller_accounts SET plan='start' WHERE id=$1`,[account]);
  await as(R,"UPDATE public.devices SET legacy_id=legacy_id WHERE reseller_id=$1",[R]);
  await expect(as(R,"INSERT INTO public.devices(reseller_id,legacy_id) VALUES($1,'extra')",[R])).rejects.toThrow();
});
test("legacy mirror cannot bypass the device cap",async()=>{
  const value=JSON.stringify(Array.from({length:51},(_,i)=>({id:`unregistered-${i}`})));
  await expect(as(R,"INSERT INTO public.user_store(user_id,key,value) VALUES($1,'toolpro.clients',$2::jsonb)",[R,value])).rejects.toThrow();
});
test("Master plan allows more than 300 devices without granting a Master role", async () => {
  await reset(5); await as(M,"SELECT public.reseller_activate($1,'master',$2)",[account,crypto.randomUUID()]);
  await as(R,"INSERT INTO public.devices(reseller_id,legacy_id) SELECT $1,'unlimited-'||n FROM generate_series(1,310) n",[R]);
  expect(Number((await as(R,"SELECT count(*) AS n FROM public.devices"))[0]?.['n'])).toBeGreaterThan(300);
  expect(await as(R,"SELECT id FROM public.reseller_masters")).toHaveLength(0);
  expect(await as(R,"SELECT id FROM public.reseller_credit_wallets")).toHaveLength(0);
});
test("renewal remains blocked for an individually suspended Reseller", async () => {
  await fixture(`UPDATE ${schema}.reseller_accounts SET status='suspended' WHERE id=$1`,[account]);
  const before=await balance();
  await expect(as(M,"SELECT public.reseller_activate($1,'start',$2)",[account,crypto.randomUUID()])).rejects.toThrow("suspenso");
  expect(await balance()).toBe(before);
});
test("pending Reseller retains onboarding recovery but cannot read device data",async()=>{
  await fixture(`UPDATE ${schema}.reseller_accounts SET status='pending' WHERE id=$1`,[account]);
  expect(await as(R,"SELECT id FROM public.devices")).toHaveLength(0);
  await as(R,"INSERT INTO public.user_store(user_id,key,value) VALUES($1,'uplist.onboarding-acknowledgement','{}') ON CONFLICT(user_id,key) DO UPDATE SET value='{}'",[R]);
  expect(await as(R,"SELECT key FROM public.user_store WHERE key='uplist.onboarding-acknowledgement'")).toHaveLength(1);
});
test("concurrent order confirmation credits once",async()=>{
  await reset(0);
  const oid=String((await as(M,"SELECT public.reseller_request_credits(10,$1) AS id",[crypto.randomUUID()]))[0]?.['id']);
  await Promise.all([as(O,"SELECT public.reseller_confirm_order($1)",[oid]),as(O,"SELECT public.reseller_confirm_order($1)",[oid])]);
  expect(await balance()).toBe(10);
  expect(Number((await sql.unsafe(`SELECT count(*) AS n FROM ${schema}.reseller_credit_transactions WHERE reference_id=$1 AND operation='purchase'`,[oid]))[0]?.['n'])).toBe(1);
});