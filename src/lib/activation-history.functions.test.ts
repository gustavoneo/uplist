import { beforeEach, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ userId: "user-a", from: vi.fn(), eq: vi.fn(), upsert: vi.fn(), feature: vi.fn(), errors: {} as Record<string, unknown>, orders: [] as unknown[], sales: [] as unknown[], hidden: [] as unknown[], linked: [] as unknown[], adminFrom: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ createServerFn: () => {
  const builder = { middleware: () => builder, inputValidator: () => builder, handler: (fn: (args: unknown) => unknown) => (input?: { data: unknown }) => fn({ data: input?.data, context: { userId: m.userId, supabase: { from: m.from } } }) };
  return builder;
} }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from: m.adminFrom } }));
vi.mock("./feature-access", () => ({ assertAnyFeature: m.feature }));
import { readOwnActivationHistory, removeOwnActivationHistory } from "./activation-history.functions";
function query(table: string, admin = false) {
  let owner = "";
  const result = () => ({ data: admin ? m.linked : owner !== "user-a" ? [] : table === "activation_supplier_orders" ? m.orders : table === "activation_sale_orders" ? m.sales : m.hidden, error: m.errors[table] ?? null });
  const q = { select: vi.fn(() => q), eq: (key: string, value: string) => { m.eq(key, value); if (key === "user_id") owner = value; return q; }, not: () => q, in: () => q, order: () => q,
    then: (resolve: (r: unknown) => unknown) => Promise.resolve(result()).then(resolve),
    upsert: (rows: unknown, options: unknown) => { m.upsert(rows, options); return Promise.resolve({ error: null }); },
    maybeSingle: async () => ({ data: owner === "user-a" ? { value: [{ id: "legacy-a", appName: "BOB PLAYER", mac: "AA:BB:CC:DD:EE:FF", activatedAt: "2026-11-20T00:00:00Z", salePrice: 11 }] } : null, error: m.errors[table] ?? null }) };
  return q;
}
beforeEach(() => {
  vi.clearAllMocks(); m.userId = "user-a"; m.errors = {}; m.orders = []; m.sales = []; m.hidden = []; m.linked = []; m.feature.mockResolvedValue(undefined);
  m.from.mockImplementation((table: string) => query(table)); m.adminFrom.mockImplementation((table: string) => query(table, true));
});
it("reads only the authenticated account's history", async () => {
  expect(await readOwnActivationHistory()).toEqual([expect.objectContaining({ id: "legacy-a", salePrice: 11 })]);
  expect(m.eq).toHaveBeenCalledWith("user_id", "user-a");
  m.userId = "user-b"; expect(await readOwnActivationHistory()).toEqual([]);
});
it("rejects reads before feature admission", async () => {
  m.feature.mockRejectedValue(new Error("blocked")); await expect(readOwnActivationHistory()).rejects.toThrow("blocked"); expect(m.from).not.toHaveBeenCalled();
});
it("reports sale read failures rather than an empty history", async () => {
  m.errors['activation_sale_orders'] = new Error("offline"); await expect(readOwnActivationHistory()).rejects.toThrow("compras");
});
it("displays paid sales awaiting activation, including the R$16.50 purchase", async () => {
  m.sales = [{ id: "sale-a", supplier_order_id: "supplier-a", status: "paid", app_name: "BOB PLAYER", mac: "98:4E:8A:99:C7:6B", amount_cents: 1650, customer_name: "Capixaba", customer_phone: "", created_at: "2026-11-20T18:00:00Z" }];
  expect(await readOwnActivationHistory()).toContainEqual(expect.objectContaining({ id: "sale-sale-a", status: "awaiting_activation", salePrice: 16.5 }));
});
it("keeps the same entry ID after supplier-confirmed activation", async () => {
  m.sales = [{ id: "sale-a", supplier_order_id: "supplier-a", status: "paid", app_name: "BOB PLAYER", mac: "AA", amount_cents: 1650, customer_name: "Alice", customer_phone: "", created_at: "2026-11-20T18:00:00Z" }];
  m.linked = [{ id: "supplier-a", activated_at: "2026-11-20T18:30:00-03:00", activation_expires_at: null }];
  expect(await readOwnActivationHistory()).toContainEqual(expect.objectContaining({ id: "sale-sale-a", status: "activated", salePrice: 16.5 }));
  m.hidden = [{ entry_id: "sale-sale-a" }]; expect((await readOwnActivationHistory()).some((r) => r.id === "sale-sale-a")).toBe(false);
});
it("hides individual and legacy items only through account-scoped tombstones", async () => {
  m.hidden = [{ entry_id: "legacy-a" }]; expect(await readOwnActivationHistory()).toEqual([]);
  m.from.mockClear();
  await removeOwnActivationHistory({ data: { ids: ["legacy-a", "sale-a"] } });
  expect(m.upsert).toHaveBeenCalledWith([{ user_id: "user-a", entry_id: "legacy-a" }, { user_id: "user-a", entry_id: "sale-a" }], { onConflict: "user_id,entry_id", ignoreDuplicates: true });
  expect(m.from).not.toHaveBeenCalledWith("activation_sale_orders");
});
