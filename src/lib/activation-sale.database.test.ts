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
  await db.exec(readFileSync("drizzle/migrations/0058_activation_order_history_removal.sql", "utf8"));
  await db.exec(readFileSync("drizzle/migrations/0059_activation_cancelled_sale_repurchase.sql", "utf8"));
  await db.exec(readFileSync("drizzle/migrations/0060_activation_supplier_cancelled_replacement.sql", "utf8"));
  await db.exec(readFileSync("supabase/migrations/20261218180912_28cb0507-1d34-461a-8cf7-ff4654b8f319.sql", "utf8"));
  await db.query("INSERT INTO activation_sale_orders(id,user_id,owner_id,request_id,app_slug,app_name,mac,amount_cents) VALUES ($1,$2,$2,$3,'bob-player','BOB PLAYER','AA:BB:CC:DD:EE:FF',1600)", [id,owner,req]);
},30000);
afterAll(async () => db?.close());
it("permits repurchase after cancellation without deleting the old payment", async () => {
  const mac = "DF:4D:07:E4:C1:FF";
  await db.query("INSERT INTO activation_sale_orders(user_id,owner_id,request_id,app_slug,app_name,mac,amount_cents,status,external_id) VALUES ($1,$1,gen_random_uuid(),'ibo-smarters-player','IBO SMARTERS PLAYER',$2,1600,'cancelled','old-payment')", [owner, mac]);
  await db.query("INSERT INTO activation_sale_orders(user_id,owner_id,request_id,app_slug,app_name,mac,amount_cents) VALUES ($1,$1,gen_random_uuid(),'ibo-smarters-player','IBO SMARTERS PLAYER',$2,1600)", [owner, mac]);
  expect((await db.query("SELECT status,external_id FROM activation_sale_orders WHERE mac=$1 ORDER BY status", [mac])).rows).toEqual([{ status: "cancelled", external_id: "old-payment" }, { status: "pending", external_id: null }]);
  await expect(db.query("INSERT INTO activation_sale_orders(user_id,owner_id,request_id,app_slug,app_name,mac,amount_cents) VALUES ($1,$1,gen_random_uuid(),'ibo-smarters-player','IBO SMARTERS PLAYER',$2,1600)", [owner, mac])).rejects.toThrow("unique");
});
it("locks exact sale amount and recipient, and settles only once without marking activation", async () => {
  const sql = "SELECT activation_record_sale_payment($1,'123',$2,$3,$4,true,false,'sale-pix')";
  await expect(db.query(sql,[id,req,owner,1100])).rejects.toThrow("mismatch");
  await expect(db.query(sql,[id,req,other,1600])).rejects.toThrow("mismatch");
  await db.query(sql,[id,req,owner,1600]); await db.query(sql,[id,req,owner,1600]);
  expect((await db.query("SELECT status,supplier_order_id FROM activation_sale_orders WHERE id=$1", [id])).rows).toEqual([{ status: "paid", supplier_order_id: null }]);
  expect((await db.query("SELECT * FROM activation_supplier_orders")).rows).toHaveLength(0);
});
it("denies another account sale reads and browser payment confirmation", async () => {
  await db.exec(`SELECT set_config('app.uid','${other}',false); SET ROLE authenticated;`);
  try {
    expect((await db.query("SELECT * FROM activation_sale_orders")).rows).toHaveLength(0);
    await expect(db.query("SELECT activation_record_sale_payment($1,'123',$2,$3,1600,true,false,'')",[id,req,owner])).rejects.toThrow("permission");
  } finally { await db.exec("RESET ROLE"); }
});
it("allows Owner removal without deleting or changing the sale payment", async () => {
  await db.exec(`SELECT set_config('app.uid','${owner}',false); SET ROLE authenticated;`);
  try {
    await db.query("SELECT activation_hide_order($1,'sale')", [id]);
    await db.query("SELECT activation_hide_order($1,'sale')", [id]);
    expect((await db.query("SELECT status, hidden_at IS NOT NULL AS hidden FROM activation_sale_orders WHERE id=$1", [id])).rows).toEqual([{ status: "paid", hidden: true }]);
    expect((await db.query("SELECT * FROM activation_sale_orders WHERE id=$1 AND hidden_at IS NULL", [id])).rows).toHaveLength(0);
  } finally { await db.exec("RESET ROLE"); }
});
it("denies removal by non-Owner accounts", async () => {
  await db.exec(`SELECT set_config('app.uid','${other}',false); SET ROLE authenticated;`);
  try { await expect(db.query("SELECT activation_hide_order($1,'sale')", [id])).rejects.toThrow("Owner access required"); }
  finally { await db.exec("RESET ROLE"); }
});
it("hides only the selected supplier order without deleting activation records", async () => {
  const supplierId = "00000000-0000-4000-8000-000000000005";
  await db.query("INSERT INTO activation_supplier_orders(id,user_id,request_id,app_slug,app_name,mac,sale_price) VALUES ($1,$2,$3,'bob-player','BOB PLAYER','AA:BB:CC:DD:EE:FF',16)", [supplierId, owner, req]);
  await db.exec(`SELECT set_config('app.uid','${owner}',false); SET ROLE authenticated;`);
  try {
    await db.query("SELECT activation_hide_order($1,'supplier')", [supplierId]);
    expect((await db.query("SELECT payment_status, activation_status, hidden_at IS NOT NULL AS hidden FROM activation_supplier_orders WHERE id=$1", [supplierId])).rows).toEqual([{ payment_status: "UNKNOWN", activation_status: "SUBMITTING", hidden: true }]);
    await expect(db.query("SELECT activation_hide_order($1,'supplier')", [id])).rejects.toThrow("Order not found");
  } finally { await db.exec("RESET ROLE"); }
});
it("retains cancelled supplier orders but allows one active replacement", async () => {
  const mac = "DF:4D:07:E4:C1:FF";
  const sql = "INSERT INTO activation_supplier_orders(user_id,request_id,app_slug,app_name,mac,sale_price,payment_status) VALUES ($1,gen_random_uuid(),'ibo-smarters-player','IBO SMARTERS PLAYER',$2,16,$3)";
  await db.query(sql, [owner, mac, "CANCELLED"]);
  await db.query(sql, [owner, mac, "PENDING"]);
  await expect(db.query(sql, [owner, mac, "PENDING"])).rejects.toThrow("unique");
  expect((await db.query("SELECT payment_status FROM activation_supplier_orders WHERE mac=$1 ORDER BY payment_status", [mac])).rows).toEqual([{ payment_status: "CANCELLED" }, { payment_status: "PENDING" }]);
});
it("reserves the paid-sale alert once, retries a failed send and never repeats a delivered one", async () => {
  const sale = "00000000-0000-4000-8000-000000000009";
  const claim = async () => (await db.query<{ ok: boolean }>("SELECT activation_claim_sale_notice($1) AS ok", [sale])).rows[0]?.ok;
  await db.query("INSERT INTO activation_sale_orders(id,user_id,owner_id,request_id,app_slug,app_name,mac,amount_cents) VALUES ($1,$2,$2,gen_random_uuid(),'bob-player','BOB PLAYER','11:22:33:44:55:66',1650)", [sale, owner]);
  expect(await claim()).toBe(false); // Unpaid sales never alert.
  await db.query("UPDATE activation_sale_orders SET status='paid' WHERE id=$1", [sale]);
  expect(await claim()).toBe(true); // First confirmation sends.
  expect(await claim()).toBe(false); // A simultaneous confirmation does not duplicate it.
  await db.query("SELECT activation_finish_sale_notice($1,false)", [sale]);
  expect(await claim()).toBe(true); // A failed send is owed again.
  await db.query("UPDATE activation_sale_orders SET owner_notify_claimed_at = now() - interval '3 minutes' WHERE id=$1", [sale]);
  expect(await claim()).toBe(true); // An interrupted send is retried after two minutes.
  await db.query("SELECT activation_finish_sale_notice($1,true)", [sale]);
  expect(await claim()).toBe(false); // Delivered alerts are never repeated.
  await db.exec(`SELECT set_config('app.uid','${other}',false); SET ROLE authenticated;`);
  try { await expect(db.query("SELECT activation_claim_sale_notice($1)", [sale])).rejects.toThrow("permission"); }
  finally { await db.exec("RESET ROLE"); }
});
