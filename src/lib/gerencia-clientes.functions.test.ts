import { beforeEach, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ role: "owner", saleStatus: "paid", linked: false, request: vi.fn(), insert: vi.fn(), update: vi.fn(), duplicate: false, from: vi.fn(), rpc: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ createServerFn: () => {
  const b = { middleware: () => b, inputValidator: () => b, handler: (fn: (args: unknown) => unknown) => (input?: { data: unknown }) => fn({ data: input?.data, context: { userId: "owner-a", supabase: { from: m.from, rpc: m.rpc } } }) }; return b;
} }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("./gerencia-clientes.server", () => ({ gerenciaRequest: m.request }));
vi.mock("./gerencia-token.server", () => ({ readGerenciaToken: async () => ({ token: "test-only", source: "reserva" }), requireGerenciaToken: async () => "test-only" }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from: () => ({ insert: m.insert, update: m.update }) } }));
import { createGerenciaActivation, readGerenciaConnection, refreshGerenciaActivation } from "./gerencia-clientes.functions";
const input = { data: { requestId: "00000000-0000-4000-8000-000000000001", appSlug: "bob-player", fields: { mac: "AA:BB:CC:DD:EE:FF", deviceKey: "", name: "Alice", phone: "21999991234" } } };
beforeEach(() => {
  vi.clearAllMocks(); m.role = "owner"; m.saleStatus = "paid"; m.linked = false; m.duplicate = false; vi.stubEnv("GERENCIA_CLIENTES_TOKEN", "test-only");
  m.from.mockImplementation((table: string) => {
    const q = { select: () => q, eq: () => q, neq: () => q, or: () => q, single: async () => ({ data: { id: "old-order", supplier_id: "old-supplier" }, error: null }), maybeSingle: async () => ({ error: null, data: table === "user_roles" ? { role: m.role } : table === "user_store" ? { value: [{ slug: "bob-player", enabled: true, salePrice: 16 }] } : table === "activation_sale_orders" ? { id: "sale", supplier_order_id: m.linked ? "old-order" : null, request_id: input.data.requestId, status: m.saleStatus, amount_cents: 1600, customer_name: "Alice", customer_phone: "21999991234" } : { id: "existing", supplier_id: "supplier-id" } }) }; return q;
  });
  m.insert.mockImplementation(() => ({ select: () => ({ single: async () => ({ data: { id: "order-a" }, error: m.duplicate ? { code: "23505" } : null }) }) }));
  m.update.mockImplementation(() => { const q = { eq: () => q, select: () => q, single: async () => ({ data: { id: "order-a", supplier_id: "supplier-id" }, error: null }), then: (resolve: (v: unknown) => unknown) => resolve({ error: null }) }; return q; });
  m.request.mockImplementation(async (_token, path) => path.startsWith("status/") ? { data: { paymentStatus: "PENDING", activationStatus: "PENDING" } } : path === "apps" ? { success: true, data: [{ slug: "bob-player", price: 11 }] } : { success: true, data: { activationId: "supplier-id", amount: 11, pixCode: "pix" } });
});
it("denies a commercial Master before any supplier call", async () => {
  m.role = "master"; await expect(readGerenciaConnection()).rejects.toThrow("Owner"); expect(m.request).not.toHaveBeenCalled();
});
it("creates the supplier order while customer payment is still pending", async () => {
  m.saleStatus = "pending";
  await createGerenciaActivation(input);
  expect(m.request.mock.calls.filter((call) => call[1] === "activate")).toHaveLength(1);
  expect(m.rpc).not.toHaveBeenCalled();
});
it("never submits activation for a cancelled sale", async () => {
  m.saleStatus = "cancelled";
  await expect(createGerenciaActivation(input)).rejects.toThrow("Venda indisponível");
  expect(m.request).not.toHaveBeenCalled();
});
it("reserves before exactly one supplier POST and excludes Device Key", async () => {
  await createGerenciaActivation(input);
  expect(m.insert).toHaveBeenCalledTimes(1);
  expect(m.request).toHaveBeenCalledWith("test-only", "activate", { appSlug: "bob-player", mac: "AA:BB:CC:DD:EE:FF", clientName: "Alice", clientPhone: "21999991234" });
  expect(m.update).toHaveBeenCalledWith(expect.objectContaining({ activation_status: "PENDING" }));
});
it("returns the reserved existing order without repeating the paid POST", async () => {
  m.duplicate = true; expect(await createGerenciaActivation(input)).toMatchObject({ id: "existing" });
  expect(m.request.mock.calls.filter((call) => call[1] === "activate")).toHaveLength(0);
});
it("does not reuse a cancelled old supplier order for a new paid sale", async () => {
  m.duplicate = true;
  m.request.mockResolvedValueOnce({ success: true, data: [{ slug: "bob-player", price: 11 }] }).mockResolvedValueOnce({ data: { paymentStatus: "CANCELLED", activationStatus: "PENDING" } });
  await expect(createGerenciaActivation(input)).rejects.toThrow("cancelado");
  expect(m.update).not.toHaveBeenCalled();
});
it("replaces a linked order only after fresh supplier cancellation", async () => {
  m.linked = true;
  m.request.mockResolvedValueOnce({ data: { paymentStatus: "CANCELLED", activationStatus: "PENDING" } }).mockResolvedValueOnce({ success: true, data: [{ slug: "bob-player", price: 11 }] }).mockResolvedValueOnce({ data: { activationId: "new-supplier", amount: 11 } });
  await createGerenciaActivation(input);
  expect(m.request.mock.calls.filter((call) => call[1] === "activate")).toHaveLength(1);
  expect(m.update).toHaveBeenCalledWith(expect.objectContaining({ payment_status: "CANCELLED" }));
});
it("never replaces a still pending linked supplier order", async () => {
  m.linked = true;
  await createGerenciaActivation(input);
  expect(m.insert).not.toHaveBeenCalled();
  expect(m.request.mock.calls.filter((call) => call[1] === "activate")).toHaveLength(0);
});
it("locks an ambiguous supplier response and does not register success", async () => {
  m.request.mockImplementation(async (_token, path) => path === "apps" ? { success: true, data: [{ slug: "bob-player", price: 11 }] } : { success: true, data: {} });
  await expect(createGerenciaActivation(input)).rejects.toThrow("Não reenvie");
  expect(m.update).toHaveBeenCalledWith(expect.objectContaining({ activation_status: "UNCERTAIN" }));
  expect(m.request.mock.calls.filter((call) => call[1] === "activate")).toHaveLength(1);
});
it.each([['PENDING', 'PENDING', false], ['PAID', 'PAID_WAITING', false], ['PAID', 'ACTIVATED', true]])("registers only after supplier %s + %s", async (paymentStatus, activationStatus, shouldRegister) => {
  const own = { id: "order-a", supplier_id: "supplier-id", app_slug: "bob-player", mac: "AA:BB:CC:DD:EE:FF", activated_at: "2026-11-20T04:00:00Z" };
  m.from.mockImplementation((table: string) => { const q = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: { role: "owner" }, error: null }), single: async () => ({ data: own, error: null }) }; return q; });
  m.rpc.mockResolvedValue({ data: "created", error: null });
  m.request.mockResolvedValue({ data: { paymentStatus, activationStatus } });
  await refreshGerenciaActivation({ data: { id: own.id } });
  if (shouldRegister) expect(m.rpc).toHaveBeenCalledWith("register_confirmed_activation_customer", { _order_id: "order-a", _app_id: "bob-player" });
  else expect(m.rpc).not.toHaveBeenCalled();
});