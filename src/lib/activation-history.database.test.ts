import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { beforeAll, afterAll, expect, it } from "vitest";
let db: PGlite;
const buyer = "00000000-0000-4000-8000-000000000001";
const owner = "00000000-0000-4000-8000-000000000002";
const other = "00000000-0000-4000-8000-000000000003";
beforeAll(async () => {
  db = new PGlite();
  await db.exec(`CREATE ROLE authenticated; CREATE ROLE service_role; CREATE SCHEMA auth;
    GRANT USAGE ON SCHEMA public, auth TO authenticated;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('app.uid',true),'')::uuid $$;
    CREATE TABLE public.activation_sale_orders(id text, user_id uuid, owner_id uuid, status text, amount_cents integer);
    ALTER TABLE public.activation_sale_orders ENABLE ROW LEVEL SECURITY;
    CREATE POLICY owner_read ON public.activation_sale_orders FOR SELECT TO authenticated USING(owner_id=auth.uid());
    INSERT INTO public.activation_sale_orders VALUES ('sale-a','${buyer}','${owner}','paid',1650),('sale-b','${other}','${owner}','pending',1600);`);
  await db.exec(readFileSync("drizzle/migrations/0062_activation_buyer_history_visibility.sql", "utf8"));
}, 30000);
afterAll(async () => db?.close());
async function asAccount(id: string, action: () => Promise<void>) {
  await db.exec(`SELECT set_config('app.uid','${id}',false); SET ROLE authenticated;`);
  try { await action(); } finally { await db.exec("RESET ROLE"); }
}
it("buyers read their paid sale but never another buyer's purchase", async () => {
  await asAccount(buyer, async () => { expect((await db.query("SELECT id,status,amount_cents FROM activation_sale_orders")).rows).toEqual([{ id: "sale-a", status: "paid", amount_cents: 1650 }]); });
});
it("Owner keeps access to all own sales", async () => {
  await asAccount(owner, async () => { expect((await db.query("SELECT id FROM activation_sale_orders")).rows).toHaveLength(2); });
});
it("individual removal preserves the payment and is invisible to other accounts", async () => {
  await asAccount(buyer, async () => {
    await db.query("INSERT INTO activation_history_dismissals(user_id,entry_id) VALUES($1,'sale-sale-a') ON CONFLICT DO NOTHING", [buyer]);
    expect((await db.query("SELECT status,amount_cents FROM activation_sale_orders WHERE id='sale-a'")).rows).toEqual([{ status: "paid", amount_cents: 1650 }]);
    expect((await db.query("SELECT entry_id FROM activation_history_dismissals")).rows).toEqual([{ entry_id: "sale-sale-a" }]);
  });
  await asAccount(owner, async () => { expect((await db.query("SELECT * FROM activation_history_dismissals")).rows).toEqual([]); });
});
it("clears multiple history items only for the caller without deleting sales", async () => {
  await asAccount(buyer, async () => {
    await db.query("INSERT INTO activation_history_dismissals(user_id,entry_id) VALUES($1,'legacy-a'),($1,'legacy-b') ON CONFLICT DO NOTHING", [buyer]);
    expect((await db.query("SELECT entry_id FROM activation_history_dismissals")).rows).toHaveLength(3);
  });
  expect((await db.query("SELECT * FROM activation_sale_orders")).rows).toHaveLength(2);
});
it("rejects removal in another account's name", async () => {
  await asAccount(other, async () => { await expect(db.query("INSERT INTO activation_history_dismissals(user_id,entry_id) VALUES($1,'forged')", [buyer])).rejects.toThrow("row-level security"); });
});
