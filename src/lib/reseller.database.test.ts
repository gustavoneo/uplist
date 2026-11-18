import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, expect, it } from "vitest";

const OWNER = "00000000-0000-4000-8000-000000000001";
const M1 = "00000000-0000-4000-8000-0000000000a1";
const M2 = "00000000-0000-4000-8000-0000000000a2";
const R1 = "00000000-0000-4000-8000-0000000000b1";
const R2 = "00000000-0000-4000-8000-0000000000b2";
const R3 = "00000000-0000-4000-8000-0000000000b3";
let db: PGlite;
let master1 = ""; let master2 = ""; let acc1 = "";
const req = () => crypto.randomUUID();

async function as<T = Record<string, unknown>>(uid: string, sql: string, params: unknown[] = []) {
  await db.exec(`RESET ROLE; SELECT set_config('app.uid','${uid}',false); SET ROLE authenticated;`);
  try { return (await db.query<T>(sql, params)).rows; } finally { await db.exec("RESET ROLE"); }
}
const balance = async (id: string) => (await db.query<{ balance: number }>("SELECT balance FROM reseller_credit_wallets WHERE master_id=$1", [id])).rows[0]!.balance;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role; CREATE SCHEMA auth;
    GRANT USAGE ON SCHEMA public, auth TO authenticated, anon, service_role;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('app.uid',true),'')::uuid $$;
    GRANT EXECUTE ON FUNCTION auth.uid() TO authenticated;
    CREATE TABLE public.user_roles(user_id uuid, role text);
    CREATE TABLE public.profiles(id uuid PRIMARY KEY, email text);
    INSERT INTO public.profiles VALUES ('${OWNER}','owner@x'),('${M1}','m1@x'),('${M2}','m2@x'),('${R1}','r1@x'),('${R2}','r2@x'),('${R3}','r3@x');
    INSERT INTO public.user_roles VALUES ('${OWNER}','owner');
    CREATE FUNCTION public.is_uplist_owner() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS $$ SELECT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=auth.uid() AND role='owner') $$;
    CREATE TABLE public.admin_audit(id serial, note text);
    ALTER TABLE public.admin_audit ENABLE ROW LEVEL SECURITY; GRANT SELECT ON public.admin_audit TO authenticated;
    CREATE POLICY a ON public.admin_audit FOR SELECT TO authenticated USING (public.is_uplist_owner());
    INSERT INTO public.admin_audit(note) VALUES ('global');`);
  await db.exec(readFileSync("drizzle/migrations/0029_reseller_module_structure.sql", "utf8"));
  await db.exec(readFileSync("drizzle/migrations/0030_reseller_invites.sql", "utf8"));
  await db.exec(readFileSync("drizzle/migrations/0033_owner_remove_unused_master.sql", "utf8"));
  await db.exec(readFileSync("drizzle/migrations/0034_owner_delete_master_commercial_history.sql", "utf8"));
  master1 = (await as<{ id: string }>(OWNER, "INSERT INTO reseller_masters(user_id) VALUES ($1) RETURNING id", [M1]))[0]!.id;
  master2 = (await as<{ id: string }>(OWNER, "INSERT INTO reseller_masters(user_id) VALUES ($1) RETURNING id", [M2]))[0]!.id;
  const i1 = (await as<{ id: string }>(M1, "SELECT reseller_send_invite('r1@x') AS id"))[0]!.id;
  await as(R1, "SELECT reseller_respond_invite($1, true)", [i1]);
  acc1 = (await as<{ id: string }>(R1, "SELECT id FROM reseller_accounts"))[0]!.id;
  const i2 = (await as<{ id: string }>(M2, "SELECT reseller_send_invite('r2@x') AS id"))[0]!.id;
  await as(R2, "SELECT reseller_respond_invite($1, true)", [i2]);
}, 30000);
afterAll(async () => { await db.close(); });

it("owner administers masters and sees every wallet", async () => {
  await as(OWNER, "UPDATE reseller_masters SET status='suspended' WHERE id=$1", [master2]);
  await as(OWNER, "UPDATE reseller_masters SET status='active' WHERE id=$1", [master2]);
  expect(await as(OWNER, "SELECT id FROM reseller_credit_wallets")).toHaveLength(2);
  expect(await as(OWNER, "SELECT id FROM reseller_accounts")).toHaveLength(2);
});

it("a master cannot read global admin data or create masters", async () => {
  expect(await as(M1, "SELECT * FROM admin_audit")).toHaveLength(0);
  await expect(as(M1, "INSERT INTO reseller_masters(user_id) VALUES ($1)", [R3])).rejects.toThrow();
});

it("a master sees only its own master row, wallet and resellers", async () => {
  expect(await as(M1, "SELECT id FROM reseller_masters")).toEqual([{ id: master1 }]);
  expect(await as(M1, "SELECT master_id FROM reseller_credit_wallets")).toEqual([{ master_id: master1 }]);
  expect(await as(M1, "SELECT reseller_id FROM reseller_accounts")).toEqual([{ reseller_id: R1 }]);
  await expect(as(M1, "INSERT INTO reseller_accounts(reseller_id, master_id) VALUES ($1,$2)", [R3, master2])).rejects.toThrow();
});

it("a new reseller starts pending without validity and the master cannot activate it directly", async () => {
  await expect(as(M1, "INSERT INTO reseller_accounts(reseller_id, master_id) VALUES ($1,$2)", [R3, master1])).rejects.toThrow();
  expect(await as(M1, "SELECT status, valid_until FROM reseller_accounts WHERE id=$1", [acc1])).toEqual([{ status: "pending", valid_until: null }]);
  await as(M1, "UPDATE reseller_accounts SET status='active', valid_until=now()+interval '1 year', notes='ok' WHERE id=$1", [acc1]);
  expect(await as(M1, "SELECT status, notes FROM reseller_accounts WHERE id=$1", [acc1])).toEqual([{ status: "pending", notes: "ok" }]);
});

it("a reseller cannot create resellers or read others", async () => {
  await expect(as(R1, "INSERT INTO reseller_accounts(reseller_id, master_id) VALUES ($1,$2)", [R3, master1])).rejects.toThrow();
  expect(await as(R1, "SELECT reseller_id FROM reseller_accounts")).toEqual([{ reseller_id: R1 }]);
  expect(await as(R1, "SELECT id FROM reseller_credit_wallets")).toHaveLength(0);
});

it("masters cannot write wallets or statements directly", async () => {
  await expect(as(M1, "UPDATE reseller_credit_wallets SET balance=999")).rejects.toThrow();
  await expect(as(M1, "INSERT INTO reseller_credit_transactions(master_id,amount,balance_after,operation) VALUES ($1,5,5,'adjustment')", [master1])).rejects.toThrow();
  await expect(as(M1, "SELECT reseller_adjust_credits($1,100,'x',$2)", [master1, req()])).rejects.toThrow("Owner");
});

it("rejects negative balances, duplicate wallets and a reseller under two masters", async () => {
  await expect(db.query("UPDATE reseller_credit_wallets SET balance=-1 WHERE master_id=$1", [master1])).rejects.toThrow();
  await expect(db.query("INSERT INTO reseller_credit_wallets(master_id) VALUES ($1)", [master1])).rejects.toThrow();
  await expect(as(OWNER, "INSERT INTO reseller_accounts(reseller_id, master_id) VALUES ($1,$2)", [R1, master2])).rejects.toThrow();
});

it("refuses activation without enough credits", async () => {
  await expect(as(M1, "SELECT reseller_activate($1,'master',$2)", [acc1, req()])).rejects.toThrow("Créditos insuficientes");
  expect(await balance(master1)).toBe(0);
});

it("debits plan cost once per request and adds 30 days", async () => {
  await as(OWNER, "SELECT reseller_adjust_credits($1,3,'Carga',$2)", [master1, req()]);
  const id = req();
  await as(M1, "SELECT reseller_activate($1,'pro',$2)", [acc1, id]);
  await as(M1, "SELECT reseller_activate($1,'pro',$2)", [acc1, id]);
  expect(await balance(master1)).toBe(1);
  const [row] = await as<{ status: string; days: number }>(M1, "SELECT status, round(extract(epoch FROM valid_until-now())/86400)::int AS days FROM reseller_accounts WHERE id=$1", [acc1]);
  expect(row).toEqual({ status: "active", days: 30 });
  await as(OWNER, "SELECT reseller_adjust_credits($1,1,'Carga',$2)", [master1, req()]);
  await as(M1, "SELECT reseller_activate($1,'pro',$2)", [acc1, req()]);
  expect((await as<{ days: number }>(M1, "SELECT round(extract(epoch FROM valid_until-now())/86400)::int AS days FROM reseller_accounts WHERE id=$1", [acc1]))[0]!.days).toBe(60);
  expect(await balance(master1)).toBe(0);
  const ops = await as<{ operation: string; amount: number; balance_after: number }>(M1, "SELECT operation, amount, balance_after FROM reseller_credit_transactions ORDER BY created_at, balance_after DESC");
  expect(ops.map((o) => o.operation)).toEqual(["adjustment", "activation", "adjustment", "renewal"]);
});

it("an expired subscription restarts 30 days from today", async () => {
  await as(OWNER, "UPDATE reseller_accounts SET valid_until=now()-interval '10 days', status='expired' WHERE id=$1", [acc1]);
  await as(OWNER, "SELECT reseller_adjust_credits($1,1,'Carga',$2)", [master1, req()]);
  await as(M1, "SELECT reseller_activate($1,'start',$2)", [acc1, req()]);
  expect((await as<{ days: number }>(M1, "SELECT round(extract(epoch FROM valid_until-now())/86400)::int AS days FROM reseller_accounts WHERE id=$1", [acc1]))[0]!.days).toBe(30);
});

it("a master cannot spend credits on another master's reseller", async () => {
  const other = (await as<{ id: string }>(OWNER, "SELECT id FROM reseller_accounts WHERE master_id=$1", [master2]))[0]!.id;
  await as(OWNER, "SELECT reseller_adjust_credits($1,5,'Carga',$2)", [master1, req()]);
  await expect(as(M1, "SELECT reseller_activate($1,'start',$2)", [other, req()])).rejects.toThrow("não pertence");
  expect(await balance(master1)).toBe(5);
});

it("a paid order credits the wallet only once", async () => {
  const o = await db.query<{ id: string }>("INSERT INTO reseller_credit_orders(master_id,credits_count,amount_cents,external_id) VALUES ($1,10,15000,'pix-1') RETURNING id", [master2]).then((r) => r.rows[0]!);
  await as(OWNER, "SELECT reseller_confirm_order($1)", [o.id]);
  await as(OWNER, "SELECT reseller_confirm_order($1)", [o.id]);
  expect(await balance(master2)).toBe(10);
  await expect(db.query("INSERT INTO reseller_credit_orders(master_id,credits_count,amount_cents,external_id) VALUES ($1,1,1500,'pix-1')", [master2])).rejects.toThrow();
});

it("only Owner can remove an unused Master and keeps the user's account", async () => {
  const [master] = await as<{ id: string }>(OWNER, "INSERT INTO reseller_masters(user_id) VALUES ($1) RETURNING id", [R3]);
  if (!master) throw new Error("Master fixture missing");
  await expect(as(M1, "SELECT reseller_delete_master($1)", [master.id])).rejects.toThrow("Owner");
  await expect(as(R1, "SELECT reseller_delete_master($1)", [master.id])).rejects.toThrow("Owner");
  await as(OWNER, "SELECT reseller_delete_master($1)", [master.id]);
  expect((await db.query("SELECT id FROM reseller_masters WHERE id=$1", [master.id])).rows).toHaveLength(0);
  expect((await db.query("SELECT id FROM reseller_credit_wallets WHERE master_id=$1", [master.id])).rows).toHaveLength(0);
  expect((await db.query("SELECT email FROM profiles WHERE id=$1", [R3])).rows).toEqual([{ email: "r3@x" }]);
});

it("Master removal refuses a nonzero balance without losing credits", async () => {
  await expect(as(OWNER, "SELECT reseller_delete_master($1)", [master1])).rejects.toThrow("créditos");
  expect(await balance(master1)).toBe(5);
});

it("Master removal refuses linked resellers even at zero balance", async () => {
  await db.query("UPDATE reseller_credit_wallets SET balance=0 WHERE master_id=$1", [master1]);
  const before = (await db.query("SELECT id FROM reseller_credit_transactions WHERE master_id=$1", [master1])).rows;
  await expect(as(OWNER, "SELECT reseller_delete_master($1)", [master1])).rejects.toThrow("vinculados");
  expect((await db.query("SELECT id FROM reseller_accounts WHERE master_id=$1", [master1])).rows).toEqual([{ id: acc1 }]);
  expect((await db.query("SELECT id FROM reseller_credit_transactions WHERE master_id=$1", [master1])).rows).toEqual(before);
});

it.each(["reseller_invites", "reseller_credit_orders", "reseller_credit_transactions"])("Master removal clears its %s history without touching another Master", async (table) => {
  const [master] = await as<{ id: string }>(OWNER, "INSERT INTO reseller_masters(user_id) VALUES ($1) RETURNING id", [R3]);
  if (!master) throw new Error("Master fixture missing");
  if (table === "reseller_invites") await db.query("INSERT INTO reseller_invites(master_id,invitee_id,status) VALUES ($1,$2,'rejected')", [master.id, R1]);
  if (table === "reseller_credit_orders") await db.query("INSERT INTO reseller_credit_orders(master_id,credits_count,amount_cents,status) VALUES ($1,5,7500,'cancelled')", [master.id]);
  if (table === "reseller_credit_transactions") await db.query("INSERT INTO reseller_credit_transactions(master_id,amount,balance_after,operation) VALUES ($1,1,1,'adjustment')", [master.id]);
  const other = (await db.query(`SELECT id FROM ${table} WHERE master_id=$1`, [master1])).rows;
  await as(OWNER, "SELECT reseller_delete_master($1)", [master.id]);
  expect((await db.query(`SELECT id FROM ${table} WHERE master_id=$1`, [master.id])).rows).toHaveLength(0);
  expect((await db.query(`SELECT id FROM ${table} WHERE master_id=$1`, [master1])).rows).toEqual(other);
  expect((await db.query("SELECT email FROM profiles WHERE id=$1", [R3])).rows).toEqual([{ email: "r3@x" }]);
});
