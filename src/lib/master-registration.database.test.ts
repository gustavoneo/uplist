import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, expect, it } from "vitest";
import { hashMasterInvite } from "./master-registration";

const owner = "00000000-0000-4000-8000-000000000001";
const partner = "00000000-0000-4000-8000-000000000002";
const stranger = "00000000-0000-4000-8000-000000000003";
let db: PGlite;
const token = "a".repeat(64);
async function as(userId: string, query: string, params: unknown[] = []) {
  await db.exec(`RESET ROLE; SELECT set_config('app.uid','${userId}',false); SET ROLE authenticated;`);
  try { return (await db.query<Record<string, unknown>>(query, params)).rows; } finally { await db.exec("RESET ROLE"); }
}
beforeAll(async () => {
  db = new PGlite();
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role; CREATE SCHEMA auth;
    GRANT USAGE ON SCHEMA public,auth TO authenticated,anon,service_role;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('app.uid',true),'')::uuid $$;
    CREATE TABLE auth.users(id uuid PRIMARY KEY,email text,email_confirmed_at timestamptz,raw_user_meta_data jsonb DEFAULT '{}');
    CREATE TABLE public.profiles(id uuid PRIMARY KEY,email text);
    CREATE TABLE public.user_roles(user_id uuid,role text);
    INSERT INTO public.user_roles VALUES('${owner}','owner');
    CREATE FUNCTION public.is_uplist_owner() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT EXISTS(SELECT 1 FROM user_roles WHERE user_id=auth.uid() AND role='owner') $$;`);
  await db.exec(readFileSync("drizzle/migrations/0029_reseller_module_structure.sql", "utf8"));
  await db.exec(readFileSync("drizzle/migrations/0035_owner_master_registration_invites.sql", "utf8"));
}, 30000);
afterAll(async () => { await db.close(); });

it("only Owner can generate Master registration invitations", async () => {
  await expect(as(stranger, "SELECT reseller_create_master_invite($1,$2)", ["new@example.test", await hashMasterInvite(token)])).rejects.toThrow("Owner");
  expect(await as(stranger, "SELECT id FROM reseller_master_invites")).toEqual([]);
});
it("reads a valid invite only with its full token and rejects malformed or unknown tokens", async () => {
  await as(owner, "SELECT reseller_create_master_invite($1,$2)", ["new@example.test", await hashMasterInvite(token)]);
  expect((await db.query<{ value: { email: string } }>("SELECT reseller_read_master_invite($1) value", [token])).rows[0]?.value.email).toBe("new@example.test");
  expect((await db.query("SELECT reseller_read_master_invite($1) value", ["b".repeat(64)])).rows).toEqual([{ value: null }]);
});
it("rejects signup by a different email before creating a Master", async () => {
  await expect(db.query("INSERT INTO auth.users(id,email,raw_user_meta_data) VALUES($1,$2,$3)", [stranger, "wrong@example.test", { master_invite_token: token }])).rejects.toThrow("Convite");
  expect((await db.query("SELECT user_id FROM reseller_masters")).rows).toEqual([]);
});
it("waits for email confirmation then grants commercial Master with zero balance, never Owner", async () => {
  await db.query("INSERT INTO auth.users(id,email,raw_user_meta_data) VALUES($1,$2,$3)", [partner, "new@example.test", { master_invite_token: token }]);
  expect((await db.query("SELECT user_id FROM reseller_masters")).rows).toEqual([]);
  await expect(as(partner, "SELECT reseller_accept_master_invite($1)", [token])).rejects.toThrow("Confirme");
  await db.query("UPDATE auth.users SET email_confirmed_at=now() WHERE id=$1", [partner]);
  expect((await db.query("SELECT user_id FROM reseller_masters")).rows).toEqual([{ user_id: partner }]);
  expect((await db.query("SELECT balance FROM reseller_credit_wallets")).rows).toEqual([{ balance: 0 }]);
  expect((await db.query("SELECT role FROM user_roles WHERE user_id=$1", [partner])).rows).toEqual([]);
});
it("consumption is idempotent only for the same confirmed account", async () => {
  const first = await as(partner, "SELECT reseller_accept_master_invite($1) id", [token]);
  expect(await as(partner, "SELECT reseller_accept_master_invite($1) id", [token])).toEqual(first);
  await expect(as(stranger, "SELECT reseller_accept_master_invite($1)", [token])).rejects.toThrow("cancelado");
  expect((await db.query("SELECT count(*)::integer count FROM reseller_masters")).rows).toEqual([{ count: 1 }]);
});
it("only Owner can cancel and cancellation blocks signup", async () => {
  const next = "c".repeat(64);
  const rows = await as(owner, "SELECT reseller_create_master_invite($1,$2) id", ["other@example.test", await hashMasterInvite(next)]);
  const id = rows[0]?.['id'];
  await expect(as(partner, "SELECT reseller_cancel_master_invite($1)", [id])).rejects.toThrow("Owner");
  await as(owner, "SELECT reseller_cancel_master_invite($1)", [id]);
  await expect(db.query("INSERT INTO auth.users(id,email,raw_user_meta_data) VALUES($1,$2,$3)", [stranger, "other@example.test", { master_invite_token: next }])).rejects.toThrow("Convite");
});
it("ordinary signup without a token remains untouched", async () => {
  await db.query("INSERT INTO auth.users(id,email) VALUES($1,$2)", [stranger, "direct@example.test"]);
  expect((await db.query("SELECT user_id FROM reseller_masters WHERE user_id=$1", [stranger])).rows).toEqual([]);
});
it("new invitations last seven days and expired tokens cannot be accepted", async () => {
  const next = "d".repeat(64);
  const rows = await as(owner, "SELECT reseller_create_master_invite($1,$2) id", ["expired@example.test", await hashMasterInvite(next)]);
  const id = rows[0]?.['id'];
  expect((await db.query("SELECT extract(epoch FROM expires_at-created_at)::integer seconds FROM reseller_master_invites WHERE id=$1", [id])).rows).toEqual([{ seconds: 7 * 86400 }]);
  await db.query("UPDATE reseller_master_invites SET expires_at=now()-interval '1 second' WHERE id=$1", [id]);
  expect((await db.query("SELECT reseller_read_master_invite($1) value", [next])).rows).toEqual([{ value: null }]);
  await expect(as(stranger, "SELECT reseller_accept_master_invite($1)", [next])).rejects.toThrow("expirado");
});