import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, expect, it } from "vitest";

const OWNER = "00000000-0000-4000-8000-000000000001";
const M1 = "00000000-0000-4000-8000-0000000000a1";
const M2 = "00000000-0000-4000-8000-0000000000a2";
const U1 = "00000000-0000-4000-8000-0000000000c1";
const U2 = "00000000-0000-4000-8000-0000000000c2";
const U3 = "00000000-0000-4000-8000-0000000000c3";
const U4 = "00000000-0000-4000-8000-0000000000c4";
let db: PGlite; let master1 = ""; let master2 = "";

async function as<T = Record<string, unknown>>(uid: string, sql: string, params: unknown[] = []) {
  await db.exec(`RESET ROLE; SELECT set_config('app.uid','${uid}',false); SET ROLE authenticated;`);
  try { return (await db.query<T>(sql, params)).rows; } finally { await db.exec("RESET ROLE"); }
}
const invite = async (from: string, email: string) => (await as<{ id: string }>(from, "SELECT reseller_send_invite($1) AS id", [email]))[0]!.id;
const status = async (id: string) => (await db.query<{ status: string }>("SELECT status FROM reseller_invites WHERE id=$1", [id])).rows[0]!.status;
const link = async (uid: string) => (await db.query<{ master_id: string; status: string; valid_until: string | null; plan: string }>("SELECT master_id,status,valid_until,plan FROM reseller_accounts WHERE reseller_id=$1", [uid])).rows;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role; CREATE SCHEMA auth;
    GRANT USAGE ON SCHEMA public, auth TO authenticated, anon, service_role;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('app.uid',true),'')::uuid $$;
    GRANT EXECUTE ON FUNCTION auth.uid() TO authenticated;
    CREATE TABLE public.user_roles(user_id uuid, role text); INSERT INTO public.user_roles VALUES ('${OWNER}','owner');
    CREATE TABLE public.profiles(id uuid PRIMARY KEY, email text);
    INSERT INTO public.profiles VALUES ('${OWNER}','owner@x'),('${M1}','m1@x'),('${M2}','m2@x'),('${U1}','u1@x'),('${U2}','u2@x'),('${U3}','u3@x'),('${U4}','u4@x');
    CREATE FUNCTION public.is_uplist_owner() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS $$ SELECT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=auth.uid() AND role='owner') $$;`);
  await db.exec(readFileSync("drizzle/migrations/0029_reseller_module_structure.sql", "utf8"));
  await db.exec(readFileSync("drizzle/migrations/0030_reseller_invites.sql", "utf8"));
  master1 = (await as<{ id: string }>(OWNER, "INSERT INTO reseller_masters(user_id) VALUES ($1) RETURNING id", [M1]))[0]!.id;
  master2 = (await as<{ id: string }>(OWNER, "INSERT INTO reseller_masters(user_id) VALUES ($1) RETURNING id", [M2]))[0]!.id;
}, 30000);
afterAll(async () => { await db.close(); });

it("an active master invites and the invitee sees who sent it", async () => {
  await invite(M1, "U1@X");
  const [row] = await as<{ l: { received: { master_email: string; status: string }[] } }>(U1, "SELECT reseller_list_invites() AS l");
  expect(row!.l.received).toMatchObject([{ master_email: "m1@x", status: "pending" }]);
  expect(await link(U1)).toEqual([]);
});

it("a suspended master cannot invite", async () => {
  await as(OWNER, "UPDATE reseller_masters SET status='suspended' WHERE id=$1", [master2]);
  await expect(invite(M2, "u2@x")).rejects.toThrow("Master ativo");
  await as(OWNER, "UPDATE reseller_masters SET status='active' WHERE id=$1", [master2]);
});

it("only the invitee can accept; the link stays pending without plan, validity or credits", async () => {
  const id = await invite(M1, "u2@x");
  await expect(as(M1, "SELECT reseller_respond_invite($1,true)", [id])).rejects.toThrow("não encontrado");
  await expect(as(U3, "SELECT reseller_respond_invite($1,true)", [id])).rejects.toThrow("não encontrado");
  await as(U2, "SELECT reseller_respond_invite($1,true)", [id]);
  expect(await status(id)).toBe("accepted");
  expect(await link(U2)).toEqual([{ master_id: master1, status: "pending", valid_until: null, plan: "start" }]);
  expect((await db.query<{ n: number }>("SELECT count(*)::int n FROM reseller_credit_transactions")).rows[0]!.n).toBe(0);
});

it("the invitee can reject", async () => {
  const id = await invite(M2, "u3@x");
  await as(U3, "SELECT reseller_respond_invite($1,false)", [id]);
  expect(await status(id)).toBe("rejected");
  expect(await link(U3)).toEqual([]);
});

it("only the sending master cancels its pending invite", async () => {
  const id = await invite(M1, "u3@x");
  await expect(as(M2, "SELECT reseller_cancel_invite($1)", [id])).rejects.toThrow();
  await as(M1, "SELECT reseller_cancel_invite($1)", [id]);
  expect(await status(id)).toBe("cancelled");
});

it("expired invites cannot be accepted", async () => {
  const id = await invite(M1, "u4@x");
  await db.query("UPDATE reseller_invites SET expires_at=now()-interval '1 minute' WHERE id=$1", [id]);
  expect((await as<{ r: string }>(U4, "SELECT reseller_respond_invite($1,true) AS r", [id]))[0]!.r).toBe("expired");
  expect(await status(id)).toBe("expired");
  expect(await link(U4)).toEqual([]);
});

it("blocks duplicate pending invites and links to a second master", async () => {
  const pend = await invite(M1, "u4@x");
  await expect(invite(M1, "u4@x")).rejects.toThrow("pendente");
  const other = await invite(M2, "u4@x");
  await as(U4, "SELECT reseller_respond_invite($1,true)", [pend]);
  expect(await status(other)).toBe("cancelled");
  await expect(invite(M2, "u4@x")).rejects.toThrow("vínculo");
  await expect(invite(M2, "u2@x")).rejects.toThrow("vínculo");
});

it("users cannot write invites or their own link directly; the owner sees every invite", async () => {
  await expect(as(U3, "INSERT INTO reseller_invites(master_id, invitee_id) VALUES ($1,$2)", [master1, U3])).rejects.toThrow();
  await expect(as(U3, "INSERT INTO reseller_accounts(reseller_id, master_id) VALUES ($1,$2)", [U3, master1])).rejects.toThrow();
  await as(U2, "UPDATE reseller_accounts SET master_id=$1 WHERE reseller_id=$2", [master2, U2]);
  expect((await link(U2))[0]!.master_id).toBe(master1);
  const all = (await as<{ l: { all: unknown[] } }>(OWNER, "SELECT reseller_list_invites() AS l"))[0]!.l.all;
  expect(all.length).toBe((await db.query("SELECT id FROM reseller_invites")).rows.length);
  expect((await as<{ l: { all: unknown[] } }>(M1, "SELECT reseller_list_invites() AS l"))[0]!.l.all).toEqual([]);
});
