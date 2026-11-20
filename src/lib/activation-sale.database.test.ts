import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { beforeAll, afterAll, expect, it } from "vitest";
let db: PGlite;
const owner = "00000000-0000-4000-8000-000000000001", other = "00000000-0000-4000-8000-000000000002", id = "00000000-0000-4000-8000-000000000003", req = "00000000-0000-4000-8000-000000000004";
beforeAll(async () => {
  db = new PGlite();
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role; CREATE SCHEMA auth;
  GRANT USAGE ON SCHEMA public,auth TO authenticated,service_role;
  CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('app.uid',true),'')::uuid $$;
  CREATE FUNCTION public.is_uplist_owner() RETURNS boolean LANGUAGE sql AS $$ SELECT auth.uid()='${owner}'::uuid $$;`);
  await db.exec(readFileSync("drizzle/migrations/0055_gerencia_activation_orders.sql", "utf8"));
  await db.exec(readFileSync("drizzle/migrations/0056_activation_sale_pix.sql", "utf8"));
  await db.query("INSERT INTO activation_sale_orders(id,user_id,owner_id,request_id,app_slug,app_name,mac,amount_cents) VALUES ($1,$2,$2,$3,'bob-player','BOB PLAYER','AA:BB:CC:DD:EE:FF',1600)", [id,owner,req]);
},30000);
afterAll(async () => db?.close());
it("locks exact sale amount and recipient, and settles only once without marking activation", async () => {
  const sql = "SELECT activation_record_sale_payment($1,'123',$2,$3,$4,true,false,'sale-pix')";
  await expect(db.query(sql,[id,req,owner,1100])).rejects.toThrow("mismatch");
  await expect(db.query(sql,[id,req,other,1600])).rejects.toThrow("mismatch");
  await db.query(sql,[id,req,owner,1600]); await db.query(sql,[id,req,owner,1600]);
  expect((await db.query("SELECT status,supplier_order_id FROM activation_sale_orders")).rows).toEqual([{ status: "paid", supplier_order_id: null }]);
  expect((await db.query("SELECT * FROM activation_supplier_orders")).rows).toHaveLength(0);
});
it("denies another account sale reads and browser payment confirmation", async () => {
  await db.exec(`SELECT set_config('app.uid','${other}',false); SET ROLE authenticated;`);
  try {
    expect((await db.query("SELECT * FROM activation_sale_orders")).rows).toHaveLength(0);
    await expect(db.query("SELECT activation_record_sale_payment($1,'123',$2,$3,1600,true,false,'')",[id,req,owner])).rejects.toThrow("permission");
  } finally { await db.exec("RESET ROLE"); }
});