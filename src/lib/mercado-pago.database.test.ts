import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { beforeAll, afterAll, expect, it } from "vitest";
const owner = "00000000-0000-4000-8000-000000000001", master = "00000000-0000-4000-8000-000000000002", other = "00000000-0000-4000-8000-000000000003";
let db: PGlite;
async function as(uid: string, role: string, sql: string, params: unknown[] = []) {
  await db.exec(`RESET ROLE; SELECT set_config('app.uid','${uid}',false),set_config('app.role','${role}',false); SET ROLE ${role};`);
  try { return (await db.query<Record<string, unknown>>(sql, params)).rows; } finally { await db.exec("RESET ROLE"); }
}
beforeAll(async () => {
  db = new PGlite();
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
  CREATE SCHEMA auth; GRANT USAGE ON SCHEMA public,auth TO authenticated,service_role,anon;
  CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('app.uid',true),'')::uuid $$;
  CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql AS $$ SELECT current_setting('app.role',true) $$;
  CREATE FUNCTION is_uplist_owner() RETURNS boolean LANGUAGE sql AS $$ SELECT auth.uid()='${owner}'::uuid $$;
  CREATE TABLE profiles(id uuid PRIMARY KEY,email text);`);
  for (const name of ["0029_reseller_module_structure.sql", "0031_commercial_license_separation.sql", "0038_custom_credit_volume_pricing.sql", "0042_credit_discount_from_200.sql", "0049_mercado_pago_pix_credit_orders.sql"]) {
    let sql = readFileSync(`drizzle/migrations/${name}`, "utf8");
    // Only install order-related definitions from the licensing separation migration.
    if (name.startsWith("0031")) sql = sql.slice(sql.indexOf("ALTER TABLE public.reseller_credit_orders ADD COLUMN request_id"), sql.indexOf("CREATE OR REPLACE FUNCTION", sql.indexOf("END $$;", sql.indexOf("reseller_request_credits"))));
    await db.exec(sql);
  }
  await as(owner, "authenticated", "INSERT INTO reseller_masters(user_id) VALUES ($1)", [master]);
}, 30000);
afterAll(async () => db?.close());
it("creates an own Pix order at the inclusive 200-credit 10% discount and reuses its request", async () => {
  const request = crypto.randomUUID();
  const a = await as(master, "authenticated", "SELECT reseller_request_pix(200,$1) AS id", [request]);
  expect(await as(master, "authenticated", "SELECT reseller_request_pix(200,$1) AS id", [request])).toEqual(a);
  expect(await as(master, "authenticated", "SELECT amount_cents,payment_provider FROM reseller_credit_orders WHERE id=$1", [a[0]?.["id"]])).toEqual([{ amount_cents: 270000, payment_provider: "mercado_pago" }]);
  expect(await as(other, "authenticated", "SELECT id FROM reseller_credit_orders")).toEqual([]);
  await expect(as(other, "authenticated", "SELECT reseller_request_pix(5,$1)", [crypto.randomUUID()])).rejects.toThrow();
});
it("settles the exact provider amount only once and rejects Master/manual confirmation", async () => {
  const request = crypto.randomUUID();
  const rows = await as(master, "authenticated", "SELECT reseller_request_pix(5,$1) AS id", [request]);
  const id = rows[0]?.["id"];
  const sql = "SELECT reseller_record_mp_payment($1,'123',$2,$3,true,false,'fixture',now()+interval '30 minutes') AS status";
  await expect(as(master, "authenticated", sql, [id, request, 7500])).rejects.toThrow();
  await expect(as(owner, "authenticated", "SELECT reseller_confirm_order($1)", [id])).rejects.toThrow("Mercado Pago");
  await expect(as(owner, "service_role", sql, [id, request, 7499])).rejects.toThrow("corresponde");
  expect(await as(owner, "service_role", sql, [id, request, 7500])).toEqual([{ status: "paid" }]);
  expect(await as(owner, "service_role", sql, [id, request, 7500])).toEqual([{ status: "paid" }]);
  expect(await as(master, "authenticated", "SELECT balance FROM reseller_credit_wallets")).toEqual([{ balance: 5 }]);
  expect(await as(master, "authenticated", "SELECT amount FROM reseller_credit_transactions")).toEqual([{ amount: 5 }]);
});