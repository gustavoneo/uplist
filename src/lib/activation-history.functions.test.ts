import { beforeEach, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ userId: "user-a", from: vi.fn(), eq: vi.fn(), feature: vi.fn(), error: null as unknown, orders: [] as unknown[] }));
vi.mock("@tanstack/react-start", () => ({ createServerFn: () => {
  const builder = { middleware: () => builder, handler: (fn: (args: unknown) => unknown) => () => fn({ context: { userId: m.userId, supabase: { from: m.from } } }) };
  return builder;
} }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("./feature-access", () => ({ assertAnyFeature: m.feature }));
import { readOwnActivationHistory } from "./activation-history.functions";
beforeEach(() => {
  vi.clearAllMocks(); m.userId = "user-a"; m.error = null; m.orders = []; m.feature.mockResolvedValue(undefined);
  m.from.mockImplementation((table: string) => {
    let owner = "";
    const q = { select: () => q, eq: (key: string, value: string) => { m.eq(key, value); if (key === "user_id") owner = value; return q; }, not: () => q, in: () => q, is: () => q, order: () => { const r = Promise.resolve({ data: table === "activation_supplier_orders" && owner === "user-a" ? m.orders : [], error: null }); return Object.assign(r, { limit: async () => ({ data: [], error: null }) }); }, maybeSingle: async () => ({ data: owner === "user-a" ? { value: [{ id: "a", appName: "BOB PLAYER", mac: "AA:BB:CC:DD:EE:FF", activatedAt: "2026-11-20T00:00:00Z", salePrice: 11 }] } : null, error: m.error }) };
    return q;
  });
});
it("reads only the authenticated user's history, including an empty different account", async () => {
  expect(await readOwnActivationHistory()).toEqual([expect.objectContaining({ id: "a", salePrice: 11 })]);
  expect(m.eq).toHaveBeenCalledWith("user_id", "user-a");
  expect(m.eq).toHaveBeenCalledWith("key", "activation-store-history-v1");
  m.userId = "user-b";
  expect(await readOwnActivationHistory()).toEqual([]);
  expect(m.eq).toHaveBeenCalledWith("user_id", "user-b");
});
it("does not read history when store admission fails", async () => {
  m.feature.mockRejectedValue(new Error("blocked"));
  await expect(readOwnActivationHistory()).rejects.toThrow("blocked");
  expect(m.from).not.toHaveBeenCalled();
});
it("reports a failed history read instead of pretending it is empty", async () => {
  m.error = new Error("offline");
  await expect(readOwnActivationHistory()).rejects.toThrow("histórico");
});
it("reads verified supplier entries without inventing an unknown expiry", async () => {
  m.orders = [{ id: "supplier-a", app_name: "BOB PLAYER", mac: "AA:BB:CC:DD:EE:FF", sale_price: 16, customer_name: "Alice", customer_phone: "21999991234", activated_at: "2026-11-20T03:00:00Z", activation_expires_at: null }];
  const rows = await readOwnActivationHistory();
  expect(rows[0]).toMatchObject({ id: "supplier-a", salePrice: 16, customerName: "Alice" });
  expect(rows[0]).not.toHaveProperty("expiresAt");
  expect(m.eq).toHaveBeenCalledWith("payment_status", "PAID");
  expect(m.eq).toHaveBeenCalledWith("activation_status", "ACTIVATED");
});