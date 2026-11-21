import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, expect, test } from "vitest";
const owner = "00000000-0000-4000-8000-000000000001";
const master = "00000000-0000-4000-8000-000000000002";
const other = "00000000-0000-4000-8000-000000000003";
let db: PGlite;
let masterId: unknown;
async function as(uid: string, sql: string, params: unknown[] = []) {
  await db.exec(`RESET ROLE; SELECT set_config('app.uid','${uid}',false),set_config('app.role','authenticated',false); SET ROLE authenticated;`);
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
  for (const name of ["0029_reseller_module_structure.sql", "0031_commercial_license_separation.sql", "0049_mercado_pago_pix_credit_orders.sql"]) {
    let sql = readFileSync(`drizzle/migrations/${name}`, "utf8");
    if (name.startsWith("0031")) sql = sql.slice(sql.indexOf("ALTER TABLE public.reseller_credit_orders ADD COLUMN request_id"), sql.indexOf("CREATE OR REPLACE FUNCTION", sql.indexOf("END $$;", sql.indexOf("reseller_request_credits"))));
    await db.exec(sql);
  }
  await db.exec("ALTER TABLE reseller_masters ADD COLUMN parent_master_id uuid REFERENCES reseller_masters(id)");
  await db.exec(readFileSync("drizzle/migrations/0067_individual_master_credit_prices.sql", "utf8"));
  await db.exec(readFileSync("drizzle/migrations/0068_reset_individual_master_credit_price.sql", "utf8"));
  await db.exec(readFileSync("drizzle/migrations/0069_editable_default_credit_pricing.sql", "utf8"));
  masterId = (await as(owner, "INSERT INTO reseller_masters(user_id) VALUES ($1) RETURNING id", [master]))[0]?.["id"];
  await as(owner, "INSERT INTO reseller_masters(user_id) VALUES ($1)", [other]);
}, 30000);
afterAll(async () => { await db?.close(); });

test("only Owner sets prices; Masters cannot write directly or through the function", async () => {
  await expect(as(master, "SELECT reseller_set_master_credit_price($1,1000)", [masterId])).rejects.toThrow("Owner");
  await expect(as(master, "INSERT INTO reseller_master_credit_prices(master_id,unit_price_cents) VALUES($1,1)", [masterId])).rejects.toThrow();
  await as(owner, "SELECT reseller_set_master_credit_price($1,1000)", [masterId]);
  expect(await as(master, "SELECT unit_price_cents FROM reseller_master_credit_prices")).toEqual([{ unit_price_cents: 1000 }]);
  expect(await as(other, "SELECT unit_price_cents FROM reseller_master_credit_prices")).toEqual([]);
});
test("custom Pix amount is saved and not repriced when price changes or request is replayed", async () => {
  const request = crypto.randomUUID();
  const order = (await as(master, "SELECT reseller_request_pix(200,$1) AS id", [request]))[0]?.["id"];
  await as(owner, "SELECT reseller_set_master_credit_price($1,1250)", [masterId]);
  expect((await as(master, "SELECT reseller_request_pix(200,$1) AS id", [request]))[0]?.["id"]).toBe(order);
  expect(await as(master, "SELECT amount_cents FROM reseller_credit_orders WHERE id=$1", [order])).toEqual([{ amount_cents: 180000 }]);
  const next = (await as(master, "SELECT reseller_request_pix(5,$1) AS id", [crypto.randomUUID()]))[0]?.["id"];
  expect(await as(master, "SELECT amount_cents FROM reseller_credit_orders WHERE id=$1", [next])).toEqual([{ amount_cents: 6250 }]);
});
test("restoring default is Owner-only and preserves R$15 for subsequent orders", async () => {
  await expect(as(master, "SELECT reseller_reset_master_credit_price($1)", [masterId])).rejects.toThrow("Owner");
  await as(owner, "SELECT reseller_reset_master_credit_price($1)", [masterId]);
  const order = (await as(master, "SELECT reseller_request_pix(5,$1) AS id", [crypto.randomUUID()]))[0]?.["id"];
  expect(await as(master, "SELECT amount_cents FROM reseller_credit_orders WHERE id=$1", [order])).toEqual([{ amount_cents: 7500 }]);
});
test("high custom prices cannot overflow order cents", async () => {
  await expect(as(master, "SELECT reseller_priced_credit_total(2045222,2000)")).rejects.toThrow("limite");
});
test("only Owner edits default prices and discount tiers; Masters can read saved settings", async () => {
  const tiers = JSON.stringify([{ minCredits: 100, percent: 12 }, { minCredits: 500, percent: 25 }]);
  await expect(as(master, "SELECT reseller_save_credit_pricing(2000,$1::jsonb)", [tiers])).rejects.toThrow("Owner");
  await expect(as(master, "INSERT INTO reseller_credit_pricing_settings(id) VALUES(true)")).rejects.toThrow();
  await as(owner, "SELECT reseller_save_credit_pricing(2000,$1::jsonb)", [tiers]);
  expect(await as(master, "SELECT reseller_credit_pricing() AS config")).toEqual([{ config: { unitPriceCents: 2000, discountTiers: JSON.parse(tiers) } }]);
});
test("new Pix orders use the edited default price and tiers", async () => {
  const order = (await as(other, "SELECT reseller_request_pix(200,$1) AS id", [crypto.randomUUID()]))[0]?.["id"];
  expect(await as(other, "SELECT amount_cents FROM reseller_credit_orders WHERE id=$1", [order])).toEqual([{ amount_cents: 352000 }]);
});
test("individual prices override edited default price but share configured discounts", async () => {
  await as(owner, "SELECT reseller_set_master_credit_price($1,1000)", [masterId]);
  const order = (await as(master, "SELECT reseller_request_pix(200,$1) AS id", [crypto.randomUUID()]))[0]?.["id"];
  expect(await as(master, "SELECT amount_cents FROM reseller_credit_orders WHERE id=$1", [order])).toEqual([{ amount_cents: 176000 }]);
});
test("editing global pricing cannot reprice an existing Pix order or idempotent replay", async () => {
  const request = crypto.randomUUID();
  const order = (await as(other, "SELECT reseller_request_pix(200,$1) AS id", [request]))[0]?.["id"];
  await as(owner, "SELECT reseller_save_credit_pricing(3000,'[]'::jsonb)");
  expect((await as(other, "SELECT reseller_request_pix(200,$1) AS id", [request]))[0]?.["id"]).toBe(order);
  expect(await as(other, "SELECT amount_cents FROM reseller_credit_orders WHERE id=$1", [order])).toEqual([{ amount_cents: 352000 }]);
  const next = (await as(other, "SELECT reseller_request_pix(200,$1) AS id", [crypto.randomUUID()]))[0]?.["id"];
  expect(await as(other, "SELECT amount_cents FROM reseller_credit_orders WHERE id=$1", [next])).toEqual([{ amount_cents: 600000 }]);
});
test("invalid global pricing is rejected without changing the stored table", async () => {
  for (const tiers of ['[{"minCredits":200,"percent":100}]', '[{"minCredits":300,"percent":10},{"minCredits":200,"percent":20}]', '[{"minCredits":200,"percent":20},{"minCredits":500,"percent":10}]']) {
    await expect(as(owner, "SELECT reseller_save_credit_pricing(1500,$1::jsonb)", [tiers])).rejects.toThrow();
  }
  expect(await as(owner, "SELECT unit_price_cents FROM reseller_credit_pricing_settings")).toEqual([{ unit_price_cents: 3000 }]);
});