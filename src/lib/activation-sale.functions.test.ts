import { beforeEach, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ userId: "owner", feature: vi.fn(), role: "owner", request: vi.fn(), refresh: vi.fn(), supplier: vi.fn(), record: vi.fn(), notify: vi.fn(), insert: vi.fn(), from: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ createServerFn: () => {
  const b = { middleware: () => b, inputValidator: () => b, handler: (fn: (args: unknown) => unknown) => (input?: { data: unknown }) => fn({ data: input?.data, context: { userId: m.userId, supabase: { from: m.from } } }) }; return b;
} }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from: (t: string) => ({ ...m.from(t), insert: m.insert }) } }));
vi.mock("./feature-access", () => ({ assertAnyFeature: m.feature }));
vi.mock("./mercado-pago.server", () => ({ mpRequest: m.request }));
vi.mock("./activation-sale.server", () => ({ recordSalePayment: m.record, notifyPendingSale: m.notify }));
vi.mock("./activation-supplier.server", () => ({ submitGerenciaActivation: m.supplier }));
vi.mock("./gerencia-clientes.functions", () => ({ refreshGerenciaActivation: m.refresh }));
import { createActivationSalePix, checkActivationSalePix } from "./activation-sale.functions";
const input = { data: { requestId: "00000000-0000-4000-8000-000000000001", appSlug: "bob-player", fields: { mac: "AA:BB:CC:DD:EE:FF", deviceKey: "", name: "Alice", phone: "" } } };
beforeEach(() => {
  vi.clearAllMocks(); m.role = "owner"; m.userId = "owner"; m.feature.mockResolvedValue(undefined); m.supplier.mockResolvedValue({ id: "supplier" }); vi.stubEnv("MERCADO_PAGO_ACCESS_TOKEN", "test-only");
  const row = { id: "sale", owner_id: "owner", request_id: input.data.requestId, amount_cents: 1600, app_name: "BOB PLAYER", status: "pending", external_id: null, expires_at: new Date(Date.now()+1800000).toISOString() };
  m.from.mockImplementation((table: string) => {
    const q = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: table === "user_roles" ? { role: m.role, user_id: "owner" } : { value: [{ slug: "bob-player", enabled: true, salePrice: 16, costPrice: 11 }] }, error: null }), single: async () => ({ data: table === "profiles" ? { email: "fixture@example.invalid" } : { ...row, external_id: "123", pix_code: "sale-pix" }, error: null }) }; return q;
  });
  m.insert.mockReturnValue({ select: () => ({ single: async () => ({ data: row, error: null }) }) });
  m.request.mockResolvedValue({ id: "123" }); m.record.mockResolvedValue(true);
});
it("charges the saved R$16 sale to Owner Mercado Pago, not R$11 supplier cost", async () => {
  await createActivationSalePix(input);
  expect(m.insert).toHaveBeenCalledWith(expect.objectContaining({ owner_id: "owner", amount_cents: 1600 }));
  expect(m.request).toHaveBeenCalledWith("", expect.objectContaining({ transaction_amount: 16, payment_method_id: "pix", metadata: { master_id: "owner", request_id: input.data.requestId } }), "sale");
  expect(m.request.mock.calls[0]).toHaveLength(3); // No supplier or Master-owned token override.
});
it("creates the supplier order before the customer sale Pix", async () => {
  await createActivationSalePix(input);
  expect(m.supplier).toHaveBeenCalledWith(expect.objectContaining({ userId: "owner" }), input.data, "sale");
  expect(m.supplier.mock.invocationCallOrder[0]).toBeLessThan(m.request.mock.invocationCallOrder[0] ?? 0);
});
it("does not generate customer Pix when supplier submission is uncertain", async () => {
  m.supplier.mockRejectedValue(new Error("Confira no fornecedor"));
  await expect(createActivationSalePix(input)).rejects.toThrow("Confira no fornecedor");
  expect(m.request).not.toHaveBeenCalled();
});
it("blocks customers when the store is not released to them", async () => {
  m.role = "user"; m.userId = "customer"; m.feature.mockRejectedValue(new Error("Recurso indisponível"));
  await expect(createActivationSalePix(input)).rejects.toThrow("indisponível");
  expect(m.request).not.toHaveBeenCalled(); expect(m.insert).not.toHaveBeenCalled();
});
it("released customers buy at the Owner price, with the sale owned by the Owner", async () => {
  m.role = "user"; m.userId = "customer";
  await createActivationSalePix(input);
  expect(m.insert).toHaveBeenCalledWith(expect.objectContaining({ user_id: "customer", owner_id: "owner", amount_cents: 1600 }));
  expect(m.supplier).toHaveBeenCalledWith(expect.objectContaining({ userId: "owner" }), expect.anything(), "sale");
});
it("retains Device Key privately with name, app, MAC and phone for later registration", async () => {
  await createActivationSalePix({ data: { ...input.data, fields: { ...input.data.fields, deviceKey: "123456", phone: "21999991234" } } });
  expect(m.insert).toHaveBeenCalledWith(expect.objectContaining({ device_key: "123456", customer_name: "Alice", customer_phone: "21999991234", app_slug: "bob-player", mac: "AA:BB:CC:DD:EE:FF" }));
});
it("keeps confirmed sale payment visible when supplier status is unavailable", async () => {
  m.from.mockImplementation((table: string) => {
    const q = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: { role: "owner" }, error: null }), single: async () => ({ data: table === "activation_sale_orders" ? { id: "sale", status: "paid", supplier_order_id: "supplier", external_id: "123" } : null, error: null }) }; return q;
  });
  m.refresh.mockRejectedValue(new Error("Fornecedor indisponível"));
  expect(await checkActivationSalePix({ data: { id: "00000000-0000-4000-8000-000000000001" } })).toMatchObject({ status: "paid", activated: false, activationCheckFailed: true });
  expect(m.request).not.toHaveBeenCalled();
});
it("delivers a still-owed paid-sale alert when the sale is checked again", async () => {
  m.from.mockImplementation((table: string) => {
    const q = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: { role: "owner" }, error: null }), single: async () => ({ data: table === "activation_sale_orders" ? { id: "sale", status: "paid", supplier_order_id: null, external_id: "123", owner_notified_at: null } : null, error: null }) }; return q;
  });
  await checkActivationSalePix({ data: { id: "00000000-0000-4000-8000-000000000001" } });
  expect(m.notify).toHaveBeenCalledWith("sale");
});
it("does not alert again for a sale already announced", async () => {
  m.from.mockImplementation((table: string) => {
    const q = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: { role: "owner" }, error: null }), single: async () => ({ data: table === "activation_sale_orders" ? { id: "sale", status: "paid", supplier_order_id: null, external_id: "123", owner_notified_at: "2026-12-18T14:42:00Z" } : null, error: null }) }; return q;
  });
  await checkActivationSalePix({ data: { id: "00000000-0000-4000-8000-000000000001" } });
  expect(m.notify).not.toHaveBeenCalled();
});
