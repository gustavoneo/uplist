import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { beforeAll, afterAll, expect, it } from "vitest";

let db: PGlite;
const uid = "00000000-0000-4000-8000-000000000001";
const mid = "00000000-0000-4000-8000-000000000002";
beforeAll(async () => {
  db = new PGlite();
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE SCHEMA auth; CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT '${uid}'::uuid $$;
    CREATE FUNCTION public.is_uplist_owner() RETURNS boolean LANGUAGE sql AS $$ SELECT false $$;`);
  await db.exec(readFileSync("drizzle/migrations/0029_reseller_module_structure.sql", "utf8"));
  await db.exec(`ALTER TABLE reseller_credit_orders ADD COLUMN request_id uuid UNIQUE;
    INSERT INTO reseller_masters(id,user_id) VALUES ('${mid}','${uid}');`);
  await db.exec(readFileSync("drizzle/migrations/0038_custom_credit_volume_pricing.sql", "utf8"));
  await db.exec(readFileSync("drizzle/migrations/0042_credit_discount_from_200.sql", "utf8"));
}, 30000);
afterAll(async () => { await db.close(); });

it.each([[199, 298500], [200, 270000], [201, 271350], [300, 382500], [500, 600000], [1000, 1050000], [1250, 1312500]])("stores %i credits at %i cents independently of the browser", async (credits, cents) => {
  const requestId = crypto.randomUUID();
  await db.query("SELECT reseller_request_credits($1,$2)", [credits, requestId]);
  const { rows } = await db.query("SELECT credits_count,amount_cents,status FROM reseller_credit_orders WHERE request_id=$1", [requestId]);
  expect(rows).toEqual([{ credits_count: credits, amount_cents: cents, status: "pending" }]);
});
it("replayed requests preserve one order and never add wallet credits", async () => {
  const requestId = crypto.randomUUID();
  const first = await db.query("SELECT reseller_request_credits(375,$1) AS id", [requestId]);
  const second = await db.query("SELECT reseller_request_credits(375,$1) AS id", [requestId]);
  expect(second.rows).toEqual(first.rows);
  expect((await db.query("SELECT id FROM reseller_credit_orders WHERE request_id=$1", [requestId])).rows).toHaveLength(1);
  expect((await db.query("SELECT balance FROM reseller_credit_wallets WHERE master_id=$1", [mid])).rows).toEqual([{ balance: 0 }]);
  await expect(db.query("SELECT reseller_request_credits(500,$1)", [requestId])).rejects.toThrow("outra operação");
});
it("does not reprice existing orders when replayed", async () => {
  const requestId = crypto.randomUUID();
  await db.query("INSERT INTO reseller_credit_orders(master_id,credits_count,amount_cents,request_id) VALUES ($1,300,450000,$2)", [mid, requestId]);
  await db.query("SELECT reseller_request_credits(300,$1)", [requestId]);
  expect((await db.query("SELECT amount_cents FROM reseller_credit_orders WHERE request_id=$1", [requestId])).rows).toEqual([{ amount_cents: 450000 }]);
});
it.each([null, 0, -1, 2045223])("rejects invalid quantity %s in protected pricing", async (credits) => {
  await expect(db.query("SELECT reseller_request_credits($1,$2)", [credits, crypto.randomUUID()])).rejects.toThrow("inválida");
});
it("suspended Masters cannot create credit orders", async () => {
  await db.query("UPDATE reseller_masters SET status='suspended' WHERE id=$1", [mid]);
  await expect(db.query("SELECT reseller_request_credits(1000,$1)", [crypto.randomUUID()])).rejects.toThrow("Master ativo");
});