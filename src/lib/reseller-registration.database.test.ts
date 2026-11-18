import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, expect, it } from "vitest";
import { hashMasterInvite } from "./master-registration";
import { resellerRegistrationInput } from "./reseller-registration";

const owner = "00000000-0000-4000-8000-000000000001";
const master = "00000000-0000-4000-8000-000000000002";
const other = "00000000-0000-4000-8000-000000000003";
let db: PGlite;
const uid = () => crypto.randomUUID();
async function as(user: string, sql: string, params: unknown[] = []) {
  await db.exec(`RESET ROLE; SELECT set_config('app.uid','${user}',false); SET ROLE authenticated;`);
  try { return (await db.query<Record<string, unknown>>(sql, params)).rows; } finally { await db.exec("RESET ROLE"); }
}
async function link() {
  const token = uid().replaceAll("-", "") + uid().replaceAll("-", "");
  const rows = await as(master, "SELECT reseller_create_registration_link($1) id", [await hashMasterInvite(token)]);
  return { token, id: rows[0]?.['id'] };
}
async function signup(token: string, confirmed = false, phone = "8592173306") {
  const user = uid();
  await db.query("INSERT INTO auth.users(id,email,email_confirmed_at,raw_user_meta_data) VALUES($1,$2,$3,$4)", [user, `${user}@example.test`, confirmed ? new Date() : null, { reseller_registration_token: token, display_name: "Parceiro Novo", phone }]);
  return user;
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
  for (const f of ["0029_reseller_module_structure.sql", "0030_reseller_invites.sql", "0036_reseller_registration_links.sql"]) await db.exec(readFileSync(`drizzle/migrations/${f}`, "utf8"));
  await as(owner, "INSERT INTO reseller_masters(user_id) VALUES($1),($2)", [master, other]);
}, 30000);
afterAll(async () => { await db.close(); });

it("only active Masters issue registration links, including at zero credits", async () => {
  await expect(as(uid(), "SELECT reseller_create_registration_link($1)", ["a".repeat(64)])).rejects.toThrow("Master ativo");
  const l = await link();
  expect(l.id).toBeTypeOf("string");
  expect((await db.query("SELECT balance FROM reseller_credit_wallets WHERE master_id=reseller_own_master_id()" )).rows).toEqual([{ balance: 0 }]);
});
it("registers a new account with no prior profile and waits for confirmed email", async () => {
  const l = await link(); const user = await signup(l.token);
  expect((await db.query("SELECT id FROM reseller_accounts WHERE reseller_id=$1", [user])).rows).toEqual([]);
  await expect(as(user, "SELECT reseller_accept_registration_link($1)", [l.token])).rejects.toThrow("Confirme");
  await db.query("UPDATE auth.users SET email_confirmed_at=now() WHERE id=$1", [user]);
  expect((await db.query("SELECT display_name,contact_phone,status,valid_until FROM reseller_accounts WHERE reseller_id=$1", [user])).rows).toEqual([{ display_name: "Parceiro Novo", contact_phone: "8592173306", status: "pending", valid_until: null }]);
  expect((await db.query("SELECT role FROM user_roles WHERE user_id=$1", [user])).rows).toEqual([]);
  expect((await db.query("SELECT amount FROM reseller_credit_transactions")).rows).toEqual([]);
});
it("accepts both ten and eleven digit phone numbers and saves all required fields", async () => {
  for (const phone of ["8592173306", "85992173306"]) {
    expect(resellerRegistrationInput.parse({ name: "Parceiro", phone, email: "novo@example.test", password: "secret123" }).phone).toBe(phone);
    const l = await link(); const user = await signup(l.token, true, phone);
    expect((await db.query("SELECT contact_phone FROM reseller_accounts WHERE reseller_id=$1", [user])).rows).toEqual([{ contact_phone: phone }]);
  }
  expect(resellerRegistrationInput.safeParse({ name: "", phone: "123", email: "bad", password: "123" }).success).toBe(false);
  const l = await link(); await expect(signup(l.token, true, "123")).rejects.toThrow("Confira");
});
it("reserves a single-use link to its signup account and consumption is idempotent", async () => {
  const l = await link(); const user = await signup(l.token);
  await expect(signup(l.token)).rejects.toThrow("outra conta");
  await db.query("UPDATE auth.users SET email_confirmed_at=now() WHERE id=$1", [user]);
  const first = await as(user, "SELECT reseller_accept_registration_link($1) id", [l.token]);
  expect(await as(user, "SELECT reseller_accept_registration_link($1) id", [l.token])).toEqual(first);
  await expect(signup(l.token, true)).rejects.toThrow("cancelado");
});
it("isolates sender lists and cancellation between Masters", async () => {
  const l = await link();
  expect(await as(other, "SELECT id FROM reseller_registration_links WHERE id=$1", [l.id])).toEqual([]);
  await expect(as(other, "SELECT reseller_cancel_registration_link($1)", [l.id])).rejects.toThrow("indisponível");
  await as(master, "SELECT reseller_cancel_registration_link($1)", [l.id]);
  await expect(signup(l.token, true)).rejects.toThrow("cancelado");
});
it("expires links after seven days and rejects suspended Masters on confirmation", async () => {
  const l = await link();
  expect((await db.query("SELECT extract(epoch FROM expires_at-created_at)::integer seconds FROM reseller_registration_links WHERE id=$1", [l.id])).rows).toEqual([{ seconds: 604800 }]);
  await db.query("UPDATE reseller_registration_links SET expires_at=now()-interval '1 second' WHERE id=$1", [l.id]);
  await expect(signup(l.token, true)).rejects.toThrow("expirado");
  const next = await link(); const user = await signup(next.token);
  await as(owner, "UPDATE reseller_masters SET status='suspended' WHERE user_id=$1", [master]);
  await expect(db.query("UPDATE auth.users SET email_confirmed_at=now() WHERE id=$1", [user])).rejects.toThrow("suspenso");
  await expect(as(master, "SELECT reseller_create_registration_link($1)", ["b".repeat(64)])).rejects.toThrow("Master ativo");
  await as(owner, "UPDATE reseller_masters SET status='active' WHERE user_id=$1", [master]);
});
it("keeps direct signup unchanged and hides the privileged consumption helper", async () => {
  const user = uid(); await db.query("INSERT INTO auth.users(id,email) VALUES($1,$2)", [user, "direct@example.test"]);
  expect((await db.query("SELECT id FROM reseller_accounts WHERE reseller_id=$1", [user])).rows).toEqual([]);
  await expect(as(user, "SELECT reseller_consume_registration_link($1,$2,$3,now(),$4,$5)", ["a".repeat(64), user, "direct@example.test", "Name", "8592173306"])).rejects.toThrow("permission denied");
});