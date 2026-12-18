import { beforeEach, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ rpc: vi.fn(), from: vi.fn() }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { rpc: m.rpc, from: m.from } }));
import { notifyPendingSale } from "./activation-sale.server";
const fetchMock = vi.fn();
beforeEach(() => {
  vi.clearAllMocks(); vi.stubEnv("NTFY_TOPIC", "test-topic"); vi.stubGlobal("fetch", fetchMock);
  m.from.mockImplementation((table: string) => {
    const q = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: table === "activation_sale_orders" ? { app_name: "IBO PRO PLAYER", mac: "AA:BB", customer_name: "Ana", amount_cents: 1650, supplier_order_id: "sup" } : { amount: 11.5, pix_code: null, payment_url: "https://checkout.infinitepay.io/loja/abc" }, error: null }) }; return q;
  });
});
it("alerts once when the webhook and the payment screen both confirm the same sale", async () => {
  let claimed = false;
  m.rpc.mockImplementation(async (name: string) => name === "activation_claim_sale_notice" ? { data: claimed ? false : (claimed = true), error: null } : { data: null, error: null });
  fetchMock.mockImplementation(async () => new Response("ok"));
  await notifyPendingSale("sale"); await notifyPendingSale("sale");
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(fetchMock.mock.calls[0]?.[1].headers.Actions).toContain("view, Pagar fornecedor, https://checkout.infinitepay.io/loja/abc");
  expect(m.rpc).toHaveBeenCalledWith("activation_finish_sale_notice", { _order_id: "sale", _sent: true });
});
it("keeps the alert owed when ntfy refuses it, without failing the payment", async () => {
  m.rpc.mockResolvedValue({ data: true, error: null });
  fetchMock.mockResolvedValue(new Response("busy", { status: 503 }));
  await expect(notifyPendingSale("sale")).resolves.toBeUndefined();
  expect(fetchMock).toHaveBeenCalledTimes(2);
  expect(m.rpc).toHaveBeenCalledWith("activation_finish_sale_notice", { _order_id: "sale", _sent: false });
});
it("keeps the alert owed when the network drops", async () => {
  m.rpc.mockResolvedValue({ data: true, error: null });
  fetchMock.mockRejectedValue(new Error("network"));
  await notifyPendingSale("sale");
  expect(m.rpc).toHaveBeenCalledWith("activation_finish_sale_notice", { _order_id: "sale", _sent: false });
});
