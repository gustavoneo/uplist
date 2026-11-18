import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { beforeAll, afterAll, expect, it } from 'vitest';

let db: PGlite;
const masterUser = '00000000-0000-4000-8000-000000000001';
const masterId = '00000000-0000-4000-8000-000000000002';
async function caller(sql: string, params: unknown[] = [], uid = masterUser) {
  await db.exec(`RESET ROLE; SELECT set_config('app.uid','${uid}',false); SET ROLE authenticated;`);
  try { return (await db.query<{ result: Record<string, unknown> }>(sql, params)).rows; } finally { await db.exec('RESET ROLE'); }
}
async function fixture(plan: string, expired = false, status = 'active', balance = 5) {
  await db.query('UPDATE reseller_credit_wallets SET balance=$1 WHERE master_id=$2', [balance, masterId]);
  const id = crypto.randomUUID();
  await db.exec("SELECT set_config('uplist.reseller_credit_op','on',false)");
  await db.query(`INSERT INTO reseller_accounts(id,reseller_id,master_id,plan,status,valid_until) VALUES ($1,$2,$3,$4,$5,now()+($6::integer * interval '1 day'))`, [id, crypto.randomUUID(), masterId, plan, status, expired ? -1 : 15]);
  await db.exec("SELECT set_config('uplist.reseller_credit_op','off',false)");
  return id;
}
beforeAll(async () => {
  db = new PGlite();
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role; CREATE SCHEMA auth;
    GRANT USAGE ON SCHEMA public,auth TO authenticated;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('app.uid',true),'')::uuid $$;
    CREATE FUNCTION public.is_uplist_owner() RETURNS boolean LANGUAGE sql AS $$ SELECT false $$;`);
  await db.exec(readFileSync('drizzle/migrations/0029_reseller_module_structure.sql', 'utf8'));
  await db.exec(readFileSync('drizzle/migrations/0044_commercial_plan_upgrades.sql', 'utf8'));
  await db.query('INSERT INTO reseller_masters(id,user_id,created_by) VALUES ($1,$2,$2)', [masterId, masterUser]);
}, 30000);
afterAll(async () => { await db.close(); });

it.each([['start','pro',1],['pro','master',1],['start','master',2]])('%s → %s charges only %i and preserves the exact date', async (from,to,cost) => {
  const id = await fixture(from);
  const before = (await db.query('SELECT valid_until FROM reseller_accounts WHERE id=$1', [id])).rows;
  const request = crypto.randomUUID();
  await caller('SELECT reseller_activate($1,$2,$3)', [id,to,request]);
  expect((await db.query('SELECT valid_until FROM reseller_accounts WHERE id=$1', [id])).rows).toEqual(before);
  expect((await db.query('SELECT balance FROM reseller_credit_wallets WHERE master_id=$1',[masterId])).rows).toEqual([{balance:5-cost}]);
  expect((await db.query('SELECT amount,operation,requested_plan FROM reseller_credit_transactions WHERE request_id=$1',[request])).rows).toEqual([{amount:-cost,operation:'upgrade',requested_plan:to}]);
  expect((await db.query('SELECT plan,status FROM reseller_accounts WHERE id=$1',[id])).rows).toEqual([{plan:to,status:'active'}]);
});
it('replays upgrades once even after a later renewal or description edit, rejects a different requested plan', async () => {
  const id = await fixture('start'); const request = crypto.randomUUID();
  const first = await caller('SELECT reseller_activate($1,$2,$3) AS result', [id,'pro',request]);
  await caller('SELECT reseller_activate($1,$2,$3)', [id,'pro',crypto.randomUUID()]);
  await db.query("UPDATE reseller_credit_transactions SET description='Correção' WHERE request_id=$1", [request]);
  const replay = await caller('SELECT reseller_activate($1,$2,$3) AS result',[id,'pro',request]);
  expect(replay).toEqual(first.map((r) => ({result:{...r.result as object, duplicate:true}})));
  expect((await db.query('SELECT balance FROM reseller_credit_wallets WHERE master_id=$1',[masterId])).rows).toEqual([{balance:2}]);
  expect((await db.query('SELECT id FROM reseller_credit_transactions WHERE request_id=$1',[request])).rows).toHaveLength(1);
  await expect(caller('SELECT reseller_activate($1,$2,$3)',[id,'master',request])).rejects.toThrow('outra operação');
});
it.each([['start',1],['pro',2],['master',3]])('same %s plan charges %i and extends 30 days',async (plan,cost) => {
  const id=await fixture(plan); const before=await db.query<{expiry: string}>('SELECT valid_until::text AS expiry FROM reseller_accounts WHERE id=$1',[id]);
  await caller('SELECT reseller_activate($1,$2,$3)',[id,plan,crypto.randomUUID()]);
  expect((await db.query('SELECT valid_until=$2::timestamptz+interval \'30 days\' AS extended FROM reseller_accounts WHERE id=$1',[id,before.rows[0]?.expiry])).rows).toEqual([{extended:true}]);
  expect((await db.query('SELECT balance FROM reseller_credit_wallets WHERE master_id=$1',[masterId])).rows).toEqual([{balance:5-cost}]);
});
it.each([['pro','start'],['master','pro'],['master','start']])('blocks %s → %s until expiry without touching wallet or account',async (from,to) => {
  const id=await fixture(from); const before=(await db.query('SELECT * FROM reseller_accounts WHERE id=$1',[id])).rows;
  await expect(caller('SELECT reseller_activate($1,$2,$3)',[id,to,crypto.randomUUID()])).rejects.toThrow('antes do vencimento');
  expect((await db.query('SELECT * FROM reseller_accounts WHERE id=$1',[id])).rows).toEqual(before);
  expect((await db.query('SELECT balance FROM reseller_credit_wallets WHERE master_id=$1',[masterId])).rows).toEqual([{balance:5}]);
});
it.each([['start',1],['pro',2],['master',3]])('expired account can select %s for %i credits and 30 days',async (to,cost) => {
  const id=await fixture('master',true);
  await caller('SELECT reseller_activate($1,$2,$3)',[id,to,crypto.randomUUID()]);
  expect((await db.query("SELECT round(extract(epoch FROM valid_until-now())/86400)::int AS days FROM reseller_accounts WHERE id=$1",[id])).rows).toEqual([{days:30}]);
  expect((await db.query('SELECT balance FROM reseller_credit_wallets WHERE master_id=$1',[masterId])).rows).toEqual([{balance:5-cost}]);
});
it('insufficient credits leave account and wallet untouched',async () => {
  const id=await fixture('start',false,'active',1);
  await expect(caller('SELECT reseller_activate($1,$2,$3)',[id,'master',crypto.randomUUID()])).rejects.toThrow('insuficientes');
  expect((await db.query('SELECT plan FROM reseller_accounts WHERE id=$1',[id])).rows).toEqual([{plan:'start'}]);
  expect((await db.query('SELECT balance FROM reseller_credit_wallets WHERE master_id=$1',[masterId])).rows).toEqual([{balance:1}]);
});
it('another user cannot upgrade the account',async () => {
  const id=await fixture('start');
  await expect(caller('SELECT reseller_activate($1,$2,$3)',[id,'pro',crypto.randomUUID()],crypto.randomUUID())).rejects.toThrow('Master ativo');
});
it('suspended client cannot upgrade',async () => {
  const id=await fixture('start',false,'suspended');
  await expect(caller('SELECT reseller_activate($1,$2,$3)',[id,'pro',crypto.randomUUID()])).rejects.toThrow('suspenso');
});
it('suspended master cannot upgrade',async () => {
  const id=await fixture('start');
  await db.query("UPDATE reseller_masters SET status='suspended' WHERE id=$1",[masterId]);
  await expect(caller('SELECT reseller_activate($1,$2,$3)',[id,'pro',crypto.randomUUID()])).rejects.toThrow('Master ativo');
});