import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { beforeAll, afterAll, expect, it } from "vitest";
let db: PGlite;
const owner = "00000000-0000-4000-8000-000000000001";
const master = "00000000-0000-4000-8000-000000000002";
const stranger = "00000000-0000-4000-8000-000000000003";
const invite = "00000000-0000-4000-8000-000000000004";
async function as(uid: string, kind: string) {
  await db.exec(`SELECT set_config('app.uid','${uid}',false); SET ROLE authenticated;`);
  try { await db.query("SELECT reseller_remove_registration_invite($1,$2)", [invite, kind]); } finally { await db.exec("RESET ROLE"); }
}
beforeAll(async () => {
  db = new PGlite();
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE SCHEMA auth;
    GRANT USAGE ON SCHEMA public,auth TO authenticated;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT current_setting('app.uid')::uuid $$;
    CREATE FUNCTION is_uplist_owner() RETURNS boolean LANGUAGE sql AS $$ SELECT auth.uid()='${owner}'::uuid $$;
    CREATE TABLE reseller_masters(id uuid PRIMARY KEY,user_id uuid,status text);
    CREATE TABLE reseller_master_invites(id uuid PRIMARY KEY,status text);
    CREATE TABLE reseller_registration_links(id uuid PRIMARY KEY,master_id uuid,status text);
    CREATE TABLE reseller_accounts(id uuid PRIMARY KEY,plan text);
    INSERT INTO reseller_masters VALUES('${master}','${master}','active');
    INSERT INTO reseller_master_invites VALUES('${invite}','accepted');
    INSERT INTO reseller_registration_links VALUES('${invite}','${master}','pending');
    INSERT INTO reseller_accounts VALUES('${invite}','pro');`);
  await db.exec(readFileSync("drizzle/migrations/0037_archive_sent_registration_invites.sql", "utf8"));
}, 30000);
afterAll(async () => { await db.close(); });
it("non-Owner cannot remove Master invitations", async () => {
  await expect(as(master, "master")).rejects.toThrow("Owner");
});
it("Owner removes accepted invitations from the list without altering acceptance or account plan", async () => {
  await as(owner, "master");
  expect((await db.query("SELECT status,hidden_at IS NOT NULL hidden FROM reseller_master_invites")).rows).toEqual([{ status: "accepted", hidden: true }]);
  expect((await db.query("SELECT plan FROM reseller_accounts")).rows).toEqual([{ plan: "pro" }]);
});
it("another account cannot remove a Master's link", async () => {
  await expect(as(stranger, "client")).rejects.toThrow("Masters ativos");
});
it("Master cancels pending links while removing them from the list", async () => {
  await as(master, "client");
  expect((await db.query("SELECT status,hidden_at IS NOT NULL hidden FROM reseller_registration_links")).rows).toEqual([{ status: "cancelled", hidden: true }]);
});
it("Master cannot remove another Master's link", async () => {
  await db.exec(`INSERT INTO reseller_masters VALUES('${stranger}','${stranger}','active')`);
  await expect(as(stranger, "client")).rejects.toThrow("não encontrado");
});
it("suspended Master cannot remove sent links", async () => {
  await db.exec("UPDATE reseller_masters SET status='suspended'");
  await expect(as(master, "client")).rejects.toThrow("Masters ativos");
});